# Iter14: deterministic pet_of_week, 1-decimal averages, recompute-after-cleanup baseline
import os
import uuid

import requests
from pymongo import MongoClient

from conftest import ENV, recompute_pets

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
RUN = os.environ.get("SNIFFR_TEST_RUN", "x")
db = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]


def one_decimal(x):
    return x is None or round(x, 1) == x


# leaderboard pet_of_week is stable across calls
def test_pet_of_week_stable():
    ids = {requests.get(f"{BASE}/world/leaderboard", timeout=20).json()["pet_of_week"]["id"] for _ in range(6)}
    assert len(ids) == 1


# all averages are 1-decimal
def test_averages_one_decimal():
    cs = requests.get(f"{BASE}/world/countries", timeout=20).json()
    assert cs and all(one_decimal(c["score"]) for c in cs)
    lb = requests.get(f"{BASE}/world/leaderboard", timeout=20).json()
    assert all(one_decimal(c["score"]) for c in lb["countries"])
    assert one_decimal(lb["pet_of_week"]["avg"])
    pets = requests.get(f"{BASE}/world/country/IT", params={"device_id": f"TEST{RUN}avg01"}, timeout=20).json()
    assert pets and all(one_decimal(p["avg"]) for p in pets)


# rate -> delete -> recompute returns exactly to baseline + remaining ratings
def test_recompute_returns_to_baseline():
    pid = "wtr03"
    before = db.pets.find_one({"id": pid}, {"_id": 0, "rating_sum": 1, "rating_w": 1, "rating_n": 1, "seed_base": 1})
    assert before.get("seed_base"), "seed_base missing"
    dev = f"TEST{RUN}rc{uuid.uuid4().hex[:6]}"
    r = requests.post(f"{BASE}/world/rate", json={"device_id": dev, "pet_id": pid, "paws": 1}, timeout=20)
    assert r.status_code == 200 and one_decimal(r.json()["avg"])
    mid = db.pets.find_one({"id": pid}, {"_id": 0, "rating_n": 1})
    assert mid["rating_n"] == before["rating_n"] + 1
    db.ratings.delete_many({"device_id": dev})
    db.devices.delete_many({"id": dev})
    recompute_pets(db, [pid])
    after = db.pets.find_one({"id": pid}, {"_id": 0, "rating_sum": 1, "rating_w": 1, "rating_n": 1, "seed_base": 1})
    rem = list(db.ratings.find({"pet_id": pid}, {"_id": 0, "paws": 1, "w": 1}))
    b = after["seed_base"]
    assert after["rating_n"] == b["n"] + len(rem)
    assert abs(after["rating_sum"] - (b["sum"] + sum(x["paws"] * x["w"] for x in rem))) < 1e-3
    assert abs(after["rating_w"] - (b["w"] + sum(x["w"] for x in rem))) < 1e-3
    assert after["rating_n"] == before["rating_n"]


# country score equals sum/weight of its pets
def test_country_score_consistent():
    pets = list(db.pets.find({"country": "TR", "hidden": {"$ne": True}}, {"_id": 0, "rating_sum": 1, "rating_w": 1}))
    s, w = sum(p.get("rating_sum", 0) for p in pets), sum(p.get("rating_w", 0) for p in pets)
    tr = [c for c in requests.get(f"{BASE}/world/countries", timeout=20).json() if c["cc"] == "TR"][0]
    assert tr["score"] == round(s / w, 1)


# no drift: every world pet equals seed_base + its stored ratings
def test_no_drift_all_world_pets():
    bad = []
    for p in db.pets.find({"country_pet": True}, {"_id": 0, "id": 1, "rating_n": 1, "rating_sum": 1, "seed_base": 1}):
        rem = list(db.ratings.find({"pet_id": p["id"]}, {"_id": 0, "paws": 1, "w": 1, "device_id": 1}))
        if any(r["device_id"].startswith(f"TEST{RUN}") for r in rem):
            continue
        b = p.get("seed_base") or {}
        if p["rating_n"] != b.get("n", 0) + len(rem):
            bad.append(p["id"])
    assert not bad, bad
