# sniffr backend regression tests: deck, swipe/match, report (AI), ai profile, upload, pets, leaderboard, files
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
IMG = "/tmp/dog.jpg"


def dev():
    return "TESTdev" + uuid.uuid4().hex[:16]


PROFILE = {"name": "TEST_Biscuit", "species": "dog", "age": 3, "breed": "corgi",
           "traits": ["zoomies at 3am", "steals socks", "cuddle monster"], "looking_for": "playdate"}


@pytest.fixture(scope="module")
def s():
    return requests.Session()


# ---------- deck ----------
class TestDeck:
    def test_deck_returns_seeds(self, s):
        r = s.get(f"{API}/deck", params={"device_id": dev()})
        assert r.status_code == 200
        d = r.json()
        assert isinstance(d, list) and len(d) >= 30
        ids = [p["id"] for p in d]
        assert len([i for i in ids if i.startswith("seed")]) == 30
        assert all("_id" not in p and "owner_device" not in p for p in d)
        p = d[0]
        for k in ["id", "name", "species", "age", "bio", "traits", "prompts", "photo_url", "distance"]:
            assert k in p

    def test_deck_requires_device(self, s):
        assert s.get(f"{API}/deck").status_code == 422

    def test_deck_excludes_swiped(self, s):
        d = dev()
        r = s.post(f"{API}/swipe", json={"device_id": d, "target_pet_id": "seed05", "action": "pass"})
        assert r.status_code == 200 and r.json()["match"] is False
        ids = [p["id"] for p in s.get(f"{API}/deck", params={"device_id": d}).json()]
        assert "seed05" not in ids


# ---------- swipe & matches ----------
class TestSwipe:
    def test_treat_always_matches_and_duplicate(self, s):
        d = dev()
        before = s.get(f"{API}/pets/seed07").json()
        r = s.post(f"{API}/swipe", json={"device_id": d, "target_pet_id": "seed07", "action": "treat"})
        assert r.status_code == 200
        j = r.json()
        assert j["match"] is True and isinstance(j["match_id"], str) and j["match_count"] == 1
        after = s.get(f"{API}/pets/seed07").json()
        assert after["super_treats"] == before["super_treats"] + 1
        assert after["matches"] == before["matches"] + 1
        dup = s.post(f"{API}/swipe", json={"device_id": d, "target_pet_id": "seed07", "action": "treat"}).json()
        assert dup["already"] is True and dup["match"] is False
        ms = s.get(f"{API}/matches", params={"device_id": d}).json()
        assert len(ms) == 1 and ms[0]["match"]["id"] == j["match_id"] and ms[0]["pet"]["id"] == "seed07"
        assert ms[0]["my_pet"]["name"] == "mystery guest"
        g = s.get(f"{API}/matches/{j['match_id']}", params={"device_id": d}).json()
        assert g["is_owner"] is True and g["pet"]["id"] == "seed07"

    def test_sniff_match_rate_roughly_third(self, s):
        d = dev()
        n = 0
        for i in range(1, 25):
            r = s.post(f"{API}/swipe", json={"device_id": d, "target_pet_id": f"seed{i:02d}", "action": "sniff"}).json()
            n += r["match"]
        assert 1 <= n <= 18, n

    def test_swipe_unknown_pet_404(self, s):
        r = s.post(f"{API}/swipe", json={"device_id": dev(), "target_pet_id": "nope_xx", "action": "sniff"})
        assert r.status_code == 404

    def test_swipe_bad_action_422(self, s):
        r = s.post(f"{API}/swipe", json={"device_id": dev(), "target_pet_id": "seed01", "action": "like"})
        assert r.status_code == 422

    def test_match_404(self, s):
        assert s.get(f"{API}/matches/doesnotexist").status_code == 404

    def test_report_non_owner_403(self, s):
        d = dev()
        mid = s.post(f"{API}/swipe", json={"device_id": d, "target_pet_id": "seed09", "action": "treat"}).json()["match_id"]
        r = s.post(f"{API}/matches/{mid}/report", params={"device_id": dev()})
        assert r.status_code == 403


# ---------- leaderboard / files ----------
class TestMisc:
    def test_leaderboard(self, s):
        r = s.get(f"{API}/leaderboard")
        assert r.status_code == 200
        d = r.json()
        assert len(d) == 10
        ws = [p["weekly_sniffs"] for p in d]
        assert ws == sorted(ws, reverse=True)
        assert all("owner_device" not in p for p in d)

    def test_files_404(self, s):
        assert s.get(f"{API}/files/sniffr/uploads/nothing.jpg").status_code == 404

    def test_pet_404(self, s):
        assert s.get(f"{API}/pets/not_a_pet").status_code == 404

    def test_upload_rejects_non_image(self, s):
        r = s.post(f"{API}/upload", files={"file": ("a.txt", b"hello", "text/plain")})
        assert r.status_code == 400

    def test_pets_rejects_external_photo(self, s):
        r = s.post(f"{API}/pets", json={**PROFILE, "device_id": dev(), "photo_url": "https://evil.com/x.jpg", "bio": "hi",
                                       "prompts": [{"q": "a", "a": "b"}] * 3})
        assert r.status_code == 400

    def test_ai_profile_bad_trait(self, s):
        r = s.post(f"{API}/ai/profile", json={**PROFILE, "traits": ["a", "b", "c"]})
        assert r.status_code == 400

    def test_ai_profile_two_traits_422(self, s):
        r = s.post(f"{API}/ai/profile", json={**PROFILE, "traits": ["steals socks", "cuddle monster"]})
        assert r.status_code == 422


# ---------- full flow: upload -> ai -> create -> owner/visitor -> treat -> report ----------
class TestFullFlow:
    def test_flow(self, s):
        owner, visitor = dev(), dev()
        with open(IMG, "rb") as fh:
            up = s.post(f"{API}/upload", files={"file": ("dog.jpg", fh, "image/jpeg")}, timeout=180)
        assert up.status_code == 200, up.text
        u = up.json()
        assert u["photo_url"].startswith("/api/files/sniffr/")
        print("cutout:", u["cutout"])
        f = s.get(f"{BASE_URL}{u['photo_url']}")
        assert f.status_code == 200 and f.headers["content-type"].startswith("image/")

        ai = s.post(f"{API}/ai/profile", json={**PROFILE, "only_bio": False}, timeout=90)
        assert ai.status_code == 200, ai.text
        a = ai.json()
        assert len(a["bio"]) > 5 and len(a["prompts"]) == 3 and all(p["a"] for p in a["prompts"])
        print("bio:", a["bio"])

        cr = s.post(f"{API}/pets", json={**PROFILE, "device_id": owner, "photo_url": u["photo_url"], "cutout": u["cutout"],
                                         "bio": a["bio"], "prompts": a["prompts"]})
        assert cr.status_code == 200, cr.text
        pet = cr.json()
        pid = pet["id"]
        print("pet id:", pid)
        assert pet["is_owner"] is True and pet["sniffs"] == 0 and "owner_device" not in pet

        assert s.get(f"{API}/pets/{pid}", params={"device_id": visitor}).json()["is_owner"] is False
        mine = s.get(f"{API}/pets/mine", params={"device_id": owner}).json()
        assert [p["id"] for p in mine] == [pid]

        # owner cannot swipe own pet; own pet not in own deck; appears in visitor deck
        assert s.post(f"{API}/swipe", json={"device_id": owner, "target_pet_id": pid, "action": "sniff"}).status_code == 400
        assert pid not in [p["id"] for p in s.get(f"{API}/deck", params={"device_id": owner}).json()]
        assert pid in [p["id"] for p in s.get(f"{API}/deck", params={"device_id": visitor}).json()]

        # visitor sniff increments
        s.post(f"{API}/swipe", json={"device_id": visitor, "target_pet_id": pid, "action": "sniff"})
        s.post(f"{API}/swipe", json={"device_id": dev(), "target_pet_id": pid, "action": "treat"})
        p2 = s.get(f"{API}/pets/{pid}", params={"device_id": owner}).json()
        assert p2["sniffs"] == 1 and p2["super_treats"] == 1 and p2["matches"] >= 1

        # owner swipes as pet with treat -> report
        m = s.post(f"{API}/swipe", json={"device_id": owner, "swiper_pet_id": pid, "target_pet_id": "seed03", "action": "treat"}).json()
        assert m["match"] is True
        rep = s.post(f"{API}/matches/{m['match_id']}/report", params={"device_id": owner}, timeout=120)
        assert rep.status_code == 200, rep.text
        d = rep.json()
        assert d["my_pet"]["id"] == pid
        r = d["match"]["report"]
        print("report:", r)
        assert 1 <= r["overall"] <= 100 and set(r["bars"]) == {"zoomies_sync", "nap_compatibility", "snack_sharing", "chaos_level"}
        assert len(r["green_flags"]) == 2 and r["red_flag"] and r["first_date"] and r["verdict"]
        # cached
        again = s.post(f"{API}/matches/{m['match_id']}/report", params={"device_id": owner}).json()
        assert again["match"]["report"] == r
        # leaderboard reflects user pet weekly sniffs
        assert s.get(f"{API}/pets/{pid}").json()["matches"] >= 1
