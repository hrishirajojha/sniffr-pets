import logging
import os
import re
from datetime import datetime, timezone, timedelta

import requests
from fastapi import Depends, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ReturnDocument

from clerk_auth import require_user

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
logger = logging.getLogger("sniffr")
PUBLIC = {"_id": 0, "owner_device": 0, "loc": 0}
# test fixtures are named TEST_*; they never appear in public lists
NOT_TEST = {"$not": {"$regex": r"^\s*test_", "$options": "i"}}

ROLES = ["admin", "member"]
DEFAULT_ROLE = "member"
RETIRED_ROLES = {}
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}
ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}

EVENTS = {"landing_visit", "profile_created", "swipe", "match", "chat_started", "message_sent", "report_viewed",
          "share_card_downloaded", "share_clicked", "emergent_clicked"}
AI_DAILY_CAP = 30
MSG_HOURLY_CAP = 60


def now():
    return datetime.now(timezone.utc)


def day():
    return now().strftime("%Y-%m-%d")


async def track(name: str, channel: str = ""):
    if name in EVENTS:
        await db.events.update_one({"day": day(), "name": name, "channel": channel or ""}, {"$inc": {"n": 1}}, upsert=True)


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


def clerk_user(user_id: str) -> dict:
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
                     headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"})
    r.raise_for_status()
    return r.json()


def _is_admin_email(cu: dict) -> bool:
    admins = {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}
    return any(e["email_address"].lower() in admins and (e.get("verification") or {}).get("status") == "verified"
               for e in cu.get("email_addresses", []))


async def current_member(user: dict = Depends(require_user)) -> dict:
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member is None or not member.get("role"):
        cu = clerk_user(uid)
        role = "admin" if _is_admin_email(cu) else DEFAULT_ROLE
        email = next((e["email_address"] for e in cu.get("email_addresses", [])), "")
        await db.users.update_one({"user_id": uid, "role": {"$in": [None, ""]}}, {"$set": {"role": role}})
        member = await db.users.find_one_and_update(
            {"user_id": uid}, {"$setOnInsert": {"user_id": uid, "role": role, "email": email, "first_name": cu.get("first_name") or "",
                                                "created_at": now().isoformat(), "notices": []}},
            upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member["role"])}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Not allowed")
        return member
    return check


# a human "has a pet" only when one profile is complete: photo + saved crop, name, species and at least one quirk
COMPLETE_PET = {"photo_url": {"$nin": [None, ""]}, "crop": {"$type": "object"}, "name": {"$nin": [None, ""]}, "species": {"$nin": [None, ""]},
                "traits.0": {"$exists": True}, "hidden": {"$ne": True}}
NO_PET = "add your pet to start matching"


async def has_pet(owner) -> bool:
    return bool(owner and await db.pets.find_one({"owner_device": owner, **COMPLETE_PET}, {"_id": 1}))


async def need_pet(owner):
    if not await has_pet(owner):
        raise HTTPException(403, NO_PET)


async def chat_actor(request: Request) -> dict:
    """Signed-in owner (bearer), or a demo-mode device limited to AI demo matches."""
    if request.headers.get("authorization", "").lower().startswith("bearer "):
        member = await current_member(require_user(request))
        if member.get("banned"):
            raise HTTPException(403, "this account can't chat right now.")
        if not member.get("owner_id"):
            raise HTTPException(409, "link this device first")
        await need_pet(member["owner_id"])
        return {"owner": member["owner_id"], "demo_only": False, "member": member}
    dev = request.headers.get("x-demo-device", "")
    if len(dev) >= 8:
        await need_pet(dev)
        return {"owner": dev, "demo_only": True, "member": None}
    raise HTTPException(401, "sign in to chat")


async def ai_quota(owner: str):
    doc = await db.ai_usage.find_one_and_update({"owner": owner, "day": day()}, {"$inc": {"n": 1}}, upsert=True,
                                                return_document=ReturnDocument.AFTER)
    if doc["n"] > AI_DAILY_CAP:
        raise HTTPException(429, "the ai pup is tired for today. type it yourself, it's cuter anyway.")


async def message_quota(owner: str):
    since = (now() - timedelta(hours=1)).isoformat()
    if await db.messages.count_documents({"sender_owner": owner, "created_at": {"$gte": since}}) >= MSG_HOURLY_CAP:
        raise HTTPException(429, "easy, tiger. that's 60 messages this hour. sniff some grass and come back.")


BAD = ["fuck", "fucking", "shit", "bitch", "cunt", "dick", "pussy", "asshole", "bastard", "slut", "whore", "fag", "faggot",
       "nigger", "nigga", "retard", "rape", "kill yourself", "kys", "motherfucker", "chutiya", "madarchod", "behenchod", "bhenchod",
       "bhosdi", "bhosdike", "randi", "gandu"]
BAD_RE = re.compile(r"\b(" + "|".join(re.escape(w) for w in BAD) + r")\b", re.I)
EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
PHONE_RE = re.compile(r"(?<!\w)\+?\d[\d\s().-]{7,}\d")


def clean_text(text: str) -> str:
    text = (text or "").strip()
    if BAD_RE.search(text):
        raise HTTPException(400, "let's keep it wholesome. try different words.")
    text = EMAIL_RE.sub("[hidden by sniffr]", text)
    return PHONE_RE.sub("[hidden by sniffr]", text)
