import asyncio
import math
import re
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query

from core import db, logger
import httpx

from parks import OVERPASS, UA, _dist

router = APIRouter(prefix="/api")
CELL = 0.05
TTL = timedelta(hours=24)
PET_NAME = re.compile(r"(^|[^a-z])(pets?|paws?|dogs?)([^a-z]|$)", re.I)
LABEL = {"cafe": "Pet-friendly café", "vet": "Vet clinic", "park": "Park", "shop": "Pet shop", "groomer": "Groomer"}
_busy = {}
_good = {"url": OVERPASS[-1]}


async def _post(q: str):
    # these queries are heavier than the park lookups: give each mirror a real chance, best one first
    order = [_good["url"]] + [u for u in OVERPASS[::-1] if u != _good["url"]]
    err = None
    async with httpx.AsyncClient(headers={"User-Agent": UA}) as c:
        for url in order + order[:2]:
            try:
                r = await c.post(url, data={"data": q}, timeout=httpx.Timeout(28, connect=4))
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


async def _fetch(cells):
    s, n = min(c[0] for c in cells) * CELL, (max(c[0] for c in cells) + 1) * CELL
    w, e = min(c[1] for c in cells) * CELL, (max(c[1] for c in cells) + 1) * CELL
    b = f"({s:.4f},{w:.4f},{n:.4f},{e:.4f})"
    q = (f'[out:json][timeout:25];(nwr["amenity"="veterinary"]{b};nwr["shop"~"^(pet|pet_grooming)$"]{b};nwr["leisure"="dog_park"]{b};nwr["leisure"="park"]["name"]{b};'
         f'nwr["amenity"="cafe"]["dog"~"^(yes|leashed|outside)$"]{b};nwr["amenity"="cafe"]["outdoor_seating"="yes"]["name"]{b};nwr["amenity"="cafe"]["name"~"(^|[^a-z])(pets?|paws?|dogs?)([^a-z]|$)",i]{b};);out center tags 4000;')
    j = await _post(q)
    by = {}
    for el in j.get("elements", []):
        p = _place(el)
        if p:
            by.setdefault((math.floor(p["lat"] / CELL), math.floor(p["lon"] / CELL)), {})[p["id"]] = p
    at = datetime.now(timezone.utc).isoformat()
    for i in range(math.floor(s / CELL + 1e-6), math.floor(n / CELL - 1e-6) + 1):
        for k in range(math.floor(w / CELL + 1e-6), math.floor(e / CELL - 1e-6) + 1):
            await db.place_cells.update_one({"key": f"v2:{i}:{k}"}, {"$set": {"key": f"v2:{i}:{k}", "places": list(by.get((i, k), {}).values()), "at": at}}, upsert=True)


@router.get("/map/places")
async def map_places(s: float = Query(..., ge=-90, le=90), w: float = Query(..., ge=-180, le=180), n: float = Query(..., ge=-90, le=90), e: float = Query(..., ge=-180, le=180)):
    if not (s < n and w < e) or n - s > 0.5 or e - w > 0.7:
        raise HTTPException(422, "zoom in to see pet places")
    cells = _cells(s, w, n, e)
    keys = [f"v2:{i}:{k}" for i, k in cells]
    hits = {h["key"]: h async for h in db.place_cells.find({"key": {"$in": keys}}, {"_id": 0})}
    old = datetime.now(timezone.utc) - TTL
    need = [c for c in cells if f"v2:{c[0]}:{c[1]}" not in hits or datetime.fromisoformat(hits[f"v2:{c[0]}:{c[1]}"]["at"]) < old]
    pending = failed = False
    if need:
        tag = ",".join(sorted(f"v2:{i}:{k}" for i, k in need))
        task = _busy.get(tag)
        if not task:
            task = _busy[tag] = asyncio.create_task(_fetch(need))
            task.add_done_callback(lambda t, tag=tag: (_busy.pop(tag, None), t.cancelled() or t.exception()))
        try:
            await asyncio.wait_for(asyncio.shield(task), 14)
            hits = {h["key"]: h async for h in db.place_cells.find({"key": {"$in": keys}}, {"_id": 0})}
        except asyncio.TimeoutError:
            pending = True
        except Exception as err:
            logger.warning("map places failed: %s", err)
            failed = True
    cla, clo = (s + n) / 2, (w + e) / 2
    seen, out = set(), []
    for h in hits.values():
        for p in h["places"]:
            if p["id"] not in seen and s <= p["lat"] <= n and w <= p["lon"] <= e:
                seen.add(p["id"])
                out.append(p)
    out.sort(key=lambda p: _dist(cla, clo, p["lat"], p["lon"]))
    parks = [p for p in out if p["kind"] == "park" and not p["dog_park"]]
    maybe = [p for p in out if p.get("likely")]
    rest = [p for p in out if not (p["kind"] == "park" and not p["dog_park"]) and not p.get("likely")]
    return {"places": rest[:220] + maybe[:70] + parks[:90], "pending": pending, "failed": failed}
