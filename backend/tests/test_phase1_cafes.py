# Phase 1 cafés/pet spots: radius widening 3->5->10 km, pet_spot kinds, hide layer when <2, and Overpass query shape
import asyncio
import sys

import pytest

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402

load_dotenv("/app/backend/.env")
import parks  # noqa: E402


def _p(name, kind, km=1.0):
    return {"name": name, "kind": kind, "dog_park": kind == "dog_park", "lat": 1.0, "lon": 1.0, "km": km}


class _FakeCache:
    def __init__(self):
        self.docs = {}

    async def find_one(self, q, proj=None):
        return self.docs.get(q["key"])

    async def update_one(self, q, upd, upsert=False):
        self.docs[q["key"]] = dict(upd["$set"])


class _FakeDb:
    def __init__(self):
        self.park_cache = _FakeCache()


def _run(monkeypatch, lat, lon, cafe_by_radius, cafe_fail=False):
    # Overpass and the Mongo cache are both mocked: no network, no shared event loop
    calls = []

    async def fake(la, lo, radius, cafes=False):
        calls.append((radius, cafes))
        if not cafes:
            return [_p("TEST_Park A", "park"), _p("TEST_Dog Run", "dog_park")]
        if cafe_fail:
            raise ValueError("Expecting value")
        return cafe_by_radius.get(radius, [])

    monkeypatch.setattr(parks, "_overpass", fake)
    monkeypatch.setattr(parks, "db", _FakeDb())
    return asyncio.run(parks.nearby_places(lat, lon)), calls


class TestCafes:
    def test_widen_until_two(self, monkeypatch):
        out, calls = _run(monkeypatch, -89.11, 1.11, {3000: [_p("TEST_Cafe1", "cafe")], 5000: [_p("TEST_Cafe1", "cafe"), _p("TEST_Vet", "pet_spot", 4)]})
        assert [r for r, c in calls if c] == [3000, 5000]
        kinds = [p["kind"] for p in out]
        assert kinds.count("cafe") == 1 and kinds.count("pet_spot") == 1

    def test_hide_when_fewer_than_two(self, monkeypatch):
        out, calls = _run(monkeypatch, -89.12, 1.12, {10000: [_p("TEST_Lonely Cafe", "cafe")]})
        assert [r for r, c in calls if c] == [3000, 5000, 10000]
        assert not [p for p in out if p["kind"] in ("cafe", "pet_spot")]
        assert {p["kind"] for p in out} == {"park", "dog_park"}

    def test_cafe_failure_keeps_parks(self, monkeypatch):
        out, _ = _run(monkeypatch, -89.13, 1.13, {}, cafe_fail=True)
        assert {p["kind"] for p in out} == {"park", "dog_park"}

    def test_kind_mapping(self):
        # pet_shop / veterinary / shop=pet are 'pet_spot'; query includes dog=yes|leashed cafés
        import inspect
        src = inspect.getsource(parks._overpass)
        assert 'amenity"="cafe"' in src and "yes|leashed" in src and "pet_shop|veterinary" in src and '"shop"="pet"' in src
