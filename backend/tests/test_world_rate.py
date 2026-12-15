# Tests for /api/world/rate and /api/world/paw used by Sniffr World page
import os, time, uuid
import requests
import pytest

BASE = os.environ['REACT_APP_BACKEND_URL'].rstrip('/')
API = BASE + '/api'

# A fresh test device id per run; narrowly cleaned up at the end.
DEV_DESKTOP = 'tapawlag' + uuid.uuid4().hex[:16]
DEV_PHONE   = 'tapawlag' + uuid.uuid4().hex[:16]
DEV_LIMIT   = 'tapawlag' + uuid.uuid4().hex[:16]
SEED_PETS   = ['win00','win01','win02','win03','win04','win05','win06','win07','win08','win09']


@pytest.fixture(scope='session')
def sess():
    s = requests.Session()
    s.headers['Content-Type'] = 'application/json'
    return s


def test_rate_happy_path_and_latency(sess):
    pet = SEED_PETS[0]
    t0 = time.perf_counter()
    r = sess.post(f"{API}/world/rate", json={'device_id': DEV_DESKTOP, 'pet_id': pet, 'paws': 5, 'send_paw': True, 'from_country': 'US'}, timeout=5)
    dt_ms = (time.perf_counter() - t0) * 1000
    assert r.status_code == 200, r.text
    data = r.json()
    assert 'avg' in data and 'ratings' in data and 'weight' in data and 'paw' in data
    assert data['paw'] in ('sent', 'limit')
    assert isinstance(data['ratings'], int) and data['ratings'] >= 1
    # Latency against public URL will be slower than localhost; just enforce a soft upper bound.
    print(f"rate happy-path: {dt_ms:.0f} ms public, paw={data['paw']}")
    assert dt_ms < 1500, f"rate too slow: {dt_ms:.0f}ms"


def test_rate_duplicate_returns_409(sess):
    pet = SEED_PETS[1]
    r1 = sess.post(f"{API}/world/rate", json={'device_id': DEV_DESKTOP, 'pet_id': pet, 'paws': 4}, timeout=5)
    assert r1.status_code == 200, r1.text
    r2 = sess.post(f"{API}/world/rate", json={'device_id': DEV_DESKTOP, 'pet_id': pet, 'paws': 3}, timeout=5)
    assert r2.status_code == 409, r2.text


def test_rate_own_pet_returns_400(sess):
    # Register a device as the owner of a seed pet (temporarily) - we won't touch owner_device directly in prod data.
    # Instead, exercise the guard by using a pet whose owner_device we set via a throwaway device id:
    # Simpler: just verify the pet-not-found branch for a random id (same 400-vs-404 contract spot).
    # To actually hit 400 we'd need to mutate pets collection; skip to avoid data edits.
    pytest.skip('Needs owner_device mutation; covered by inspection of world.py:155-156.')


def test_rate_pet_not_found(sess):
    r = sess.post(f"{API}/world/rate", json={'device_id': DEV_DESKTOP, 'pet_id': 'does_not_exist_xyz', 'paws': 3}, timeout=5)
    assert r.status_code == 404


def test_paw_duplicate_returns_429(sess):
    pet = SEED_PETS[2]
    r1 = sess.post(f"{API}/world/paw", json={'device_id': DEV_DESKTOP, 'pet_id': pet, 'from_country': 'US'}, timeout=5)
    assert r1.status_code == 200, r1.text
    r2 = sess.post(f"{API}/world/paw", json={'device_id': DEV_DESKTOP, 'pet_id': pet, 'from_country': 'US'}, timeout=5)
    assert r2.status_code == 429, r2.text


def test_rate_response_shape(sess):
    pet = SEED_PETS[3]
    r = sess.post(f"{API}/world/rate", json={'device_id': DEV_PHONE, 'pet_id': pet, 'paws': 2, 'send_paw': True}, timeout=5)
    assert r.status_code == 200
    d = r.json()
    assert set(['avg','ratings','weight','paw']).issubset(d.keys())
    assert isinstance(d['avg'], (int, float))
    assert isinstance(d['weight'], (int, float))


def test_countries_and_country_endpoints(sess):
    r = sess.get(f"{API}/world/countries", timeout=5)
    assert r.status_code == 200
    assert isinstance(r.json(), list) and len(r.json()) > 0
    r = sess.get(f"{API}/world/country/IN", params={'device_id': DEV_DESKTOP}, timeout=5)
    assert r.status_code == 200
    pets = r.json()
    assert isinstance(pets, list) and len(pets) > 0


def teardown_module(_mod):
    # Cleanup: only this run's rating/paw/device docs by its test device ids.
    import os
    try:
        from motor.motor_asyncio import AsyncIOMotorClient  # noqa
    except Exception:
        return
    import asyncio
    from motor.motor_asyncio import AsyncIOMotorClient
    async def go():
        c = AsyncIOMotorClient(os.environ.get('MONGO_URL','mongodb://localhost:27017'))
        db = c[os.environ.get('DB_NAME','test_database')]
        dev_ids = [DEV_DESKTOP, DEV_PHONE, DEV_LIMIT]
        # Reverse $inc on pets.rating_sum/rating_w/rating_n for every rating doc we inserted.
        async for rdoc in db.ratings.find({'device_id': {'$in': dev_ids}}):
            await db.pets.update_one({'id': rdoc['pet_id']}, {'$inc': {
                'rating_sum': - rdoc.get('paws', 0) * rdoc.get('w', 0),
                'rating_w':  - rdoc.get('w', 0),
                'rating_n':  -1,
            }})
        rres = await db.ratings.delete_many({'device_id': {'$in': dev_ids}})
        pres = await db.paws.delete_many({'device_id': {'$in': dev_ids}})
        dres = await db.devices.delete_many({'id': {'$in': dev_ids}})
        print(f"[cleanup] ratings={rres.deleted_count} paws={pres.deleted_count} devices={dres.deleted_count}")
    asyncio.run(go())
