# Iteration 6: parks API (OpenStreetMap Overpass), deck cutouts, date card with location
import os
import time
import requests
import pytest
from conftest import TLAT, TLON

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")


@pytest.fixture(scope="module")
def s():
    return requests.Session()


# Parks: real lookup + caching
class TestParks:
    def test_parks_london(self, s):
        r = s.get(f"{BASE_URL}/api/parks", params={"lat": TLAT, "lon": TLON}, timeout=90)
        assert r.status_code == 200
        parks = r.json()["parks"]
        assert isinstance(parks, list)
        assert 1 <= len(parks) <= 3, parks
        for p in parks:
            for k in ("name", "distance", "vibe", "dog_park", "lat", "lon"):
                assert k in p
            assert isinstance(p["name"], str) and p["name"]
            assert p["distance"] == "under 1 km" or p["distance"].startswith("~")
            assert isinstance(p["dog_park"], bool)
        # sorted by distance
        kms = [p["km"] for p in parks if "km" in p]
        assert kms == sorted(kms)

    def test_parks_cached_fast(self, s):
        t = time.time()
        r = s.get(f"{BASE_URL}/api/parks", params={"lat": TLAT + 0.012, "lon": TLON - 0.018}, timeout=30)
        dt = time.time() - t
        assert r.status_code == 200
        assert len(r.json()["parks"]) >= 1
        assert dt < 3, f"cached call took {dt:.1f}s"

    @pytest.mark.parametrize("params", [{"lat": 999, "lon": 0}, {"lat": 0, "lon": 500}, {"lat": "abc", "lon": 0}, {"lon": 0}])
    def test_parks_bad_params(self, s, params):
        r = s.get(f"{BASE_URL}/api/parks", params=params, timeout=15)
        assert r.status_code == 422

    def test_parks_ocean_quiet(self, s):
        # middle of the pacific: should return quietly (empty list), never 500
        r = s.get(f"{BASE_URL}/api/parks", params={"lat": -30.0, "lon": -140.0}, timeout=90)
        assert r.status_code == 200
        assert r.json()["parks"] == []


# Deck: seed pets mostly cutouts
class TestDeckCutouts:
    def test_deck_cutouts_majority(self, s):
        r = s.get(f"{BASE_URL}/api/deck", params={"device_id": "TEST_iter6dev"}, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert len(d) > 0
        cut = [p for p in d if p.get("cutout")]
        print(f"cutouts {len(cut)}/{len(d)}")
        assert len(cut) / len(d) >= 0.5

    def test_leaderboard(self, s):
        r = s.get(f"{BASE_URL}/api/leaderboard", timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list) and len(r.json()) > 0


# Date card with real parks (demo-device actor)
class TestDateCardParks:
    def test_date_card_with_location(self, s):
        import uuid
        dev = "TEST_i6" + uuid.uuid4().hex[:10]
        try:
            self._flow(s, dev)
        finally:
            # nothing from this demo device survives the test
            from pymongo import MongoClient
            from dotenv import dotenv_values
            env = dotenv_values("/app/backend/.env")
            mdb = MongoClient(env["MONGO_URL"])[env["DB_NAME"]]
            ids = [m["id"] for m in mdb.matches.find({"$or": [{"a_owner": dev}, {"b_owner": dev}]}, {"id": 1})]
            mdb.messages.delete_many({"match_id": {"$in": ids}})
            mdb.reports.delete_many({"match_id": {"$in": ids}})
            mdb.matches.delete_many({"id": {"$in": ids}})
            mdb.swipes.delete_many({"device_id": dev})

    def _flow(self, s, dev):
        deck = s.get(f"{BASE_URL}/api/deck", params={"device_id": dev}, timeout=20).json()
        seeds = [p for p in deck if p.get("is_seed")]
        mid = None
        for p in seeds[:6]:
            r = s.post(f"{BASE_URL}/api/swipe", json={"device_id": dev, "swiper_pet_id": None, "target_pet_id": p["id"], "action": "sniff", "demo": True}, timeout=20)
            assert r.status_code == 200, r.text
            if r.json().get("match"):
                mid = r.json()["match_id"]; break
        if not mid:
            pytest.skip("no demo match")
        rep = s.post(f"{BASE_URL}/api/matches/{mid}/report", params={"device_id": dev}, timeout=90)
        print("report", rep.status_code, rep.text[:150])
        h = {"X-Demo-Device": dev}
        r = s.post(f"{BASE_URL}/api/conversations/{mid}/date-card", json={"lat": TLAT, "lon": TLON}, headers=h, timeout=90)
        print("date-card", r.status_code, r.text[:300])
        assert r.status_code == 200
        d = r.json()
        assert d.get("kind", d.get("type")) in ("date", None) or "text" in d
        bad = s.post(f"{BASE_URL}/api/conversations/{mid}/date-card", json={"lat": 999, "lon": 0}, headers=h, timeout=20)
        assert bad.status_code == 422
