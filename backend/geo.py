import asyncio
import hashlib
import re
import math
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from core import db, logger
from parks import OVERPASS, UA

router = APIRouter(prefix="/api")
CITY_KM = 30.0


def r2(x: float) -> float:
    return round(float(x), 2)


def km_between(a, b, c, d):
    p = math.pi / 180
    h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def bucket(km: float) -> str:
    if km < 1:
        return "under 1 km"
    if km < 3.5:
        return "~2 km"
    if km < 7.5:
        return "~5 km"
    if km < 17:
        return "~10 km"
    return "in your city"


def _h(*parts) -> int:
    return int(hashlib.sha1("|".join(map(str, parts)).encode()).hexdigest()[:12], 16)


def offset(lat, lon, km, bearing):
    dlat = km / 111.0 * math.cos(bearing)
    dlon = km / (111.0 * max(0.2, math.cos(math.radians(lat)))) * math.sin(bearing)
    return lat + dlat, lon + dlon


def seed_pos(pid: str, lat: float, lon: float):
    h = _h(pid, f"{lat:.1f}", f"{lon:.1f}")
    km = 0.35 + ((h % 1000) / 1000) ** 1.7 * 26
    return offset(lat, lon, km, (h >> 10) % 6283 / 1000)


def pet_pos(p: dict, lat: float, lon: float):
    if p.get("loc"):
        return p["loc"]["lat"], p["loc"]["lon"]
    if p.get("is_seed") and not p.get("country_pet"):
        return seed_pos(p["id"], lat, lon)
    return None


def fuzz(pid: str, lat: float, lon: float):
    h = _h("fuzz", pid)
    return offset(lat, lon, 0.1 + (h % 250) / 1000, (h >> 8) % 6283 / 1000)


async def _cache(key):
    hit = await db.geo_cache.find_one({"key": key}, {"_id": 0})
    if hit and datetime.fromisoformat(hit["at"]) > datetime.now(timezone.utc) - timedelta(days=7):
        return hit["val"]
    return None


async def _store(key, val):
    await db.geo_cache.update_one({"key": key}, {"$set": {"key": key, "val": val, "at": datetime.now(timezone.utc).isoformat()}}, upsert=True)


AREA_KEYS = ("neighbourhood", "suburb", "city_district", "city", "town", "village", "state")


def pick_area(a: dict):
    return next((a[k] for k in AREA_KEYS if a.get(k)), None)


ADMIN = re.compile(r"\b(corporation|community board|municipal|council|ward|mandal|taluk|tehsil|district|county|arrondissement)\b", re.I)


def clean_area(*names):
    for n in names:
        n = (n or "").strip()
        if n and n.lower() not in ("your area", "unknown", "near you") and not re.fullmatch(r"[-\d.,\s°]+", n) and not ADMIN.search(n):
            return n[:80]
    return "near you"


async def reverse(lat, lon):
    key = f"rev:{lat:.2f},{lon:.2f}"
    hit = await _cache(key)
    if hit:
        return hit
    q = (f'[out:json][timeout:15];is_in({lat},{lon})->.a;'
         f'(area.a["boundary"="administrative"]["admin_level"~"^(2|4|5|6|7|8)$"];);out tags;')
    val = {"area": None, "city": None, "country": None}
    async with httpx.AsyncClient(timeout=httpx.Timeout(20, connect=5), headers={"User-Agent": UA}) as c:
        try:
            r = await c.get("https://nominatim.openstreetmap.org/reverse", params={"lat": lat, "lon": lon, "format": "json", "zoom": 14})
            r.raise_for_status()
            a = r.json().get("address", {})
            val = {"area": pick_area(a), "city": a.get("city") or a.get("town") or a.get("village"), "country": (a.get("country_code") or "").upper() or None, "src": "nominatim"}
        except Exception as e:
            logger.info("nominatim reverse unavailable: %s", e)
        for url in ([] if val["area"] else OVERPASS[1:] * 2):
            try:
                r = await c.post(url, data={"data": q})
                r.raise_for_status()
                els = r.json().get("elements", [])
                lv = {}
                for e in els:
                    t = e.get("tags", {})
                    lv.setdefault(t.get("admin_level"), t)
                for k in ("8", "7", "6", "5", "4"):
                    if k in lv:
                        val["area"] = val["area"] or (lv[k].get("name:en") or lv[k].get("name"))
                        break
                for k in ("6", "5", "4"):
                    if k in lv:
                        val["city"] = val["city"] or (lv[k].get("name:en") or lv[k].get("name"))
                        break
                if "2" in lv:
                    val["country"] = lv["2"].get("ISO3166-1") or lv["2"].get("ISO3166-1:alpha2")
                break
            except Exception as e:
                logger.warning("reverse geocode failed on %s: %s", url, e)
    if val["area"] or val["country"]:
        await _store(key, val)
    return val


async def forward(q: str):
    key = f"fwd:{q.lower().strip()}"
    hit = await _cache(key)
    if hit:
        return hit
    async with httpx.AsyncClient(timeout=12, headers={"User-Agent": UA}) as c:
        try:
            r = await c.get("https://nominatim.openstreetmap.org/search", params={"q": q, "format": "json", "limit": 1, "addressdetails": 1})
            r.raise_for_status()
            j = r.json()
            if j:
                a = j[0].get("address", {})
                val = {"lat": float(j[0]["lat"]), "lon": float(j[0]["lon"]), "country": (a.get("country_code") or "").upper() or None,
                       "area": pick_area(a), "city": a.get("city") or a.get("town")}
                await _store(key, val)
                return val
        except Exception as e:
            logger.info("nominatim unavailable: %s", e)
        try:
            r = await c.get("https://geocoding-api.open-meteo.com/v1/search", params={"name": q, "count": 1})
            r.raise_for_status()
            res = (r.json().get("results") or [])
            if res:
                val = {"lat": res[0]["latitude"], "lon": res[0]["longitude"], "area": res[0]["name"], "country": res[0].get("country_code")}
                await _store(key, val)
                return val
        except Exception as e:
            logger.warning("open-meteo geocode failed: %s", e)
    return None


async def by_ip(ip: Optional[str]):
    if not ip:
        return None
    async with httpx.AsyncClient(timeout=8, headers={"User-Agent": UA}) as c:
        try:
            j = (await c.get(f"https://ipapi.co/{ip}/json/")).json()
            if j.get("latitude"):
                return {"lat": j["latitude"], "lon": j["longitude"], "area": j.get("city"), "country": j.get("country_code")}
        except Exception as e:
            logger.info("ipapi failed: %s", e)
        try:
            j = (await c.get(f"http://ip-api.com/json/{ip}")).json()
            if j.get("status") == "success":
                return {"lat": j["lat"], "lon": j["lon"], "area": j.get("city"), "country": j.get("countryCode")}
        except Exception as e:
            logger.warning("ip-api failed: %s", e)
    return None


class LocateIn(BaseModel):
    lat: Optional[float] = Field(None, ge=-90, le=90)
    lon: Optional[float] = Field(None, ge=-180, le=180)
    query: Optional[str] = Field(None, max_length=80)
    area_hint: Optional[str] = Field(None, max_length=80)
    country_hint: Optional[str] = Field(None, max_length=3)


@router.post("/locate")
async def locate(body: LocateIn, request: Request):
    if body.lat is not None and body.lon is not None:
        lat, lon, src = r2(body.lat), r2(body.lon), "gps"
        try:
            info = await asyncio.wait_for(reverse(lat, lon), 12)
        except asyncio.TimeoutError:
            info = {}
        info = {"area": clean_area(info.get("area") if info.get("src") == "nominatim" else None, body.area_hint, info.get("area"), info.get("city")),
                "country": info.get("country") or body.country_hint}
    elif body.query and body.query.strip():
        f = await forward(body.query.strip())
        if not f:
            raise HTTPException(404, "couldn't find that place. try a city name or pincode.")
        lat, lon, src = r2(f["lat"]), r2(f["lon"]), "typed"
        info = {"area": clean_area(f.get("area"), f.get("city"), body.query.strip() if not body.query.strip().isdigit() else None), "country": f.get("country")}
    else:
        ip = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip() or (request.client.host if request.client else None)
        f = await by_ip(ip)
        if not f:
            raise HTTPException(404, "couldn't guess your area")
        lat, lon, src = r2(f["lat"]), r2(f["lon"]), "ip"
        info = {"area": clean_area(f.get("area")), "country": f.get("country")}
    return {"lat": lat, "lon": lon, "area": info.get("area") or "near you", "country": (info.get("country") or "").upper() or None, "source": src}
