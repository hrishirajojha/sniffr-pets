# iteration 2: instant stickers (async cutout), bhalu/desi deck, match chat, mystery guest, desi report
import os
import time
import uuid
import threading

import pytest
import requests
from pymongo import MongoClient
from dotenv import dotenv_values

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ENV = dotenv_values("/app/backend/.env")
mdb = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]
DESI_NAMES = {"Bhalu", "Sheru", "Kaalu", "Rani", "Chotu", "Motu", "Laddoo", "Mithu", "Tiger", "Bunty", "Rocky", "Kalia"}
CREATED = {"pets": [], "matches": [], "uploads": []}


def dev():
    return "TESTdev" + uuid.uuid4().hex[:16]


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    for mid in CREATED["matches"]:
        mdb.matches.delete_one({"id": mid})
    for pid in CREATED["pets"]:
        mdb.pets.delete_one({"id": pid})


def treat(device, target, swiper=None):
    r = requests.post(f"{API}/swipe", json={"device_id": device, "target_pet_id": target, "action": "treat", "swiper_pet_id": swiper})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["match"] is True
    CREATED["matches"].append(d["match_id"])
    return d["match_id"]


# ---- bhalu / desi deck ----
class TestDesiDeck:
    def test_deck_desi_only(self):
        r = requests.get(f"{API}/deck", params={"device_id": dev(), "pack": "desi"})
        assert r.status_code == 200
        pets = r.json()
        assert all(p.get("pack") == "desi" for p in pets)
        names = {p["name"] for p in pets if p.get("is_seed")}
        assert names == DESI_NAMES, names
        assert len([p for p in pets if p.get("is_seed")]) == 12
        assert all("_id" not in p and "owner_device" not in p for p in pets)

    def test_deck_bad_pack_422(self):
        r = requests.get(f"{API}/deck", params={"device_id": dev(), "pack": "xyz"})
        assert r.status_code == 422

    def test_everyone_deck_contains_both(self):
        pets = requests.get(f"{API}/deck", params={"device_id": dev(), "limit": 60}).json()
        assert any(p.get("pack") == "desi" for p in pets)
        assert any(p.get("pack") != "desi" for p in pets)


# ---- instant sticker upload ----
class TestInstantUpload:
    def test_upload_async_cutout_and_pet_swap(self):
        with open("/tmp/dog.jpg", "rb") as f:
            t0 = time.time()
            r = requests.post(f"{API}/upload", files={"file": ("dog.jpg", f, "image/jpeg")}, timeout=60)
            elapsed = time.time() - t0
        assert r.status_code == 200, r.text
        d = r.json()
        print(f"upload took {elapsed:.2f}s")
        assert d["status"] == "processing" and d["cutout"] is False
        assert d["photo_url"].startswith("/api/files/sniffr/uploads/") and d["photo_url"].endswith(".jpg")
        assert elapsed < 8
        uid = d["upload_id"]
        st = requests.get(f"{API}/upload/{uid}").json()
        assert st["status"] in ("processing", "done")
        # save pet immediately before cutout completes
        device = dev()
        body = {"name": "TEST_Sticker", "species": "dog", "age": 3, "breed": "", "traits": ["steals socks", "hates baths", "cuddle monster"],
                "looking_for": "playdate", "device_id": device, "photo_url": d["photo_url"], "cutout": False, "upload_id": uid,
                "bio": "test bio\nline two", "prompts": [{"q": "a", "a": "b"}] * 3}
        p = requests.post(f"{API}/pets", json=body)
        assert p.status_code == 200, p.text
        pet = p.json()
        CREATED["pets"].append(pet["id"])
        assert pet["is_owner"] is True
        # wait for cutout
        final = None
        for _ in range(45):
            final = requests.get(f"{API}/upload/{uid}").json()
            if final["status"] != "processing":
                break
            time.sleep(2)
        print("upload final", final)
        assert final["status"] == "done", final
        assert final["cutout"] is True and final["photo_url"].startswith("/api/files/sniffr/cutouts/") and final["photo_url"].endswith(".png")
        g = requests.get(f"{API}/pets/{pet['id']}").json()
        assert g["photo_url"] == final["photo_url"] and g["cutout"] is True
        img = requests.get(f"{BASE_URL}{final['photo_url']}")
        assert img.status_code == 200 and img.headers["content-type"].startswith("image/png")

    def test_upload_status_404(self):
        assert requests.get(f"{API}/upload/nope123").status_code == 404

    def test_pet_bad_upload_id_ignored(self):
        with open("/tmp/dog.jpg", "rb") as f:
            d = requests.post(f"{API}/upload", files={"file": ("dog.jpg", f, "image/jpeg")}, timeout=60).json()
        body = {"name": "TEST_BadUid", "species": "cat", "age": 1, "traits": ["steals socks", "hates baths", "cuddle monster"],
                "looking_for": "playdate", "device_id": dev(), "photo_url": d["photo_url"], "upload_id": "doesnotexist",
                "bio": "x", "prompts": [{"q": "a", "a": "b"}] * 3}
        p = requests.post(f"{API}/pets", json=body)
        assert p.status_code == 200
        CREATED["pets"].append(p.json()["id"])
        assert p.json()["upload_id"] is None


# ---- mystery guest + chat ----
class TestChat:
    def test_guest_match_is_mystery_guest(self):
        device = dev()
        mid = treat(device, "desi01")
        d = requests.get(f"{API}/matches/{mid}", params={"device_id": device}).json()
        assert d["my_pet"]["name"] == "mystery guest"
        assert d["is_owner"] is True
        assert d["match"]["chat"] == []

    def test_chat_validation(self):
        device = dev()
        mid = treat(device, "desi02")
        assert requests.post(f"{API}/matches/{mid}/chat", json={"device_id": dev(), "vibe": "smooth"}).status_code == 403
        assert requests.post(f"{API}/matches/nomatch000/chat", json={"device_id": device, "vibe": "smooth"}).status_code == 404
        assert requests.post(f"{API}/matches/{mid}/chat", json={"device_id": device, "vibe": "flirty"}).status_code == 422

    def test_chat_cap_24(self):
        device = dev()
        mid = treat(device, "desi03")
        mdb.matches.update_one({"id": mid}, {"$set": {"chat": [{"from": "me" if i % 2 == 0 else "them", "text": "x", "vibe": "shy"} for i in range(24)]}})
        r = requests.post(f"{API}/matches/{mid}/chat", json={"device_id": device, "vibe": "shy"})
        assert r.status_code == 400

    def test_chat_generate_and_409_and_desi_report(self):
        device = dev()
        mid = treat(device, "desi04")
        res = {}

        def call(k):
            res[k] = requests.post(f"{API}/matches/{mid}/chat", json={"device_id": device, "vibe": "chaotic", "desi": True}, timeout=90)

        t1 = threading.Thread(target=call, args=("a",)); t1.start()
        time.sleep(1.5)
        call("b")
        t1.join()
        codes = sorted([res["a"].status_code, res["b"].status_code])
        print("chat codes", codes, res["b"].text[:200])
        assert codes == [200, 409], codes
        ok = res["a"] if res["a"].status_code == 200 else res["b"]
        chat = ok.json()["chat"]
        print("CHAT:", chat)
        assert len(chat) == 4
        assert [c["from"] for c in chat] == ["me", "them", "me", "them"]
        assert all(c["vibe"] == "chaotic" and c["text"] for c in chat)
        g = requests.get(f"{API}/matches/{mid}", params={"device_id": device}).json()
        assert len(g["match"]["chat"]) == 4
        # desi report (1 LLM call)
        rep = requests.post(f"{API}/matches/{mid}/report", params={"device_id": device}, timeout=90)
        assert rep.status_code == 200, rep.text
        fd = rep.json()["match"]["report"]["first_date"]
        print("FIRST DATE:", fd)
        kws = ["chai", "tapri", "society", "kirana", "terrace", "gully", "marine", "train", "yaar", "chowk", "auto", "samosa", "parle", "biscuit"]
        assert any(k in fd for k in kws), fd
