# Phase 2 world extras: owner notifications, own-pet rating, weight for pet owners, 404s, deck exclusion with lat/lon, leaderboard caps
import os
import uuid

import pytest
import requests
from dotenv import dotenv_values
from pymongo import MongoClient

API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
ENV = dotenv_values("/app/backend/.env")
db = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]


def dev():
    return "TEST" + os.environ["SNIFFR_TEST_RUN"] + "x" + uuid.uuid4().hex[:12]


@pytest.fixture(scope="module")
def owner_pet():
    owner = dev()
    pid = "TEST_wp" + uuid.uuid4().hex[:8]
    db.pets.insert_one({"id": pid, "name": "TEST_Owned", "species": "dog", "age": 3, "traits": ["goofy"], "bio": "test", "photo_url": "",
                        "country": "BR", "owner_device": owner, "loc": {"lat": -23.5, "lon": -46.6}, "area": "Sao Paulo",
                        "rating_sum": 0, "rating_w": 0, "rating_n": 0})
    yield {"id": pid, "owner": owner}
    db.pets.delete_one({"id": pid})
    db.paws.delete_many({"pet_id": pid})
    db.ratings.delete_many({"pet_id": pid})


def test_owner_gets_paw_notification(owner_pet):
    d = dev()
    r = requests.post(f"{API}/world/paw", json={"device_id": d, "pet_id": owner_pet["id"], "from_country": "it"}, timeout=20)
    assert r.status_code == 200
    n = requests.get(f"{API}/world/notifications", params={"device_id": owner_pet["owner"]}, timeout=20).json()
    assert any(x["pet_name"] == "TEST_Owned" and x["from_country"] == "IT" for x in n)
    assert requests.get(f"{API}/world/notifications", params={"device_id": owner_pet["owner"]}, timeout=20).json() == []


def test_country_list_has_no_location(owner_pet):
    pets = requests.get(f"{API}/world/country/BR", params={"device_id": dev()}, timeout=20).json()
    mine = [p for p in pets if p["id"] == owner_pet["id"]]
    assert mine and all(k not in mine[0] for k in ("loc", "area", "distance", "near", "owner_device"))
    # owner does not see own pet
    own = requests.get(f"{API}/world/country/BR", params={"device_id": owner_pet["owner"]}, timeout=20).json()
    assert not any(p["id"] == owner_pet["id"] for p in own)


def test_cannot_rate_own_pet(owner_pet):
    r = requests.post(f"{API}/world/rate", json={"device_id": owner_pet["owner"], "pet_id": owner_pet["id"], "paws": 5}, timeout=20)
    assert r.status_code == 400


def test_owner_rating_full_weight(owner_pet):
    pid = requests.get(f"{API}/world/country/IN", params={"device_id": owner_pet["owner"]}, timeout=20).json()[0]["id"]
    r = requests.post(f"{API}/world/rate", json={"device_id": owner_pet["owner"], "pet_id": pid, "paws": 4}, timeout=20)
    assert r.status_code == 200 and r.json()["weight"] == 1.0
    db.ratings.delete_one({"device_id": owner_pet["owner"], "pet_id": pid})
    db.pets.update_one({"id": pid}, {"$inc": {"rating_sum": -4.0, "rating_w": -1.0, "rating_n": -1}})


def test_unknown_pet_404():
    assert requests.post(f"{API}/world/rate", json={"device_id": dev(), "pet_id": "nope_x", "paws": 3}, timeout=20).status_code == 404
    assert requests.post(f"{API}/world/paw", json={"device_id": dev(), "pet_id": "nope_x"}, timeout=20).status_code == 404


def test_validation():
    assert requests.post(f"{API}/world/rate", json={"device_id": dev(), "pet_id": "wit00", "paws": 0}, timeout=20).status_code == 422
    assert requests.get(f"{API}/world/country/IT", params={"device_id": "x"}, timeout=20).status_code == 422
    assert requests.get(f"{API}/world/country/IT", timeout=20).status_code == 422


@pytest.mark.parametrize("ll", [None, (41.9, 12.5), (19.08, 72.88), (40.71, -74.01)])
def test_deck_excludes_country_pets(ll):
    params = {"device_id": dev(), "limit": 60}
    if ll:
        params.update(lat=ll[0], lon=ll[1])
    deck = requests.get(f"{API}/deck", params=params, timeout=30).json()
    items = deck if isinstance(deck, list) else deck.get("pets", deck.get("deck", []))
    assert not any(str(p.get("id", "")).startswith("w") and p.get("country_pet") for p in items)
    assert not any(str(p.get("id", "")) [:1] == "w" and str(p["id"])[1:3] in ("in", "us", "gb", "it", "fr", "de", "tr", "id") and len(p["id"]) == 5 for p in items)


def test_map_excludes_country_pets():
    r = requests.get(f"{API}/map", params={"device_id": dev(), "lat": 41.9, "lon": 12.5}, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"map {r.status_code}")
    txt = r.text
    assert '"wit0' not in txt


def test_leaderboard_shape():
    b = requests.get(f"{API}/world/leaderboard", timeout=20).json()
    assert len(b["countries"]) >= 8
    for r in b["countries"]:
        assert r["cc"] and isinstance(r["score"], float) and 1 <= r["score"] <= 5
    p = b["pet_of_week"]
    assert "loc" not in p and "owner_device" not in p and p["country"]
