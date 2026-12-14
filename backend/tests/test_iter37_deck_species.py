"""Iter 37: /api/deck species filter (dog/cat/bunny/other) and 422 for invalid species."""
import os
import time
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
DEV = "tdev_iter37_" + str(int(time.time()))


def _get(params):
    p = {"device_id": DEV, "lat": 12.97, "lon": 77.64, **params}
    r = requests.get(f"{BASE}/api/deck", params=p, timeout=30)
    return r


class TestDeckSpecies:
    def test_dog_only(self):
        r = _get({"species": "dog"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert isinstance(data, list)
        for p in data:
            assert p["species"] == "dog", p

    def test_cat_only(self):
        r = _get({"species": "cat"})
        assert r.status_code == 200
        for p in r.json():
            assert p["species"] == "cat", p

    def test_other_excludes_rabbits(self):
        r = _get({"species": "other"})
        assert r.status_code == 200
        for p in r.json():
            assert p["species"] == "other", p
            breed = (p.get("breed") or "").lower()
            assert "rabbit" not in breed and "bunn" not in breed, p

    def test_bunny_only_rabbits(self):
        r = _get({"species": "bunny"})
        assert r.status_code == 200
        pets = r.json()
        # may be empty, but all must be species=other with rabbit/bunny breed
        for p in pets:
            assert p["species"] == "other", p
            breed = (p.get("breed") or "").lower()
            assert "rabbit" in breed or "bunn" in breed, p

    def test_invalid_species_fish_422(self):
        r = _get({"species": "fish"})
        assert r.status_code == 422, r.text

    def test_no_species_returns_mixed(self):
        r = _get({})
        assert r.status_code == 200
        pets = r.json()
        # not filtered: may contain multiple species
        assert isinstance(pets, list)
