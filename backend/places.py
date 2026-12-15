import asyncio
import math
import os
import re
import time
from collections import deque
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query

from core import db, logger
import httpx
import logging

logging.getLogger("httpx").setLevel(logging.WARNING)  # request URLs carry the Geoapify key: keep them out of the logs

from parks import UA, _dist, cached_places

router = APIRouter(prefix="/api")
CELL = 0.05
TTL = timedelta(days=7)
PET_NAME = re.compile(r"(^|[^a-z])(pets?|paws?|dogs?|cats?|barks?|meows?)([^a-z]|$)", re.I)
LABEL = {"cafe": "Pet-friendly café", "vet": "Vet clinic", "park": "Park", "shop": "Pet shop", "groomer": "Groomer"}
_busy, _failed = {}, {}
BUDGET = 20
MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
ATTEMPTS = deque(maxlen=30)


def _note(source, host, status, ms, error=None, query=None):
    row = {"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "source": source, "host": host, "status": status, "ms": ms, "error": error, "query": (query or "")[:400] or None}
    ATTEMPTS.append(row)
    (logger.warning if error else logger.info)("places %s %s status=%s %sms %s%s", source, host, status, ms, error or "ok", f" query={query[:300]}" if error and query else "")


async def _post(q: str):
    # the three mirrors in order, 10s each, then one more round; a 200 that is not JSON (Overpass error pages) counts as a failure
    err = None
    async with httpx.AsyncClient(headers={"User-Agent": UA, "Accept": "application/json"}) as c:
        for url in MIRRORS + MIRRORS:
            host, t0, status = url.split("/")[2], time.time(), None
            try:
                r = await c.post(url, data={"data": q}, timeout=httpx.Timeout(10, connect=4))
                status = r.status_code
                r.raise_for_status()
                if "json" not in r.headers.get("content-type", ""):
                    raise RuntimeError("not json: " + re.sub(r"<[^>]+>|\s+", " ", r.text)[-160:].strip())
                j = r.json()
                if j.get("remark") and not j.get("elements"):
                    raise RuntimeError(j["remark"][:160])
                _note("overpass", host, status, round((time.time() - t0) * 1000))
                return j
            except Exception as e:
                err = e
                _note("overpass", host, status, round((time.time() - t0) * 1000), f"{type(e).__name__}: {e}"[:220], q)
    raise RuntimeError(f"overpass unavailable: {err}")


GEO_TAGS = [("pet.dog_park", {"leisure": "dog_park"}), ("leisure.park", {"leisure": "park"}), ("pet.veterinary", {"amenity": "veterinary"}), ("pet.shop", {"shop": "pet"}), ("pet.service", {"shop": "pet_grooming"})]


async def _geoapify(flt, bias, dogs=False):
    # first source, two requests per area: parks/vets/pet shops/groomers (100) and dog-friendly cafés (20); skipped until GEOAPIFY_API_KEY is set
    key = os.environ.get("GEOAPIFY_API_KEY")
    if not key:
        raise RuntimeError("geoapify key not set")
    categories, limit = ("catering.cafe", 20) if dogs else (",".join(c for c, _ in GEO_TAGS), 100)
    params = {"categories": categories, "conditions": "dogs" if dogs else "named", "filter": flt, "bias": bias, "limit": limit, "lang": "en", "apiKey": key}
    t0, status = time.time(), None
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(15, connect=4), headers={"User-Agent": UA}) as c:
            r = await c.get("https://api.geoapify.com/v2/places", params=params)
            status = r.status_code
            r.raise_for_status()
            feats = r.json().get("features", [])
    except Exception as e:
        _note("geoapify", "api.geoapify.com", status, round((time.time() - t0) * 1000), "key rejected" if status in (401, 403) else "rate limited" if status == 429 else type(e).__name__, f"{categories} {flt}")
        raise RuntimeError(f"geoapify failed ({status})") from None
    _note("geoapify", "api.geoapify.com", status, round((time.time() - t0) * 1000))
    out = []
    for f in feats:
        x = f.get("properties") or {}
        cats = x.get("categories") or []
        tags = {"amenity": "cafe", "dog": "yes"} if dogs else next((dict(t) for c_, t in GEO_TAGS if c_ in cats), None)
        if not tags or x.get("lat") is None or (dogs and "dogs.no" in cats):
            continue
        tags.update({k: str(v) for k, v in {"name": x.get("name"), "opening_hours": x.get("opening_hours"), "addr:housenumber": x.get("housenumber"), "addr:street": x.get("street"),
                                       "addr:suburb": x.get("suburb"), "addr:city": x.get("city")}.items() if v})
        p = _place({"type": "g", "id": str(x.get("place_id"))[-20:], "lat": x["lat"], "lon": x["lon"], "tags": tags})
        if p:
            out.append(p)
    return out, len(feats) >= limit


async def _geo_box(s, w, n, e):
    rect, bias = f"rect:{w:.4f},{s:.4f},{e:.4f},{n:.4f}", f"proximity:{(w + e) / 2:.4f},{(s + n) / 2:.4f}"
    main, cafes = await asyncio.gather(_geoapify(rect, bias), _geoapify(rect, bias, dogs=True), return_exceptions=True)
    if isinstance(main, Exception):
        raise main
    return main[0] + ([] if isinstance(cafes, Exception) else cafes[0]), main[1]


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
    q = (f'[out:json][timeout:10];(nwr["amenity"="veterinary"]{b};nwr["shop"~"^(pet|pet_grooming)$"]{b};nwr["leisure"="dog_park"]{b};nwr["leisure"="park"]["name"]{b};'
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
                _note("nominatim", "nominatim.openstreetmap.org", getattr(getattr(err, "response", None), "status_code", None), 0, f"{type(err).__name__}: {err}"[:200], q)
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


async def _save(s, w, n, e, places, at, source="overpass", empty_at=None):
    by = {}
    for p in places:
        by.setdefault((math.floor(p["lat"] / CELL), math.floor(p["lon"] / CELL)), {})[p["id"]] = p
    for i in range(math.floor(s / CELL + 1e-6), math.floor(n / CELL - 1e-6) + 1):
        for k in range(math.floor(w / CELL + 1e-6), math.floor(e / CELL - 1e-6) + 1):
            await db.place_cells.update_one({"key": f"v3:{i}:{k}"}, {"$set": {"key": f"v3:{i}:{k}", "places": list(by.get((i, k), {}).values()), "at": (at if by.get((i, k)) or not empty_at else empty_at).isoformat(), "source": source}}, upsert=True)


async def _fetch(cells):
    s, n = min(c[0] for c in cells) * CELL, (max(c[0] for c in cells) + 1) * CELL
    w, e = min(c[1] for c in cells) * CELL, (max(c[1] for c in cells) + 1) * CELL
    now = datetime.now(timezone.utc)
    try:
        found, cut = await _geo_box(s, w, n, e)
        # a full (cut-off) answer can leave far cells wrongly empty: those are kept only 2h, the rest the full 7 days
        return await _save(s, w, n, e, found, now, "geoapify", now - TTL + timedelta(hours=2) if cut else None)
    except Exception as err:
        logger.info("geoapify skipped, trying overpass: %s", err)
    try:
        return await _save(s, w, n, e, await _overpass(s, w, n, e), datetime.now(timezone.utc))
    except Exception:
        pass
    # Nominatim's thinner results are kept 2h, so the better sources get another go soon
    await _save(s, w, n, e, await _nominatim(s, w, n, e), datetime.now(timezone.utc) - TTL + timedelta(hours=2), "nominatim")


def area_box(lat, lon, km=5.0):
    dy, dx = km / 111.0, km / (111.0 * max(0.2, math.cos(math.radians(lat))))
    return lat - dy, lon - dx, lat + dy, lon + dx


async def load(s, w, n, e, wait=2.5):
    """Places in the box from the 7-day cell cache. Missing cells are fetched in the background; old cells are served and refreshed."""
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
            # 20s for Geoapify -> Overpass -> Nominatim together; past that the rest is cancelled and the cache (or "napping") answers
            task = _busy[tag] = asyncio.create_task(asyncio.wait_for(_fetch(need), BUDGET))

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
                    pending, failed = not task.done(), task.done()
                except Exception:
                    failed = True
    seen, out = set(), []
    for h in hits.values():
        for p in h["places"]:
            if p["id"] not in seen and s <= p["lat"] <= n and w <= p["lon"] <= e:
                seen.add(p["id"])
                out.append({**p, "src": h.get("source")})
    return out, pending, failed


def _away(km):
    return "under 1 km away" if km < 1 else f"~{round(km)} km away"


PGRID = 0.02


async def _parks_fetch(key, lat, lon):
    q = f'[out:json][timeout:10];(nwr["leisure"="park"]["name"](around:3000,{lat:.4f},{lon:.4f});nwr["leisure"="dog_park"](around:3000,{lat:.4f},{lon:.4f}););out center 15;'
    source, rows = "overpass", None
    try:
        rows = [p for p in map(_place, (await _post(q)).get("elements", [])) if p]
    except Exception:
        dy, dx = 3 / 111.0, 3 / (111.0 * max(0.2, math.cos(math.radians(lat))))
        source, rows = "nominatim", [p for p in await _nominatim(lat - dy, lon - dx, lat + dy, lon + dx) if p["kind"] == "park"]
    await db.place_cells.update_one({"key": key}, {"$set": {"key": key, "places": rows, "at": datetime.now(timezone.utc).isoformat(), "source": source}}, upsert=True)


async def parks_near(lat, lon, wait=2.5, fetch=True):
    """Parks within ~3 km from a 7-day grid cache (~2 km squares). A failed refresh serves the old result."""
    key = f"pk1:{round(lat / PGRID)}:{round(lon / PGRID)}"
    hit = await db.place_cells.find_one({"key": key}, {"_id": 0})
    if hit and datetime.fromisoformat(hit["at"]) > datetime.now(timezone.utc) - TTL:
        return hit["places"], hit.get("source"), False, False
    if not fetch:
        return (hit["places"], hit.get("source"), False, False) if hit else ([], None, False, True)
    task = _busy.get(key)
    if not task and time.time() - _failed.get(key, 0) > 20:
        task = _busy[key] = asyncio.create_task(_parks_fetch(key, round(lat / PGRID) * PGRID, round(lon / PGRID) * PGRID))

        def done(t, key=key):
            _busy.pop(key, None)
            if not t.cancelled() and t.exception():
                _failed[key] = time.time()
                logger.warning("parks failed for %s: %s", key, t.exception())
        task.add_done_callback(done)
    pending = failed = False
    if not task:
        failed = True
    else:
        try:
            await asyncio.wait_for(asyncio.shield(task), wait)
            hit = await db.place_cells.find_one({"key": key}, {"_id": 0})
        except asyncio.TimeoutError:
            pending = True
        except Exception:
            failed = True
    if hit:
        return hit["places"], hit.get("source"), False, False
    return [], None, pending, failed


@router.get("/nearby")
async def nearby(lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180)):
    # one cached area fetch (Geoapify first) feeds the lists and the map; the small Overpass parks query only when that has no parks
    out, pending, failed = await load(*area_box(lat, lon))
    # distances are always measured from where the person actually is: parks within 3 km, cafés within 5 km
    named = [p for p in out if p["kind"] == "park" and p["name"] not in ("Park", "Dog park") and _dist(lat, lon, p["lat"], p["lon"]) <= 3]
    source, p_pending, p_failed = (named[0].get("src") or "overpass") if named else None, False, False
    if not named and failed:
        quick, source, p_pending, p_failed = await parks_near(lat, lon, fetch=False)
        seen = set()
        out = [p for p in quick + out if not (p["id"] in seen or seen.add(p["id"]))]
    for p in out:
        p["km"] = _dist(lat, lon, p["lat"], p["lon"])
    out = sorted([p for p in out if p["km"] <= (3 if p["kind"] == "park" else 5)], key=lambda p: p["km"])
    row = lambda p: {"id": p["id"], "name": p["name"], "lat": p["lat"], "lon": p["lon"], "dog_park": p["dog_park"], "away": _away(p["km"])}  # noqa: E731
    parks = [p for p in out if p["kind"] == "park" and p["name"] not in ("Park", "Dog park")]
    parks = ([p for p in parks if p["dog_park"]][:1] + [p for p in parks if not p["dog_park"]])[:3]
    if not parks:
        # last resort: the older park cache (fresh or stale), no network
        parks = [{"id": f"c{i}", "name": p["name"], "lat": p["lat"], "lon": p["lon"], "dog_park": bool(p.get("dog_park")), "km": _dist(lat, lon, p["lat"], p["lon"])} for i, p in enumerate(await cached_places(lat, lon, 3)) if _dist(lat, lon, p["lat"], p["lon"]) <= 3]
        source = "park_cache" if parks else source
    cafes = [p for p in out if p["kind"] == "cafe" and not p.get("likely")][:3]
    return {"parks": [row(p) for p in sorted(parks, key=lambda p: p["km"])], "cafes": [row(p) for p in cafes], "source": source,
            "pending": not parks and (p_pending or pending), "failed": not parks and not (p_pending or pending) and (p_failed or failed)}


@router.get("/places/health")
async def places_health():
    # the last outbound place lookups (source, mirror, status, time, error); no keys or user data
    return {"geoapify_key": bool(os.environ.get("GEOAPIFY_API_KEY")), "attempts": list(ATTEMPTS)}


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
    return {"places": [{k: v for k, v in p.items() if k != "src"} for p in rest[:220] + maybe[:70] + parks[:90]], "pending": pending, "failed": failed}
