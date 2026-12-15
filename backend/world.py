import asyncio
import json
import random
from pathlib import Path
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from pymongo import ASCENDING, ReturnDocument

from core import db, logger, NOT_TEST

router = APIRouter(prefix="/api/world")
DAILY_LIMIT = 200
MIN_RATINGS = 20
COUNTRIES = {
    "IN": ("India", "Mumbai", 19.08, 72.88, ["Bruno", "Laddoo", "Kaju", "Chikoo", "Simba", "Pepper", "Golu", "Mishti", "Tiger", "Jalebi"]),
    "US": ("United States", "New York", 40.71, -74.01, ["Biscuit", "Maple", "Rocket", "Peanut", "Bagel", "Hazel", "Tater", "Pumpkin", "Moose"]),
    "GB": ("United Kingdom", "London", 51.51, -0.13, ["Crumpet", "Earl", "Marmite", "Pickles", "Wellington", "Scone", "Duchess", "Pip", "Banger"]),
    "IT": ("Italy", "Rome", 41.90, 12.50, ["Gelato", "Pesto", "Luna", "Bruno", "Tortellini", "Nina", "Espresso", "Bella", "Gnocchi", "Pippo"]),
    "FR": ("France", "Paris", 48.86, 2.35, ["Croissant", "Brioche", "Lulu", "Camembert", "Fifi", "Macaron", "Coco", "Baguette", "Mimi"]),
    "DE": ("Germany", "Berlin", 52.52, 13.40, ["Pretzel", "Strudel", "Bruno", "Lotte", "Wurst", "Hansi", "Kiki", "Bratwurst", "Emma"]),
    "TR": ("Turkey", "Istanbul", 41.01, 28.98, ["Simit", "Lokum", "Pamuk", "Boncuk", "Tarçın", "Duman", "Fıstık", "Karamel", "Zeytin"]),
    "ID": ("Indonesia", "Jakarta", -6.21, 106.85, ["Mochi", "Kopi", "Nasi", "Bakso", "Kiki", "Sambal", "Tempe", "Milo", "Rendang", "Bunga"]),
}
PUB = {"_id": 0, "owner_device": 0, "loc": 0, "area": 0, "distance": 0, "near": 0, "prompts": 0}


def now():
    return datetime.now(timezone.utc)


async def seed_world():
    await db.ratings.create_index([("device_id", ASCENDING), ("pet_id", ASCENDING)], unique=True)
    src = await db.pets.find({"is_seed": True, "country_pet": {"$ne": True}}, {"_id": 0}).sort("id", 1).to_list(100)
    if not src:
        return
    for ci, (cc, (_, city, lat, lon, names)) in enumerate(COUNTRIES.items()):
        for i, name in enumerate(names):
            s = src[(ci * 5 + i) % len(src)]
            rnd = random.Random(f"{cc}{i}")
            n = rnd.randint(3, 9)
            avg = rnd.uniform(3.4, 4.95)
            doc = {"id": f"w{cc.lower()}{i:02d}", "name": name, "species": s["species"], "breed": s.get("breed", ""), "age": rnd.randint(1, 12),
                   "traits": s.get("traits", []), "looking_for": s.get("looking_for", "playdate"), "bio": s.get("bio", ""), "photo_url": s["photo_url"],
                   "is_seed": True, "country_pet": True, "country": cc, "loc": {"lat": lat, "lon": lon}, "owner_name": "a demo human",
                   "sniffs": 0, "super_treats": 0, "matches": 0, "seed_weekly": 0, "rating_sum": round(avg * n, 2), "rating_w": n, "rating_n": n,
                   "created_at": now().isoformat()}
            look = {k: doc.pop(k) for k in ("species", "breed", "traits", "bio", "photo_url")}
            look["cutout"] = False
            look["seed_base"] = {"sum": doc["rating_sum"], "w": n, "n": n}
            await db.pets.update_one({"id": doc["id"]}, {"$set": look, "$setOnInsert": doc}, upsert=True)
    await apply_photo_meta()
    await recompute_ratings(await db.pets.distinct("id", country_q()))
    logger.info("world demo pets seeded")


async def apply_photo_meta():
    # face-centred crop + brightness for each seeded photo, re-applied whenever a seeded pet's photo changes
    f = Path(__file__).parent / "seed_photo_meta.json"
    if not f.exists():
        return
    meta = json.loads(f.read_text())
    async for p in db.pets.find({"is_seed": True}, {"_id": 0, "id": 1, "photo_url": 1, "crop_src": 1}):
        m = meta.get(p.get("photo_url"))
        if m and p.get("crop_src") != p["photo_url"]:
            await db.pets.update_one({"id": p["id"]}, {"$set": {"crop": m["crop"], "photo_luma": m["luma"], "crop_src": p["photo_url"]}})


async def recompute_ratings(pet_ids, passes=4):
    # a vote landing mid-recompute (inserted, $inc not yet applied) shows up as a count mismatch: re-check until stable
    ids = list(pet_ids)
    for _ in range(passes):
        ids = await _recompute_once(ids)
        if not ids:
            return
        await asyncio.sleep(0.3)
    logger.warning("ratings recompute still unstable for %s", ids)


async def _recompute_once(ids):
    # totals = demo baseline + every stored rating; never incremental, so removed ratings leave no drift
    sums = {a["_id"]: a for a in await db.ratings.aggregate([{"$match": {"pet_id": {"$in": ids}}},
            {"$group": {"_id": "$pet_id", "s": {"$sum": {"$multiply": ["$paws", "$w"]}}, "w": {"$sum": "$w"}, "n": {"$sum": 1}}}]).to_list(None)}
    for p in await db.pets.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "seed_base": 1}).to_list(None):
        b, a = p.get("seed_base") or {}, sums.get(p["id"], {})
        await db.pets.update_one({"id": p["id"]}, {"$set": {"rating_sum": round(b.get("sum", 0) + a.get("s", 0), 4),
                                                            "rating_w": round(b.get("w", 0) + a.get("w", 0), 4), "rating_n": b.get("n", 0) + a.get("n", 0)}})
    await asyncio.sleep(0.3)
    counts = {a["_id"]: a["n"] for a in await db.ratings.aggregate([{"$match": {"pet_id": {"$in": ids}}}, {"$group": {"_id": "$pet_id", "n": {"$sum": 1}}}]).to_list(None)}
    return [p["id"] for p in await db.pets.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "seed_base": 1, "rating_n": 1}).to_list(None)
            if p.get("rating_n", 0) != (p.get("seed_base") or {}).get("n", 0) + counts.get(p["id"], 0)]


def avg(p):
    return round(p["rating_sum"] / p["rating_w"], 1) if p.get("rating_w") else None


def pet_out(p):
    return {**{k: v for k, v in p.items() if k not in ("rating_sum", "rating_w")}, "avg": avg(p), "ratings": p.get("rating_n", 0), "demo": p.get("is_seed", False)}


def country_q(cc=None):
    q = {"country": {"$exists": True, "$ne": None}, "hidden": {"$ne": True}, "name": NOT_TEST}
    if cc:
        q["country"] = cc
    return q


@router.get("/countries")
async def countries():
    agg = await db.pets.aggregate([{"$match": country_q()}, {"$group": {"_id": "$country", "pets": {"$sum": 1}, "s": {"$sum": {"$ifNull": ["$rating_sum", 0]}},
                                                                       "w": {"$sum": {"$ifNull": ["$rating_w", 0]}}, "n": {"$sum": {"$ifNull": ["$rating_n", 0]}},
                                                                       "top": {"$first": "$id"}}}]).to_list(300)
    out = []
    for a in agg:
        top = await db.pets.find(country_q(a["_id"]), {"_id": 0, "id": 1, "name": 1, "photo_url": 1, "crop": 1, "frame": 1, "cutout": 1, "species": 1}).sort([("rating_n", -1), ("id", 1)]).to_list(1)
        out.append({"cc": a["_id"], "pets": a["pets"], "ratings": a["n"], "score": round(a["s"] / a["w"], 1) if a["w"] else None,
                    "raw": a["s"] / a["w"] if a["w"] else 0, "pin": top[0] if top else None})
    out.sort(key=lambda c: c["cc"])
    return out


@router.get("/country/{cc}")
async def country_pets(cc: str, device_id: str = Query(..., min_length=8, max_length=64)):
    cc = cc.upper()[:2]
    pets = await db.pets.find({**country_q(cc), "owner_device": {"$ne": device_id}}, PUB).to_list(60)
    mine = {r["pet_id"]: r["paws"] for r in await db.ratings.find({"device_id": device_id, "pet_id": {"$in": [p["id"] for p in pets]}}, {"_id": 0}).to_list(100)}
    pets.sort(key=lambda p: (p["id"] in mine, random.random()))
    return [{**pet_out(p), "my_rating": mine.get(p["id"])} for p in pets]


class RateIn(BaseModel):
    device_id: str = Field(min_length=8, max_length=64)
    pet_id: str = Field(min_length=1, max_length=40)
    paws: int = Field(ge=1, le=5)
    send_paw: bool = False
    from_country: Optional[str] = Field(None, max_length=3)


async def device_age_h(device_id):
    d = await db.devices.find_one({"id": device_id}, {"_id": 0})
    if not d:
        await db.devices.insert_one({"id": device_id, "first_seen": now().isoformat()})
        return 0
    return (now() - datetime.fromisoformat(d["first_seen"])).total_seconds() / 3600


@router.post("/rate")
async def rate(body: RateIn):
    p = await db.pets.find_one({"id": body.pet_id, **country_q()}, {"_id": 0, "id": 1, "owner_device": 1})
    if not p:
        raise HTTPException(404, "pet not found")
    if p.get("owner_device") == body.device_id:
        raise HTTPException(400, "no rating your own pet. we know they're a 5.")
    day = now().strftime("%Y-%m-%d")
    if await db.ratings.count_documents({"device_id": body.device_id, "day": day}) >= DAILY_LIMIT:
        raise HTTPException(429, "200 ratings today. your paws need a rest.")
    has_pet = await db.pets.count_documents({"owner_device": body.device_id}) > 0
    w = 1.0 if has_pet or await device_age_h(body.device_id) >= 24 else 0.4
    try:
        await db.ratings.insert_one({"device_id": body.device_id, "pet_id": body.pet_id, "paws": body.paws, "w": w, "day": day, "at": now().isoformat()})
    except Exception:
        raise HTTPException(409, "you already rated this pet")
    # one atomic update for sum + weight + count; the totals returned are exactly the ones this vote produced
    q = await db.pets.find_one_and_update({"id": body.pet_id}, {"$inc": {"rating_sum": body.paws * w, "rating_w": w, "rating_n": 1}},
                                          projection={"_id": 0, "rating_sum": 1, "rating_w": 1, "rating_n": 1}, return_document=ReturnDocument.AFTER)
    out = {"avg": avg(q), "ratings": q.get("rating_n", 0), "weight": w}
    if body.send_paw:
        out["paw"] = "sent" if await add_paw(body.device_id, body.pet_id, body.from_country) else "limit"
    return out


class PawIn(BaseModel):
    device_id: str = Field(min_length=8, max_length=64)
    pet_id: str = Field(min_length=1, max_length=40)
    from_country: Optional[str] = Field(None, max_length=3)


# one paw per pet per device per day; demo pets are only counted, real owners get one in-app note and one email
async def add_paw(device_id, pet_id, from_country=None):
    p = await db.pets.find_one({"id": pet_id, **country_q()}, {"_id": 0, "id": 1, "name": 1, "owner_device": 1, "is_seed": 1})
    if not p:
        raise HTTPException(404, "pet not found")
    day = now().strftime("%Y-%m-%d")
    if await db.paws.find_one({"device_id": device_id, "pet_id": pet_id, "day": day}):
        return False
    await db.paws.insert_one({"device_id": device_id, "pet_id": pet_id, "owner_device": p.get("owner_device"), "pet_name": p["name"],
                              "from_country": (from_country or "").upper() or None, "day": day, "at": now().isoformat(), "read": False})
    if p.get("owner_device") and not p.get("is_seed"):
        asyncio.create_task(email_owner(p))
    return True


@router.post("/paw")
async def send_paw(body: PawIn):
    if not await add_paw(body.device_id, body.pet_id, body.from_country):
        raise HTTPException(429, "one paw per pet per day")
    return {"ok": True}


async def email_owner(p):
    try:
        from emailer import send_email
        u = await db.users.find_one({"owner_id": p["owner_device"], "email": {"$exists": True}}, {"_id": 0, "email": 1})
        if u and u.get("email"):
            await send_email(to=u["email"], subject=f"someone sent {p['name']} a paw on sniffr",
                             html=f"<p>a pet lover abroad just cheered for <b>{p['name']}</b> on sniffr's world globe. open sniffr to see who.</p>")
    except Exception as e:
        logger.warning("paw email failed: %s", e)


@router.get("/notifications")
async def notifications(device_id: str = Query(..., min_length=8, max_length=64)):
    items = await db.paws.find({"owner_device": device_id, "read": False}, {"_id": 0, "pet_name": 1, "from_country": 1, "at": 1}).to_list(20)
    await db.paws.update_many({"owner_device": device_id, "read": False}, {"$set": {"read": True}})
    return items


@router.get("/leaderboard")
async def leaderboard():
    rows = [c for c in await countries() if c["ratings"] >= MIN_RATINGS and c["score"] is not None]
    rows.sort(key=lambda c: (-c["raw"], -c["ratings"], c["cc"]))  # stable ties: unrounded avg, ratings, code
    for c in rows[:10]:
        top = await db.pets.find({**country_q(c["cc"]), "rating_w": {"$gt": 0}}, {"_id": 0, "id": 1, "name": 1, "photo_url": 1, "crop": 1, "frame": 1, "photo_luma": 1, "rating_sum": 1, "rating_w": 1}).to_list(60)
        top.sort(key=lambda p: (-(p["rating_sum"] / p["rating_w"]), p["id"]))
        top = [p for p in top if p.get("photo_luma", 1) >= 0.35] or top  # skip photos that read as a dark square at thumbnail size
        c["top"] = [{k: p.get(k) for k in ("id", "name", "photo_url", "crop", "frame")} for p in top[:3]]
    since = (now() - timedelta(days=7)).isoformat()
    # deterministic: most ratings this week, then most ratings overall, then most recent rating, then pet id
    week = {a["_id"]: a for a in await db.ratings.aggregate([{"$match": {"at": {"$gte": since}}},
            {"$group": {"_id": "$pet_id", "n": {"$sum": 1}, "last": {"$max": "$at"}}}]).to_list(None)}
    pets = await db.pets.find(country_q(), PUB).to_list(None)
    pets.sort(key=lambda p: p["id"])
    pets.sort(key=lambda p: (week.get(p["id"], {}).get("n", 0), p.get("rating_n", 0), week.get(p["id"], {}).get("last", "")), reverse=True)
    star = {**pet_out(pets[0]), "week_ratings": week.get(pets[0]["id"], {}).get("n", 0)} if pets else None
    for c in rows:
        c.pop("raw", None)
    return {"countries": rows[:10], "pet_of_week": star}
