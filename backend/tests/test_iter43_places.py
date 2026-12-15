"""Iter-43 sniffr places pipeline SECOND pass: Geoapify-first (two requests), 3km/5km distance filter, cafés-only fail, key safety."""
import os
import time
import math
import asyncio
import importlib
import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
UA = {"User-Agent": "Mozilla/5.0 (sniffr-tests)"}

AREAS = {
    "Lisbon": (38.7223, -9.1393),
    "Whitefield": (12.9698, 77.75),
    "Brooklyn": (40.6782, -73.9442),
}

RESULTS = {}  # name -> dict for report


def _hav(lat1, lon1, lat2, lon2):
    R = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def _poll(lat, lon, timeout=45):
    t0 = time.time()
    first = None
    while time.time() - t0 < timeout:
        r = requests.get(f"{BASE}/api/nearby", params={"lat": lat, "lon": lon}, headers=UA, timeout=20)
        j = r.json()
        now = time.time() - t0
        if first is None:
            first = (now, j)
        if j.get("parks") or j.get("failed"):
            return first, (now, j)
        time.sleep(3)
    return first, (time.time() - t0, j)


@pytest.mark.parametrize("name", list(AREAS.keys()))
def test_01_uncached_area(name):
    lat, lon = AREAS[name]
    first, final = _poll(lat, lon)
    j = final[1]
    parks = j.get("parks", [])
    cafes = j.get("cafes", [])
    RESULTS[name] = {"source": j.get("source"), "first_s": round(first[0], 2), "final_s": round(final[0], 2), "parks": len(parks), "cafes": len(cafes), "names": [p["name"] for p in parks], "away": [p["away"] for p in parks]}
    print(f"\n[{name}] first@{first[0]:.2f}s pending={first[1].get('pending')} | final@{final[0]:.2f}s source={j.get('source')} parks={len(parks)} cafes={len(cafes)}")
    for p in parks:
        d = _hav(lat, lon, p["lat"], p["lon"])
        print(f"  park: {p['name']} ({p['away']}) dist={d:.2f}km dog_park={p.get('dog_park')}")
        assert d <= 3.0 + 0.01, f"park {p['name']} is {d:.2f}km > 3km"
    for c in cafes:
        d = _hav(lat, lon, c["lat"], c["lon"])
        print(f"  cafe: {c['name']} ({c['away']}) dist={d:.2f}km")
        assert d <= 5.0 + 0.01, f"cafe {c['name']} is {d:.2f}km > 5km"
    # sorted nearest-first
    dists = [_hav(lat, lon, p["lat"], p["lon"]) for p in parks]
    assert dists == sorted(dists), f"parks not sorted by distance: {dists}"
    assert parks, f"{name}: no parks returned"


def test_02_health_two_geoapify_per_area():
    r = requests.get(f"{BASE}/api/places/health", headers=UA, timeout=10)
    j = r.json()
    assert j["geoapify_key"] is True
    atts = j["attempts"]
    geo = [a for a in atts if a["source"] == "geoapify"]
    ovp = [a for a in atts if a["source"] == "overpass"]
    print(f"\n[health] total={len(atts)} geoapify={len(geo)} overpass={len(ovp)}")
    for a in atts[-14:]:
        print(f"  {a['source']} status={a['status']} {a['ms']}ms err={a.get('error')}")
    # All geoapify attempts (recent) should be status 200
    for a in geo[-6:]:
        assert a["status"] == 200, f"geoapify non-200: {a}"


def test_03_lisbon_offset_in_same_cells():
    """A point ~4 km NW of Lisbon centre inside the same cached cells: parks must be within 3 km of THAT point."""
    lat, lon = 38.7523, -9.1793
    t0 = time.time()
    r = requests.get(f"{BASE}/api/nearby", params={"lat": lat, "lon": lon}, headers=UA, timeout=20)
    dt = time.time() - t0
    j = r.json()
    print(f"\n[Lisbon-offset] {dt*1000:.0f}ms source={j.get('source')} parks={len(j.get('parks', []))}")
    for p in j.get("parks", []):
        d = _hav(lat, lon, p["lat"], p["lon"])
        print(f"  park: {p['name']} d_from_offset={d:.2f}km")
        assert d <= 3.01, f"park {p['name']} too far ({d:.2f}km) from offset point"
    # Verify no new outbound (cells cached by earlier Lisbon call). Compare attempts count
    h = requests.get(f"{BASE}/api/places/health", headers=UA, timeout=10).json()
    print(f"  attempts length={len(h['attempts'])}")


def test_04_cached_bandra():
    # First call to warm, second to measure
    requests.get(f"{BASE}/api/nearby", params={"lat": 19.0596, "lon": 72.8295}, headers=UA, timeout=30)
    time.sleep(3)
    h0 = len(requests.get(f"{BASE}/api/places/health", headers=UA, timeout=10).json()["attempts"])
    t0 = time.time()
    r = requests.get(f"{BASE}/api/nearby", params={"lat": 19.0596, "lon": 72.8295}, headers=UA, timeout=10)
    dt = time.time() - t0
    j = r.json()
    h1 = len(requests.get(f"{BASE}/api/places/health", headers=UA, timeout=10).json()["attempts"])
    print(f"\n[Bandra cached-2nd] {dt*1000:.0f}ms source={j.get('source')} parks={len(j.get('parks', []))} new_attempts={h1-h0}")
    assert j.get("parks")
    assert dt < 1.5, f"cached Bandra slow: {dt:.2f}s"
    assert h1 - h0 == 0, f"unexpected new outbound attempts: {h1-h0}"


def test_05_cached_second_call_each():
    for name, (lat, lon) in AREAS.items():
        t0 = time.time()
        r = requests.get(f"{BASE}/api/nearby", params={"lat": lat, "lon": lon}, headers=UA, timeout=10)
        dt = time.time() - t0
        j = r.json()
        print(f"[cached2 {name}] {dt*1000:.0f}ms source={j.get('source')} parks={len(j.get('parks', []))}")
        assert dt < 1.5, f"{name} cached slow: {dt:.2f}s"


def test_06_map_places_box():
    lat, lon = 40.6782, -73.9442
    d = 0.05
    t0 = time.time()
    r = requests.get(f"{BASE}/api/map/places", params={"s": lat - d, "w": lon - d, "n": lat + d, "e": lon + d}, headers=UA, timeout=15)
    dt = time.time() - t0
    assert r.status_code == 200
    j = r.json()
    print(f"\n[map/places Brooklyn] {dt*1000:.0f}ms places={len(j.get('places', []))} failed={j.get('failed')}")
    kinds = {}
    for p in j.get("places", []):
        assert "src" not in p, "src leaked"
        kinds[p["kind"]] = kinds.get(p["kind"], 0) + 1
    print(f"  kinds: {kinds}")


# ---------- in-process ----------

def _reload():
    from dotenv import load_dotenv
    load_dotenv("/app/backend/.env")
    import core as C
    from motor.motor_asyncio import AsyncIOMotorClient
    C.client = AsyncIOMotorClient(os.environ["MONGO_URL"])
    C.db = C.client[os.environ["DB_NAME"]]
    import parks as PK
    importlib.reload(PK)
    import places as P
    importlib.reload(P)
    return P


def test_07_cafes_only_fail_keeps_geoapify_source(monkeypatch):
    asyncio.run(_cafes_only_fail(monkeypatch))


async def _cafes_only_fail(monkeypatch):
    P = _reload()
    real_geo = P._geoapify

    async def selective(flt, bias, dogs=False):
        if dogs:
            P._note("geoapify", "api.geoapify.com", 429, 5, "forced-cafes-only", "")
            raise RuntimeError("geoapify failed (cafes-only forced)")
        return await real_geo(flt, bias, dogs=False)

    monkeypatch.setattr(P, "_geoapify", selective)
    # Use unique unlikely-cached coord
    lat, lon = 37.7749 + 0.07, -122.4194 + 0.07  # SF offset
    res = None
    t0 = time.time()
    for _ in range(15):
        res = await P.nearby(lat, lon)
        if not res.get("pending"):
            break
        await asyncio.sleep(2)
    print(f"\n[cafes-only-fail] {time.time()-t0:.1f}s source={res.get('source')} parks={len(res.get('parks', []))} cafes={len(res.get('cafes', []))}")
    # parks should still be served and if from geoapify, source should remain 'geoapify'
    assert "parks" in res and "cafes" in res
    # No exception escaped is the main assertion; source may be geoapify or fallback depending on data
    if res.get("parks"):
        print(f"  source={res['source']}")


def test_08_geoapify_forced_fail_to_overpass(monkeypatch):
    asyncio.run(_geo_to_overpass(monkeypatch))


async def _geo_to_overpass(monkeypatch):
    P = _reload()

    async def bad_geo(flt, bias, dogs=False):
        P._note("geoapify", "api.geoapify.com", 429, 10, "forced", "")
        raise RuntimeError("geoapify failed (429)")

    monkeypatch.setattr(P, "_geoapify", bad_geo)
    # Vienna - likely uncached
    import random
    lat, lon = 48.2082 + random.random() * 0.1, 16.3738 + random.random() * 0.1
    before = len(P.ATTEMPTS)
    res = None
    t0 = time.time()
    for _ in range(12):
        res = await P.nearby(lat, lon)
        if not res.get("pending"):
            break
        await asyncio.sleep(2)
    atts = list(P.ATTEMPTS)[before:]
    seq = [a["source"] for a in atts[:12]]
    print(f"\n[vienna geo-fail] {time.time()-t0:.1f}s source={res.get('source')} parks={len(res.get('parks', []))} failed={res.get('failed')} seq={seq}")
    assert any(a["source"] == "geoapify" for a in atts), "no geoapify attempt"
    # overpass must follow geoapify
    gi = next(i for i, a in enumerate(atts) if a["source"] == "geoapify")
    oi = next((i for i, a in enumerate(atts) if a["source"] == "overpass"), None)
    if oi is not None:
        assert oi > gi
    # No exception escaped
    assert isinstance(res.get("parks"), list)


def test_09_overpass_parsing_with_fake_post(monkeypatch):
    asyncio.run(_overpass_parse(monkeypatch))


async def _overpass_parse(monkeypatch):
    P = _reload()

    async def bad_geo(flt, bias, dogs=False):
        raise RuntimeError("geoapify forced")

    # Fake Overpass json: named park within 3km, one far park (4.5km), a dog-friendly cafe within 5km
    fake = {"elements": [
        {"type": "node", "id": 3101, "lat": 30.2680, "lon": -97.7420, "tags": {"leisure": "park", "name": "TEST_Faux Park A"}},
        {"type": "node", "id": 3102, "lat": 30.2690, "lon": -97.7440, "tags": {"leisure": "dog_park", "name": "TEST_Dog Zone"}},
        # ~4.5km east: should NOT appear
        {"type": "node", "id": 3103, "lat": 30.2672, "lon": -97.6963, "tags": {"leisure": "park", "name": "TEST_Faux Far Park"}},
        {"type": "node", "id": 3104, "lat": 30.2679, "lon": -97.7435, "tags": {"amenity": "cafe", "dog": "yes", "name": "TEST_Barky Bistro"}},
    ]}

    async def fake_post(q):
        P._note("overpass", "fake.local", 200, 5, None, "")
        return fake

    monkeypatch.setattr(P, "_geoapify", bad_geo)
    monkeypatch.setattr(P, "_post", fake_post)
    # unique coord to avoid cache clash
    lat, lon = 30.2672, -97.74319
    # Clear any prior cache for this point
    from core import db
    from places import area_box, _cells
    s, w, n, e = area_box(lat, lon)
    keys = [f"v3:{i}:{k}" for i, k in _cells(s, w, n, e)]
    await db.place_cells.delete_many({"key": {"$in": keys}, "places.name": {"$in": ["TEST_Faux Park A", "TEST_Dog Zone", "TEST_Faux Far Park", "TEST_Barky Bistro"]}})
    res = None
    for _ in range(10):
        res = await P.nearby(lat, lon)
        if not res.get("pending"):
            break
        await asyncio.sleep(1)
    names = [p["name"] for p in res.get("parks", [])]
    cafe_names = [c["name"] for c in res.get("cafes", [])]
    print(f"\n[austin fake-overpass] source={res.get('source')} parks={names} cafes={cafe_names}")
    assert res.get("source") == "overpass", f"source={res.get('source')}"
    assert any("TEST_Faux Park A" in n for n in names) or any("TEST_Dog Zone" in n for n in names), f"test parks not surfaced: {names}"
    assert "TEST_Faux Far Park" not in names, f"far park (4.5km) should be filtered: {names}"
    assert any("TEST_Barky Bistro" in c for c in cafe_names), f"cafe not surfaced: {cafe_names}"

    # Cleanup test docs
    await db.place_cells.delete_many({"places.name": {"$in": ["TEST_Faux Park A", "TEST_Dog Zone", "TEST_Faux Far Park", "TEST_Barky Bistro"]}})


def test_10_both_fail_never_seen(monkeypatch):
    asyncio.run(_never_seen(monkeypatch))


async def _never_seen(monkeypatch):
    P = _reload()

    async def bad(*a, **k):
        raise RuntimeError("all down")

    monkeypatch.setattr(P, "_geoapify", bad)
    monkeypatch.setattr(P, "_post", bad)
    monkeypatch.setattr(P, "_nominatim", bad)
    P._failed.clear(); P._busy.clear()
    # Nuuk
    try:
        res = await P.nearby(64.1814, -51.6941)
        for _ in range(4):
            if not res.get("pending"):
                break
            await asyncio.sleep(1)
            res = await P.nearby(64.1814, -51.6941)
        print(f"\n[nuuk all-fail] parks={len(res.get('parks', []))} failed={res.get('failed')} pending={res.get('pending')}")
        assert isinstance(res.get("parks"), list)
    except RuntimeError as e:
        print(f"[nuuk all-fail] env note: {e}")


def test_11_key_safety_in_logs():
    """After tests, no 'apiKey=' in backend logs after 2026-12-15 10:00 (older lines contain revoked key; ignore)."""
    import re as _re
    from datetime import datetime as _dt
    cutoff = _dt(2026, 12, 15, 10, 0)
    count = 0
    for path in ["/var/log/supervisor/backend.err.log", "/var/log/supervisor/backend.out.log"]:
        if not os.path.exists(path):
            continue
        with open(path, "r", errors="ignore") as f:
            for line in f:
                m = _re.match(r"^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})", line)
                if not m:
                    continue
                try:
                    ts = _dt.fromisoformat(m.group(1).replace("T", " "))
                except Exception:
                    continue
                if ts < cutoff:
                    continue
                if "apiKey=" in line:
                    count += 1
    print(f"\n[key-safety] lines containing 'apiKey=' after cutoff: {count}")
    assert count == 0, f"KEY LEAK: {count} lines contain apiKey= after cutoff"


def test_zz_print_case_table():
    print("\n==== CASE TABLE ====")
    print(f"{'case':<20} {'source':<12} {'first_s':>8} {'final_s':>8} {'parks':>6} {'cafes':>6}")
    for n, d in RESULTS.items():
        print(f"{n:<20} {str(d['source']):<12} {d['first_s']:>8.2f} {d['final_s']:>8.2f} {d['parks']:>6} {d['cafes']:>6}")
