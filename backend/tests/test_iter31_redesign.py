"""Iter 31 tests: first-sniff badge, trait de-dup/4-cap, cutout endpoint removal."""
import os
import secrets
import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")


def dev():
    return "TEST_" + secrets.token_hex(10)


# --- cut-out removal ---
def test_retry_cutout_endpoint_gone():
    r = requests.post(f"{BASE}/api/pets/seed07/retry-cutout", timeout=10)
    assert r.status_code in (404, 405), r.status_code


# --- POST /pets trait rules ---
def _upload():
    # upload a real file so photo_url is accepted
    with open("/tmp/t_dogside.jpg", "rb") as f:
        r = requests.post(f"{BASE}/api/upload", files={"file": ("t.jpg", f, "image/jpeg")}, timeout=60)
    assert r.status_code == 200, r.text
    return r.json()


def _mk(device_id, traits, extra=None):
    up = _upload()
    body = {
        "device_id": device_id,
        "name": "TEST_Trait",
        "species": "dog",
        "breed": "mix",
        "age": 2,
        "traits": traits,
        "photo_url": up["photo_url"],
        "upload_id": up["upload_id"],
        "owner_name": "tester",
    }
    if extra:
        body.update(extra)
    return requests.post(f"{BASE}/api/pets", json=body, timeout=30)


created = []


def test_traits_dedup_case_insensitive():
    d = dev()
    r = _mk(d, ["loves naps", "Loves Naps", "loves naps"])
    assert r.status_code == 200, r.text
    j = r.json()
    created.append((d, j["id"]))
    traits = [t.lower() for t in j.get("traits", [])]
    assert traits.count("loves naps") == 1, j.get("traits")
    assert len(traits) == 1


def test_traits_four_rejected():
    # 4 traits is rejected (either 422 from pydantic max_length or 400)
    r = _mk(dev(), ["a", "b", "c", "d"])
    assert r.status_code in (400, 422), r.status_code


def test_create_pet_no_cutout_dep():
    d = dev()
    r = _mk(d, ["zoomies"], extra={"cutout": True})  # unknown field should be ignored
    assert r.status_code == 200, r.text
    j = r.json()
    created.append((d, j["id"]))
    # stored pet should not require/reference cutout
    assert "cutout" not in j or j.get("cutout") in (False, None)


# --- first-sniff badge via /swipe ---
def _first_target():
    r = requests.get(f"{BASE}/api/deck", params={"device_id": dev()}, timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert data, "deck empty"
    return data[0]["id"]


def test_first_sniff_badge_on_sniff():
    d = dev()
    tid = _first_target()
    r = requests.post(f"{BASE}/api/swipe", json={"device_id": d, "target_pet_id": tid, "action": "sniff"}, timeout=20)
    assert r.status_code == 200, r.text
    j = r.json()
    assert j.get("new_badges") == ["first-sniff"], j


def test_first_sniff_not_awarded_twice():
    d = dev()
    # two sniffs on two different pets
    r = requests.get(f"{BASE}/api/deck", params={"device_id": d}, timeout=20)
    ids = [p["id"] for p in r.json()[:2]]
    assert len(ids) >= 2
    r1 = requests.post(f"{BASE}/api/swipe", json={"device_id": d, "target_pet_id": ids[0], "action": "sniff"}, timeout=20).json()
    r2 = requests.post(f"{BASE}/api/swipe", json={"device_id": d, "target_pet_id": ids[1], "action": "sniff"}, timeout=20).json()
    assert r1.get("new_badges") == ["first-sniff"]
    assert "new_badges" not in r2 or r2.get("new_badges") in (None, [], [""])


def test_pass_never_awards_first_sniff():
    d = dev()
    tid = _first_target()
    r = requests.post(f"{BASE}/api/swipe", json={"device_id": d, "target_pet_id": tid, "action": "pass"}, timeout=20)
    assert r.status_code == 200
    j = r.json()
    assert "new_badges" not in j or "first-sniff" not in (j.get("new_badges") or [])


def test_treat_awards_first_sniff_and_shows_in_ping_badges():
    d = dev()
    tid = _first_target()
    r = requests.post(f"{BASE}/api/swipe", json={"device_id": d, "target_pet_id": tid, "action": "treat"}, timeout=20).json()
    assert r.get("new_badges") == ["first-sniff"]
    # ping should show first-sniff in badges and NOT in new (new only when crossed during ping)
    p = requests.post(f"{BASE}/api/hooks/ping", json={"device_id": d, "kind": "sniff"}, timeout=20)
    assert p.status_code == 200, p.text
    pj = p.json()
    assert "first-sniff" in (pj.get("badges") or [])
    assert "first-sniff" not in (pj.get("new") or [])


def test_first_sniff_without_prior_ping():
    """Badge must be awarded even if /hooks/ping was never called before the swipe."""
    d = dev()
    tid = _first_target()
    r = requests.post(f"{BASE}/api/swipe", json={"device_id": d, "target_pet_id": tid, "action": "sniff"}, timeout=20).json()
    assert r.get("new_badges") == ["first-sniff"], r


# --- cleanup ---
def teardown_module(_mod):
    # hide only the TEST_ pets we created
    try:
        from pymongo import MongoClient  # noqa
        mc = MongoClient(os.environ.get("MONGO_URL"))
        db = mc[os.environ.get("DB_NAME", "test")]
        ids = [pid for _, pid in created]
        if ids:
            db.pets.update_many({"id": {"$in": ids}}, {"$set": {"hidden": True}})
    except Exception as e:
        print("cleanup skipped:", e)
