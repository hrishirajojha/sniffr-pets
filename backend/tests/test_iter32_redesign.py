"""Iteration 32 backend tests.

Covers: get_pet_public (seed07 shape), /pets/<id>/settings owner-only + duplicate-quirks,
show_distance toggle persistence, world leaderboard dark-photo filter, playdate spots /
post / date_answer (sender-own-invite 400)."""

import os
import requests
import pytest
from pymongo import MongoClient
from dotenv import dotenv_values

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
ENV = dotenv_values("/app/backend/.env")
db = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]


# ---------- pet_public ----------
def test_seed07_shape():
    r = requests.get(f"{BASE}/api/pets/seed07", timeout=15)
    assert r.status_code == 200
    p = r.json()
    assert p["id"] == "seed07"
    assert p["is_owner"] is False
    assert "weekly_sniffs" in p and isinstance(p["weekly_sniffs"], int)
    assert isinstance(p["traits"], list) and len(p["traits"]) >= 1
    assert "badges" in p
    assert "_id" not in p and "owner_device" not in p and "loc" not in p


def test_seed07_wrong_device_still_public_and_hides_owner_fields():
    r = requests.get(f"{BASE}/api/pets/seed07", params={"device_id": "notowner00001"}, timeout=15)
    assert r.status_code == 200
    assert r.json()["is_owner"] is False


# ---------- settings endpoint ----------
@pytest.fixture
def owner_pet():
    # Create a TEST_ pet via create_pet; need a valid uploaded photo. Use an existing files/sniffr/ path if any.
    dev = "TESTiter32dev01"
    # Clean before
    for pid in db.pets.distinct("id", {"owner_device": dev}):
        db.pets.delete_one({"id": pid})
    # fetch an existing uploaded photo URL path
    any_pet = db.pets.find_one({"photo_url": {"$regex": "^/api/files/sniffr/"}}, {"_id": 0, "photo_url": 1})
    if not any_pet:
        pytest.skip("no uploaded photo_url available to reuse")
    body = {
        "device_id": dev,
        "name": "TEST_Settings",
        "breed": "dog",
        "age": 3,
        "species": "dog",
        "traits": ["naps", "steals socks", "zoomies"],
        "motto": "hi",
        "bio": "hi",
        "photo_url": any_pet["photo_url"],
        "looking_for": "treat-sharing",
        "owner_name": "tester",
        "lat": 12.97,
        "lon": 77.59,
        "area": "Indiranagar",
        "country": "IN",
        "crop": {"focalX": 0.5, "focalY": 0.5, "zoom": 1, "rotation": 0},
    }
    r = requests.post(f"{BASE}/api/pets", json=body, timeout=15)
    assert r.status_code == 200, r.text
    pid = r.json()["id"]
    yield dev, pid
    db.pets.update_one({"id": pid}, {"$set": {"hidden": True}})


def test_settings_updates_and_persists(owner_pet):
    dev, pid = owner_pet
    r = requests.post(f"{BASE}/api/pets/{pid}/settings", json={
        "device_id": dev, "name": "TEST_Renamed", "motto": "new motto", "fav_park": "Cubbon",
        "traits": ["alpha", "beta", "gamma"]
    }, timeout=15)
    assert r.status_code == 200
    j = r.json()
    assert j["name"] == "TEST_Renamed"
    assert j["motto"] == "new motto"
    assert j["fav_park"] == "Cubbon"
    assert j["traits"] == ["alpha", "beta", "gamma"]
    # persist
    g = requests.get(f"{BASE}/api/pets/{pid}").json()
    assert g["name"] == "TEST_Renamed"
    assert g["fav_park"] == "Cubbon"


def test_settings_duplicate_quirks_dedupe(owner_pet):
    dev, pid = owner_pet
    # Pydantic max_length=3 → sending 4 traits → 422
    r = requests.post(f"{BASE}/api/pets/{pid}/settings", json={
        "device_id": dev, "traits": ["naps", "Naps", "zoomies", "extra"]
    }, timeout=15)
    assert r.status_code == 422
    # sending 3 with a case-insensitive dup gets stored de-duped (len=2)
    r = requests.post(f"{BASE}/api/pets/{pid}/settings", json={
        "device_id": dev, "traits": ["naps", "NAPS", "zoomies"]
    }, timeout=15)
    assert r.status_code == 200
    assert len(r.json()["traits"]) == 2


def test_settings_wrong_device_404(owner_pet):
    _, pid = owner_pet
    r = requests.post(f"{BASE}/api/pets/{pid}/settings", json={
        "device_id": "WRONGdevice00001", "motto": "hack"
    }, timeout=15)
    assert r.status_code == 404


def test_settings_show_distance_toggle(owner_pet):
    dev, pid = owner_pet
    requests.post(f"{BASE}/api/pets/{pid}/settings", json={"device_id": dev, "show_distance": False}, timeout=15)
    assert db.pets.find_one({"id": pid})["show_distance"] is False
    requests.post(f"{BASE}/api/pets/{pid}/settings", json={"device_id": dev, "show_distance": True}, timeout=15)
    assert db.pets.find_one({"id": pid})["show_distance"] is True


# ---------- world leaderboard ----------
def test_leaderboard_top_photos_not_dark():
    r = requests.get(f"{BASE}/api/world/leaderboard", timeout=20).json()
    assert "countries" in r
    for c in r["countries"]:
        if not c.get("top"):
            continue
        # look up photo_luma in DB for every top[0] pet
        p = db.pets.find_one({"id": c["top"][0]["id"]}, {"_id": 0, "photo_luma": 1})
        luma = (p or {}).get("photo_luma", 1)
        # Rule: if any pet in that country has luma>=0.35 then top[0] must be >=0.35.
        country_match = {"country": c["cc"]} if "country" in db.pets.find_one({}, {"country": 1}) else {}
        bright_exists = db.pets.count_documents({"country": c["cc"], "rating_w": {"$gt": 0}, "photo_luma": {"$gte": 0.35}}) > 0
        if bright_exists:
            assert luma >= 0.35, f"country {c['cc']} top[0] pet {c['top'][0]['id']} luma={luma} but bright pets exist"


# ---------- playdate ----------
MID_FILE = "/app/backend/tests/.mid"
try:
    with open(MID_FILE) as f:
        MID = f.read().strip()
except Exception:
    MID = None


def _ticket(email):
    import subprocess
    out = subprocess.run(["python3", "/app/backend/tests/clerk_token.py", email, "ticket"],
                         capture_output=True, text=True, timeout=30).stdout.strip()
    # token is last line
    return out.splitlines()[-1].strip() if out else None


def _session(email):
    import subprocess
    out = subprocess.run(["python3", "/app/backend/tests/clerk_token.py", email],
                         capture_output=True, text=True, timeout=30).stdout.strip()
    tok = out.splitlines()[-1].strip() if out else None
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {tok}"})
    return s


@pytest.mark.skipif(not MID, reason="no match id file")
def test_playdate_spots_returns_shape():
    s = _session("alice+clerk_test@example.com")
    r = s.get(f"{BASE}/api/conversations/{MID}/playdate-spots",
              params={"lat": 12.9716, "lon": 77.6412}, timeout=12)
    assert r.status_code == 200, r.text
    j = r.json()
    assert "spots" in j and "them" in j
    # spots can be empty (pending) or a list
    assert isinstance(j["spots"], list)


@pytest.mark.skipif(not MID, reason="no match id file")
def test_sender_cannot_answer_own_date_invite():
    s = _session("alice+clerk_test@example.com")
    # First ensure there is at least one spot cached
    s.get(f"{BASE}/api/conversations/{MID}/playdate-spots",
          params={"lat": 12.9716, "lon": 77.6412}, timeout=12)
    m = db.matches.find_one({"id": MID}, {"_id": 0, "playdate_spots": 1})
    spots = (m or {}).get("playdate_spots") or []
    if not spots:
        pytest.skip("no spots cached yet")
    r = s.post(f"{BASE}/api/conversations/{MID}/playdate", json={
        "name": spots[0]["name"], "day": "tomorrow", "time": "morning"
    }, timeout=12)
    assert r.status_code == 200, r.text
    msg_id = r.json()["id"]
    # Same sender tries to answer their own invite → 400
    r2 = s.post(f"{BASE}/api/conversations/{MID}/messages/{msg_id}/date",
                json={"answer": "yes"}, timeout=12)
    assert r2.status_code == 400
    # Cleanup: mark swapped so chat stays clean
    db.messages.update_one({"id": msg_id}, {"$set": {"status": "swapped"}})
