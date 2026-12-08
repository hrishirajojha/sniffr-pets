# Phase 1 fixes: locate fallback order, buckets, area names, pets without loc, park search pending + retry
import asyncio
import os
import sys
import uuid

import pytest
import requests

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402

load_dotenv("/app/backend/.env")
import geo  # noqa: E402
import parks  # noqa: E402

BASE = (os.environ.get("REACT_APP_BACKEND_URL") or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split()[0]).rstrip("/")
API = f"{BASE}/api"
PLACEHOLDERS = {"your area", "unknown", ""}


def dev():
    return "TESTdev" + uuid.uuid4().hex[:16]


class TestLocateFallbackOrder:
    def test_gps_first(self):
        r = requests.post(f"{API}/locate", json={"lat": 12.9716, "lon": 77.5946}, timeout=40).json()
        assert r["source"] == "gps" and r["lat"] == 12.97 and r["lon"] == 77.59 and r["country"] == "IN"
        assert r["area"].lower() not in PLACEHOLDERS

    def test_typed_when_no_coords(self):
        r = requests.post(f"{API}/locate", json={"query": "Milan"}, timeout=40).json()
        assert r["source"] == "typed" and r["country"] == "IT"

    def test_coords_win_over_query(self):
        r = requests.post(f"{API}/locate", json={"lat": 45.46, "lon": 9.19, "query": "Bengaluru"}, timeout=40).json()
        assert r["source"] == "gps" and r["country"] == "IT"

    def test_ip_when_nothing(self):
        resp = requests.post(f"{API}/locate", json={}, timeout=40)
        if resp.status_code == 404:
            pytest.skip("ip lookup providers unreachable (external outage)")
        r = resp.json()
        assert r["source"] == "ip" and r["area"].lower() not in PLACEHOLDERS

    def test_unknown_place_404(self):
        assert requests.post(f"{API}/locate", json={"query": "zzqqxxnotaplace"}, timeout=40).status_code == 404


class TestAreaNames:
    def test_priority(self):
        assert geo.pick_area({"neighbourhood": "N", "suburb": "S", "city": "C"}) == "N"
        assert geo.pick_area({"suburb": "S", "city_district": "D", "city": "C"}) == "S"
        assert geo.pick_area({"city_district": "D", "city": "C"}) == "D"
        assert geo.pick_area({"state": "X"}) == "X"

    def test_never_placeholder(self):
        assert geo.clean_area("your area", None, "12.97, 77.59") == "near you"
        assert geo.clean_area("unknown", "Bengaluru") == "Bengaluru"
        assert geo.clean_area(None, None) == "near you"


class TestBuckets:
    @pytest.mark.parametrize("km,b", [(0.4, "under 1 km"), (2, "~2 km"), (5, "~5 km"), (10, "~10 km"), (22, "in your city")])
    def test_bucket(self, km, b):
        assert geo.bucket(km) == b

    def test_deck_buckets_sorted(self):
        d = requests.get(f"{API}/deck", params={"device_id": dev(), "lat": 12.97, "lon": 77.59, "radius": 10}, timeout=30).json()
        order = ["under 1 km", "~2 km", "~5 km", "~10 km", "in your city"]
        seen = [order.index(p["near"]) for p in d if p.get("near")]
        assert seen == sorted(seen) and all("loc" not in p for p in d)


class TestPetsWithoutLocation:
    def test_only_in_whole_city(self):
        from pymongo import MongoClient
        db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
        noloc = {p["id"] for p in db.pets.find({"is_seed": False, "loc": {"$exists": False}, "hidden": {"$ne": True}}, {"id": 1})}
        if not noloc:
            pytest.skip("no real pets without location")
        city = {p["id"]: p for p in requests.get(f"{API}/deck", params={"device_id": dev(), "lat": 48.85, "lon": 2.35, "radius": 30, "limit": 60}, timeout=30).json()}
        near = {p["id"] for p in requests.get(f"{API}/deck", params={"device_id": dev(), "lat": 48.85, "lon": 2.35, "radius": 10, "limit": 60}, timeout=30).json()}
        assert noloc & set(city) and not (noloc & near)
        assert all(city[i]["near"] is None for i in noloc & set(city))
        m = requests.get(f"{API}/map", params={"device_id": dev(), "lat": 48.85, "lon": 2.35}, timeout=30).json()
        assert not (noloc & {p["id"] for p in m["pets"]})


class TestParkSearchPending:
    def test_timeout_then_retry(self, monkeypatch):
        calls = {"n": 0}

        async def slow(lat, lon):
            calls["n"] += 1
            await asyncio.sleep(0.3)
            return [{"name": "Test Park", "kind": "park", "lat": 1.0, "lon": 2.0, "distance": "~2 km", "km": 2}]

        monkeypatch.setattr(parks, "nearby_places", slow)
        monkeypatch.setattr(parks, "PENDING_S", 0.05)
        first = asyncio.run(parks.places(lat=1.0, lon=2.0))
        assert first == {"places": [], "pending": True}
        monkeypatch.setattr(parks, "PENDING_S", 2)
        second = asyncio.run(parks.places(lat=1.0, lon=2.0))
        assert second["places"][0]["name"] == "Test Park" and "pending" not in second
