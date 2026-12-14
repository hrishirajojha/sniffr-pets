import asyncio
import json
import uuid
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

import services
from clerk_auth import require_user, verify_session_token
from core import PUBLIC, has_pet, chat_actor, ai_quota, clean_text, current_member, db, logger, message_quota, now, track
from packs import date_hint
from parks import nearby_parks, nearby_places
import parks as parks_mod
import geo

router = APIRouter(prefix="/api")
MYSTERY = {"id": None, "name": "mystery guest", "species": "unknown", "age": "?", "breed": "", "traits": ["judges you silently"],
           "looking_for": "playdate", "bio": "no profile yet. pure vibes.", "photo_url": None, "cutout": False, "owner_name": ""}
REASONS = ["spam", "rude or abusive", "fake profile", "not a pet", "other"]
BG = set()


def bg(coro):
    t = asyncio.create_task(coro)
    BG.add(t)
    t.add_done_callback(BG.discard)


# ---------- realtime hub ----------
class Hub:
    def __init__(self):
        self.conns = {}

    def add(self, owner, ws):
        self.conns.setdefault(owner, set()).add(ws)

    def drop(self, owner, ws):
        self.conns.get(owner, set()).discard(ws)

    async def send(self, owner, payload):
        for ws in list(self.conns.get(owner or "", ())):
            try:
                await ws.send_text(json.dumps(payload, default=str))
            except Exception:
                self.drop(owner, ws)


hub = Hub()


# ---------- match helpers ----------
def side_of(m, owner):
    if owner and m.get("b_owner") == owner:
        return "b"
    if owner and m.get("a_owner") == owner:
        return "a"
    return None


def other(side):
    return "b" if side == "a" else "a"


async def pets_for(m, side):
    ids = [x for x in [m.get("a_pet"), m.get("b_pet")] if x]
    pets = {p["id"]: p for p in await db.pets.find({"id": {"$in": ids}}, PUBLIC).to_list(5)}
    mine_id, theirs_id = (m.get("b_pet"), m.get("a_pet")) if side == "b" else (m.get("a_pet"), m.get("b_pet"))
    return pets.get(mine_id) or MYSTERY, pets.get(theirs_id) or MYSTERY


def strip(m, side):
    out = {k: v for k, v in m.items() if k not in ("_id", "a_owner", "b_owner", "unread", "opened", "icebreakers")}
    out["unread"] = (m.get("unread") or {}).get(side or "a", 0)
    return out


async def match_view(m, viewer):
    side = side_of(m, viewer)
    mine, theirs = await pets_for(m, side)
    return {"match": strip(m, side), "my_pet": mine, "pet": theirs, "is_owner": side is not None, "my_side": side or "a"}


async def member_match(mid, who):
    m = await db.matches.find_one({"id": mid}, {"_id": 0})
    side = side_of(m, who["owner"]) if m else None
    if not side:
        raise HTTPException(404, "chat not found")
    if who["demo_only"] and not m.get("demo"):
        raise HTTPException(401, "sign in to chat")
    return m, side


def open_or_403(m):
    if m.get("status", "active") != "active":
        raise HTTPException(403, "this chat is closed.")


def msg_out(msg):
    return {k: v for k, v in msg.items() if k not in ("_id", "sender_owner")}


async def push(m, msg, sender_side):
    out = {"type": "message", "match_id": m["id"], "message": msg_out(msg)}
    await hub.send(m.get("a_owner"), out)
    await hub.send(m.get("b_owner"), out)


async def save_msg(m, side, kind, text="", **extra):
    msg = {"id": uuid.uuid4().hex[:14], "match_id": m["id"], "side": side, "kind": kind, "text": text, "reactions": {},
           "seen_at": None, "created_at": now().isoformat(), **extra}
    await db.messages.insert_one(dict(msg))
    preview = text if kind in ("text", "system") else "sent a photo" if kind == "photo" else "first date idea"
    upd = {"$set": {"last_message": preview[:80], "last_at": msg["created_at"]}}
    if side in ("a", "b"):
        upd["$inc"] = {f"unread.{other(side)}": 1}
    await db.matches.update_one({"id": m["id"]}, upd)
    return msg


# ---------- identity ----------
class LinkIn(BaseModel):
    device_id: str = Field(min_length=8, max_length=64)


@router.post("/me/link")
async def link_device(body: LinkIn, member: dict = Depends(current_member)):
    owner = member.get("owner_id")
    other_user = await db.users.find_one({"devices": body.device_id, "user_id": {"$ne": member["user_id"]}}, {"_id": 0, "user_id": 1})
    if not owner:
        owner = body.device_id if not other_user else uuid.uuid4().hex
        await db.users.update_one({"user_id": member["user_id"]}, {"$set": {"owner_id": owner}, "$addToSet": {"devices": owner}})
    elif body.device_id != owner and not other_user:
        old = body.device_id
        await db.pets.update_many({"owner_device": old}, {"$set": {"owner_device": owner}})
        for s in await db.swipes.find({"device_id": old}, {"_id": 1}).to_list(5000):
            try:
                await db.swipes.update_one({"_id": s["_id"]}, {"$set": {"device_id": owner}})
            except Exception:
                pass  # owner already swiped this pet; keep the old device's copy untouched
        await db.matches.update_many({"a_owner": old}, {"$set": {"a_owner": owner}})
        await db.matches.update_many({"b_owner": old}, {"$set": {"b_owner": owner}})
        await db.messages.update_many({"sender_owner": old}, {"$set": {"sender_owner": owner}})
        await db.users.update_one({"user_id": member["user_id"]}, {"$addToSet": {"devices": old}})
    docs = await db.pets.find({"owner_device": owner}, PUBLIC).sort("created_at", -1).to_list(3)
    pets = [{k: v for k, v in d.items() if k != "_id"} for d in docs]
    return {"owner_id": owner, "role": member["role"], "pets": pets, "banned": bool(member.get("banned"))}


@router.get("/me")
async def me(member: dict = Depends(current_member)):
    return {"role": member["role"], "email": member.get("email", ""), "owner_id": member.get("owner_id"),
            "notices": [n for n in member.get("notices", []) if not n.get("read")], "banned": bool(member.get("banned"))}


@router.post("/me/notices/read")
async def notices_read(member: dict = Depends(current_member)):
    await db.users.update_one({"user_id": member["user_id"]}, {"$set": {"notices.$[].read": True}})
    return {"ok": True}


# ---------- inbox ----------
async def blocked_for(owner):
    bl = await db.blocks.find({"$or": [{"blocker": owner}, {"blocked": owner}]}, {"_id": 0}).to_list(500)
    return {b["match_id"] for b in bl}


@router.get("/inbox")
async def inbox(who=Depends(chat_actor)):
    q = {"$or": [{"a_owner": who["owner"]}, {"b_owner": who["owner"]}], "status": {"$in": ["active", None]}}
    if who["demo_only"]:
        q["demo"] = True
    ms = await db.matches.find(q, {"_id": 0}).sort("created_at", -1).to_list(200)
    hidden = await blocked_for(who["owner"])
    out = []
    for m in ms:
        if m["id"] in hidden:
            continue
        them = m.get("b_owner") if m.get("a_owner") == who["owner"] else m.get("a_owner")
        if them and not await has_pet(them):
            continue  # the other human has no finished pet right now: kept, just not shown
        v = await match_view(m, who["owner"])
        out.append({"id": m["id"], "pet": v["pet"], "my_pet": v["my_pet"], "overall": (m.get("report") or {}).get("overall"),
                    "last_message": m.get("last_message"), "last_at": m.get("last_at") or m["created_at"],
                    "unread": v["match"]["unread"], "new": not m.get("last_message"), "demo": bool(m.get("demo"))})
    out.sort(key=lambda x: x["last_at"], reverse=True)
    return out


@router.get("/inbox/badge")
async def badge(device_id: str):
    if not await has_pet(device_id):
        return {"count": 0}
    ms = await db.matches.find({"$or": [{"a_owner": device_id}, {"b_owner": device_id}], "status": {"$in": ["active", None]}},
                               {"_id": 0, "a_owner": 1, "b_owner": 1, "unread": 1, "opened": 1}).to_list(300)
    n = 0
    for m in ms:
        s = side_of(m, device_id)
        n += (m.get("unread") or {}).get(s, 0) + (0 if (m.get("opened") or {}).get(s) else 1)
    return {"count": n}


# ---------- thread ----------
@router.get("/conversations/{mid}")
async def thread(mid: str, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    if m["id"] in await blocked_for(who["owner"]):
        raise HTTPException(404, "chat not found")
    msgs = await db.messages.find({"match_id": mid}, {"_id": 0, "sender_owner": 0}).sort("created_at", 1).to_list(500)
    await db.matches.update_one({"id": mid}, {"$set": {f"opened.{side}": True}})
    v = await match_view(m, who["owner"])
    return {**v, "messages": msgs, "other_owner_name": v["pet"].get("owner_name") or "their human"}


@router.post("/conversations/{mid}/seen")
async def seen(mid: str, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    ts = now().isoformat()
    await db.messages.update_many({"match_id": mid, "side": {"$ne": side}, "seen_at": None}, {"$set": {"seen_at": ts}})
    await db.matches.update_one({"id": mid}, {"$set": {f"unread.{side}": 0}})
    await hub.send(m.get("b_owner") if side == "a" else m.get("a_owner"), {"type": "seen", "match_id": mid, "side": side, "at": ts})
    return {"ok": True}


class MsgIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    as_pet: bool = False
    prewritten: bool = False


async def rewrite_as_pet(pet, text):
    r = await services.llm_json(services.VOICE, f"rewrite this message from a pet owner as if their pet wrote it, first person, in the pet's voice. "
                                f"keep the meaning, max 200 chars.\npet: {services.pet_desc(pet)}\nmessage: {text}\nreturn JSON: {{\"text\": \"...\"}}")
    return clean_text(str(r.get("text") or text).lower())[:300]


@router.post("/conversations/{mid}/messages")
async def send_message(mid: str, body: MsgIn, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    open_or_403(m)
    await message_quota(who["owner"])
    text = clean_text(body.text)
    mine, _ = await pets_for(m, side)
    as_pet = (body.as_pet or body.prewritten) and mine.get("id")
    if body.as_pet and not body.prewritten and mine.get("id"):
        await ai_quota(who["owner"])
        try:
            text = await rewrite_as_pet(mine, text)
        except HTTPException:
            raise
        except Exception as e:
            logger.error("rewrite failed: %s", e)
            raise HTTPException(502, "couldn't translate to pet. try again or send it as you.")
    first = not await db.messages.count_documents({"match_id": mid, "side": {"$in": ["a", "b"]}})
    msg = await save_msg(m, side, "text", text, as_pet=bool(as_pet), pet_name=mine.get("name") if as_pet else None, sender_owner=who["owner"])
    await push(m, msg, side)
    await track("message_sent")
    if first:
        await track("chat_started")
    if m.get("demo"):
        bg(demo_reply(mid))
    return msg_out(msg)


@router.post("/conversations/{mid}/photo")
async def send_photo(mid: str, file: UploadFile = File(...), who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    open_or_403(m)
    await message_quota(who["owner"])
    raw = await file.read()
    if not (file.content_type or "").startswith("image/") or len(raw) > 12 * 1024 * 1024:
        raise HTTPException(400, "please send an image under 12mb")
    jpg = await asyncio.to_thread(services.normalize, raw)
    await ensure_pet_photo(jpg)
    _, _, path = await asyncio.to_thread(services.save_original, raw, "chat")
    await db.files.update_one({"storage_path": path}, {"$setOnInsert": {"storage_path": path, "content_type": "image/webp"}}, upsert=True)
    msg = await save_msg(m, side, "photo", "", photo_url=f"/api/files/{path}", sender_owner=who["owner"])
    await push(m, msg, side)
    await track("message_sent")
    if m.get("demo"):
        bg(demo_reply(mid))
    return msg_out(msg)


async def ensure_pet_photo(jpg):
    try:
        verdict = await services.check_pet(jpg)
    except Exception as e:
        logger.warning("pet check skipped: %s", e)
        return
    if verdict != "pet":
        raise HTTPException(422, "sniffr is for pets only. show us the floof.")


class ReactIn(BaseModel):
    type: Literal["paw", "bone", "heart"]


@router.post("/conversations/{mid}/messages/{msg_id}/react")
async def react(mid: str, msg_id: str, body: ReactIn, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    msg = await db.messages.find_one({"id": msg_id, "match_id": mid}, {"_id": 0})
    if not msg:
        raise HTTPException(404, "message not found")
    cur = (msg.get("reactions") or {}).get(side)
    upd = {"$unset": {f"reactions.{side}": ""}} if cur == body.type else {"$set": {f"reactions.{side}": body.type}}
    await db.messages.update_one({"id": msg_id}, upd)
    reactions = (await db.messages.find_one({"id": msg_id}, {"_id": 0, "reactions": 1})).get("reactions", {})
    payload = {"type": "reaction", "match_id": mid, "message_id": msg_id, "reactions": reactions}
    await hub.send(m.get("a_owner"), payload)
    await hub.send(m.get("b_owner"), payload)
    return payload


# ---------- AI helpers ----------
@router.post("/conversations/{mid}/icebreakers")
async def icebreakers(mid: str, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    cached = (m.get("icebreakers") or {}).get(side)
    if cached:
        return {"chips": cached}
    await ai_quota(who["owner"])
    mine, theirs = await pets_for(m, side)
    try:
        r = await services.llm_json(services.VOICE, f"suggest 3 short icebreaker chips (max 32 chars each) an owner could send to the other pet's owner. "
                                    f"base them on both profiles, playful. one may be 'send a paw'.\nmy pet: {services.pet_desc(mine)}\n"
                                    f"their pet: {services.pet_desc(theirs)}\nreturn JSON: {{\"chips\": [\"..\", \"..\", \"..\"]}}")
        chips = [str(c).lower()[:40] for c in (r.get("chips") or [])][:3]
    except Exception as e:
        logger.error("icebreakers failed: %s", e)
        chips = ["who's the better napper?", "favourite snack, go", "send a paw"]
    await db.matches.update_one({"id": mid}, {"$set": {f"icebreakers.{side}": chips}})
    return {"chips": chips}


@router.post("/conversations/{mid}/flirt")
async def flirt(mid: str, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    await ai_quota(who["owner"])
    mine, theirs = await pets_for(m, side)
    pk = m.get("pack") or mine.get("pack") or theirs.get("pack")
    try:
        r = await services.llm_json(services.VOICE, f"write one pickup line from my pet to their pet, in my pet's voice, max 110 chars, wholesome, specific to both.\n"
                                    f"my pet: {services.pet_desc(mine)}\ntheir pet: {services.pet_desc(theirs)}\n{date_hint(pk)}return JSON: {{\"text\": \"...\"}}")
        return {"text": str(r.get("text", "")).lower()[:200], "pet_name": mine.get("name")}
    except Exception as e:
        logger.error("flirt failed: %s", e)
        raise HTTPException(502, "your pet got shy. try again.")


def park_hint(m):
    names = m.get("parks") or []
    return f"set it at one of these real parks near them (use the exact name): {', '.join(names)}\n" if names else ""


class Area(BaseModel):
    lat: Optional[float] = Field(None, ge=-90, le=90)
    lon: Optional[float] = Field(None, ge=-180, le=180)


async def new_date_idea(m, side):
    mine, theirs = await pets_for(m, side)
    r = await services.llm_json(services.VOICE, f"suggest a specific, funny first date for these two pets, max 110 chars, e.g. 'splash zone at the park, 7am. bring 3 tennis balls, they'll lose 2.'\n"
                                f"pet A: {services.pet_desc(mine)}\npet B: {services.pet_desc(theirs)}\n{date_hint(m.get('pack'), mine.get('pack'), theirs.get('pack'))}"
                                f"{park_hint(m)}avoid: {m.get('report', {}).get('first_date', '')}\nreturn JSON: {{\"first_date\": \"...\"}}")
    return str(r.get("first_date", "")).lower()


@router.post("/conversations/{mid}/date-card")
async def date_card(mid: str, body: Optional[Area] = None, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    open_or_403(m)
    rep = m.get("report")
    if not rep:
        raise HTTPException(400, "open the compatibility report first")
    text = rep["first_date"]
    if body and body.lat is not None and body.lon is not None:
        try:
            names = [p["name"] for p in await asyncio.wait_for(nearby_parks(body.lat, body.lon), 20)]
        except (asyncio.TimeoutError, parks_mod.ParksDown):
            names = []
        if names:
            m["parks"] = names
            await db.matches.update_one({"id": mid}, {"$set": {"parks": names}})
            try:
                text = await new_date_idea(m, side) or text
            except Exception as e:
                logger.warning("park date idea failed: %s", e)
    msg = await save_msg(m, side, "date", text, status="proposed", sender_owner=who["owner"])
    await push(m, msg, side)
    return msg_out(msg)


@router.get("/conversations/{mid}/playdate-spots")
async def playdate_spots(mid: str, lat: float, lon: float, who=Depends(chat_actor)):
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise HTTPException(422, "bad location")
    m, side = await member_match(mid, who)
    open_or_403(m)
    _, theirs = await pets_for(m, side)
    lat, lon = geo.r2(lat), geo.r2(lon)
    raw = await db.pets.find_one({"id": theirs.get("id")}, {"_id": 0, "id": 1, "loc": 1, "is_seed": 1, "country_pet": 1}) or {}
    pos = geo.pet_pos(raw, lat, lon) if raw else None
    tlat, tlon = pos or geo.offset(lat, lon, 2.0, 1.0)
    mlat, mlon = (lat + tlat) / 2, (lon + tlon) / 2
    them = theirs.get("name")
    near = await parks_mod.cached_places(mlat, mlon)
    task = asyncio.create_task(nearby_places(mlat, mlon))
    task.add_done_callback(lambda t: t.cancelled() or t.exception())
    more = False
    if near:
        more = not task.done()
    else:
        try:
            places = await asyncio.wait_for(asyncio.shield(task), 4)
        except asyncio.TimeoutError:
            return {"spots": [], "them": them, "pending": True}
        except parks_mod.ParksDown:
            return {"spots": [], "them": them, "failed": True}
        near = sorted([p for p in places if p["kind"] in ("park", "dog_park")] or places, key=lambda p: geo.km_between(mlat, mlon, p["lat"], p["lon"]))[:5]
    spots = [{"name": p["name"], "kind": p["kind"], "lat": round(p["lat"], 5), "lon": round(p["lon"], 5),
              "me": geo.bucket(geo.km_between(lat, lon, p["lat"], p["lon"])), "them": geo.bucket(geo.km_between(tlat, tlon, p["lat"], p["lon"]))} for p in near]
    await db.matches.update_one({"id": mid}, {"$set": {"playdate_spots": spots}})
    return {"spots": spots, "them": them, "more": more}


class PlaydateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    day: Literal["today", "tomorrow", "saturday", "sunday"]
    time: Literal["morning", "afternoon", "evening"]
    custom: bool = False
    replaces: Optional[str] = Field(default=None, max_length=40)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lon: Optional[float] = Field(default=None, ge=-180, le=180)
    kind: Optional[Literal["cafe", "vet", "park", "shop", "groomer", "dog_park"]] = None


@router.post("/conversations/{mid}/playdate")
async def post_playdate(mid: str, body: PlaydateIn, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    open_or_403(m)
    spot = next((s for s in m.get("playdate_spots") or [] if s["name"] == body.name), None)
    old = await db.messages.find_one({"id": body.replaces, "match_id": mid, "kind": "date", "status": "proposed"}, {"_id": 0}) if body.replaces else None
    if not spot and old and (old.get("place") or {}).get("name") == body.name:
        spot = old["place"]
    if not spot and body.custom and body.name.strip():
        spot = {"name": clean_text(body.name.strip())[:60], "kind": body.kind or "park", "custom": True}
        if body.lat is not None and body.lon is not None:
            spot.update({"lat": round(body.lat, 5), "lon": round(body.lon, 5)})
    if not spot:
        raise HTTPException(400, "pick one of the suggested spots")
    if old:
        await db.messages.update_one({"id": old["id"]}, {"$set": {"status": "swapped"}})
    msg = await save_msg(m, side, "date", f"playdate at {spot['name']}", status="proposed", sender_owner=who["owner"], place=spot, day=body.day, time=body.time)
    await push(m, msg, side)
    return msg_out(msg)


class DateAnswer(BaseModel):
    answer: Literal["yes", "another"]


@router.post("/conversations/{mid}/messages/{msg_id}/date")
async def date_answer(mid: str, msg_id: str, body: DateAnswer, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    open_or_403(m)
    card = await db.messages.find_one({"id": msg_id, "match_id": mid, "kind": "date"}, {"_id": 0})
    if not card or card.get("status") != "proposed":
        raise HTTPException(400, "this date card was already answered")
    if card.get("place") and card.get("side") == side:
        raise HTTPException(400, "that's your own invite. they get to answer it.")
    mine, _ = await pets_for(m, side)
    if body.answer == "yes":
        await db.messages.update_one({"id": msg_id}, {"$set": {"status": "accepted"}})
        msg = await save_msg(m, "system", "system", f"{mine['name'].lower()}'s human said sounds good. it's a date.")
    elif card.get("place"):
        spots = m.get("playdate_spots") or []
        names = [s["name"] for s in spots]
        i = names.index(card["place"]["name"]) if card["place"]["name"] in names else -1
        nxt = spots[(i + 1) % len(spots)] if len(spots) > 1 else None
        if not nxt:
            raise HTTPException(400, "no other spots nearby. try planning again.")
        await db.messages.update_one({"id": msg_id}, {"$set": {"status": "swapped"}})
        msg = await save_msg(m, side, "date", f"playdate at {nxt['name']}", status="proposed", sender_owner=who["owner"], place=nxt, day=card.get("day"), time=card.get("time"))
    else:
        await ai_quota(who["owner"])
        try:
            idea = await new_date_idea(m, side)
        except Exception as e:
            logger.error("date idea failed: %s", e)
            raise HTTPException(502, "couldn't think of a new date. try again.")
        await db.messages.update_one({"id": msg_id}, {"$set": {"status": "swapped"}})
        msg = await save_msg(m, side, "date", idea, status="proposed", sender_owner=who["owner"])
    for o in (m.get("a_owner"), m.get("b_owner")):
        await hub.send(o, {"type": "date_update", "match_id": mid, "message_id": msg_id})
    await push(m, msg, side)
    return msg_out(msg)


# ---------- safety ----------
@router.post("/conversations/{mid}/unmatch")
async def unmatch(mid: str, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    await db.matches.update_one({"id": mid}, {"$set": {"status": "unmatched", "closed_by": side}})
    await hub.send(m.get("b_owner") if side == "a" else m.get("a_owner"), {"type": "closed", "match_id": mid})
    return {"ok": True}


@router.post("/conversations/{mid}/block")
async def block(mid: str, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    _, theirs = await pets_for(m, side)
    target = m.get("b_owner") if side == "a" else m.get("a_owner")
    await db.blocks.update_one({"blocker": who["owner"], "match_id": mid},
                               {"$setOnInsert": {"id": uuid.uuid4().hex[:12], "blocker": who["owner"], "blocked": target, "blocked_pet": theirs.get("id"),
                                                 "match_id": mid, "pet_name": theirs.get("name"), "created_at": now().isoformat()}}, upsert=True)
    await db.matches.update_one({"id": mid}, {"$set": {"status": "blocked", "closed_by": side}})
    await hub.send(target, {"type": "closed", "match_id": mid})
    return {"ok": True}


class ReportIn(BaseModel):
    reason: Literal["spam", "rude or abusive", "fake profile", "not a pet", "other"]
    note: Optional[str] = Field(default="", max_length=500)


@router.post("/conversations/{mid}/report")
async def report_chat(mid: str, body: ReportIn, who=Depends(chat_actor)):
    m, side = await member_match(mid, who)
    mine, theirs = await pets_for(m, side)
    doc = {"id": uuid.uuid4().hex[:12], "match_id": mid, "reporter": who["owner"], "reporter_pet": mine.get("name"),
           "reporter_name": mine.get("owner_name") or "", "pet_id": theirs.get("id"), "pet_owner": m.get("b_owner") if side == "a" else m.get("a_owner"),
           "reason": body.reason, "note": (body.note or "").strip(), "status": "open", "created_at": now().isoformat()}
    await db.reports.insert_one(dict(doc))
    if theirs.get("id"):
        reporters = await db.reports.distinct("reporter", {"pet_id": theirs["id"], "status": {"$in": ["open", "auto-hidden"]}})
        if len(reporters) >= 3:
            await db.pets.update_one({"id": theirs["id"]}, {"$set": {"hidden": True, "auto_hidden": True}})
            await db.reports.update_many({"pet_id": theirs["id"], "status": "open"}, {"$set": {"status": "auto-hidden"}})
    return {"ok": True}


# ---------- demo pet owner replies ----------
async def demo_reply(mid):
    try:
        await asyncio.sleep(1.2)
        m = await db.matches.find_one({"id": mid}, {"_id": 0})
        if not m or m.get("status", "active") != "active":
            return
        await hub.send(m["a_owner"], {"type": "typing", "match_id": mid, "side": "b"})
        if m.get("replying"):
            return
        await db.matches.update_one({"id": mid}, {"$set": {"replying": True}})
        mine, theirs = await pets_for(m, "a")
        hist = await db.messages.find({"match_id": mid, "kind": {"$in": ["text", "photo", "date"]}}, {"_id": 0}).sort("created_at", -1).to_list(10)
        convo = "\n".join(f"{'them' if h['side'] == 'a' else 'you'}: {h['text'] or '[sent a photo of their pet]'}" for h in reversed(hist))
        owner = theirs.get("owner_name") or "sam"
        try:
            r = await services.llm_json(services.VOICE, f"you are {owner}, the human owner of this pet on a pet dating app: {services.pet_desc(theirs)}.\n"
                                        f"you're chatting with the owner of: {services.pet_desc(mine)}.\nconversation (latest last):\n{convo}\n"
                                        f"reply as {owner} (the human, not the pet) in 1-2 short lines, max 160 chars, friendly and funny. never share contact info.\n"
                                        f"{date_hint(m.get('pack'), theirs.get('pack'))}return JSON: {{\"reply\": \"...\"}}")
            text = clean_text(str(r.get("reply", "")).lower())[:240] or "haha same. tell me more."
        except Exception as e:
            logger.error("demo reply failed: %s", e)
            text = "sorry, got distracted by a squirrel. what were we saying?"
        ts = now().isoformat()
        await db.messages.update_many({"match_id": mid, "side": "a", "seen_at": None}, {"$set": {"seen_at": ts}})
        await hub.send(m["a_owner"], {"type": "seen", "match_id": mid, "side": "b", "at": ts})
        msg = await save_msg(m, "b", "text", text, ai=True)
        await push(m, msg, "b")
    finally:
        await db.matches.update_one({"id": mid}, {"$set": {"replying": False}})


# ---------- websocket ----------
@router.websocket("/ws")
async def ws_endpoint(ws: WebSocket, token: str = "", device: str = ""):
    owner = None
    if token:
        try:
            uid = verify_session_token(token)["sub"]
            u = await db.users.find_one({"user_id": uid}, {"_id": 0, "owner_id": 1, "banned": 1})
            owner = u and not u.get("banned") and u.get("owner_id")
        except Exception:
            owner = None
    elif len(device) >= 8:
        owner = device
    if not owner:
        await ws.close(code=4401)
        return
    await ws.accept()
    hub.add(owner, ws)
    try:
        while True:
            data = json.loads(await ws.receive_text())
            if data.get("type") == "typing":
                m = await db.matches.find_one({"id": data.get("match_id")}, {"_id": 0, "a_owner": 1, "b_owner": 1, "id": 1})
                side = side_of(m, owner) if m else None
                if side:
                    await hub.send(m.get("b_owner") if side == "a" else m.get("a_owner"), {"type": "typing", "match_id": m["id"], "side": side})
    except (WebSocketDisconnect, Exception):
        pass
    finally:
        hub.drop(owner, ws)


_ = require_user
