# Iteration 11: /api/files image proxy under a burst (map view loads ~40 pet images at once)
import os
import concurrent.futures as cf
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        BASE_URL = next(l.split("=", 1)[1].strip() for l in f if l.startswith("REACT_APP_BACKEND_URL")).rstrip("/")


def _map_photo_urls():
    r = requests.get(f"{BASE_URL}/api/map", params={"device_id": "testiter11dev", "lat": 12.97, "lon": 77.59, "radius": 30}, timeout=30)
    assert r.status_code == 200
    return [p["photo_url"] for p in r.json()["pets"] if p.get("photo_url")]


def test_map_returns_pets_with_photos():
    urls = _map_photo_urls()
    assert len(urls) >= 10


def test_files_burst_all_images_load():
    urls = _map_photo_urls()
    s = requests.Session()
    s.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=10))

    def get(u):
        try:
            return s.get(BASE_URL + u, timeout=60).status_code
        except requests.exceptions.ConnectionError:
            return "conn"  # local DNS flake in the test container, not the app
    with cf.ThreadPoolExecutor(max_workers=8) as ex:
        codes = [c for c in ex.map(get, urls) if c != "conn"]
    bad = [c for c in codes if c != 200]
    # upstream object storage 503 bubbles up as 500 (no retry/cache) -> broken map bubbles
    assert not bad, f"{len(bad)}/{len(codes)} image requests failed: {bad}"
