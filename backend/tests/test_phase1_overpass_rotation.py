# In-process unit tests for parks.py: Overpass endpoint rotation, ParksDown -> failed/pending flags, cache TTLs (no network)
import asyncio
import os
import sys
from datetime import datetime, timedelta, timezone

import pytest
from dotenv import dotenv_values

E = dotenv_values("/app/backend/.env")
os.environ.setdefault("MONGO_URL", E["MONGO_URL"])
os.environ.setdefault("DB_NAME", E["DB_NAME"])
for k, v in E.items():
    os.environ.setdefault(k, v or "")
LOOP = asyncio.new_event_loop()
asyncio.set_event_loop(LOOP)
sys.path.insert(0, "/app/backend")
import httpx  # noqa: E402
import parks  # noqa: E402
from core import db  # noqa: E402

run = LOOP.run_until_complete
# private test cells far from the conftest ocean cell
CELL = (-47.37, -123.41)
CELL2 = (-47.71, -123.83)
KEYS = [f"{CELL[0]:.2f},{CELL[1]:.2f}", f"places:{CELL[0]:.2f},{CELL[1]:.2f}", f"places:{CELL2[0]:.2f},{CELL2[1]:.2f}"]


@pytest.fixture(autouse=True)
def _clean():
    run(db.park_cache.delete_many({"key": {"$in": KEYS}}))
    parks._best["i"] = 0
    yield
    run(db.park_cache.delete_many({"key": {"$in": KEYS}}))


class _Resp:
    def __init__(self, ok, body=None):
        self.ok, self.body = ok, body

    def raise_for_status(self):
        if not self.ok:
            raise httpx.HTTPStatusError("bad", request=None, response=None)

    def json(self):
        if self.body is None:
            raise ValueError("Expecting value: line 1 column 1 (char 0)")
        return self.body


def _patch_post(monkeypatch, behaviour, calls):
    async def fake_post(self, url, data=None, timeout=None):
        calls.append((url, timeout.read))
        return behaviour(url)
    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)


def test_ttl_constants():
    assert parks.TTL == timedelta(days=7)
    assert parks.FAIL_TTL == timedelta(minutes=10)
    assert parks.OVERPASS[:3] == ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
                                  "https://overpass.private.coffee/api/interpreter"]


def test_rotation_skips_failing_and_remembers(monkeypatch):
    calls = []
    _patch_post(monkeypatch, lambda u: _Resp(True, {"elements": []}) if "kumi" in u else _Resp(True, None), calls)
    assert run(parks.overpass_post("q")) == {"elements": []}
    assert [c[0] for c in calls] == parks.OVERPASS[:2]
    assert all(c[1] == 6 for c in calls)
    assert parks._best["i"] == 1
    calls.clear()
    run(parks.overpass_post("q"))
    assert calls[0][0] == parks.OVERPASS[1]  # starts at last working mirror


def test_all_fail_raises_parksdown(monkeypatch):
    calls = []
    _patch_post(monkeypatch, lambda u: _Resp(False), calls)
    with pytest.raises(parks.ParksDown):
        run(parks.overpass_post("q"))
    assert [c[1] for c in calls] == [6, 6, 6, 6, 20, 20]


def test_places_failed_flag(monkeypatch):
    async def down(*a, **k):
        raise parks.ParksDown("x")
    monkeypatch.setattr(parks, "nearby_places", down)
    monkeypatch.setattr(parks, "nearby_parks", down)
    assert run(parks.places(lat=1, lon=1)) == {"places": [], "failed": True}
    assert run(parks.parks(lat=1, lon=1)) == {"parks": [], "failed": True}


def test_places_pending_flag(monkeypatch):
    async def slow(*a, **k):
        await asyncio.sleep(1)
        return []
    monkeypatch.setattr(parks, "nearby_places", slow)
    monkeypatch.setattr(parks, "nearby_parks", slow)
    monkeypatch.setattr(parks, "PENDING_S", 0.1)
    assert run(parks.places(lat=1, lon=1)) == {"places": [], "pending": True}
    assert run(parks.parks(lat=1, lon=1)) == {"parks": [], "pending": True}
    run(asyncio.sleep(1.1))


def test_cafe_fail_cached_short(monkeypatch):
    async def fake(lat, lon, radius, cafes=False):
        if cafes:
            raise parks.ParksDown("cafes down")
        return [{"name": "TEST_P", "dog_park": False, "kind": "park", "lat": lat, "lon": lon, "km": 0.1}]
    monkeypatch.setattr(parks, "_overpass", fake)
    out = run(parks.nearby_places(*CELL))
    assert out and out[0]["name"] == "TEST_P"
    doc = run(db.park_cache.find_one({"key": KEYS[1]}))
    expires = datetime.fromisoformat(doc["at"]) + parks.TTL - datetime.now(timezone.utc)
    assert timedelta(minutes=9) < expires <= timedelta(minutes=10)


def test_full_success_cached_7_days(monkeypatch):
    async def fake(lat, lon, radius, cafes=False):
        k = "cafe" if cafes else "park"
        return [{"name": f"TEST_{k}{i}", "dog_park": False, "kind": k, "lat": lat, "lon": lon, "km": 0.1 * i} for i in range(3)]
    monkeypatch.setattr(parks, "_overpass", fake)
    run(parks.nearby_places(*CELL2))
    doc = run(db.park_cache.find_one({"key": KEYS[2]}))
    age = datetime.now(timezone.utc) - datetime.fromisoformat(doc["at"])
    assert age < timedelta(minutes=1)
    assert parks._fresh(doc)


def test_stale_cache_served_when_down(monkeypatch):
    old = (datetime.now(timezone.utc) - timedelta(days=8)).isoformat()
    run(db.park_cache.update_one({"key": KEYS[0]}, {"$set": {"key": KEYS[0], "parks": [{"name": "TEST_old"}], "at": old}}, upsert=True))

    async def down(*a, **k):
        raise parks.ParksDown("x")
    monkeypatch.setattr(parks, "_overpass", down)
    assert run(parks.nearby_parks(*CELL)) == [{"name": "TEST_old"}]
