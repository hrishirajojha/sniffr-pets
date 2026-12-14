import asyncio
import math
import random
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Query

from core import db, logger

router = APIRouter(prefix="/api")
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
            "https://overpass.openstreetmap.fr/api/interpreter"]
PENDING_S = 35
TTL = timedelta(days=7)
FAIL_TTL = timedelta(minutes=10)
_best = {"i": 0}


class ParksDown(Exception):
    pass


async def overpass_post(q: str, first: int = 6):
    # rotate: start at the last endpoint that worked, try the next after 6s or any error; one slower last pass
    n = len(OVERPASS)
    order = [OVERPASS[(_best["i"] + k) % n] for k in range(n)]
    err = None
    async with httpx.AsyncClient(headers={"User-Agent": UA}) as c:
        for url, tmo in [(u, first) for u in order] + [(order[0], 20), (order[-1], 20)]:
            try:
                r = await c.post(url, data={"data": q}, timeout=httpx.Timeout(tmo, connect=3))
                r.raise_for_status()
                j = r.json()
                _best["i"] = OVERPASS.index(url)
                return j
            except Exception as e:
                err = e
    raise ParksDown(str(err))


def _fresh(hit):
    return hit and datetime.fromisoformat(hit["at"]) > datetime.now(timezone.utc) - TTL
UA = "sniffr/1.0 (pet playdate finder; contact via app.emergent.sh)"
VIBES = ["high squirrel activity", "zoomies approved", "good sniffing grass", "stick density: excellent",
         "certified nap spot", "ball-chasing friendly", "excellent puddles", "pigeons to judge"]


def _dist(a, b, c, d):
    p = math.pi / 180
    h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def bucket(km: float) -> str:
    return "under 1 km" if km < 1 else f"~{round(km)} km"


async def _overpass(lat, lon, radius, cafes=False):
    a = f"(around:{radius},{lat},{lon})"
    sel = (f'(nwr["amenity"="cafe"]["dog"~"^(yes|leashed|outside)$"]["name"]{a};nwr["amenity"~"^(pet_shop|veterinary)$"]["name"]{a};nwr["shop"="pet"]["name"]{a};);'
           if cafes else f'nwr["leisure"~"^(park|dog_park)$"]["name"]{a};')
    q = f'[out:json][timeout:20];{sel}out center 120;'
    j = await overpass_post(q)
    out = []
    for e in j.get("elements", []):
        la, lo = (e.get("lat"), e.get("lon")) if "lat" in e else (e.get("center", {}).get("lat"), e.get("center", {}).get("lon"))
        if la is None:
            continue
        t = e["tags"]
        kind = "cafe" if t.get("amenity") == "cafe" else "pet_spot" if t.get("amenity") in ("pet_shop", "veterinary") or t.get("shop") == "pet" else "dog_park" if t.get("leisure") == "dog_park" else "park"
        out.append({"name": e["tags"]["name"], "dog_park": kind == "dog_park", "kind": kind, "lat": la, "lon": lo,
                    "km": round(_dist(lat, lon, la, lo), 2)})
    return out


async def nearby_parks(lat: float, lon: float, n: int = 3):
    lat, lon = round(lat, 2), round(lon, 2)
    key = f"{lat:.2f},{lon:.2f}"
    hit = await db.park_cache.find_one({"key": key}, {"_id": 0})
    if _fresh(hit):
        return hit["parks"][:n]
    try:
        found = await _overpass(lat, lon, 3000)
        if len({p["name"] for p in found}) < 3:
            found = await _overpass(lat, lon, 10000)
    except Exception as e:
        logger.warning("overpass failed: %s", e)
        if hit:
            return hit["parks"][:n]
        raise ParksDown(str(e))
    seen, parks = set(), []
    for p in sorted(found, key=lambda x: x["km"]):
        if p["name"].lower() in seen:
            continue
        seen.add(p["name"].lower())
        parks.append({**p, "distance": bucket(p["km"]), "vibe": random.Random(p["name"]).choice(VIBES)})
        if len(parks) >= 6:
            break
    await db.park_cache.update_one({"key": key}, {"$set": {"key": key, "parks": parks, "at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
    return parks[:n]


async def cached_places(lat: float, lon: float, n: int = 5):
    # nearest parks from any cached cell around this point (fresh or stale), no network
    la, lo = round(lat, 2), round(lon, 2)
    keys = [f"{pre}{la + dx / 100:.2f},{lo + dy / 100:.2f}" for dx in (-1, 0, 1) for dy in (-1, 0, 1) for pre in ("places:", "")]
    seen, out = set(), []
    async for hit in db.park_cache.find({"key": {"$in": keys}}, {"_id": 0, "parks": 1}):
        for p in hit.get("parks") or []:
            if p.get("kind", "park") in ("park", "dog_park") and p["name"].lower() not in seen:
                seen.add(p["name"].lower())
                out.append(p)
    out.sort(key=lambda p: _dist(lat, lon, p["lat"], p["lon"]))
    return out[:n]


async def nearby_places(lat: float, lon: float):
    lat, lon = round(lat, 2), round(lon, 2)
    key = f"places:{lat:.2f},{lon:.2f}"
    hit = await db.park_cache.find_one({"key": key}, {"_id": 0})
    if _fresh(hit):
        return hit["parks"]
    try:
        found = await _overpass(lat, lon, 4000)
    except Exception as e:
        logger.warning("overpass places failed: %s", e)
        if hit:
            return hit["parks"]
        raise ParksDown(str(e))
    cafes_ok = False
    for rad in (3000, 5000, 10000):
        try:
            spots = await _overpass(lat, lon, rad, cafes=True)
            cafes_ok = True
        except Exception as e:
            logger.info("overpass cafes failed: %s", e)
            cafes_ok = False
            break
        if len(spots) >= 2 or rad == 10000:
            found += spots
            break
    seen, out = set(), []
    for p in sorted(found, key=lambda x: x["km"]):
        if p["name"].lower() in seen:
            continue
        seen.add(p["name"].lower())
        out.append({**p, "distance": bucket(p["km"]), "vibe": random.Random(p["name"]).choice(VIBES)})
    pet = [p for p in out if p["kind"] in ("cafe", "pet_spot")]
    out = [p for p in out if p["kind"] == "dog_park"][:8] + (pet[:10] if len(pet) >= 2 else []) + [p for p in out if p["kind"] == "park"][:18]
    at = datetime.now(timezone.utc) - (timedelta(0) if cafes_ok else TTL - FAIL_TTL)
    await db.park_cache.update_one({"key": key}, {"$set": {"key": key, "parks": out, "at": at.isoformat()}}, upsert=True)
    return out


@router.get("/places")
async def places(lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180)):
    task = asyncio.create_task(nearby_places(lat, lon))
    try:
        found = await asyncio.wait_for(asyncio.shield(task), PENDING_S)
    except asyncio.TimeoutError:
        return {"places": [], "pending": True}
    except ParksDown:
        return {"places": [], "failed": True}
    return {"places": [{k: v for k, v in p.items() if k in ("name", "kind", "lat", "lon", "distance")} for p in found]}


@router.get("/parks")
async def parks(lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180)):
    task = asyncio.create_task(nearby_parks(lat, lon))
    try:
        return {"parks": await asyncio.wait_for(asyncio.shield(task), PENDING_S)}
    except asyncio.TimeoutError:
        return {"parks": [], "pending": True}
    except ParksDown:
        return {"parks": [], "failed": True}


CITIES = [("Mumbai", 19.08, 72.88), ("Delhi", 28.61, 77.21), ("Bengaluru", 12.97, 77.59), ("Hyderabad", 17.39, 78.49), ("Pune", 18.52, 73.86),
          ("Chennai", 13.08, 80.27), ("Kolkata", 22.57, 88.36), ("New York", 40.71, -74.01), ("Los Angeles", 34.05, -118.24), ("London", 51.51, -0.13),
          ("Rome", 41.90, 12.50), ("Milan", 45.46, 9.19), ("Paris", 48.86, 2.35), ("Berlin", 52.52, 13.40), ("Munich", 48.14, 11.58),
          ("Istanbul", 41.01, 28.98), ("Jakarta", -6.21, 106.85)]


async def prewarm(gap_s: float = 5.0):
    await asyncio.sleep(20)
    cells = [(la, lo) for _, la, lo in CITIES]
    for d in await db.pets.find({"loc": {"$exists": True}}, {"_id": 0, "loc": 1}).to_list(2000):
        cells.append((round(d["loc"]["lat"], 2), round(d["loc"]["lon"], 2)))
    for la, lo in dict.fromkeys(cells):
        for key, fn in ((f"{la:.2f},{lo:.2f}", nearby_parks), (f"places:{la:.2f},{lo:.2f}", nearby_places)):
            if _fresh(await db.park_cache.find_one({"key": key}, {"_id": 0, "at": 1})):
                continue
            try:
                await fn(la, lo)
            except Exception as e:
                logger.info("prewarm %s failed: %s", key, e)
            await asyncio.sleep(gap_s)
    logger.info("park cache prewarm done (%d cells)", len(cells))
