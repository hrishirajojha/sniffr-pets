# Shared fixtures: seed park/geo caches so tests never depend on live Overpass/Nominatim/open-meteo
import os
import sys
import uuid
from datetime import datetime, timezone

import pytest
from dotenv import dotenv_values
from pymongo import MongoClient

sys.path.insert(0, "/app/backend")
if not os.environ.get("REACT_APP_BACKEND_URL"):
    os.environ["REACT_APP_BACKEND_URL"] = dotenv_values("/app/frontend/.env")["REACT_APP_BACKEND_URL"]

ENV = dotenv_values("/app/backend/.env")
TLAT, TLON = -45.50, -120.00  # empty ocean cell used as the "test city"


def fake_places(lat, lon):
    return [
        {"name": "TEST Dog Run", "kind": "dog_park", "dog_park": True, "lat": lat + 0.004, "lon": lon + 0.004, "km": 0.5, "distance": "under 1 km", "vibe": "zoomies approved"},
        {"name": "TEST Paw Cafe", "kind": "cafe", "dog_park": False, "lat": lat - 0.006, "lon": lon + 0.002, "km": 0.7, "distance": "under 1 km", "vibe": "certified nap spot"},
        {"name": "TEST Vet Clinic", "kind": "pet_spot", "dog_park": False, "lat": lat + 0.01, "lon": lon - 0.01, "km": 1.4, "distance": "~1 km", "vibe": "pigeons to judge"},
        {"name": "TEST Green Park", "kind": "park", "dog_park": False, "lat": lat - 0.012, "lon": lon - 0.008, "km": 1.6, "distance": "~2 km", "vibe": "good sniffing grass"},
        {"name": "TEST Lake Park", "kind": "park", "dog_park": False, "lat": lat + 0.02, "lon": lon + 0.015, "km": 2.4, "distance": "~2 km", "vibe": "excellent puddles"},
    ]


GEO = {
    "fwd:milan": {"lat": 45.4642, "lon": 9.19, "area": "Milan", "city": "Milan", "country": "IT"},
    "fwd:bengaluru": {"lat": 12.9719, "lon": 77.5937, "area": "Bengaluru", "city": "Bengaluru", "country": "IN"},
    "fwd:koramangala": {"lat": 12.9352, "lon": 77.6245, "area": "Koramangala", "city": "Bengaluru", "country": "IN"},
    "rev:51.51,-0.13": {"area": "Soho", "city": "London", "country": "GB", "src": "nominatim"},
    "rev:12.97,77.59": {"area": "Shivajinagar", "city": "Bengaluru", "country": "IN", "src": "nominatim"},
    "rev:45.46,9.19": {"area": "Brera", "city": "Milan", "country": "IT", "src": "nominatim"},
}


@pytest.fixture(scope="session", autouse=True)
def seeded_caches():
    db = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]
    at = datetime.now(timezone.utc).isoformat()
    docs = []
    for i in range(-15, 16):
        for j in range(-25, 26):
            la, lo = round(TLAT + i / 100, 2), round(TLON + j / 100, 2)
            pl = fake_places(la, lo)
            docs.append({"key": f"{la:.2f},{lo:.2f}", "parks": [p for p in pl if p["kind"] in ("park", "dog_park")][:3], "at": at, "test": True})
            docs.append({"key": f"places:{la:.2f},{lo:.2f}", "parks": pl, "at": at, "test": True})
    docs.append({"key": "-30.00,-140.00", "parks": [], "at": at, "test": True})
    from pymongo import UpdateOne
    db.park_cache.bulk_write([UpdateOne({"key": d["key"]}, {"$set": d}, upsert=True) for d in docs])
    for k, v in GEO.items():
        db.geo_cache.update_one({"key": k}, {"$set": {"val": v, "at": at}, "$setOnInsert": {"key": k, "test": True}}, upsert=True)
    yield  # kept after the run: parallel workers share these docs; they only cover an empty ocean cell + real-looking geo answers


def pytest_configure(config):
    # one id per run, inherited by xdist workers through the environment
    if not hasattr(config, "workerinput"):
        os.environ["SNIFFR_TEST_RUN"] = uuid.uuid4().hex[:8]


def pytest_sessionfinish(session, exitstatus):
    # controller only: revert ratings/paws made by THIS run's devices; parallel runs keep their data
    if hasattr(session.config, "workerinput"):
        return
    run = "^TEST" + os.environ["SNIFFR_TEST_RUN"]
    db = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]
    for r in db.ratings.find({"device_id": {"$regex": run}}):
        db.pets.update_one({"id": r["pet_id"]}, {"$inc": {"rating_sum": -r["paws"] * r.get("w", 1), "rating_w": -r.get("w", 1), "rating_n": -1}})
    db.ratings.delete_many({"device_id": {"$regex": run}})
    db.paws.delete_many({"device_id": {"$regex": run}})
    db.devices.delete_many({"id": {"$regex": run}})
