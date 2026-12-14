import asyncio
import math
import re
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query

from core import db, logger
import httpx

from parks import OVERPASS, UA, _dist

router = APIRouter(prefix="/api")
CELL = 0.05
TTL = timedelta(hours=24)
PET_NAME = re.compile(r"(^|[^a-z])(pets?|paws?|dogs?|cats?|barks?|meows?)([^a-z]|$)", re.I)
LABEL = {"cafe": "Pet-friendly café", "vet": "Vet clinic", "park": "Park", "shop": "Pet shop", "groomer": "Groomer"}
_busy, _failed = {}, {}
MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"] + [u for u in OVERPASS if "overpass-api.de" not in u and "kumi" not in u]
_good = {"url": MIRRORS[0]}


async def _post(q: str):
    # 8s per server, then the next mirror; whichever answered last time goes first
    order = [_good["url"]] + [u for u in MIRRORS if u != _good["url"]]
    err = None
    async with httpx.AsyncClient(headers={"User-Agent": UA}) as c:
        for url in order + order[:2]:
            try:
                r = await c.post(url, data={"data": q}, timeout=httpx.Timeout(8, connect=3))
                r.raise_for_status()
                j = r.json()
                _good["url"] = url
                return j
            except Exception as e:
                err = e
    raise RuntimeError(f"overpass unavailable: {err}")


def _cells(s, w, n, e):
    return [(i, j) for i in range(math.floor(s / CELL), math.floor(n / CELL) + 1) for j in range(math.floor(w / CELL), math.floor(e / CELL) + 1)]


def _sure(t):
    return t.get("dog") in ("yes", "leashed", "outside") or bool(PET_NAME.search(t.get("name", "")))


def _kind(t):
    if t.get("amenity") == "veterinary":
        return "vet"
    if t.get("shop") == "pet_grooming":
        return "groomer"
    if t.get("shop") == "pet":
        return "shop"
    if t.get("leisure") in ("dog_park", "park"):
        return "park"
    if t.get("amenity") == "cafe" and (_sure(t) or (t.get("outdoor_seating") == "yes" and t.get("dog") != "no" and t.get("name"))):
        return "cafe"
    return None


def _place(e):
    t = e.get("tags") or {}
    kind = _kind(t)
    la, lo = (e.get("lat"), e.get("lon")) if "lat" in e else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
    if not kind or la is None:
        return None
    dog = t.get("leisure") == "dog_park"
    street = " ".join(x for x in (t.get("addr:housenumber"), t.get("addr:street")) if x)
    addr = ", ".join(x for x in (street, t.get("addr:suburb") or t.get("addr:neighbourhood"), t.get("addr:city")) if x)
    return {"id": f"{e['type'][0]}{e['id']}", "name": (t.get("name:en") or t.get("name") or ("Dog park" if dog else LABEL[kind]))[:80], "kind": kind, "dog_park": dog, "likely": kind == "cafe" and not _sure(t),
            "lat": round(la, 5), "lon": round(lo, 5), "address": addr[:120] or None, "hours": (t.get("opening_hours") or "")[:120] or None}


NOMINATIM = [("[park]", "near"), ("[veterinary]", None), ("[pet]", None), ("pet grooming", "groomer"), ("dog park", None), ("[park]", None), ("pet cafe", None), ("dog cafe", None)]


async def _overpass(s, w, n, e):
    b = f"({s:.4f},{w:.4f},{n:.4f},{e:.4f})"
    q = (f'[out:json][timeout:8];(nwr["amenity"="veterinary"]{b};nwr["shop"~"^(pet|pet_grooming)$"]{b};nwr["leisure"="dog_park"]{b};nwr["leisure"="park"]["name"]{b};'
         f'nwr["amenity"="cafe"]["dog"~"^(yes|leashed|outside)$"]{b};nwr["amenity"="cafe"]["outdoor_seating"="yes"]["name"]{b};'
         f'nwr["amenity"="cafe"]["name"~"(^|[^a-z])(pets?|paws?|dogs?|cats?|barks?|meows?)([^a-z]|$)",i]{b};);out center tags 4000;')
    return [p for p in map(_place, (await _post(q)).get("elements", [])) if p]


async def _nominatim(s, w, n, e):
    # stand-in when every Overpass server is down: fewer places, but the lists and the map are never empty
    out = {}
    async with httpx.AsyncClient(headers={"User-Agent": UA}, timeout=httpx.Timeout(8, connect=3)) as c:
        for i, (q, force) in enumerate(NOMINATIM):
            if i:
                await asyncio.sleep(1)
            try:
                r = await c.get("https://nominatim.openstreetmap.org/search", params={"q": q, "viewbox": f"{w + (e - w) / 4},{n - (n - s) / 4},{e - (e - w) / 4},{s + (n - s) / 4}" if force == "near" else f"{w},{n},{e},{s}", "bounded": 1, "limit": 50, "format": "jsonv2", "extratags": 1, "addressdetails": 1})
                r.raise_for_status()
                rows = r.json()
            except Exception as err:
                logger.info("nominatim places %s failed: %s", q, err)
                continue
            for x in rows:
                a, x_t = x.get("address") or {}, x.get("extratags") or {}
                tags = {x.get("category"): x.get("type"), "name": x.get("name") or "", "opening_hours": x_t.get("opening_hours"), "dog": x_t.get("dog"), "outdoor_seating": x_t.get("outdoor_seating"),
                        "addr:housenumber": a.get("house_number"), "addr:street": a.get("road"), "addr:suburb": a.get("suburb") or a.get("neighbourhood"), "addr:city": a.get("city") or a.get("town")}
                if force == "groomer" and tags.get("shop") == "pet":
                    tags["shop"] = "pet_grooming"
                p = _place({"type": x.get("osm_type") or "node", "id": x.get("osm_id"), "lat": float(x["lat"]), "lon": float(x["lon"]), "tags": {k: v for k, v in tags.items() if k and v}})
                if p:
                    out.setdefault(p["id"], p)
    if not out:
        raise RuntimeError("nominatim returned nothing")
    return list(out.values())


async def _save(s, w, n, e, places, at):
    by = {}
    for p in places:
        by.setdefault((math.floor(p["lat"] / CELL), math.floor(p["lon"] / CELL)), {})[p["id"]] = p
    for i in range(math.floor(s / CELL + 1e-6), math.floor(n / CELL - 1e-6) + 1):
        for k in range(math.floor(w / CELL + 1e-6), math.floor(e / CELL - 1e-6) + 1):
            await db.place_cells.update_one({"key": f"v3:{i}:{k}"}, {"$set": {"key": f"v3:{i}:{k}", "places": list(by.get((i, k), {}).values()), "at": at.isoformat()}}, upsert=True)


async def _fetch(cells):
    s, n = min(c[0] for c in cells) * CELL, (max(c[0] for c in cells) + 1) * CELL
    w, e = min(c[1] for c in cells) * CELL, (max(c[1] for c in cells) + 1) * CELL
    now = datetime.now(timezone.utc)
    op = asyncio.create_task(_overpass(s, w, n, e))
    try:
        return await _save(s, w, n, e, await asyncio.wait_for(asyncio.shield(op), 3), now)
    except Exception:
        pass
    try:
        # kept for 2h only, so Overpass gets another go soon
        await _save(s, w, n, e, await _nominatim(s, w, n, e), now - TTL + timedelta(hours=2))
        saved = True
    except Exception as err:
        logger.info("nominatim fallback failed: %s", err)
        saved = False
    try:
        await _save(s, w, n, e, await op, datetime.now(timezone.utc))
    except Exception:
        if not saved:
            raise


def area_box(lat, lon, km=5.0):
    dy, dx = km / 111.0, km / (111.0 * max(0.2, math.cos(math.radians(lat))))
    return lat - dy, lon - dx, lat + dy, lon + dx


async def load(s, w, n, e, wait=2.5):
    """Places in the box from the 24h cell cache. Missing cells are fetched in the background; old cells are served and refreshed."""
    cells = _cells(s, w, n, e)
    keys = [f"v3:{i}:{k}" for i, k in cells]
    find = lambda: db.place_cells.find({"key": {"$in": keys}}, {"_id": 0})  # noqa: E731
    hits = {h["key"]: h async for h in find()}
    old = datetime.now(timezone.utc) - TTL
    missing = [c for c in cells if f"v3:{c[0]}:{c[1]}" not in hits]
    stale = [c for c in cells if f"v3:{c[0]}:{c[1]}" in hits and datetime.fromisoformat(hits[f"v3:{c[0]}:{c[1]}"]["at"]) < old]
    pending = failed = False
    need = missing or stale
    if need:
        tag = ",".join(sorted(f"{i}:{k}" for i, k in need))
        task = _busy.get(tag)
        if not task and time.time() - _failed.get(tag, 0) > 45:
            task = _busy[tag] = asyncio.create_task(_fetch(need))

            def done(t, tag=tag):
                _busy.pop(tag, None)
                if not t.cancelled() and t.exception():
                    _failed[tag] = time.time()
                    logger.warning("map places failed: %s", t.exception())
            task.add_done_callback(done)
        if missing:
            if not task:
                failed = True
            else:
                try:
                    await asyncio.wait_for(asyncio.shield(task), wait)
                    hits = {h["key"]: h async for h in find()}
                except asyncio.TimeoutError:
                    pending = True
                except Exception:
                    failed = True
    seen, out = set(), []
    for h in hits.values():
        for p in h["places"]:
            if p["id"] not in seen and s <= p["lat"] <= n and w <= p["lon"] <= e:
                seen.add(p["id"])
                out.append(p)
    return out, pending, failed


def _away(km):
    return "under 1 km away" if km < 1 else f"~{round(km)} km away"


@router.get("/nearby")
async def nearby(lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180)):
    # parks and pet cafés for the near-you page: same cached cells as the map, so opening the map later is instant
    out, pending, failed = await load(*area_box(lat, lon))
    for p in out:
        p["km"] = _dist(lat, lon, p["lat"], p["lon"])
    out = sorted([p for p in out if p["km"] <= 5.5], key=lambda p: p["km"])
    row = lambda p: {"id": p["id"], "name": p["name"], "lat": p["lat"], "lon": p["lon"], "dog_park": p["dog_park"], "away": _away(p["km"])}  # noqa: E731
    parks = [p for p in out if p["kind"] == "park" and p["name"] not in ("Park", "Dog park")]
    parks = ([p for p in parks if p["dog_park"]][:1] + [p for p in parks if not p["dog_park"]])[:3]
    cafes = [p for p in out if p["kind"] == "cafe" and not p.get("likely")][:3]
    return {"parks": [row(p) for p in sorted(parks, key=lambda p: p["km"])], "cafes": [row(p) for p in cafes], "pending": pending, "failed": failed}


@router.get("/map/places")
async def map_places(s: float = Query(..., ge=-90, le=90), w: float = Query(..., ge=-180, le=180), n: float = Query(..., ge=-90, le=90), e: float = Query(..., ge=-180, le=180)):
    if not (s < n and w < e) or n - s > 0.5 or e - w > 0.7:
        raise HTTPException(422, "zoom in to see pet places")
    out, pending, failed = await load(s, w, n, e)
    cla, clo = (s + n) / 2, (w + e) / 2
    out.sort(key=lambda p: _dist(cla, clo, p["lat"], p["lon"]))
    parks = [p for p in out if p["kind"] == "park" and not p["dog_park"]]
    maybe = [p for p in out if p.get("likely")]
    rest = [p for p in out if not (p["kind"] == "park" and not p["dog_park"]) and not p.get("likely")]
    return {"places": rest[:220] + maybe[:70] + parks[:90], "pending": pending, "failed": failed}
