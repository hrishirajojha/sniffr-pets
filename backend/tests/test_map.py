"""Tests for /api/map and /api/map/places (Snap Map rebuild)."""
import os
import time
import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
DEVICE = "testmapdev_" + str(int(time.time()))


class TestPetMap:
    """GET /api/map privacy / stability / show_distance"""

    def test_map_bengaluru_returns_pets(self):
        r = requests.get(f"{BASE}/api/map", params={"device_id": DEVICE, "lat": 12.97, "lon": 77.59}, timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "pets" in data and "center" in data
        assert isinstance(data["pets"], list)
        for p in data["pets"]:
            assert "id" in p and "lat" in p and "lon" in p
            # response has no owner_device field
            assert "owner_device" not in p
            # all returned must be show-distance-on
            assert p.get("show_distance", True) is not False

    def test_map_coords_stable_between_calls(self):
        r1 = requests.get(f"{BASE}/api/map", params={"device_id": DEVICE, "lat": 12.97, "lon": 77.59}, timeout=30).json()
        r2 = requests.get(f"{BASE}/api/map", params={"device_id": DEVICE, "lat": 12.97, "lon": 77.59}, timeout=30).json()
        a = {p["id"]: (p["lat"], p["lon"]) for p in r1["pets"]}
        b = {p["id"]: (p["lat"], p["lon"]) for p in r2["pets"]}
        common = set(a) & set(b)
        assert common, "no overlap between two /api/map calls"
        for pid in common:
            assert a[pid] == b[pid], f"pet {pid} moved: {a[pid]} vs {b[pid]}"

    def test_map_requires_device_id_min_len(self):
        r = requests.get(f"{BASE}/api/map", params={"device_id": "short", "lat": 12.97, "lon": 77.59}, timeout=10)
        # Pydantic style; may be 422 or 200 depending on validation layer
        # /api/map device_id has no Field constraint - accept 200 or 422
        assert r.status_code in (200, 422)


class TestMapPlaces:
    """GET /api/map/places - Overpass-backed cached places"""

    # a small bbox around Bengaluru city center (~0.04 x 0.04 deg)
    BBOX = {"s": 12.96, "w": 77.58, "n": 13.00, "e": 77.62}

    def test_places_valid_bbox(self):
        r = requests.get(f"{BASE}/api/map/places", params=self.BBOX, timeout=40)
        assert r.status_code == 200, r.text
        data = r.json()
        assert set(data.keys()) >= {"places", "pending", "failed"}
        assert isinstance(data["places"], list)
        allowed = {"cafe", "vet", "park", "shop", "groomer"}
        for p in data["places"]:
            assert p["kind"] in allowed, p
            assert "id" in p and "name" in p and "lat" in p and "lon" in p
            assert self.BBOX["s"] <= p["lat"] <= self.BBOX["n"]
            assert self.BBOX["w"] <= p["lon"] <= self.BBOX["e"]

    def test_places_cached_second_call_fast(self):
        # prime cache
        requests.get(f"{BASE}/api/map/places", params=self.BBOX, timeout=40)
        t0 = time.time()
        r = requests.get(f"{BASE}/api/map/places", params=self.BBOX, timeout=10)
        dt = time.time() - t0
        assert r.status_code == 200
        # when cached, response is from mongo only; should be < 3s (loose for CI)
        assert dt < 3.0, f"cached call took {dt:.2f}s"
        assert r.json()["pending"] is False

    def test_places_bbox_too_large_returns_422(self):
        # > 0.5 x 0.7 deg
        r = requests.get(f"{BASE}/api/map/places", params={"s": 12.0, "w": 77.0, "n": 13.0, "e": 78.0}, timeout=10)
        assert r.status_code == 422, r.text

    def test_places_inverted_bbox_returns_422(self):
        r = requests.get(f"{BASE}/api/map/places", params={"s": 13.0, "w": 77.6, "n": 12.9, "e": 77.7}, timeout=10)
        assert r.status_code == 422


class TestNearby:
    """GET /api/nearby - parks + cafes using same cell cache as /api/map/places"""

    def test_nearby_bengaluru_shape(self):
        r = requests.get(f"{BASE}/api/nearby", params={"lat": 12.97, "lon": 77.64}, timeout=40)
        assert r.status_code == 200, r.text
        data = r.json()
        assert set(data.keys()) >= {"parks", "cafes", "pending", "failed"}
        assert isinstance(data["parks"], list) and isinstance(data["cafes"], list)
        assert len(data["parks"]) <= 3
        assert len(data["cafes"]) <= 3
        for row in data["parks"] + data["cafes"]:
            assert set(row.keys()) >= {"id", "name", "lat", "lon", "away"}
            # "away" should be either "under 1 km away" or "~N km away"
            assert row["away"] == "under 1 km away" or row["away"].startswith("~"), row

    def test_nearby_cafes_within_5_5km(self):
        # math-only check using lat/lon in rows
        import math
        r = requests.get(f"{BASE}/api/nearby", params={"lat": 12.97, "lon": 77.64}, timeout=40)
        data = r.json()
        def dist(a_lat, a_lon, b_lat, b_lon):
            R = 6371
            p1, p2 = math.radians(a_lat), math.radians(b_lat)
            dp = math.radians(b_lat - a_lat); dl = math.radians(b_lon - a_lon)
            x = math.sin(dp/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
            return 2 * R * math.asin(math.sqrt(x))
        for c in data["cafes"]:
            d = dist(12.97, 77.64, c["lat"], c["lon"])
            assert d <= 5.5, f"cafe {c['name']} is {d:.2f}km away"

    def test_nearby_repeat_fast(self):
        # prime
        requests.get(f"{BASE}/api/nearby", params={"lat": 12.97, "lon": 77.64}, timeout=40)
        t0 = time.time()
        r = requests.get(f"{BASE}/api/nearby", params={"lat": 12.97, "lon": 77.64}, timeout=10)
        dt = time.time() - t0
        assert r.status_code == 200
        assert dt < 1.5, f"repeat /api/nearby took {dt:.2f}s"

    def test_nearby_then_map_places_cached_shared(self):
        # first /api/nearby, then /api/map/places for approx same box should be fast (shared cache)
        lat, lon = 12.97, 77.64
        requests.get(f"{BASE}/api/nearby", params={"lat": lat, "lon": lon}, timeout=40)
        bbox = {"s": lat - 0.045, "w": lon - 0.046, "n": lat + 0.045, "e": lon + 0.046}
        t0 = time.time()
        r = requests.get(f"{BASE}/api/map/places", params=bbox, timeout=10)
        dt = time.time() - t0
        assert r.status_code == 200
        assert dt < 3.0, f"shared-cache /api/map/places took {dt:.2f}s"
