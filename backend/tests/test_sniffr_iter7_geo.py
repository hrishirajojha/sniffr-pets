# Iteration 7: location-based discovery (locate, deck geo, map, places, show_distance setting, playdate spots)
import os
import uuid

import pytest
import requests
from dotenv import dotenv_values
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ENV = dotenv_values("/app/backend/.env")
mdb = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]
BUCKETS = {"under 1 km", "~2 km", "~5 km", "~10 km", "in your city"}
WAFFLE = open("/app/backend/tests/.pets").read().split()[0]
PHOTO = mdb.pets.find_one({"id": WAFFLE})["photo_url"]
BLR = {"lat": 12.97, "lon": 77.59}


def dev():
    return "TESTdev" + uuid.uuid4().hex[:16]


def dec(x):
    s = repr(float(x))
    return len(s.split(".")[1]) if "." in s else 0


# ---------- /api/locate ----------
class TestLocate:
    def test_gps_rounded(self):
        r = requests.post(f"{API}/locate", json={"lat": 51.507234, "lon": -0.127612}, timeout=60)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["source"] == "gps"
        assert d["lat"] == 51.51 and d["lon"] == -0.13
        assert dec(d["lat"]) <= 2 and dec(d["lon"]) <= 2
        assert isinstance(d["area"], str) and d["area"]
        print("gps reverse:", d)

    def test_gps_hint(self):
        r = requests.post(f"{API}/locate", json={"lat": 12.9716, "lon": 77.5946, "area_hint": "Bengaluru", "country_hint": "in"}, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["area"] == "Bengaluru" and d["country"] == "IN" and d["lat"] == 12.97 and d["lon"] == 77.59

    def test_typed_milan(self):
        r = requests.post(f"{API}/locate", json={"query": "Milan"}, timeout=40)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["country"] == "IT" and d["source"] == "typed"
        assert dec(d["lat"]) <= 2 and dec(d["lon"]) <= 2

    def test_typed_bengaluru_india(self):
        r = requests.post(f"{API}/locate", json={"query": "Bengaluru"}, timeout=40)
        assert r.status_code == 200, r.text
        assert r.json()["country"] == "IN"

    def test_typed_unknown(self):
        r = requests.post(f"{API}/locate", json={"query": "zzzzqqq"}, timeout=40)
        assert r.status_code == 404

    def test_ip(self):
        r = requests.post(f"{API}/locate", json={}, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["source"] == "ip"
        assert dec(d["lat"]) <= 2 and dec(d["lon"]) <= 2
        print("ip:", d)

    @pytest.mark.parametrize("body", [{"lat": 99, "lon": 0}, {"lat": 0, "lon": 200}, {"query": "x" * 81}])
    def test_bad(self, body):
        assert requests.post(f"{API}/locate", json=body, timeout=15).status_code == 422


# ---------- /api/deck geo ----------
class TestDeckGeo:
    def test_sorted_buckets_no_loc(self):
        d = dev()
        r = requests.get(f"{API}/deck", params={"device_id": d, **BLR, "radius": 5, "limit": 60}, timeout=20)
        assert r.status_code == 200
        pets = r.json()
        assert len(pets) > 0
        order = {"under 1 km": 0, "~2 km": 1, "~5 km": 2, "~10 km": 3, "in your city": 4}
        ranks = [order[p["near"]] for p in pets if p.get("near")]
        assert ranks == sorted(ranks)
        for p in pets:
            assert "loc" not in p and "owner_device" not in p and "km_sort" not in p
            assert p["near"] is None or p["near"] in BUCKETS

    def test_radius_counts(self):
        d = dev()
        n1 = len(requests.get(f"{API}/deck", params={"device_id": d, **BLR, "radius": 1, "limit": 60}).json())
        n30 = len(requests.get(f"{API}/deck", params={"device_id": d, **BLR, "radius": 30, "limit": 60}).json())
        print("radius1", n1, "radius30", n30)
        assert n1 < n30

    def test_species_and_looking(self):
        d = dev()
        dogs = requests.get(f"{API}/deck", params={"device_id": d, **BLR, "species": "dog"}).json()
        assert dogs and all(p["species"] == "dog" for p in dogs)
        cats = requests.get(f"{API}/deck", params={"device_id": d, **BLR, "species": "cat"}).json()
        assert cats and all(p["species"] == "cat" for p in cats)
        pd = requests.get(f"{API}/deck", params={"device_id": d, **BLR, "looking": "playdate"}).json()
        assert pd and all(p["looking_for"] == "playdate" for p in pd)

    @pytest.mark.parametrize("params", [{"species": "bird"}, {"radius": 0}, {"radius": 31}, {"looking": "nope"}])
    def test_bad(self, params):
        assert requests.get(f"{API}/deck", params={"device_id": dev(), **BLR, **params}).status_code == 422


# ---------- /api/map + /api/places ----------
class TestMap:
    def test_map_fuzzed(self):
        r = requests.get(f"{API}/map", params={"device_id": dev(), **BLR}, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert d["center"] == BLR
        assert d["pets"]
        for p in d["pets"]:
            assert "loc" not in p and "owner_device" not in p
            assert p["radius_m"] == 500
            assert dec(p["lat"]) <= 4 and dec(p["lon"]) <= 4
            assert p["near"] in BUCKETS

    def test_places_london(self):
        r = requests.get(f"{API}/places", params={"lat": 51.51, "lon": -0.13}, timeout=120)
        assert r.status_code == 200
        pl = r.json()["places"]
        print("places", len(pl), {p["kind"] for p in pl})
        assert pl, "no places for central London (overpass flaky?)"
        for p in pl:
            assert p["kind"] in ("park", "dog_park", "cafe")
            assert set(p) == {"name", "kind", "lat", "lon", "distance"}

    def test_places_bad(self):
        assert requests.get(f"{API}/places", params={"lat": 100, "lon": 0}).status_code == 422


# ---------- pet settings / privacy ----------
class TestSettings:
    def test_show_distance_flow(self):
        owner, other = dev(), dev()
        r = requests.post(f"{API}/pets", json={"device_id": owner, "name": "TEST_geo", "species": "dog", "age": 2, "breed": "mutt",
                                               "traits": ["zoomies at 3am", "steals socks", "professional napper"], "looking_for": "playdate",
                                               "photo_url": PHOTO, "owner_name": "Tester", "bio": "test", "prompts": [{"q": "a", "a": "b"}] * 3,
                                               "lat": 12.97321, "lon": 77.59123})
        assert r.status_code == 200, r.text
        pid = r.json()["id"]
        try:
            assert "loc" not in r.json()
            raw = mdb.pets.find_one({"id": pid})
            assert raw["loc"] == {"lat": 12.97, "lon": 77.59}
            assert "loc" not in requests.get(f"{API}/pets/{pid}").json()
            assert all("loc" not in p for p in requests.get(f"{API}/pets/mine", params={"device_id": owner}).json())
            deck = requests.get(f"{API}/deck", params={"device_id": other, **BLR, "radius": 2, "limit": 60}).json()
            me = next((p for p in deck if p["id"] == pid), None)
            assert me and me["near"] == "under 1 km"
            assert any(p["id"] == pid for p in requests.get(f"{API}/map", params={"device_id": other, **BLR}).json()["pets"])
            # non-owner
            assert requests.post(f"{API}/pets/{pid}/settings", json={"device_id": other, "show_distance": False}).status_code == 404
            s = requests.post(f"{API}/pets/{pid}/settings", json={"device_id": owner, "show_distance": False})
            assert s.status_code == 200 and s.json()["show_distance"] is False and "loc" not in s.json()
            assert requests.get(f"{API}/pets/{pid}", params={"device_id": owner}).json()["show_distance"] is False
            deck = requests.get(f"{API}/deck", params={"device_id": other, **BLR, "radius": 2, "limit": 60}).json()
            me = next((p for p in deck if p["id"] == pid), None)
            assert me and me["near"] is None
            assert not any(p["id"] == pid for p in requests.get(f"{API}/map", params={"device_id": other, **BLR}).json()["pets"])
        finally:
            mdb.pets.delete_one({"id": pid})


# ---------- playdate spots in demo chat ----------
class TestPlaydate:
    def test_playdate_flow(self):
        d = dev()
        mids, pets = [], []
        p = requests.post(f"{API}/demo/setup", json={"device_id": d}).json()
        pets.append(p["id"])
        try:
            seeds = [x for x in requests.get(f"{API}/deck", params={"device_id": d}).json() if x.get("is_seed")]
            requests.post(f"{API}/swipe", json={"device_id": d, "target_pet_id": seeds[0]["id"], "action": "sniff", "swiper_pet_id": p["id"], "demo": True})
            r2 = requests.post(f"{API}/swipe", json={"device_id": d, "target_pet_id": seeds[1]["id"], "action": "sniff", "swiper_pet_id": p["id"], "demo": True}).json()
            assert r2["match"] is True
            mid = r2["match_id"]; mids.append(mid)
            hd = {"X-Demo-Device": d}
            # posting before spots fetched -> 400
            assert requests.post(f"{API}/conversations/{mid}/playdate", json={"name": "nowhere", "day": "today", "time": "morning"}, headers=hd).status_code == 400
            r = requests.get(f"{API}/conversations/{mid}/playdate-spots", params={"lat": 51.51, "lon": -0.13}, headers=hd, timeout=120)
            if r.status_code == 502:  # KNOWN: uncached overpass lookup exceeds ingress 60s; retry once after cache warms
                print("FLAKY: playdate-spots 502 on first (uncached) call")
                import time; time.sleep(40)
                r = requests.get(f"{API}/conversations/{mid}/playdate-spots", params={"lat": 51.51, "lon": -0.13}, headers=hd, timeout=120)
            assert r.status_code == 200, r.text[:200]
            spots = r.json()["spots"]
            print("spots", spots)
            assert 1 <= len(spots) <= 3
            for s in spots:
                assert s["me"] in BUCKETS and s["them"] in BUCKETS and s["name"]
            # no auth -> 401
            assert requests.get(f"{API}/conversations/{mid}/playdate-spots", params={"lat": 51.51, "lon": -0.13}).status_code in (401, 403)
            assert requests.post(f"{API}/conversations/{mid}/playdate", json={"name": spots[0]["name"], "day": "never", "time": "morning"}, headers=hd).status_code == 422
            m = requests.post(f"{API}/conversations/{mid}/playdate", json={"name": spots[0]["name"], "day": "saturday", "time": "morning"}, headers=hd)
            assert m.status_code == 200, m.text
            card = m.json()
            assert card["kind"] == "date" and card["place"]["name"] == spots[0]["name"] and card["day"] == "saturday"
            if len(spots) > 1:
                a = requests.post(f"{API}/conversations/{mid}/messages/{card['id']}/date", json={"answer": "another"}, headers=hd)
                assert a.status_code == 200, a.text
                assert a.json()["place"]["name"] == spots[1]["name"]
                card = a.json()
            y = requests.post(f"{API}/conversations/{mid}/messages/{card['id']}/date", json={"answer": "yes"}, headers=hd)
            assert y.status_code == 200, y.text
            again = requests.post(f"{API}/conversations/{mid}/messages/{card['id']}/date", json={"answer": "yes"}, headers=hd)
            assert again.status_code == 400
        finally:
            for pid in pets:
                mdb.pets.delete_one({"id": pid})
            mdb.swipes.delete_many({"device_id": d})
            for m in mids:
                mdb.matches.delete_one({"id": m})
                mdb.messages.delete_many({"match_id": m})
