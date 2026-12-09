# Phase 2 world: countries, country pets (no distance/area), ratings (once, weighted), paw, leaderboard
import os
import uuid

import pytest
import requests
from dotenv import dotenv_values
from pymongo import MongoClient

from conftest import remove_ratings

API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
ENV = dotenv_values("/app/backend/.env")
db = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]


# every run gets its own id (set in conftest); test devices carry it so cleanup only touches this run
RUN = "TEST" + os.environ["SNIFFR_TEST_RUN"]


def cleanup_test_ratings(prefix=f"^{RUN}w"):
    remove_ratings(db, prefix)


@pytest.fixture(autouse=True)
def _clean():
    yield
    cleanup_test_ratings()


def dev():
    return RUN + "w" + uuid.uuid4().hex[:12]


def test_countries_seeded():
    cs = {c["cc"]: c for c in requests.get(f"{API}/world/countries", timeout=20).json()}
    for cc in ("IN", "US", "GB", "IT", "FR", "DE", "TR", "ID"):
        assert 8 <= cs[cc]["pets"] and cs[cc]["pin"]


def test_country_pets_private():
    pets = requests.get(f"{API}/world/country/IT", params={"device_id": dev()}, timeout=20).json()
    assert len(pets) >= 8
    for p in pets:
        assert p["country"] == "IT" and p["demo"] is True
        for k in ("loc", "area", "distance", "near", "owner_device", "rating_sum"):
            assert k not in p


def test_rate_once_weighted_guest():
    d = dev()
    pid = requests.get(f"{API}/world/country/FR", params={"device_id": d}, timeout=20).json()[0]["id"]
    before = db.pets.find_one({"id": pid})
    r = requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 5}, timeout=20)
    assert r.status_code == 200
    body = r.json()
    assert body["weight"] == 0.4
    assert body["ratings"] == before["rating_n"] + 1
    assert body["avg"] == round((before["rating_sum"] + 5 * 0.4) / (before["rating_w"] + 0.4), 1)
    stored = db.ratings.find_one({"device_id": d, "pet_id": pid})
    assert stored["paws"] == 5 and stored["w"] == 0.4
    assert requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 4}, timeout=20).status_code == 409
    assert db.ratings.count_documents({"device_id": d}) == 1
    assert requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 9}, timeout=20).status_code == 422
    again = requests.get(f"{API}/world/country/FR", params={"device_id": d}, timeout=20).json()
    assert next(p for p in again if p["id"] == pid)["my_rating"] == 5


def test_rating_does_not_match():
    d = dev()
    pid = requests.get(f"{API}/world/country/DE", params={"device_id": d}, timeout=20).json()[0]["id"]
    r = requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 5}, timeout=20)
    assert r.status_code == 200
    assert db.swipes.count_documents({"device_id": d}) == 0
    assert db.matches.count_documents({"$or": [{"a_owner": d}, {"b_owner": d}, {"a_pet": pid}, {"b_pet": pid}]}) == 0
    deck = requests.get(f"{API}/deck", params={"device_id": d}, timeout=20).json()
    assert not any(p.get("country_pet") for p in deck)


def test_cleanup_reverts_scores():
    d = dev()
    pid = requests.get(f"{API}/world/country/IT", params={"device_id": d}, timeout=20).json()[0]["id"]
    before = db.pets.find_one({"id": pid})
    assert requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 3}, timeout=20).status_code == 200
    cleanup_test_ratings(f"^{d}$")
    after = db.pets.find_one({"id": pid})
    assert after["rating_n"] == before["rating_n"] and abs(after["rating_w"] - before["rating_w"]) < 1e-6 and abs(after["rating_sum"] - before["rating_sum"]) < 1e-6
    assert db.ratings.count_documents({"device_id": d}) == 0


def test_paw_once_per_day():
    d = dev()
    pid = requests.get(f"{API}/world/country/TR", params={"device_id": d}, timeout=20).json()[0]["id"]
    assert requests.post(f"{API}/world/paw", json={"device_id": d, "pet_id": pid}, timeout=20).status_code == 200
    assert requests.post(f"{API}/world/paw", json={"device_id": d, "pet_id": pid}, timeout=20).status_code == 429


def test_leaderboard():
    b = requests.get(f"{API}/world/leaderboard", timeout=20).json()
    rows = b["countries"]
    assert 1 <= len(rows) <= 10 and all(r["ratings"] >= 20 for r in rows)
    assert [r["score"] for r in rows] == sorted([r["score"] for r in rows], reverse=True)
    assert all(1 <= len(r["top"]) <= 3 for r in rows) and b["pet_of_week"]["name"]


def test_pet_of_week_deterministic():
    a = requests.get(f"{API}/world/leaderboard", timeout=20).json()["pet_of_week"]
    b = requests.get(f"{API}/world/leaderboard", timeout=20).json()["pet_of_week"]
    assert a["id"] == b["id"] and a["week_ratings"] == b["week_ratings"]


def test_averages_one_decimal():
    pets = requests.get(f"{API}/world/country/IN", params={"device_id": dev()}, timeout=20).json()
    assert all(p["avg"] is None or round(p["avg"], 1) == p["avg"] for p in pets)
    for c in requests.get(f"{API}/world/countries", timeout=20).json():
        assert c["score"] is None or round(c["score"], 1) == c["score"]


def test_parallel_ratings_never_lose_a_vote():
    from concurrent.futures import ThreadPoolExecutor
    pid = "wid03"
    before = db.pets.find_one({"id": pid})["rating_n"]
    devs = [dev() for _ in range(12)]
    with ThreadPoolExecutor(12) as ex:
        codes = list(ex.map(lambda d: requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 4}, timeout=30).status_code, devs))
    assert codes == [200] * 12
    assert db.pets.find_one({"id": pid})["rating_n"] == before + 12
    assert db.ratings.count_documents({"pet_id": pid, "device_id": {"$in": devs}}) == 12
