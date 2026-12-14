import json
import asyncio
import hashlib
import logging
import os
import random
import re
import secrets
import uuid

import requests
from contextlib import suppress
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import List, Optional, Literal

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Query, Response  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402
from pymongo import ASCENDING, DESCENDING, IndexModel  # noqa: E402
from pydantic import BaseModel, Field  # noqa: E402

import services  # noqa: E402
from seed_data import seed_pets, Q  # noqa: E402
from core import client, db, logger, track, PUBLIC, NOT_TEST, clean_text as core_clean  # noqa: E402
from clerk_auth import clerk_router  # noqa: E402
import chat  # noqa: E402
import core  # noqa: E402
import admin  # noqa: E402
import parks  # noqa: E402
import places  # noqa: E402
import geo  # noqa: E402
import world  # noqa: E402
import hooks  # noqa: E402
from packs import PACKS, date_hint  # noqa: E402

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')

INDEXES = {
    "pets": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("owner_device", ASCENDING)], name="owner"),
             IndexModel([("sniffs", DESCENDING)], name="sniffs")],
    "swipes": [IndexModel([("device_id", ASCENDING), ("target_pet_id", ASCENDING)], name="dev_target", unique=True),
               IndexModel([("created_at", DESCENDING)], name="created")],
    "matches": [IndexModel([("id", ASCENDING)], name="id", unique=True), IndexModel([("a_owner", ASCENDING)], name="a_owner"),
                IndexModel([("b_owner", ASCENDING)], name="b_owner")],
    "files": [IndexModel([("storage_path", ASCENDING)], name="path", unique=True)],
    "uploads": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "messages": [IndexModel([("match_id", ASCENDING), ("created_at", ASCENDING)], name="match_time"),
                 IndexModel([("sender_owner", ASCENDING), ("created_at", DESCENDING)], name="sender_time")],
    "users": [IndexModel([("user_id", ASCENDING)], name="uid", unique=True), IndexModel([("owner_id", ASCENDING)], name="owner")],
    "events": [IndexModel([("day", ASCENDING), ("name", ASCENDING), ("channel", ASCENDING)], name="day_name", unique=True)],
    "cron_runs": [IndexModel([("run_id", ASCENDING)], name="run", unique=True)],
    "ai_usage": [IndexModel([("owner", ASCENDING), ("day", ASCENDING)], name="owner_day", unique=True)],
}

SPECIES = ["dog", "cat", "rabbit", "bird", "fish", "reptile", "other"]
TRAITS = ["zoomies at 3am", "steals socks", "professional napper", "scared of cucumbers", "barks at the delivery guy", "loves car rides",
          "judges you silently", "extremely food motivated", "sleeps on your face", "emotionally attached to one toy", "hates baths", "cuddle monster"]
LOOKING = ["playdate", "nap buddy", "partner in crime", "treat-sharing", "situationship"]
DISTANCES = ["2 backyards away", "1 squirrel chase away", "across the fence", "3 lamp posts away", "2 parks over",
             "a short zoomie away", "4 sniffs down the street", "the other side of the couch", "next door (sorry)"]

app = FastAPI()
api = APIRouter(prefix="/api")


def now():
    return datetime.now(timezone.utc)


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    species: Literal["dog", "cat", "rabbit", "bird", "fish", "reptile", "other"]
    age: float = Field(ge=0, le=200)
    breed: Optional[str] = Field(default="", max_length=60)
    traits: List[str] = Field(default_factory=list, max_length=3)
    looking_for: Literal["playdate", "nap buddy", "partner in crime", "treat-sharing", "situationship"] = "playdate"


class AiIn(ProfileIn):
    only_bio: bool = False


class PromptAns(BaseModel):
    q: str
    a: str = Field(max_length=200)


class Crop(BaseModel):
    focalX: float = Field(ge=0, le=1)
    focalY: float = Field(ge=0, le=1)
    zoom: float = Field(ge=1, le=3)
    rotation: Literal[0, 90, 180, 270] = 0


class PetIn(ProfileIn):
    crop: Optional[Crop] = None
    device_id: str = Field(min_length=8, max_length=64)
    photo_url: str = Field(max_length=500)
    owner_name: str = Field(default="their human", min_length=1, max_length=30)
    upload_id: Optional[str] = Field(default=None, max_length=40)
    bio: str = Field(default="", max_length=300)
    prompts: List[PromptAns] = Field(default_factory=list, max_length=3)
    frame: Optional[int] = Field(default=None, ge=1, le=9)
    motto: str = Field(default="", max_length=80)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lon: Optional[float] = Field(default=None, ge=-180, le=180)
    area: Optional[str] = Field(default=None, max_length=80)
    country: Optional[str] = Field(default=None, max_length=3)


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
        await add_file(path, "image/webp")
        url = f"/api/files/{path}"
        await db.uploads.update_one({"id": uid}, {"$set": {"status": "done", "photo_url": url, "cutout": True}})
        await db.pets.update_many({"upload_id": uid}, {"$set": {"photo_url": url, "cutout": True}})
    except Exception as e:
        logger.warning("bg removal fallback: %s", e)
        await db.uploads.update_one({"id": uid}, {"$set": {"status": "failed"}})
        await db.pets.update_many({"upload_id": uid}, {"$set": {"cutout_failed": True}})


FILE_CACHE: dict = {}


@api.post("/upload")
async def upload(file: UploadFile = File(...)):
    if not (file.content_type or "").startswith("image/"):
        raise HTTPException(400, "please upload an image")
    raw = await file.read()
    if len(raw) > 12 * 1024 * 1024:
        raise HTTPException(413, "image too big (12mb max)")
    try:
        jpg = await asyncio.to_thread(services.normalize, raw)
    except Exception as e:
        logger.error("upload failed: %s", e)
        raise HTTPException(400, "couldn't read that image")
    await chat.ensure_pet_photo(jpg)
    luma = await asyncio.to_thread(services.luma, jpg)
    uid, jpg, orig = await asyncio.to_thread(services.save_original, jpg)
    await add_file(orig, "image/webp")
    await add_file(services.thumb_path(orig), "image/webp")
    url = f"/api/files/{orig}"
    await db.uploads.insert_one({"id": uid, "status": "done", "photo_url": url, "orig_path": orig, "cutout": False, "photo_luma": luma, "created_at": now().isoformat()})
    return {"upload_id": uid, "photo_url": url, "cutout": False, "status": "done"}


class OwnerIn(BaseModel):
    device_id: str = Field(min_length=8, max_length=64)


class SettingsIn(OwnerIn):
    crop: Optional[Crop] = None
    name: Optional[str] = Field(default=None, min_length=1, max_length=40)
    breed: Optional[str] = Field(default=None, max_length=60)
    age: Optional[float] = Field(default=None, ge=0, le=200)
    motto: Optional[str] = Field(default=None, max_length=80)
    fav_park: Optional[str] = Field(default=None, max_length=60)
    traits: Optional[List[str]] = Field(default=None, max_length=3)
    photo2: Optional[str] = Field(default=None, max_length=200)
    photo2_crop: Optional[Crop] = None
    show_distance: Optional[bool] = None
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lon: Optional[float] = Field(default=None, ge=-180, le=180)
    area: Optional[str] = Field(default=None, max_length=80)
    country: Optional[str] = Field(default=None, max_length=3)


@api.post("/pets/{pid}/settings")
async def pet_settings(pid: str, body: SettingsIn):
    p = await db.pets.find_one({"id": pid, "owner_device": body.device_id}, {"_id": 0, "id": 1, "photo_url": 1})
    if not p:
        raise HTTPException(404, "pet not found")
    upd = {}
    if body.photo2 == "":
        upd.update({"photos": [p["photo_url"]], "photo2_crop": None})
    elif body.photo2 is not None:
        if body.photo2 == p["photo_url"] or not await db.uploads.find_one({"photo_url": body.photo2}, {"_id": 1}):
            raise HTTPException(400, "upload a different photo first")
        upd.update({"photos": [p["photo_url"], body.photo2], "photo2_crop": body.photo2_crop.model_dump() if body.photo2_crop else None})
    if body.show_distance is not None:
        upd["show_distance"] = body.show_distance
    if body.crop is not None:
        upd["crop"] = body.crop.model_dump()
    for k in ("name", "breed", "motto", "fav_park"):
        v = getattr(body, k)
        if v is not None:
            upd[k] = core_clean(v.strip())
    if body.age is not None:
        upd["age"] = int(body.age) if float(body.age).is_integer() else body.age
    if body.traits is not None:
        upd["traits"] = list({t.lower(): t for t in reversed([core_clean(t.strip()) for t in body.traits if t.strip()])}.values())[::-1]
    if body.area is not None and body.lat is None:
        upd["area"] = core_clean(body.area.strip())
    if body.lat is not None and body.lon is not None:
        upd.update({"loc": {"lat": geo.r2(body.lat), "lon": geo.r2(body.lon)}, "area": body.area, "country": body.country})
    if upd:
        await db.pets.update_one({"id": pid}, {"$set": upd})
    return await get_pet_public(pid, body.device_id)


@api.get("/upload/{uid}")
async def upload_status(uid: str):
    u = await db.uploads.find_one({"id": uid}, {"_id": 0})
    if not u:
        raise HTTPException(404, "upload not found")
    return u


@api.get("/files/{path:path}")
async def files(path: str, w: Optional[int] = None):
    rec = await db.files.find_one({"storage_path": path, "is_deleted": False})
    if not rec:
        raise HTTPException(404, "not found")
    if w and not path.endswith("_t.webp"):
        # small version for cards and lists; made once for photos uploaded before thumbnails existed
        tp = services.thumb_path(path)
        trec = await db.files.find_one({"storage_path": tp, "is_deleted": False})
        if not trec:
            try:
                data, _ = await asyncio.to_thread(services.get_object, path)
                await asyncio.to_thread(lambda: services.put_object(tp, services.to_webp(data, services.THUMB), "image/webp"))
                await add_file(tp, "image/webp")
                trec = {"content_type": "image/webp"}
            except Exception as e:
                logger.warning("thumbnail failed %s: %s", path, e)
        if trec:
            path, rec = tp, trec
    hit = FILE_CACHE.get(path)
    if hit is None:
        try:
            hit = await asyncio.to_thread(services.get_object, path)
        except Exception as e:
            logger.warning("file fetch failed %s: %s", path, e)
            raise HTTPException(502, "image temporarily unavailable")
        if len(hit[0]) < 2_000_000:
            FILE_CACHE[path] = hit
            while len(FILE_CACHE) > 300:
                FILE_CACHE.pop(next(iter(FILE_CACHE)))
    data, ctype = hit
    return Response(content=data, media_type=rec.get("content_type", ctype), headers={"Cache-Control": "public, max-age=31536000, immutable"})


# ---------- pets ----------
@api.post("/pets")
async def create_pet(body: PetIn):
    if any(not t.strip() or len(t) > 40 for t in body.traits):
        raise HTTPException(400, "quirks must be 1 to 40 characters")
    if not (body.photo_url.startswith("/api/files/sniffr/")):
        raise HTTPException(400, "photo must be uploaded first")
    if await db.pets.count_documents({"owner_device": body.device_id, "demo": {"$ne": True}}) >= 3:
        raise HTTPException(400, "3 pets max per human. that's already a lot of zoomies.")
    doc = body.model_dump()
    lat, lon = doc.pop("lat"), doc.pop("lon")
    if lat is not None and lon is not None:
        doc["loc"] = {"lat": geo.r2(lat), "lon": geo.r2(lon)}
    doc["show_distance"] = True
    doc["traits"] = list({t.lower(): t for t in reversed([core_clean(t.strip()) for t in body.traits])}.values())[::-1]
    doc["motto"] = core_clean(body.motto.strip())
    doc["bio"] = body.bio.strip() or doc["motto"] or "new around here. come say hi."
    doc["frame"] = body.frame or random.randint(1, 9)
    doc["owner_name"] = body.owner_name.strip().split(" ")[0]
    doc.update({"id": secrets.token_urlsafe(6).replace("-", "x").replace("_", "z"), "owner_device": doc.pop("device_id"),
                "name": body.name.strip(), "age": int(body.age) if float(body.age).is_integer() else body.age,
                "distance": random.choice(DISTANCES), "is_seed": False, "sniffs": 0, "super_treats": 0, "matches": 0,
                "seed_weekly": 0, "created_at": now().isoformat()})
    if body.upload_id:
        up = await db.uploads.find_one({"id": body.upload_id}, {"_id": 0})
        if not up:
            doc["upload_id"] = None
        elif up.get("photo_luma") is not None:
            doc["photo_luma"] = up["photo_luma"]
    doc["photos"] = [doc["photo_url"]]
    first = not await core.has_pet(body.device_id)
    await db.pets.insert_one(doc)
    if first:
        await promote_saved(body.device_id, doc["id"])
    await track("profile_created")
    return await get_pet_public(doc["id"], body.device_id)


async def get_pet_public(pid: str, device_id: Optional[str] = None):
    doc = await db.pets.find_one({"id": pid, "deleted": {"$ne": True}}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "pet not found")
    owner = doc.pop("owner_device", None)
    doc.pop("loc", None)
    doc["is_owner"] = bool(device_id and owner == device_id)
    week = await db.swipes.count_documents({"target_pet_id": pid, "action": {"$in": ["sniff", "treat"]}, "created_at": {"$gte": now() - timedelta(days=7)}})
    doc["weekly_sniffs"] = doc.get("seed_weekly", 0) + week
    t = await db.treats.find_one({"owner": owner}, {"_id": 0, "badges": 1}) if owner else None
    earned = set((t or {}).get("badges") or [])
    if doc.get("sniffs", 0) > 0:
        earned.add("first-sniff")
    if doc.get("matches", 0) > 0:
        earned.add("first-match")
    doc["badges"] = sorted(earned)
    if doc["is_owner"]:
        doc["chats"] = await db.matches.count_documents({"$or": [{"a_pet": pid}, {"b_pet": pid}], "last_message": {"$exists": True}})
    return doc


@api.get("/pets/mine")
async def my_pets(device_id: str):
    return await db.pets.find({"owner_device": device_id, "deleted": {"$ne": True}}, PUBLIC).sort("created_at", -1).to_list(20)


@api.get("/pets/{pid}")
async def get_pet(pid: str, device_id: Optional[str] = None):
    return await get_pet_public(pid, device_id)


def near_list(pets, lat, lon, radius):
    out = []
    for p in pets:
        pos = geo.pet_pos(p, lat, lon)
        p.pop("loc", None)
        if not pos:
            if radius >= geo.CITY_KM and not p.get("country_pet"):
                p["near"] = None
                out.append((9999.0, p, None))
            continue
        km = geo.km_between(lat, lon, pos[0], pos[1])
        if km > radius:
            continue
        p["km_sort"] = km
        p["near"] = geo.bucket(km) if p.get("show_distance", True) else None
        out.append((km, p, pos))
    out.sort(key=lambda x: x[0])
    return out


DECK_PROJ = {"_id": 0, "owner_device": 0}


@api.get("/deck")
async def deck(device_id: str, limit: int = Query(30, ge=1, le=60), pack: Optional[str] = None,
               lat: Optional[float] = Query(None, ge=-90, le=90), lon: Optional[float] = Query(None, ge=-180, le=180),
               radius: float = Query(geo.CITY_KM, gt=0, le=geo.CITY_KM), species: Optional[Literal["dog", "cat", "bunny", "other"]] = None,
               looking: Optional[Literal["playdate", "nap buddy", "partner in crime", "treat-sharing", "situationship"]] = None):
    seen = await db.swipes.distinct("target_pet_id", {"device_id": device_id})
    bl = await db.blocks.find({"$or": [{"blocker": device_id}, {"blocked": device_id}]}, {"_id": 0}).to_list(500)
    owners = [b["blocked"] if b["blocker"] == device_id else b["blocker"] for b in bl]
    pets_bl = [b.get("blocked_pet") for b in bl if b["blocker"] == device_id and b.get("blocked_pet")]
    q = {"id": {"$nin": seen + pets_bl}, "owner_device": {"$nin": [device_id] + [o for o in owners if o]}, "hidden": {"$ne": True}, "country_pet": {"$ne": True},
         "name": NOT_TEST}
    if pack:
        if pack not in PACKS:
            raise HTTPException(422, "unknown pack")
        q["pack"] = pack
    if species in ("bunny", "other"):
        q["species"] = "other"
        q["breed"] = {"$regex": "rabbit|bunn", "$options": "i"} if species == "bunny" else {"$not": re.compile("rabbit|bunn", re.I)}
    elif species:
        q["species"] = species
    if looking:
        q["looking_for"] = looking
    if lat is not None and lon is not None:
        pets = await db.pets.find({**q, "country_pet": {"$ne": True}}, DECK_PROJ).to_list(400)
        res = near_list(pets, geo.r2(lat), geo.r2(lon), radius)
        for _, p, _ in res:
            p.pop("km_sort", None)
        return [p for _, p, _ in res][:limit]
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


@api.get("/map")
async def pet_map(device_id: str, lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180),
                  radius: float = Query(geo.CITY_KM, gt=0, le=geo.CITY_KM), species: Optional[Literal["dog", "cat"]] = None):
    lat, lon = geo.r2(lat), geo.r2(lon)
    q = {"hidden": {"$ne": True}, "country_pet": {"$ne": True}, "show_distance": {"$ne": False}, "owner_device": {"$ne": device_id}, "name": NOT_TEST}
    if species:
        q["species"] = species
    pets = await db.pets.find(q, DECK_PROJ).to_list(400)
    seen = set(await db.swipes.distinct("target_pet_id", {"device_id": device_id}))
    bubbles = []
    for km, p, pos in [x for x in near_list(pets, lat, lon, radius) if x[2]][:60]:
        blat, blon = geo.fuzz(p["id"], *pos)
        fkm = geo.km_between(lat, lon, blat, blon)
        bubbles.append({"id": p["id"], "name": p["name"], "species": p["species"], "photo_url": p["photo_url"], "crop": p.get("crop"), "cutout": p.get("cutout", False),
                        "age": p.get("age"), "breed": p.get("breed"), "traits": (p.get("traits") or [])[:3], "motto": p.get("motto") or p.get("bio"), "frame": p.get("frame"),
                        "away": "under 1 km away" if fkm < 1 else f"~{fkm:.1f} km away", "seen": p["id"] in seen,
                        "is_seed": p.get("is_seed", False), "near": p["near"], "lat": round(blat, 4), "lon": round(blon, 4), "radius_m": 500})
    return {"center": {"lat": lat, "lon": lon}, "pets": bubbles}


@api.get("/stats")
async def stats():
    return {"pets": await db.pets.count_documents({}), "sniffs": await db.swipes.count_documents({"action": {"$ne": "pass"}})}


# ---------- swipes & matches ----------
class SwipeIn2(SwipeIn):
    demo: bool = False


async def promote_saved(owner: str, pet_id: str):
    """The profile is done: sniffs saved while petless turn into matches (super treats first, at most 3)."""
    saved = await db.swipes.find({"device_id": owner, "action": {"$in": ["sniff", "treat"]}}, {"_id": 0, "target_pet_id": 1, "action": 1}).sort("created_at", -1).to_list(60)
    saved.sort(key=lambda s: s["action"] != "treat")
    made = 0
    for s in saved:
        if made >= 3:
            break
        t = await db.pets.find_one({"id": s["target_pet_id"], "hidden": {"$ne": True}}, {"_id": 0, "id": 1, "owner_device": 1, "is_seed": 1, "pack": 1})
        if not t or await db.matches.find_one({"$or": [{"a_owner": owner, "b_pet": t["id"]}, {"b_owner": owner, "a_pet": t["id"]}]}, {"_id": 1}):
            continue
        demo_pet = bool(t.get("is_seed") or not t.get("owner_device"))
        if demo_pet:
            mutual = s["action"] == "treat" or sum(map(ord, t["id"])) % 3 == 0
        else:
            mutual = bool(await db.swipes.find_one({"device_id": t["owner_device"], "target_pet_id": pet_id, "action": {"$in": ["sniff", "treat"]}}, {"_id": 1}))
        if not mutual:
            continue
        m = {"id": uuid.uuid4().hex[:12], "a_owner": owner, "a_pet": pet_id, "b_owner": None if demo_pet else t["owner_device"], "b_pet": t["id"], "demo": demo_pet,
             "demo_mode": False, "via": s["action"], "pack": t.get("pack"), "status": "active", "report": None, "unread": {"a": 0, "b": 0}, "opened": {}, "created_at": now().isoformat()}
        await db.matches.insert_one(dict(m))
        await db.pets.update_one({"id": pet_id}, {"$inc": {"matches": 1}})
        await db.pets.update_one({"id": t["id"]}, {"$inc": {"matches": 1}})
        made += 1


@api.post("/swipe")
async def swipe(body: SwipeIn2):
    target = await db.pets.find_one({"id": body.target_pet_id}, {"_id": 0, "id": 1, "owner_device": 1, "is_seed": 1, "pack": 1})
    if not target:
        raise HTTPException(404, "pet not found")
    if target.get("owner_device") == body.device_id:
        raise HTTPException(400, "you can't swipe on your own pet (we know, they're perfect)")
    swiper = None
    if body.swiper_pet_id:
        swiper = await db.pets.find_one({"id": body.swiper_pet_id, "owner_device": body.device_id, **core.COMPLETE_PET}, {"_id": 0, "id": 1})
    # no complete pet: the sniff is saved, but it never becomes a match
    can_match = bool(swiper) or await core.has_pet(body.device_id)
    try:
        await db.swipes.insert_one({"device_id": body.device_id, "swiper_pet_id": swiper["id"] if swiper else None,
                                    "target_pet_id": body.target_pet_id, "action": body.action, "created_at": now()})
    except Exception:
        return {"already": True, "match": False}
    await track("swipe")
    right = body.action != "pass"
    inc = {"sniffs": 1} if body.action == "sniff" else {"super_treats": 1} if body.action == "treat" else {}
    demo_pet = target.get("is_seed") or not target.get("owner_device")
    result = {"already": False, "match": False}
    if right:
        t = await db.treats.find_one({"owner": body.device_id}, {"_id": 0, "badges": 1})
        if "first-sniff" not in ((t or {}).get("badges") or []):
            await db.treats.update_one({"owner": body.device_id}, {"$addToSet": {"badges": "first-sniff"}, "$setOnInsert": {"treats": 0, "streak": 0, "best": 0, "last": None}}, upsert=True)
            result["new_badges"] = ["first-sniff"]
    if demo_pet:
        if body.demo and right:
            is_match = await db.swipes.count_documents({"device_id": body.device_id, "action": {"$ne": "pass"}}) >= 2 and \
                not await db.matches.count_documents({"a_owner": body.device_id, "demo_mode": True})
        else:
            is_match = body.action == "treat" or (body.action == "sniff" and random.random() < 1 / 3)
        b_owner = None
    else:
        b_owner = target["owner_device"]
        is_match = bool(right and swiper and await core.has_pet(b_owner) and await db.swipes.find_one(
            {"device_id": b_owner, "target_pet_id": swiper["id"], "action": {"$in": ["sniff", "treat"]}}, {"_id": 1}))
    if not can_match:
        is_match = False
        result["no_pet"] = True
    if is_match:
        inc["matches"] = 1
        m = {"id": uuid.uuid4().hex[:12], "a_owner": body.device_id, "a_pet": swiper["id"] if swiper else None, "b_owner": b_owner,
             "b_pet": body.target_pet_id, "demo": demo_pet, "demo_mode": bool(body.demo and demo_pet), "via": body.action, "pack": target.get("pack"),
             "status": "active", "report": None, "unread": {"a": 0, "b": 0}, "opened": {}, "created_at": now().isoformat()}
        await db.matches.insert_one(dict(m))
        if swiper:
            await db.pets.update_one({"id": swiper["id"]}, {"$inc": {"matches": 1}})
        await track("match")
        count = await db.matches.count_documents({"$or": [{"a_owner": body.device_id}, {"b_owner": body.device_id}]})
        result.update({"match": True, "match_id": m["id"], "match_count": count, "demo": demo_pet})
        if b_owner:
            await chat.hub.send(b_owner, {"type": "match", "match_id": m["id"]})
        if m["demo_mode"]:
            await admin.demo_prefill(m)
    if inc:
        await db.pets.update_one({"id": body.target_pet_id}, {"$inc": inc})
    return result


async def load_match(mid: str, device_id: str):
    m = await db.matches.find_one({"id": mid}, {"_id": 0})
    if not m:
        raise HTTPException(404, "match not found")
    if device_id in (m.get("a_owner"), m.get("b_owner")):
        await core.need_pet(device_id)
    return await chat.match_view(m, device_id)


@api.get("/matches")
async def matches(device_id: str):
    if not await core.has_pet(device_id):
        return []
    ms = await db.matches.find({"$or": [{"a_owner": device_id}, {"b_owner": device_id}]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [await chat.match_view(m, device_id) for m in ms]


@api.get("/matches/{mid}")
async def get_match(mid: str, device_id: str = ""):
    return await load_match(mid, device_id)


def clamp(v, lo=0, hi=100):
    try:
        return max(lo, min(hi, int(v)))
    except Exception:
        return 50


@api.post("/matches/{mid}/report")
async def report(mid: str, device_id: str = "", pack: Optional[str] = None):
    data = await load_match(mid, device_id)
    if data["match"].get("report"):
        return data
    if not data["is_owner"]:
        raise HTTPException(403, "only the matched humans can generate this report")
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
              f"pet B: {services.pet_desc(b)}\nreference the species, traits and quirks specifically.\n{date_hint(pack, data['match'].get('pack'), a.get('pack'), b.get('pack'))}"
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


@api.get("/leaderboard")
async def leaderboard():
    since = now() - timedelta(days=7)
    agg = await db.swipes.aggregate([{"$match": {"created_at": {"$gte": since}, "action": {"$in": ["sniff", "treat"]}}},
                                     {"$group": {"_id": "$target_pet_id", "n": {"$sum": 1}}}]).to_list(500)
    weekly = {a["_id"]: a["n"] for a in agg}
    pets = await db.pets.find({"$or": [{"is_seed": True}, {"id": {"$in": list(weekly)}}], "hidden": {"$ne": True}, "name": NOT_TEST}, PUBLIC).to_list(600)
    for p in pets:
        p["weekly_sniffs"] = p.get("seed_weekly", 0) + weekly.get(p["id"], 0)
    pets.sort(key=lambda p: -p["weekly_sniffs"])
    return pets[:10]


# ---------- homepage pet park ----------
PARK_CAST = ["seed01", "seed14", "seed30", "seed02", "seed08", "seed21", "seed25", "seed03"]
ZOOMY = {"zoomies at 3am", "loves car rides", "steals socks", "barks at the delivery guy"}
CALM = {"professional napper", "sleeps on your face", "judges you silently"}


@api.get("/park/cast")
async def park_cast():
    pets = {p["id"]: p for p in await db.pets.find({"id": {"$in": PARK_CAST}, "hidden": {"$ne": True}},
                                                   {"_id": 0, "id": 1, "name": 1, "species": 1, "bio": 1, "photo_url": 1, "crop": 1, "frame": 1, "cutout": 1}).to_list(20)}
    return [pets[i] for i in PARK_CAST if i in pets]


@api.get("/compat")
async def compat(a: str = Query(..., min_length=1, max_length=64), b: str = Query(..., min_length=1, max_length=64)):
    if a == b:
        raise HTTPException(422, "a pet can't boop itself")
    proj = {"_id": 0, "traits": 1, "looking_for": 1, "species": 1}
    pa, pb = [await db.pets.find_one({"id": x, "hidden": {"$ne": True}}, proj) for x in (a, b)]
    if not pa or not pb:
        raise HTTPException(404, "pet not found")
    ta, tb = set(pa.get("traits") or []), set(pb.get("traits") or [])
    h = int(hashlib.md5("|".join(sorted([a, b])).encode()).hexdigest(), 16)
    overall = 58 + 11 * len(ta & tb) + (7 if pa.get("looking_for") == pb.get("looking_for") else 0) + (4 if pa.get("species") == pb.get("species") else 0) + h % 13
    za, zb = len(ta & ZOOMY) - len(ta & CALM), len(tb & ZOOMY) - len(tb & CALM)
    zoom = 74 - 13 * abs(za - zb) + (h // 13) % 22
    return {"overall": clamp(overall, 55, 99), "zoomies_sync": clamp(zoom, 20, 99)}


app.include_router(api)
app.include_router(clerk_router)
app.include_router(chat.router)
app.include_router(hooks.router)
app.include_router(admin.router)
app.include_router(parks.router)
app.include_router(places.router)
app.include_router(geo.router)
app.include_router(world.router)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
                   allow_methods=["*"], allow_headers=["*"])


async def ensure_indexes():
    for coll, models in INDEXES.items():
        for m in models:
            try:
                await db[coll].create_indexes([m])
            except Exception as exc:
                logger.error("index %s.%s: %s", coll, m.document["name"], exc)


async def migrate():
    await db.matches.update_many({"a_owner": {"$exists": False}}, {"$rename": {"device_id": "a_owner", "my_pet_id": "a_pet", "pet_id": "b_pet"}})
    await db.matches.update_many({"demo": {"$exists": False}}, {"$set": {"demo": True, "b_owner": None, "status": "active", "unread": {"a": 0, "b": 0}}})
    await db.pets.update_many({"pack": "desi"}, {"$set": {"pack": "india"}})
    await db.matches.update_many({"generating": True}, {"$set": {"generating": False}})
    await db.matches.update_many({"replying": True}, {"$set": {"replying": False}})
    await db.uploads.update_many({"status": "processing"}, {"$set": {"status": "failed"}})


async def uncut():
    # the sticker cut-out feature is gone: every pet shows its real photo again
    async for p in db.pets.find({"cutout": True}, {"_id": 0, "id": 1, "seed_src": 1, "upload_id": 1}):
        url = p.get("seed_src")
        if not url and p.get("upload_id"):
            up = await db.uploads.find_one({"id": p["upload_id"]}, {"_id": 0, "orig_path": 1})
            url = f"/api/files/{up['orig_path']}" if up and up.get("orig_path") else None
        await db.pets.update_one({"id": p["id"]}, {"$set": {"cutout": False, **({"photo_url": url} if url else {})}})
    await db.uploads.update_many({"cutout": True}, {"$set": {"cutout": False}})
    async for p in db.pets.find({"photo_url": {"$regex": "/cutouts/seed-"}}, {"_id": 0, "id": 1, "photo_url": 1}):
        src = await db.pets.find_one({"id": p["photo_url"].split("/cutouts/seed-")[1].split(".")[0]}, {"_id": 0, "photo_url": 1})
        if src and "/cutouts/" not in (src.get("photo_url") or ""):
            await db.pets.update_one({"id": p["id"]}, {"$set": {"photo_url": src["photo_url"], "cutout": False}})


async def seed():
    await migrate()
    await uncut()
    for p in seed_pets():
        stat = {k: p.pop(k) for k in ["sniffs", "super_treats", "matches"]}
        old = await db.pets.find_one({"id": p["id"]}, {"_id": 0, "seed_src": 1, "cutout": 1})
        if old and old.get("cutout") and old.get("seed_src") == p["photo_url"]:
            p.pop("photo_url"); p.pop("cutout", None)
        await db.pets.update_one({"id": p["id"]}, {"$set": p, "$setOnInsert": {**stat, "created_at": now().isoformat()}}, upsert=True)
    await world.apply_photo_meta()


async def seed_cutouts():
    sem = asyncio.Semaphore(3)

    async def one(p):
        async with sem:
            try:
                raw = (await asyncio.to_thread(requests.get, p["photo_url"], timeout=20)).content
                jpg = services.normalize(raw)
                path = await asyncio.to_thread(services.make_cutout, f"seed-{p['id']}", jpg)
                await add_file(path, "image/webp")
                await db.pets.update_one({"id": p["id"]}, {"$set": {"photo_url": f"/api/files/{path}", "cutout": True, "seed_src": p["photo_url"]}})
            except Exception as e:
                logger.warning("seed cutout failed for %s: %s", p.get("name"), e)
                await db.pets.update_one({"id": p["id"]}, {"$set": {"seed_cutout_failed": p["photo_url"]}})
    todo = await db.pets.find({"is_seed": True, "cutout": {"$ne": True}, "photo_url": {"$regex": "^http"}}, {"_id": 0, "id": 1, "name": 1, "photo_url": 1, "seed_cutout_failed": 1}).to_list(200)
    await asyncio.gather(*[one(p) for p in todo if p.get("seed_cutout_failed") != p["photo_url"]])


@app.on_event("startup")
async def startup():
    await seed()
    app.state.prewarm_task = asyncio.create_task(parks.prewarm())
    app.state.world_task = asyncio.create_task(world.seed_world())
    app.state.index_task = asyncio.create_task(ensure_indexes())
    with suppress(Exception):
        await asyncio.to_thread(services.init_storage)


@app.on_event("shutdown")
async def shutdown():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
