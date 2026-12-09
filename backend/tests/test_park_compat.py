# Homepage pet park: /api/park/cast and deterministic /api/compat
import os
import re
import pytest
import requests

BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or re.search(r"REACT_APP_BACKEND_URL=(\S+)", open("/app/frontend/.env").read()).group(1)).rstrip("/")
CAST = {"seed01": "dog", "seed14": "dog", "seed30": "dog", "seed02": "cat", "seed08": "cat", "seed21": "rabbit", "seed25": "parrot", "seed03": "reptile"}


@pytest.fixture(scope="module")
def s():
    return requests.Session()


# park cast
def test_cast_returns_8_in_order(s):
    r = s.get(f"{BASE_URL}/api/park/cast", timeout=20)
    assert r.status_code == 200
    d = r.json()
    assert [p["id"] for p in d] == list(CAST)
    for p in d:
        assert "_id" not in p
        assert p["name"] and p["photo_url"] and isinstance(p.get("bio"), str)
        print(p["id"], p["species"], p["name"], p["photo_url"][:40])


def test_cast_species(s):
    d = s.get(f"{BASE_URL}/api/park/cast", timeout=20).json()
    sp = {p["id"]: p["species"] for p in d}
    for i in ["seed01", "seed14", "seed30"]:
        assert sp[i] == "dog"
    assert sp["seed02"] == "cat" and sp["seed08"] == "cat"
    assert sp["seed25"] in ("bird", "parrot")
    assert sp["seed21"] in ("rabbit", "bunny")
    assert sp["seed03"] in ("reptile", "tortoise", "turtle")


# compat
def test_compat_range_and_symmetry(s):
    r1 = s.get(f"{BASE_URL}/api/compat", params={"a": "seed01", "b": "seed02"}, timeout=20)
    r2 = s.get(f"{BASE_URL}/api/compat", params={"a": "seed02", "b": "seed01"}, timeout=20)
    r3 = s.get(f"{BASE_URL}/api/compat", params={"a": "seed01", "b": "seed02"}, timeout=20)
    assert r1.status_code == 200
    d = r1.json()
    assert isinstance(d["overall"], int) and 55 <= d["overall"] <= 99
    assert isinstance(d["zoomies_sync"], int) and 20 <= d["zoomies_sync"] <= 99
    assert r2.json() == d == r3.json()


def test_compat_all_cast_pairs_in_range(s):
    ids = list(CAST)
    vals = set()
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            d = s.get(f"{BASE_URL}/api/compat", params={"a": a, "b": b}, timeout=20).json()
            assert 55 <= d["overall"] <= 99 and 20 <= d["zoomies_sync"] <= 99, (a, b, d)
            vals.add(d["overall"])
    assert len(vals) > 3  # not a constant


def test_compat_unknown_404(s):
    r = s.get(f"{BASE_URL}/api/compat", params={"a": "seed01", "b": "nope_zz"}, timeout=20)
    assert r.status_code == 404


def test_compat_same_422(s):
    r = s.get(f"{BASE_URL}/api/compat", params={"a": "seed01", "b": "seed01"}, timeout=20)
    assert r.status_code == 422


def test_compat_missing_param_422(s):
    r = s.get(f"{BASE_URL}/api/compat", params={"a": "seed01"}, timeout=20)
    assert r.status_code == 422
