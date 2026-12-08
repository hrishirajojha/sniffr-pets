# iteration 3: mutual matching, Clerk chat, safety, demo mode, upload pet-check, admin, share/og, pack deck, events
import io
import os
import subprocess
import time
import uuid

import pytest
import requests
from dotenv import dotenv_values
from PIL import Image
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ENV = dotenv_values("/app/backend/.env")
mdb = MongoClient(ENV["MONGO_URL"])[ENV["DB_NAME"]]
ALICE, BOB, ADMIN, CAROL = ("alice+clerk_test@example.com", "bob+clerk_test@example.com",
                            "admin+clerk_test@example.com", "carol+clerk_test@example.com")
ALICE_DEV, BOB_DEV = "devalice0001", "devbob000001"
WAFFLE, NOODLE = open("/app/backend/tests/.pets").read().split()
MID = open("/app/backend/tests/.mid").read().strip()
PHOTO = mdb.pets.find_one({"id": WAFFLE})["photo_url"]
_TOK = {}


def tok(email):
    if email not in _TOK:
        _TOK[email] = subprocess.check_output(["python3", "/app/backend/tests/clerk_token.py", email]).decode().strip()
    return _TOK[email]


def H(email):
    return {"Authorization": f"Bearer {tok(email)}"}


def dev():
    return "TESTdev" + uuid.uuid4().hex[:16]


def mkpet(device, name="TEST_pet", owner="Tester"):
    r = requests.post(f"{API}/pets", json={"device_id": device, "name": name, "species": "dog", "age": 3, "breed": "mutt",
                                           "traits": _traits(),
                                           "looking_for": "playdate", "photo_url": PHOTO, "owner_name": owner, "bio": "test bio",
                                           "prompts": [{"q": "a", "a": "b"}] * 3})
    return r


_TR = []


def _traits():
    if not _TR:
        _TR.extend(["zoomies at 3am", "steals socks", "professional napper"])
    return list(_TR)


def swipe(device, target, action="sniff", swiper=None, demo=False):
    return requests.post(f"{API}/swipe", json={"device_id": device, "target_pet_id": target, "action": action,
                                               "swiper_pet_id": swiper, "demo": demo})


def cleanup(pets=(), devices=(), matches=()):
    for d in devices:
        mdb.swipes.delete_many({"device_id": d})
    for p in pets:
        mdb.pets.delete_one({"id": p})
        mdb.swipes.delete_many({"target_pet_id": p})
    for m in matches:
        mdb.matches.delete_one({"id": m})
        mdb.messages.delete_many({"match_id": m})
        mdb.blocks.delete_many({"match_id": m})
        mdb.reports.delete_many({"match_id": m})


# ---------- mutual matching ----------
class TestMutual:
    def test_mutual_and_guest(self):
        a, b, g = dev(), dev(), dev()
        pa, pb = mkpet(a, "TEST_A"), mkpet(b, "TEST_B")
        assert pa.status_code == 200, pa.text
        pa, pb = pa.json()["id"], pb.json()["id"]
        mids = []
        try:
            r1 = swipe(b, pa, "sniff", pb).json()
            assert r1["match"] is False
            r2 = swipe(a, pb, "sniff", pa).json()
            assert r2["match"] is True and r2["demo"] is False
            mids.append(r2["match_id"])
            rg = swipe(g, pa, "sniff").json()
            assert rg.get("needs_profile") is True and rg["match"] is False
            # owner_name required
            r = requests.post(f"{API}/pets", json={"device_id": a, "name": "x"})
            assert r.status_code == 422
            # 4th pet -> 400
            extra = [mkpet(a, f"TEST_x{i}").json()["id"] for i in range(2)]
            r4 = mkpet(a, "TEST_x4")
            assert r4.status_code == 400, r4.text
            cleanup(pets=extra)
        finally:
            cleanup(pets=[pa, pb], devices=[a, b, g], matches=mids)


# ---------- chat with Alice/Bob existing match (non-destructive) ----------
class TestChatAliceBob:
    sent = []

    @classmethod
    def setup_class(cls):
        mdb.ai_usage.delete_many({"owner": {"$in": [ALICE_DEV, BOB_DEV]}})

    @classmethod
    def teardown_class(cls):
        for i in cls.sent:
            mdb.messages.delete_one({"id": i})
        mdb.ai_usage.delete_many({"owner": {"$in": [ALICE_DEV, BOB_DEV]}})

    def test_link_inbox_thread(self):
        r = requests.post(f"{API}/me/link", json={"device_id": ALICE_DEV}, headers=H(ALICE))
        assert r.status_code == 200 and r.json()["owner_id"] == ALICE_DEV
        requests.post(f"{API}/me/link", json={"device_id": BOB_DEV}, headers=H(BOB))
        inbox = requests.get(f"{API}/inbox", headers=H(ALICE)).json()
        assert any(c["id"] == MID for c in inbox)
        t = requests.get(f"{API}/conversations/{MID}", headers=H(ALICE)).json()
        assert t["my_side"] == "a" and t["other_owner_name"] == "Bob" and isinstance(t["messages"], list)

    def test_auth_guards(self):
        assert requests.get(f"{API}/inbox").status_code == 401
        assert requests.get(f"{API}/conversations/{MID}").status_code == 401
        requests.post(f"{API}/me/link", json={"device_id": "TESTcarol" + uuid.uuid4().hex[:8]}, headers=H(CAROL))
        assert requests.get(f"{API}/conversations/{MID}", headers=H(CAROL)).status_code == 404
        assert requests.post(f"{API}/conversations/{MID}/messages", json={"text": "hi"}, headers=H(CAROL)).status_code == 404
        # demo device header on a real match -> 401
        assert requests.get(f"{API}/conversations/{MID}", headers={"X-Demo-Device": ALICE_DEV}).status_code == 401

    def test_send_mask_profanity_seen_react(self):
        r = requests.post(f"{API}/conversations/{MID}/messages", json={"text": "TEST_ call me 98765 43210 or a.b@x.com"}, headers=H(ALICE))
        assert r.status_code == 200, r.text
        m = r.json(); self.sent.append(m["id"])
        assert "98765" not in m["text"] and "a.b@x.com" not in m["text"] and m["text"].count("[hidden by sniffr]") == 2
        bad = requests.post(f"{API}/conversations/{MID}/messages", json={"text": "you shit"}, headers=H(ALICE))
        assert bad.status_code == 400 and "wholesome" in bad.json()["detail"]
        assert requests.post(f"{API}/conversations/{MID}/seen", headers=H(BOB)).status_code == 200
        assert mdb.messages.find_one({"id": m["id"]})["seen_at"]
        rx = requests.post(f"{API}/conversations/{MID}/messages/{m['id']}/react", json={"type": "paw"}, headers=H(BOB))
        assert rx.status_code == 200 and rx.json()["reactions"].get("b") == "paw"
        assert requests.post(f"{API}/conversations/{MID}/messages/{m['id']}/react", json={"type": "kiss"}, headers=H(BOB)).status_code == 422
        # prewritten -> as_pet tag without AI
        p = requests.post(f"{API}/conversations/{MID}/messages", json={"text": "TEST_ woof", "prewritten": True}, headers=H(ALICE)).json()
        self.sent.append(p["id"])
        assert p["as_pet"] is True and p["pet_name"] == "Waffle"

    def test_ai_helpers(self):
        r = requests.post(f"{API}/conversations/{MID}/messages", json={"text": "TEST_ we love the park", "as_pet": True}, headers=H(ALICE))
        assert r.status_code == 200, r.text
        self.sent.append(r.json()["id"])
        assert r.json()["as_pet"] is True
        ib = requests.post(f"{API}/conversations/{MID}/icebreakers", headers=H(ALICE))
        assert ib.status_code == 200 and len(ib.json()["chips"]) >= 1
        fl = requests.post(f"{API}/conversations/{MID}/flirt", headers=H(ALICE))
        assert fl.status_code == 200 and fl.json()["text"]


# ---------- safety on a fresh Alice<->Bob TEST match ----------
class TestSafety:
    def test_report_warn_date_block_unmatch(self):
        requests.post(f"{API}/me/link", json={"device_id": ALICE_DEV}, headers=H(ALICE))
        requests.post(f"{API}/me/link", json={"device_id": BOB_DEV}, headers=H(BOB))
        pa = mkpet(ALICE_DEV, "TEST_alicepet", "Alice").json()["id"]
        pb = mkpet(BOB_DEV, "TEST_bobpet", "Bob").json()["id"]
        mids = []
        try:
            swipe(BOB_DEV, pa, "sniff", pb)
            r = swipe(ALICE_DEV, pb, "treat", pa).json()
            assert r["match"] is True
            mid = r["match_id"]; mids.append(mid)
            # date card needs report
            assert requests.post(f"{API}/conversations/{mid}/date-card", headers=H(ALICE)).status_code == 400
            rep = requests.post(f"{API}/matches/{mid}/report", params={"device_id": ALICE_DEV})
            assert rep.status_code == 200, rep.text
            dc = requests.post(f"{API}/conversations/{mid}/date-card", headers=H(ALICE))
            assert dc.status_code == 200 and dc.json()["kind"] == "date" and dc.json()["status"] == "proposed"
            yes = requests.post(f"{API}/conversations/{mid}/messages/{dc.json()['id']}/date", json={"answer": "yes"}, headers=H(BOB))
            assert yes.status_code == 200 and "it's a date" in yes.json()["text"]
            dc2 = requests.post(f"{API}/conversations/{mid}/date-card", headers=H(ALICE)).json()
            an = requests.post(f"{API}/conversations/{mid}/messages/{dc2['id']}/date", json={"answer": "another"}, headers=H(BOB))
            assert an.status_code == 200 and an.json()["kind"] == "date"
            # report -> admin warn -> notice in /me for Bob
            assert requests.post(f"{API}/conversations/{mid}/report", json={"reason": "spam", "note": "TEST_"}, headers=H(ALICE)).status_code == 200
            assert requests.post(f"{API}/conversations/{mid}/report", json={"reason": "bogus"}, headers=H(ALICE)).status_code == 422
            rid = mdb.reports.find_one({"match_id": mid})["id"]
            reps = requests.get(f"{API}/admin/reports", headers=H(ADMIN))
            assert reps.status_code == 200 and any(x["id"] == rid and "messages" in x for x in reps.json())
            w = requests.post(f"{API}/admin/reports/{rid}/action", json={"action": "warn"}, headers=H(ADMIN))
            assert w.status_code == 200
            me = requests.get(f"{API}/me", headers=H(BOB)).json()
            assert any("friendly nudge" in n["text"] for n in me["notices"])
            # block -> Bob's pets leave Alice's deck; thread gone
            bl = requests.post(f"{API}/conversations/{mid}/block", headers=H(ALICE))
            assert bl.status_code == 200
            deck = requests.get(f"{API}/deck", params={"device_id": ALICE_DEV, "limit": 60}).json()
            assert not any(p["id"] in (NOODLE, pb) for p in deck)
            assert requests.get(f"{API}/conversations/{mid}", headers=H(ALICE)).status_code == 404
            assert requests.post(f"{API}/conversations/{mid}/messages", json={"text": "hi"}, headers=H(BOB)).status_code == 403
            blocks = requests.get(f"{API}/admin/blocks", headers=H(ADMIN)).json()
            assert any(b["match_id"] == mid for b in blocks)
        finally:
            mdb.users.update_one({"owner_id": BOB_DEV}, {"$pull": {"notices": {"text": {"$regex": "friendly nudge"}}}})
            cleanup(pets=[pa, pb], matches=mids)
            mdb.swipes.delete_many({"device_id": {"$in": [ALICE_DEV, BOB_DEV]}, "target_pet_id": {"$in": [pa, pb]}})

    def test_unmatch(self):
        pa = mkpet(ALICE_DEV, "TEST_alicepet2", "Alice").json()["id"]
        pb = mkpet(BOB_DEV, "TEST_bobpet2", "Bob").json()["id"]
        mids = []
        try:
            swipe(BOB_DEV, pa, "sniff", pb)
            mid = swipe(ALICE_DEV, pb, "sniff", pa).json()["match_id"]; mids.append(mid)
            assert requests.post(f"{API}/conversations/{mid}/unmatch", headers=H(BOB)).status_code == 200
            assert not any(c["id"] == mid for c in requests.get(f"{API}/inbox", headers=H(ALICE)).json())
        finally:
            cleanup(pets=[pa, pb], matches=mids)


# ---------- auto-hide after 3 reporters + admin actions ----------
class TestAutoHideAdmin:
    def test_autohide_and_actions(self):
        owner = dev()
        pid = mkpet(owner, "TEST_reported").json()["id"]
        devs = [dev() for _ in range(3)]
        mids = []
        try:
            for d in devs:
                m = {"id": "TEST" + uuid.uuid4().hex[:8], "a_owner": d, "a_pet": None, "b_owner": owner, "b_pet": pid, "demo": True,
                     "status": "active", "created_at": "2026-12-01T00:00:00+00:00", "unread": {}}
                mdb.matches.insert_one(dict(m)); mids.append(m["id"])
            for i, d in enumerate(devs):
                r = requests.post(f"{API}/conversations/{mids[i]}/report", json={"reason": "fake profile"}, headers={"X-Demo-Device": d})
                assert r.status_code == 200, r.text
                assert mdb.pets.find_one({"id": pid}).get("hidden", False) is (i == 2)
            rid = mdb.reports.find_one({"match_id": mids[0]})["id"]
            assert requests.post(f"{API}/admin/reports/{rid}/action", json={"action": "dismiss"}, headers=H(ADMIN)).status_code == 200
            assert mdb.pets.find_one({"id": pid})["hidden"] is False
            assert requests.post(f"{API}/admin/reports/{rid}/action", json={"action": "hide"}, headers=H(ADMIN)).status_code == 200
            assert mdb.pets.find_one({"id": pid})["hidden"] is True
            assert requests.post(f"{API}/admin/reports/{rid}/action", json={"action": "ban"}, headers=H(ADMIN)).status_code == 200
            assert mdb.matches.find_one({"id": mids[1]})["status"] == "closed"
            assert requests.post(f"{API}/admin/reports/{rid}/action", json={"action": "nuke"}, headers=H(ADMIN)).status_code == 422
        finally:
            cleanup(pets=[pid], matches=mids)

    def test_admin_guards(self):
        for path in ["/admin/reports", "/admin/blocks", "/admin/analytics", "/users"]:
            assert requests.get(f"{API}{path}").status_code == 401
            assert requests.get(f"{API}{path}", headers=H(ALICE)).status_code == 403
            r = requests.get(f"{API}{path}", headers=H(ADMIN))
            assert r.status_code == 200, path
        assert requests.post(f"{API}/cron/digest").status_code == 401
        assert requests.post(f"{API}/cron/digest", headers={"Authorization": "Bearer nope"}).status_code == 401


# ---------- demo mode ----------
class TestDemo:
    def test_demo_flow(self):
        d = dev()
        mids = []
        p = requests.post(f"{API}/demo/setup", json={"device_id": d}).json()
        try:
            assert p["name"] == "Waffles"
            assert requests.post(f"{API}/demo/setup", json={"device_id": d}).json()["id"] == p["id"]
            seeds = [x for x in requests.get(f"{API}/deck", params={"device_id": d}).json() if x.get("is_seed")]
            r1 = swipe(d, seeds[0]["id"], "sniff", p["id"], demo=True).json()
            assert r1["match"] is False
            r2 = swipe(d, seeds[1]["id"], "sniff", p["id"], demo=True).json()
            assert r2["match"] is True
            mid = r2["match_id"]; mids.append(mid)
            hd = {"X-Demo-Device": d}
            t = requests.get(f"{API}/conversations/{mid}", headers=hd).json()
            assert len(t["messages"]) == 3
            assert any(c["id"] == mid for c in requests.get(f"{API}/inbox", headers=hd).json())
            s = requests.post(f"{API}/conversations/{mid}/messages", json={"text": "TEST_ hello from the test"}, headers=hd).json()
            reply = None
            for _ in range(20):
                time.sleep(1)
                msgs = requests.get(f"{API}/conversations/{mid}", headers=hd).json()["messages"]
                reply = [m for m in msgs if m["side"] == "b" and m.get("ai") and m["created_at"] > s["created_at"]]
                if reply:
                    break
            assert reply, "no AI reply in 20s"
            assert next(m for m in msgs if m["id"] == s["id"])["seen_at"]
        finally:
            cleanup(pets=[p["id"]], devices=[d], matches=mids)


# ---------- upload pet check ----------
def _jpeg(path):
    im = Image.open(path).convert("RGB")
    im.thumbnail((800, 800))
    b = io.BytesIO(); im.save(b, "JPEG", quality=85)
    return b.getvalue()


class TestUpload:
    def test_person_rejected(self):
        r = requests.post(f"{API}/upload", files={"file": ("p.jpg", _jpeg("/tmp/person.jpg"), "image/jpeg")}, timeout=90)
        assert r.status_code == 422 and r.json()["detail"] == "sniffr is for pets only. show us the floof."

    def test_pet_upload_and_cutout(self):
        r = requests.post(f"{API}/upload", files={"file": ("d.jpg", _jpeg("/tmp/pet.jpg"), "image/jpeg")}, timeout=90)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["photo_url"].endswith(".webp") and d["upload_id"]
        assert requests.get(f"{BASE_URL}{d['photo_url']}").status_code == 200
        st = None
        for _ in range(45):
            st = requests.get(f"{API}/upload/{d['upload_id']}").json()
            if st["status"] != "processing":
                break
            time.sleep(2)
        mdb.uploads.delete_one({"id": d["upload_id"]})
        assert st["status"] == "done" and "/api/files/sniffr/cutouts/" in st["photo_url"] and st["photo_url"].endswith(".webp"), st


# ---------- share / og / packs / events ----------
class TestShare:
    def test_share_pet(self):
        r = requests.get(f"{API}/share/pet/seed01", allow_redirects=False)
        assert r.status_code == 200 and "og:image" in r.text and "twitter:card" in r.text and "/api/og/pet/seed01.png" in r.text
        img = requests.get(f"{API}/og/pet/seed01.png")
        assert img.headers["content-type"].startswith("image/png")
        assert Image.open(io.BytesIO(img.content)).size == (1200, 630)

    def test_share_match(self):
        r = requests.get(f"{API}/share/match/{MID}", allow_redirects=False)
        assert r.status_code == 200 and f"/api/og/match/{MID}.png" in r.text
        img = requests.get(f"{API}/og/match/{MID}.png")
        assert img.status_code == 200 and Image.open(io.BytesIO(img.content)).size == (1200, 630)
        assert requests.get(f"{API}/share/match/nope404").status_code == 404

    def test_pack_and_events(self):
        d = dev()
        r = requests.get(f"{API}/deck", params={"device_id": d, "pack": "india", "limit": 60}).json()
        assert len(r) == 12 and all(p.get("pack") == "india" for p in r)
        assert requests.get(f"{API}/deck", params={"device_id": d, "pack": "mars"}).status_code == 422
        assert requests.post(f"{API}/events", json={"name": "landing_visit"}).status_code == 200
        assert requests.post(f"{API}/events", json={"name": "share_clicked", "channel": "whatsapp"}).status_code == 200
        assert requests.post(f"{API}/events", json={"name": "hack"}).status_code == 422
