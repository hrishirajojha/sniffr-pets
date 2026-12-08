import asyncio
import math
import random
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Query

from core import db, logger

router = APIRouter(prefix="/api")
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
PENDING_S = 35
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
    async with httpx.AsyncClient(timeout=httpx.Timeout(20, connect=3), headers={"User-Agent": UA}) as c:
        err, r = None, None
        for attempt in range(2):
            for url in OVERPASS:
                try:
                    r = await c.post(url, data={"data": q})
                    r.raise_for_status()
                    r.json()
                    break
                except Exception as e:
                    err, r = e, None
            if r is not None:
                break
            await asyncio.sleep(1.5 * (attempt + 1))
        if r is None:
            raise err
        out = []
        for e in r.json().get("elements", []):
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
    if hit and datetime.fromisoformat(hit["at"]) > datetime.now(timezone.utc) - timedelta(hours=24):
        return hit["parks"][:n]
    try:
        found = await _overpass(lat, lon, 3000)
        if len({p["name"] for p in found}) < 3:
            found = await _overpass(lat, lon, 10000)
    except Exception as e:
        logger.warning("overpass failed: %s", e)
        return hit["parks"][:n] if hit else []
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


async def nearby_places(lat: float, lon: float):
    lat, lon = round(lat, 2), round(lon, 2)
    key = f"places:{lat:.2f},{lon:.2f}"
    hit = await db.park_cache.find_one({"key": key}, {"_id": 0})
    if hit and datetime.fromisoformat(hit["at"]) > datetime.now(timezone.utc) - timedelta(hours=24):
        return hit["parks"]
    try:
        found = await _overpass(lat, lon, 4000)
    except Exception as e:
        logger.warning("overpass places failed: %s", e)
        return hit["parks"] if hit else []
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
    at = datetime.now(timezone.utc) - (timedelta(0) if cafes_ok else timedelta(hours=23, minutes=50))
    await db.park_cache.update_one({"key": key}, {"$set": {"key": key, "parks": out, "at": at.isoformat()}}, upsert=True)
    return out


@router.get("/places")
async def places(lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180)):
    task = asyncio.create_task(nearby_places(lat, lon))
    try:
        found = await asyncio.wait_for(asyncio.shield(task), PENDING_S)
    except asyncio.TimeoutError:
        return {"places": [], "pending": True}
    return {"places": [{k: v for k, v in p.items() if k in ("name", "kind", "lat", "lon", "distance")} for p in found]}


@router.get("/parks")
async def parks(lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180)):
    return {"parks": await nearby_parks(lat, lon)}
