# TEST_ fixtures never show publicly; nightly ratings cron is authenticated and recomputes totals
import os
import uuid

import requests
from dotenv import dotenv_values
from pymongo import MongoClient

API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
ENV = dotenv_values("/app/backend/.env")
db = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]


def test_test_named_pets_hidden_everywhere():
    pid = "TEST_pf" + uuid.uuid4().hex[:8]
    db.pets.insert_one({"id": pid, "name": "TEST_hidden", "species": "dog", "age": 2, "traits": [], "bio": "x", "photo_url": "", "is_seed": True,
                        "country": "IT", "owner_device": "TESTpfowner", "loc": {"lat": 41.9, "lon": 12.5}, "rating_sum": 50, "rating_w": 10, "rating_n": 999})
    try:
        d = "TESTpf" + uuid.uuid4().hex[:10]
        lists = [requests.get(f"{API}/deck", params={"device_id": d, "limit": 60}, timeout=20).json(),
                 requests.get(f"{API}/deck", params={"device_id": d, "lat": 41.9, "lon": 12.5}, timeout=20).json(),
                 requests.get(f"{API}/map", params={"device_id": d, "lat": 41.9, "lon": 12.5}, timeout=20).json()["pets"],
                 requests.get(f"{API}/world/country/IT", params={"device_id": d}, timeout=20).json(),
                 requests.get(f"{API}/leaderboard", timeout=20).json()]
        board = requests.get(f"{API}/world/leaderboard", timeout=20).json()
        lists += [c["top"] for c in board["countries"]] + [[board["pet_of_week"]]]
        lists += [[c["pin"]] for c in requests.get(f"{API}/world/countries", timeout=20).json()]
        for items in lists:
            assert not any(str(p.get("name", "")).startswith("TEST_") for p in items if p)
    finally:
        db.pets.delete_one({"id": pid})


def test_ratings_cron_requires_secret_and_recomputes():
    url = f"{API}/cron/ratings"
    assert requests.post(url, json={}, timeout=20).status_code == 401
    assert requests.post(url, json={}, headers={"Authorization": "Bearer wrong"}, timeout=20).status_code == 401
    pet = db.pets.find_one({"id": "wit00"})
    db.pets.update_one({"id": "wit00"}, {"$inc": {"rating_sum": 7.0, "rating_n": 3}})  # simulate drift
    run = "TESTcron" + uuid.uuid4().hex[:8]
    h = {"Authorization": f"Bearer {ENV['WEBHOOK_CRON_SECRET']}", "X-Webhook-Id": run}
    r = requests.post(url, json={"event": "schedule.triggered", "run_id": run, "data": None}, headers=h, timeout=20)
    assert r.status_code == 200 and r.json() == {"ok": True}
    assert requests.post(url, json={"run_id": run}, headers=h, timeout=20).json().get("duplicate") is True
    import time
    for _ in range(30):
        if db.cron_runs.find_one({"run_id": "ratings:" + run, "done_at": {"$exists": True}}):
            break
        time.sleep(0.5)
    after = db.pets.find_one({"id": "wit00"})
    assert after["rating_n"] == pet["rating_n"] and abs(after["rating_sum"] - pet["rating_sum"]) < 1e-6
    db.cron_runs.delete_one({"run_id": "ratings:" + run})
