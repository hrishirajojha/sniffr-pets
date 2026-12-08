import asyncio
import logging
import os
import random
import secrets
import uuid
from contextlib import suppress
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import List, Optional, Literal

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Query, Response  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402
from pymongo import ASCENDING, DESCENDING, IndexModel  # noqa: E402
from pydantic import BaseModel, Field  # noqa: E402

import services  # noqa: E402
from seed_data import seed_pets, Q  # noqa: E402

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
logger = logging.getLogger("sniffr")
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')

INDEXES = {
    "pets": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("owner_device", ASCENDING)], name="owner"),
             IndexModel([("sniffs", DESCENDING)], name="sniffs")],
    "swipes": [IndexModel([("device_id", ASCENDING), ("target_pet_id", ASCENDING)], name="dev_target", unique=True),
               IndexModel([("created_at", DESCENDING)], name="created")],
    "matches": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("device_id", ASCENDING), ("created_at", DESCENDING)], name="dev")],
    "files": [IndexModel([("storage_path", ASCENDING)], name="path", unique=True)],
    "uploads": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
}

SPECIES = ["dog", "cat", "rabbit", "bird", "fish", "reptile", "other"]
TRAITS = ["zoomies at 3am", "steals socks", "professional napper", "scared of cucumbers", "barks at the delivery guy", "loves car rides",
          "judges you silently", "extremely food motivated", "sleeps on your face", "emotionally attached to one toy", "hates baths", "cuddle monster"]
LOOKING = ["playdate", "nap buddy", "partner in crime", "treat-sharing", "situationship"]
DISTANCES = ["2 backyards away", "1 squirrel chase away", "across the fence", "3 lamp posts away", "2 parks over",
             "a short zoomie away", "4 sniffs down the street", "the other side of the couch", "next door (sorry)"]
PUBLIC = {"_id": 0, "owner_device": 0}

app = FastAPI()
api = APIRouter(prefix="/api")


def now():
    return datetime.now(timezone.utc)


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    species: Literal["dog", "cat", "rabbit", "bird", "fish", "reptile", "other"]
    age: float = Field(ge=0, le=200)
    breed: Optional[str] = Field(default="", max_length=60)
    traits: List[str] = Field(min_length=3, max_length=3)
    looking_for: Literal["playdate", "nap buddy", "partner in crime", "treat-sharing", "situationship"]


class AiIn(ProfileIn):
    only_bio: bool = False


class PromptAns(BaseModel):
    q: str
    a: str = Field(max_length=200)


class PetIn(ProfileIn):
    device_id: str = Field(min_length=8, max_length=64)
    photo_url: str = Field(max_length=500)
    cutout: bool = False
    upload_id: Optional[str] = Field(default=None, max_length=40)
    bio: str = Field(min_length=1, max_length=300)
    prompts: List[PromptAns] = Field(min_length=3, max_length=3)


class SwipeIn(BaseModel):
    device_id: str = Field(min_length=8, max_length=64)
    swiper_pet_id: Optional[str] = None
    target_pet_id: str
    action: Literal["pass", "sniff", "treat"]


# ---------- AI ----------
@api.post("/ai/profile")
async def ai_profile(body: AiIn):
    bad = [t for t in body.traits if t not in TRAITS]
    if bad:
        raise HTTPException(400, "unknown trait")
    if body.only_bio:
        spec = '{"bio": "exactly two short lines separated by \\n, max 110 characters total, in the pet\'s voice"}'
    else:
        spec = ('{"bio": "exactly two short lines separated by \\n, max 110 characters total, in the pet\'s voice", '
                '"fear": "answer to \'my most irrational fear\', max 70 chars", '
                '"attracted": "answer to \'i\'m weirdly attracted to\', max 70 chars", '
                '"get_along": "answer to \'we\'ll get along if\', max 70 chars"}')
    prompt = (f"write a dating profile for this pet, first person as the pet.\n{services.pet_desc(body.model_dump())}\n"
              f"style examples: 'has never had a bad day. ever. it's honestly concerning.' / 'i will knock your phone off the table and maintain eye contact.'\n"
              f"make it specific to the species and traits. do not restate the name, age or the trait list literally; show the personality instead. variation seed {random.randint(1, 99999)}.\nreturn JSON: {spec}")
    try:
        data = await services.llm_json(services.VOICE, prompt)
    except Exception as e:
        logger.error("ai_profile failed: %s", e)
        raise HTTPException(502, "the ai is chasing its tail. try again.")
    out = {"bio": str(data.get("bio", "")).strip().lower()}
    if not body.only_bio:
        out["prompts"] = [{"q": Q[0], "a": str(data.get("fear", "")).lower()}, {"q": Q[1], "a": str(data.get("attracted", "")).lower()},
                          {"q": Q[2], "a": str(data.get("get_along", "")).lower()}]
    return out


# ---------- uploads ----------
BG_TASKS = set()


async def add_file(path: str, ctype: str):
    await db.files.update_one({"storage_path": path}, {"$setOnInsert": {"storage_path": path, "content_type": ctype, "is_deleted": False,
                                                                         "created_at": now().isoformat()}}, upsert=True)


async def run_cutout(uid: str, jpg: bytes):
    try:
        path = await asyncio.to_thread(services.make_cutout, uid, jpg)
        await add_file(path, "image/png")
        url = f"/api/files/{path}"
        await db.uploads.update_one({"id": uid}, {"$set": {"status": "done", "photo_url": url, "cutout": True}})
        await db.pets.update_many({"upload_id": uid}, {"$set": {"photo_url": url, "cutout": True}})
    except Exception as e:
        logger.warning("bg removal fallback: %s", e)
        await db.uploads.update_one({"id": uid}, {"$set": {"status": "failed"}})


@api.post("/upload")
async def upload(file: UploadFile = File(...)):
    if not (file.content_type or "").startswith("image/"):
        raise HTTPException(400, "please upload an image")
    raw = await file.read()
    if len(raw) > 12 * 1024 * 1024:
        raise HTTPException(413, "image too big (12mb max)")
    try:
        uid, jpg, orig = await asyncio.to_thread(services.save_original, raw)
    except Exception as e:
        logger.error("upload failed: %s", e)
        raise HTTPException(400, "couldn't read that image")
    await add_file(orig, "image/jpeg")
    url = f"/api/files/{orig}"
    await db.uploads.insert_one({"id": uid, "status": "processing", "photo_url": url, "cutout": False, "created_at": now().isoformat()})
    task = asyncio.create_task(run_cutout(uid, jpg))
    BG_TASKS.add(task)
    task.add_done_callback(BG_TASKS.discard)
    return {"upload_id": uid, "photo_url": url, "cutout": False, "status": "processing"}


@api.get("/upload/{uid}")
async def upload_status(uid: str):
    u = await db.uploads.find_one({"id": uid}, {"_id": 0})
    if not u:
        raise HTTPException(404, "upload not found")
    return u


@api.get("/files/{path:path}")
async def files(path: str):
    rec = await db.files.find_one({"storage_path": path, "is_deleted": False})
    if not rec:
        raise HTTPException(404, "not found")
    data, ctype = await asyncio.to_thread(services.get_object, path)
    return Response(content=data, media_type=rec.get("content_type", ctype), headers={"Cache-Control": "public, max-age=31536000, immutable"})


# ---------- pets ----------
@api.post("/pets")
async def create_pet(body: PetIn):
    if any(t not in TRAITS for t in body.traits):
        raise HTTPException(400, "unknown trait")
    if not (body.photo_url.startswith("/api/files/sniffr/")):
        raise HTTPException(400, "photo must be uploaded first")
    doc = body.model_dump()
    doc.update({"id": secrets.token_urlsafe(6).replace("-", "x").replace("_", "z"), "owner_device": doc.pop("device_id"),
                "name": body.name.strip(), "age": int(body.age) if float(body.age).is_integer() else body.age,
                "distance": random.choice(DISTANCES), "is_seed": False, "sniffs": 0, "super_treats": 0, "matches": 0,
                "seed_weekly": 0, "created_at": now().isoformat()})
    if body.upload_id:
        up = await db.uploads.find_one({"id": body.upload_id}, {"_id": 0})
        if not up:
            doc["upload_id"] = None
        elif up["status"] == "done":
            doc.update({"photo_url": up["photo_url"], "cutout": True})
    await db.pets.insert_one(doc)
    if doc.get("upload_id") and not doc["cutout"]:  # cutout may have finished during insert
        up = await db.uploads.find_one({"id": doc["upload_id"]}, {"_id": 0})
        if up and up["status"] == "done":
            await db.pets.update_one({"id": doc["id"]}, {"$set": {"photo_url": up["photo_url"], "cutout": True}})
    return await get_pet_public(doc["id"], body.device_id)


async def get_pet_public(pid: str, device_id: Optional[str] = None):
    doc = await db.pets.find_one({"id": pid}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "pet not found")
    owner = doc.pop("owner_device", None)
    doc["is_owner"] = bool(device_id and owner == device_id)
    return doc


@api.get("/pets/mine")
async def my_pets(device_id: str):
    return await db.pets.find({"owner_device": device_id}, PUBLIC).sort("created_at", -1).to_list(20)


@api.get("/pets/{pid}")
async def get_pet(pid: str, device_id: Optional[str] = None):
    return await get_pet_public(pid, device_id)


@api.get("/deck")
async def deck(device_id: str, limit: int = Query(30, ge=1, le=60), pack: Optional[Literal["desi"]] = None):
    seen = await db.swipes.distinct("target_pet_id", {"device_id": device_id})
    q = {"id": {"$nin": seen}, "owner_device": {"$ne": device_id}}
    if pack:
        q["pack"] = pack
    users = await db.pets.find({**q, "is_seed": False}, PUBLIC).sort("created_at", -1).to_list(limit)
    seeds = await db.pets.find({**q, "is_seed": True}, PUBLIC).to_list(60)
    random.shuffle(seeds)
    random.shuffle(users)
    out, ui = [], 0
    for i, s in enumerate(seeds):  # sprinkle real pets in every ~3 cards
        out.append(s)
        if i % 2 == 1 and ui < len(users):
            out.append(users[ui]); ui += 1
    out.extend(users[ui:])
    return out[:limit]


@api.get("/stats")
async def stats():
    return {"pets": await db.pets.count_documents({}), "sniffs": await db.swipes.count_documents({"action": {"$ne": "pass"}})}


# ---------- swipes & matches ----------
@api.post("/swipe")
async def swipe(body: SwipeIn):
    target = await db.pets.find_one({"id": body.target_pet_id}, {"_id": 0, "id": 1, "owner_device": 1})
    if not target:
        raise HTTPException(404, "pet not found")
    if target.get("owner_device") == body.device_id:
        raise HTTPException(400, "you can't swipe on your own pet (we know, they're perfect)")
    swiper = None
    if body.swiper_pet_id:
        swiper = await db.pets.find_one({"id": body.swiper_pet_id, "owner_device": body.device_id}, {"_id": 0, "id": 1})
    try:
        await db.swipes.insert_one({"device_id": body.device_id, "swiper_pet_id": swiper["id"] if swiper else None,
                                    "target_pet_id": body.target_pet_id, "action": body.action, "created_at": now()})
    except Exception:
        return {"already": True, "match": False}
    inc = {"sniffs": 1} if body.action == "sniff" else {"super_treats": 1} if body.action == "treat" else {}
    is_match = body.action == "treat" or (body.action == "sniff" and random.random() < 1 / 3)
    result = {"already": False, "match": False}
    if is_match:
        inc["matches"] = 1
        m = {"id": uuid.uuid4().hex[:12], "device_id": body.device_id, "my_pet_id": swiper["id"] if swiper else None,
             "pet_id": body.target_pet_id, "via": body.action, "report": None, "chat": [], "created_at": now().isoformat()}
        await db.matches.insert_one(m)
        if swiper:
            await db.pets.update_one({"id": swiper["id"]}, {"$inc": {"matches": 1}})
        result.update({"match": True, "match_id": m["id"], "match_count": await db.matches.count_documents({"device_id": body.device_id})})
    if inc:
        await db.pets.update_one({"id": body.target_pet_id}, {"$inc": inc})
    return result


MYSTERY = {"id": None, "name": "mystery guest", "species": "unknown", "age": "?", "breed": "", "traits": ["judges you silently"],
           "looking_for": "playdate", "bio": "no profile yet. pure vibes.", "photo_url": None, "cutout": False}


async def load_match(mid: str, device_id: str):
    m = await db.matches.find_one({"id": mid}, {"_id": 0})
    if not m:
        raise HTTPException(404, "match not found")
    pet = await db.pets.find_one({"id": m["pet_id"]}, PUBLIC)
    mine = await db.pets.find_one({"id": m["my_pet_id"]}, PUBLIC) if m.get("my_pet_id") else None
    is_owner = m.pop("device_id") == device_id
    return {"match": m, "pet": pet, "my_pet": mine or MYSTERY, "is_owner": is_owner}


@api.get("/matches")
async def matches(device_id: str):
    ms = await db.matches.find({"device_id": device_id}, {"_id": 0, "device_id": 0}).sort("created_at", -1).to_list(100)
    ids = list({m["pet_id"] for m in ms} | {m["my_pet_id"] for m in ms if m.get("my_pet_id")})
    pets = {p["id"]: p for p in await db.pets.find({"id": {"$in": ids}}, PUBLIC).to_list(200)}
    return [{"match": m, "pet": pets.get(m["pet_id"]), "my_pet": pets.get(m.get("my_pet_id")) or MYSTERY} for m in ms]


@api.get("/matches/{mid}")
async def get_match(mid: str, device_id: str = ""):
    return await load_match(mid, device_id)


def clamp(v, lo=0, hi=100):
    try:
        return max(lo, min(hi, int(v)))
    except Exception:
        return 50


def desi_hint(a, b, desi):
    if desi or a.get("pack") == "desi" or b.get("pack") == "desi":
        return ("set it in an indian neighbourhood: chai tapri at 6am, society park, kirana store, terrace, gully cricket, "
                "marine drive, local train platform etc. light hinglish words are welcome (yaar, tapri, gully) but keep it readable.\n")
    return ""


@api.post("/matches/{mid}/report")
async def report(mid: str, device_id: str = "", desi: bool = False):
    data = await load_match(mid, device_id)
    if data["match"].get("report"):
        return data
    if not data["is_owner"]:
        raise HTTPException(403, "only the matcher can generate this report")
    lock = await db.matches.update_one({"id": mid, "report": None, "generating": {"$ne": True}}, {"$set": {"generating": True}})
    if lock.modified_count == 0:
        for _ in range(45):
            await asyncio.sleep(1)
            m = await db.matches.find_one({"id": mid}, {"_id": 0, "report": 1, "generating": 1})
            if m.get("report"):
                data["match"]["report"] = m["report"]
                return data
            if not m.get("generating"):
                break
        raise HTTPException(503, "report still cooking. try again in a sec.")
    a, b = data["my_pet"], data["pet"]
    prompt = (f"write a funny compatibility report for two pets who just matched.\npet A (the swiper): {services.pet_desc(a)}\n"
              f"pet B: {services.pet_desc(b)}\nreference the species, traits and quirks specifically.\n{desi_hint(a, b, desi)}"
              'return JSON: {"overall": integer 55-99, "bars": {"zoomies_sync": 0-100, "nap_compatibility": 0-100, '
              '"snack_sharing": 0-100, "chaos_level": 0-100}, "green_flags": ["max 60 chars", "max 60 chars"], '
              '"red_flag": "max 55 chars, e.g. will eat your homework. literally.", '
              '"first_date": "max 110 chars, specific, e.g. splash zone at the park, 7am, bring 3 tennis balls, they\'ll lose 2", '
              '"verdict": "max 55 chars, e.g. dangerously compatible. hide the sofa cushions."}')
    try:
        r = await services.llm_json(services.VOICE, prompt)
        bars = r.get("bars") or {}
        rep = {"overall": clamp(r.get("overall"), 1, 100),
               "bars": {k: clamp(bars.get(k)) for k in ["zoomies_sync", "nap_compatibility", "snack_sharing", "chaos_level"]},
               "green_flags": [str(x).lower() for x in (r.get("green_flags") or [])][:2],
               "red_flag": str(r.get("red_flag", "")).lower(), "first_date": str(r.get("first_date", "")).lower(),
               "verdict": str(r.get("verdict", "")).lower()}
    except Exception as e:
        logger.error("report failed: %s", e)
        await db.matches.update_one({"id": mid}, {"$set": {"generating": False}})
        raise HTTPException(502, "the ai got distracted by a squirrel. try again.")
    await db.matches.update_one({"id": mid}, {"$set": {"report": rep, "generating": False}})
    data["match"]["report"] = rep
    return data


VIBES = {"smooth": "suave, confident, a little cheesy", "chaotic": "unhinged energy, zero chill, very wholesome",
         "shy": "nervous, awkward, adorable over-explaining", "dramatic": "soap-opera intensity over tiny things"}


class ChatIn(BaseModel):
    device_id: str = Field(min_length=8, max_length=64)
    vibe: Literal["smooth", "chaotic", "shy", "dramatic"] = "smooth"
    desi: bool = False


@api.post("/matches/{mid}/chat")
async def chat(mid: str, body: ChatIn):
    data = await load_match(mid, body.device_id)
    if not data["is_owner"]:
        raise HTTPException(403, "only the matcher can start this chat")
    lines = data["match"].get("chat") or []
    if len(lines) >= 24:
        raise HTTPException(400, "they've said everything. time for the first date.")
    lock = await db.matches.update_one({"id": mid, "chatting": {"$ne": True}}, {"$set": {"chatting": True}})
    if lock.modified_count == 0:
        raise HTTPException(409, "they're still typing…")
    a, b = data["my_pet"], data["pet"]
    so_far = "\n".join(f"{a['name'] if x['from'] == 'me' else b['name']}: {x['text']}" for x in lines[-8:]) or "(nothing yet, this is the opener)"
    prompt = (f"two pets just matched on sniffr and are swapping pickup lines before their first date.\n"
              f"pet A: {services.pet_desc(a)}\npet B: {services.pet_desc(b)}\nconversation so far:\n{so_far}\n"
              f"write the next 4 messages, alternating, starting with pet A. vibe: {VIBES[body.vibe]}. each max 90 chars, "
              f"in that pet's own voice, using their species and quirks. pickup-line flavoured, never crude.\n"
              f"{desi_hint(a, b, body.desi)}"
              'return JSON: {"lines": ["pet A line", "pet B line", "pet A line", "pet B line"]}')
    try:
        r = await services.llm_json(services.VOICE, prompt)
        new = [{"from": "me" if i % 2 == 0 else "them", "text": str(t).strip().lower(), "vibe": body.vibe}
               for i, t in enumerate((r.get("lines") or [])[:4]) if str(t).strip()]
        if not new:
            raise ValueError("empty")
    except Exception as e:
        logger.error("chat failed: %s", e)
        await db.matches.update_one({"id": mid}, {"$set": {"chatting": False}})
        raise HTTPException(502, "they both got distracted by a squirrel. try again.")
    await db.matches.update_one({"id": mid}, {"$push": {"chat": {"$each": new}}, "$set": {"chatting": False}})
    return {"chat": lines + new}


@api.get("/leaderboard")
async def leaderboard():
    since = now() - timedelta(days=7)
    agg = await db.swipes.aggregate([{"$match": {"created_at": {"$gte": since}, "action": {"$in": ["sniff", "treat"]}}},
                                     {"$group": {"_id": "$target_pet_id", "n": {"$sum": 1}}}]).to_list(500)
    weekly = {a["_id"]: a["n"] for a in agg}
    pets = await db.pets.find({"$or": [{"is_seed": True}, {"id": {"$in": list(weekly)}}]}, PUBLIC).to_list(600)
    for p in pets:
        p["weekly_sniffs"] = p.get("seed_weekly", 0) + weekly.get(p["id"], 0)
    pets.sort(key=lambda p: -p["weekly_sniffs"])
    return pets[:10]


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
                   allow_methods=["*"], allow_headers=["*"])


async def ensure_indexes():
    for coll, models in INDEXES.items():
        for m in models:
            try:
                await db[coll].create_indexes([m])
            except Exception as exc:
                logger.error("index %s.%s: %s", coll, m.document["name"], exc)


async def seed():
    for p in seed_pets():
        stat = {k: p.pop(k) for k in ["sniffs", "super_treats", "matches"]}
        await db.pets.update_one({"id": p["id"]}, {"$set": p, "$setOnInsert": {**stat, "created_at": now().isoformat()}}, upsert=True)


@app.on_event("startup")
async def startup():
    await seed()
    app.state.index_task = asyncio.create_task(ensure_indexes())
    with suppress(Exception):
        await asyncio.to_thread(services.init_storage)


@app.on_event("shutdown")
async def shutdown():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
