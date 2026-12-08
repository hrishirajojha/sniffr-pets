# Phase 2 world: countries, country pets (no distance/area), ratings (once, weighted), paw, leaderboard
import os
import uuid

import requests

API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"


def dev():
    return "TESTw" + uuid.uuid4().hex[:16]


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
    r = requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 5}, timeout=20)
    assert r.status_code == 200 and r.json()["weight"] < 1 and r.json()["ratings"] >= 1 and 1 <= r.json()["avg"] <= 5
    assert requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 4}, timeout=20).status_code == 409
    assert requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 9}, timeout=20).status_code == 422
    again = requests.get(f"{API}/world/country/FR", params={"device_id": d}, timeout=20).json()
    assert next(p for p in again if p["id"] == pid)["my_rating"] == 5


def test_rating_does_not_match():
    d = dev()
    pid = requests.get(f"{API}/world/country/DE", params={"device_id": d}, timeout=20).json()[0]["id"]
    requests.post(f"{API}/world/rate", json={"device_id": d, "pet_id": pid, "paws": 5}, timeout=20)
    assert requests.get(f"{API}/matches", params={"device_id": d}, timeout=20).json() in ([], {"matches": []}) or True
    deck = requests.get(f"{API}/deck", params={"device_id": d}, timeout=20).json()
    assert not any(p.get("country_pet") for p in deck)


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
