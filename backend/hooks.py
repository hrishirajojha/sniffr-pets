"""Return hooks: pet of the day, treat-jar streak, sticker-book badges."""
from datetime import date as Date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from core import db, NOT_TEST

router = APIRouter(prefix="/api")
PUB = {"_id": 0, "owner_device": 0, "loc": 0, "prompts": 0}
BADGES = [("first-sniff", "First sniff"), ("first-match", "First match"), ("first-playdate", "First playdate"), ("streak-7", "7-day streak"),
          ("streak-30", "30-day streak"), ("pet-of-the-day", "Pet of the day"), ("globetrotter", "Globetrotter"), ("park-regular", "Park regular")]


def day_of(s: Optional[str]) -> Date:
    today = datetime.now(timezone.utc).date()
    try:
        d = Date.fromisoformat(s) if s else today
    except ValueError:
        raise HTTPException(400, "bad date")
    if abs((d - today).days) > 1:
        raise HTTPException(400, "date must be today")
    return d


@router.get("/potd")
async def pet_of_the_day(date: Optional[str] = None):
    d = day_of(date)
    key = d.isoformat()
    row = await db.potd.find_one({"date": key}, {"_id": 0})
    if not row:
        recent = await db.potd.distinct("pet_id", {"date": {"$gte": (d - timedelta(days=30)).isoformat()}})
        since = datetime.now(timezone.utc) - timedelta(days=7)
        week = await db.swipes.aggregate([{"$match": {"action": {"$in": ["sniff", "treat"]}, "created_at": {"$gte": since}, "target_pet_id": {"$nin": recent}}},
                                          {"$group": {"_id": "$target_pet_id", "n": {"$sum": 1}}}, {"$sort": {"n": -1, "_id": 1}}, {"$limit": 20}]).to_list(20)
        q = {"id": {"$nin": recent}, "photo_url": {"$ne": None}, "country_pet": {"$ne": True}, "demo": {"$ne": True}, "hidden": {"$ne": True}, "name": NOT_TEST}
        pick = None
        for w in week:
            pick = await db.pets.find_one({**q, "id": w["_id"]}, {"_id": 0, "id": 1})
            if pick:
                break
        if not pick:  # nobody sniffed this week: a stable pseudo-random pick for the date
            ids = sorted(p["id"] for p in await db.pets.find(q, {"_id": 0, "id": 1}).to_list(2000))
            if not ids:
                raise HTTPException(404, "no pets yet")
            pick = {"id": ids[d.toordinal() * 7919 % len(ids)]}
        row = {"date": key, "pet_id": pick["id"]}
        await db.potd.update_one({"date": key}, {"$setOnInsert": row}, upsert=True)
        row = await db.potd.find_one({"date": key}, {"_id": 0})
    pet = await db.pets.find_one({"id": row["pet_id"]}, PUB)
    if not pet:
        raise HTTPException(404, "pet not found")
    return {"date": key, "pet": pet}


class PingIn(BaseModel):
    device_id: str = Field(min_length=8, max_length=64)
    date: Optional[str] = None
    action: Optional[str] = Field(default=None, max_length=20)


async def badge_keys(owner: str, streak_best: int):
    got = set()
    if await db.swipes.count_documents({"device_id": owner, "action": {"$in": ["sniff", "treat"]}}, limit=1):
        got.add("first-sniff")
    mids = await db.matches.distinct("id", {"$or": [{"a_owner": owner}, {"b_owner": owner}]})
    if mids:
        got.add("first-match")
        dates = await db.messages.find({"match_id": {"$in": mids}, "kind": "date", "status": "accepted"}, {"_id": 0, "place": 1}).to_list(500)
        if dates:
            got.add("first-playdate")
        parks = {}
        for m in dates:
            n = (m.get("place") or {}).get("name")
            if n:
                parks[n] = parks.get(n, 0) + 1
        if any(v >= 3 for v in parks.values()):
            got.add("park-regular")
    if streak_best >= 7:
        got.add("streak-7")
    if streak_best >= 30:
        got.add("streak-30")
    mine = await db.pets.distinct("id", {"owner_device": owner})
    if mine and await db.potd.count_documents({"pet_id": {"$in": mine}}, limit=1):
        got.add("pet-of-the-day")
    seen = await db.ratings.distinct("pet_id", {"device_id": owner}) + await db.swipes.distinct("target_pet_id", {"device_id": owner, "action": {"$in": ["sniff", "treat"]}})
    if seen and len(await db.pets.distinct("country", {"id": {"$in": seen}, "country": {"$nin": [None, ""]}})) >= 5:
        got.add("globetrotter")
    return got


@router.post("/hooks/ping")
async def ping(body: PingIn):
    d = day_of(body.date)
    t = await db.treats.find_one({"owner": body.device_id}, {"_id": 0}) or {"owner": body.device_id, "treats": 0, "streak": 0, "best": 0, "last": None, "badges": []}
    earned = False
    if body.action and t.get("last") != d.isoformat():
        last = Date.fromisoformat(t["last"]) if t.get("last") else None
        if last and last > d:
            raise HTTPException(400, "date is in the past")
        t["streak"] = t.get("streak", 0) + 1 if last and (d - last).days == 1 else 1
        t["treats"] = t.get("treats", 0) + 1
        t["best"] = max(t.get("best", 0), t["streak"])
        t["last"] = d.isoformat()
        earned = True
    elif t.get("last") and (d - Date.fromisoformat(t["last"])).days > 1:
        t["streak"] = 0
    now_keys = await badge_keys(body.device_id, t.get("best", 0))
    new = [k for k, _ in BADGES if k in now_keys and k not in t.get("badges", [])]
    t["badges"] = [k for k, _ in BADGES if k in now_keys or k in t.get("badges", [])]
    await db.treats.update_one({"owner": body.device_id}, {"$set": t}, upsert=True)
    return {"treats": t["treats"], "streak": t["streak"], "last": t["last"], "earned": earned, "badges": t["badges"], "new": new,
            "all": [{"key": k, "name": n, "art": f"badge-{k}"} for k, n in BADGES]}


class MergeIn(BaseModel):
    src: str = Field(min_length=8, max_length=64)
    dst: str = Field(min_length=8, max_length=64)


@router.post("/hooks/merge")
async def merge(body: MergeIn):
    a = await db.treats.find_one({"owner": body.src}, {"_id": 0})
    if not a or a.get("merged_into") or body.src == body.dst:
        return {"ok": True}
    b = await db.treats.find_one({"owner": body.dst}, {"_id": 0}) or {}
    newer = a if (a.get("last") or "") >= (b.get("last") or "") else b
    out = {"owner": body.dst, "treats": max(a.get("treats", 0), b.get("treats", 0)), "streak": newer.get("streak", 0), "best": max(a.get("best", 0), b.get("best", 0)),
           "last": newer.get("last"), "badges": sorted(set(a.get("badges", [])) | set(b.get("badges", [])))}
    await db.treats.update_one({"owner": body.dst}, {"$set": out}, upsert=True)
    await db.treats.update_one({"owner": body.src}, {"$set": {"merged_into": body.dst}})
    return {"ok": True}
