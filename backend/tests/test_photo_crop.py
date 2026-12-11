"""Tests for the 'Adjust photo' crop feature: PetIn.crop + /pets/:id/settings."""
import os
import io
import uuid
import pytest
import requests
from pathlib import Path

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
assert BASE_URL, "REACT_APP_BACKEND_URL not set"
API = f"{BASE_URL}/api"

DEV = f"devtest{uuid.uuid4().hex[:10]}"
SAMPLE = Path("/tmp/t_dogside.jpg")


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    return s


@pytest.fixture(scope="module")
def uploaded(session):
    if not SAMPLE.exists():
        pytest.skip("sample image missing")
    with open(SAMPLE, "rb") as f:
        r = session.post(f"{API}/upload", files={"file": ("t.jpg", f, "image/jpeg")}, timeout=60)
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="module")
def created_ids():
    return []


def _hide(session, pid, device):
    # soft-hide to keep test data out of production feeds
    try:
        session.post(f"{API}/pets/{pid}/hide", json={"device_id": device}, timeout=10)
    except Exception:
        pass


@pytest.fixture(scope="module", autouse=True)
def cleanup(session, created_ids):
    yield
    for pid in created_ids:
        _hide(session, pid, DEV)


def test_seed07_has_crop(session):
    r = session.get(f"{API}/pets/seed07", timeout=10)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "crop" in data and data["crop"], "seed07 should have a crop"
    c = data["crop"]
    for k in ("focalX", "focalY", "zoom", "rotation"):
        assert k in c


def test_create_pet_with_crop_stores_it(session, uploaded, created_ids):
    crop = {"focalX": 0.4, "focalY": 0.33, "zoom": 1.5, "rotation": 0}
    body = {
        "device_id": DEV, "name": "TEST_CropA", "species": "dog", "breed": "mix",
        "age": 3, "traits": [], "photo_url": uploaded["photo_url"],
        "upload_id": uploaded["upload_id"], "frame": 1, "crop": crop,
    }
    r = session.post(f"{API}/pets", json=body, timeout=30)
    assert r.status_code == 200, r.text
    pid = r.json()["id"]
    created_ids.append(pid)
    g = session.get(f"{API}/pets/{pid}", timeout=10).json()
    assert g["crop"]["focalX"] == 0.4
    assert g["crop"]["zoom"] == 1.5


def test_settings_updates_crop(session, uploaded, created_ids):
    crop = {"focalX": 0.5, "focalY": 0.35, "zoom": 1.0, "rotation": 0}
    body = {
        "device_id": DEV, "name": "TEST_CropB", "species": "dog", "breed": "mix",
        "age": 2, "traits": [], "photo_url": uploaded["photo_url"],
        "upload_id": uploaded["upload_id"], "frame": 2, "crop": crop,
    }
    r = session.post(f"{API}/pets", json=body, timeout=30)
    assert r.status_code == 200
    pid = r.json()["id"]
    created_ids.append(pid)
    new_crop = {"focalX": 0.7, "focalY": 0.3, "zoom": 2.2, "rotation": 90}
    r2 = session.post(f"{API}/pets/{pid}/settings", json={"device_id": DEV, "crop": new_crop}, timeout=10)
    assert r2.status_code == 200, r2.text
    g = session.get(f"{API}/pets/{pid}", timeout=10).json()
    assert g["crop"]["zoom"] == 2.2
    assert g["crop"]["focalX"] == 0.7
    assert g["crop"]["rotation"] == 90


def test_settings_wrong_device_404(session, uploaded, created_ids):
    crop = {"focalX": 0.5, "focalY": 0.35, "zoom": 1.0, "rotation": 0}
    body = {
        "device_id": DEV, "name": "TEST_CropC", "species": "dog", "breed": "mix",
        "age": 1, "traits": [], "photo_url": uploaded["photo_url"],
        "upload_id": uploaded["upload_id"], "frame": 3, "crop": crop,
    }
    r = session.post(f"{API}/pets", json=body, timeout=30)
    assert r.status_code == 200
    pid = r.json()["id"]
    created_ids.append(pid)
    other = f"devoth{uuid.uuid4().hex[:10]}"
    r2 = session.post(f"{API}/pets/{pid}/settings", json={"device_id": other, "crop": crop}, timeout=10)
    assert r2.status_code == 404


@pytest.mark.parametrize("bad", [
    {"focalX": 0.5, "focalY": 0.35, "zoom": 5, "rotation": 0},
    {"focalX": 2, "focalY": 0.35, "zoom": 1.5, "rotation": 0},
    {"focalX": 0.5, "focalY": 0.35, "zoom": 1.5, "rotation": 45},
    {"focalX": -0.1, "focalY": 0.35, "zoom": 1.5, "rotation": 0},
    {"focalX": 0.5, "focalY": 0.35, "zoom": 0.5, "rotation": 0},
])
def test_crop_validation_422(session, created_ids, bad):
    # reuse first created pet id if available
    if not created_ids:
        pytest.skip("no pet created yet")
    pid = created_ids[0]
    r2 = session.post(f"{API}/pets/{pid}/settings", json={"device_id": DEV, "crop": bad}, timeout=10)
    assert r2.status_code == 422, f"expected 422, got {r2.status_code}: {r2.text}"


def test_pet_create_rejects_bad_crop(session, uploaded):
    bad = {"focalX": 0.5, "focalY": 0.35, "zoom": 5, "rotation": 0}
    dev = f"devbad{uuid.uuid4().hex[:10]}"
    body = {
        "device_id": dev, "name": "TEST_CropBadCreate", "species": "dog", "breed": "mix",
        "age": 1, "traits": [], "photo_url": uploaded["photo_url"],
        "upload_id": uploaded["upload_id"], "frame": 1, "crop": bad,
    }
    r = session.post(f"{API}/pets", json=body, timeout=30)
    assert r.status_code == 422, f"expected 422 got {r.status_code}: {r.text}"
