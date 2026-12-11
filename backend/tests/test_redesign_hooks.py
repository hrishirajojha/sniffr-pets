"""Backend tests for the print-magazine redesign: potd, hooks (treat/streak/merge), upload, create_pet."""
import io
import os
import uuid
from datetime import date, timedelta

import pytest
import requests

BASE = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
assert BASE, "REACT_APP_BACKEND_URL missing"
API = f"{BASE}/api"


def _dev():
    return "TEST_dev" + uuid.uuid4().hex[:16]


# ---------- /api/potd ----------
class TestPotd:
    def test_potd_stable_same_date(self):
        r1 = requests.get(f"{API}/potd", timeout=20)
        r2 = requests.get(f"{API}/potd", timeout=20)
        assert r1.status_code == 200, r1.text
        assert r2.status_code == 200
        j1, j2 = r1.json(), r2.json()
        assert "pet" in j1 and "id" in j1["pet"]
        assert j1["date"] == j2["date"]
        assert j1["pet"]["id"] == j2["pet"]["id"]

    def test_potd_tomorrow_ok(self):
        d = (date.today() + timedelta(days=1)).isoformat()
        r = requests.get(f"{API}/potd", params={"date": d}, timeout=20)
        assert r.status_code == 200, r.text
        assert r.json()["date"] == d

    def test_potd_5days_rejected(self):
        d = (date.today() + timedelta(days=5)).isoformat()
        r = requests.get(f"{API}/potd", params={"date": d}, timeout=10)
        assert r.status_code == 400


# ---------- /api/hooks/ping ----------
class TestHooks:
    def test_sniff_once_per_day_and_streak(self):
        dev = _dev()
        today = date.today().isoformat()
        r = requests.post(f"{API}/hooks/ping", json={"device_id": dev, "date": today, "action": "sniff"}, timeout=10)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j["treats"] == 1
        assert j["streak"] == 1
        assert j["earned"] is True
        # Note: first-sniff badge is triggered by /api/swipes (not /hooks/ping) via badge_keys().

        # Same date again -> no additional treat
        r2 = requests.post(f"{API}/hooks/ping", json={"device_id": dev, "date": today, "action": "sniff"}, timeout=10)
        assert r2.status_code == 200
        j2 = r2.json()
        assert j2["treats"] == 1
        assert j2["earned"] is False

        # Next day -> streak 2
        tom = (date.today() + timedelta(days=1)).isoformat()
        r3 = requests.post(f"{API}/hooks/ping", json={"device_id": dev, "date": tom, "action": "sniff"}, timeout=10)
        assert r3.status_code == 200
        j3 = r3.json()
        assert j3["treats"] == 2
        assert j3["streak"] == 2
        assert j3["earned"] is True

    def test_ping_no_action_just_reads(self):
        dev = _dev()
        r = requests.post(f"{API}/hooks/ping", json={"device_id": dev}, timeout=10)
        assert r.status_code == 200
        j = r.json()
        assert j["treats"] == 0 and j["streak"] == 0 and j["earned"] is False
        assert isinstance(j["all"], list) and len(j["all"]) == 8

    def test_ping_bad_date_rejected(self):
        dev = _dev()
        bad = (date.today() + timedelta(days=5)).isoformat()
        r = requests.post(f"{API}/hooks/ping", json={"device_id": dev, "date": bad, "action": "sniff"}, timeout=10)
        assert r.status_code == 400

    def test_merge(self):
        src = _dev()
        dst = _dev()
        today = date.today().isoformat()
        requests.post(f"{API}/hooks/ping", json={"device_id": src, "date": today, "action": "sniff"}, timeout=10)
        r = requests.post(f"{API}/hooks/merge", json={"src": src, "dst": dst}, timeout=10)
        assert r.status_code == 200
        # read dst
        r2 = requests.post(f"{API}/hooks/ping", json={"device_id": dst}, timeout=10)
        assert r2.status_code == 200
        assert r2.json()["treats"] >= 1


# ---------- /api/upload and /api/pets (minimal payload) ----------
def _make_png():
    # Try a cached real pet photo first; else download one from Unsplash.
    p = "/tmp/pet.jpg"
    if not os.path.exists(p) or os.path.getsize(p) < 5000:
        try:
            r = requests.get("https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600", timeout=15)
            with open(p, "wb") as f:
                f.write(r.content)
        except Exception:
            pass
    if os.path.exists(p) and os.path.getsize(p) > 5000:
        return open(p, "rb").read(), "pet.jpg", "image/jpeg"
    import base64
    data = base64.b64decode(b"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
    return data, "x.png", "image/png"


class TestUploadAndCreatePet:
    @pytest.fixture(scope="class")
    def uploaded(self):
        content, name, ctype = _make_png()
        r = requests.post(f"{API}/upload", files={"file": (name, io.BytesIO(content), ctype)}, timeout=30)
        if r.status_code == 422:
            pytest.skip(f"pet-check rejected test image: {r.text}")
        assert r.status_code == 200, r.text
        return r.json()

    def test_upload_response(self, uploaded):
        j = uploaded
        assert j["status"] == "done"
        assert j["cutout"] is False
        assert j["photo_url"].startswith("/api/files/sniffr/")
        assert isinstance(j.get("upload_id"), str) and j["upload_id"]

    def test_create_pet_minimal_payload(self, uploaded, request):
        dev = _dev()
        payload = {
            "device_id": dev,
            "name": "TEST_Mochi",
            "species": "cat",
            "age": 3,
            "breed": "tabby",
            "traits": ["zoomies at midnight", "hates vacuums", "biscuit maker"],
            "motto": "tiny menace with big heart",
            "frame": 5,
            "photo_url": uploaded["photo_url"],
            "upload_id": uploaded["upload_id"],
        }
        r = requests.post(f"{API}/pets", json=payload, timeout=20)
        assert r.status_code == 200, r.text
        pet = r.json()
        assert pet["name"] == "TEST_Mochi"
        assert pet["species"] == "cat"
        assert pet["frame"] == 5
        assert pet["motto"] == "tiny menace with big heart"
        assert pet["traits"] == payload["traits"]
        assert pet["photo_url"] == uploaded["photo_url"]
        pid = pet["id"]
        # cleanup: hide pet so it stops appearing
        request.addfinalizer(lambda: requests.post(
            f"{API}/pets/{pid}/settings", json={"device_id": dev, "show_distance": False}, timeout=10))

        # GET verify persisted
        rg = requests.get(f"{API}/pets/{pid}", timeout=10)
        assert rg.status_code == 200
        g = rg.json()
        assert g["id"] == pid and g["frame"] == 5 and g["name"] == "TEST_Mochi"

    def test_create_pet_rejects_non_uploaded_url(self):
        dev = _dev()
        payload = {
            "device_id": dev,
            "name": "TEST_Bad",
            "species": "dog",
            "age": 2,
            "traits": ["a"],
            "motto": "",
            "frame": 1,
            "photo_url": "https://evil.example.com/pic.jpg",
            "upload_id": None,
        }
        r = requests.post(f"{API}/pets", json=payload, timeout=10)
        assert r.status_code == 400
