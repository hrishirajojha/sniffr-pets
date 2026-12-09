# Upload + cutout pipeline in-process with fal, object storage, the pet check and Mongo all mocked: cannot flake
import asyncio
import io
import sys

import pytest
from PIL import Image
from starlette.datastructures import Headers, UploadFile

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402

load_dotenv("/app/backend/.env")
import server  # noqa: E402
import services  # noqa: E402
from fastapi import HTTPException  # noqa: E402


class _Coll:
    def __init__(self):
        self.docs = []

    def _hit(self, d, q):
        return all(d.get(k) == v for k, v in q.items())

    async def insert_one(self, doc):
        self.docs.append(dict(doc))

    async def find_one(self, q, proj=None):
        return next((dict(d) for d in self.docs if self._hit(d, q)), None)

    async def update_one(self, q, upd, upsert=False):
        d = next((d for d in self.docs if self._hit(d, q)), None)
        if d is None and upsert:
            d = dict(q); self.docs.append(d)
            d.update(upd.get("$setOnInsert", {}))
        if d is not None:
            d.update(upd.get("$set", {}))

    async def update_many(self, q, upd):
        for d in self.docs:
            if self._hit(d, q):
                d.update(upd["$set"])


class _Db:
    def __init__(self):
        self.uploads, self.files, self.pets = _Coll(), _Coll(), _Coll()


def _img(mode="RGB", size=(400, 300), fill=(200, 150, 90)):
    b = io.BytesIO()
    Image.new(mode, size, fill).save(b, "PNG" if mode == "RGBA" else "JPEG")
    return b.getvalue()


def _cutout_png(empty=False):
    im = Image.new("RGBA", (400, 300), (0, 0, 0, 0))
    if not empty:
        im.paste((180, 120, 60, 255), (80, 50, 320, 260))
    b = io.BytesIO(); im.save(b, "PNG")
    return b.getvalue()


class _Resp:
    def __init__(self, content):
        self.content = content

    def raise_for_status(self):
        pass


@pytest.fixture
def env(monkeypatch):
    db, stored = _Db(), {}
    state = {"verdict": "pet", "empty": False}

    async def check_pet(jpg):
        return state["verdict"]

    def put_object(path, data, ctype):
        stored[path] = (data, ctype)
        return {"path": path}

    monkeypatch.setattr(server, "db", db)
    monkeypatch.setattr(services, "check_pet", check_pet)
    monkeypatch.setattr(services, "put_object", put_object)
    monkeypatch.setattr(services, "remove_background", lambda data_url, timeout_s=55: "https://fal.test/cut.png")
    monkeypatch.setattr(services.requests, "get", lambda url, timeout=15: _Resp(_cutout_png(state["empty"])))
    return db, stored, state


def _upload(data, ctype="image/jpeg"):
    async def go():
        f = UploadFile(file=io.BytesIO(data), filename="d.jpg", headers=Headers({"content-type": ctype}))
        out = await server.upload(f)
        await asyncio.gather(*list(server.BG_TASKS))
        return out
    return asyncio.run(go())


def test_pet_upload_and_cutout(env):
    db, stored, _ = env
    out = _upload(_img())
    assert out["status"] == "processing" and out["photo_url"].endswith(".webp") and out["upload_id"]
    orig = out["photo_url"].removeprefix("/api/files/")
    assert stored[orig][1] == "image/webp"
    u = db.uploads.docs[0]
    assert u["status"] == "done" and u["cutout"] is True
    assert u["photo_url"] == f"/api/files/sniffr/cutouts/{out['upload_id']}.webp"
    cut = Image.open(io.BytesIO(stored[u["photo_url"].removeprefix("/api/files/")][0]))
    assert cut.format == "WEBP" and cut.size == (240, 210)  # cropped to the alpha bbox
    assert {d["storage_path"] for d in db.files.docs} == {orig, u["photo_url"].removeprefix("/api/files/")}


def test_empty_cutout_falls_back(env):
    db, _, state = env
    state["empty"] = True
    out = _upload(_img())
    u = db.uploads.docs[0]
    assert u["status"] == "failed" and u["cutout"] is False and u["photo_url"] == out["photo_url"]


def test_person_rejected(env):
    db, stored, state = env
    state["verdict"] = "person"
    with pytest.raises(HTTPException) as e:
        _upload(_img())
    assert e.value.status_code == 422 and e.value.detail == "sniffr is for pets only. show us the floof."
    assert not stored and not db.uploads.docs


def test_non_image_rejected(env):
    with pytest.raises(HTTPException) as e:
        _upload(b"hello", "text/plain")
    assert e.value.status_code == 400
