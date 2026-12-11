import asyncio
import hmac
import os
import uuid
from datetime import timedelta
from html import escape
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

import services
from chat import bg, hub, pets_for, save_msg, push
from core import (IN_ENV, PUBLIC, RANK, ROLES, current_member, db, effective_role, logger, now, require_role, track, day)
from emailer import send_email
from packs import public_packs

router = APIRouter(prefix="/api")
admin_only = require_role("admin")


# ---------- analytics ----------
class EventIn(BaseModel):
    name: Literal["landing_visit", "report_viewed", "share_card_downloaded", "share_clicked", "emergent_clicked"]
    channel: Optional[Literal["download", "copy", "whatsapp", "x", "story", "square", ""]] = ""


@router.post("/events")
async def event(body: EventIn):
    await track(body.name, body.channel or "")
    return {"ok": True}


@router.get("/packs")
async def packs():
    return public_packs()


# ---------- admin ----------
@router.get("/admin/reports")
async def admin_reports(admin=Depends(admin_only)):
    reps = await db.reports.find({}, {"_id": 0, "reporter": 0, "pet_owner": 0}).sort("created_at", -1).to_list(200)
    for r in reps:
        r["pet"] = await db.pets.find_one({"id": r.get("pet_id")}, {"_id": 0, "id": 1, "name": 1, "photo_url": 1, "crop": 1, "frame": 1, "cutout": 1,
                                                                  "owner_name": 1, "hidden": 1, "auto_hidden": 1, "species": 1})
        msgs = await db.messages.find({"match_id": r["match_id"]}, {"_id": 0, "sender_owner": 0}).sort("created_at", -1).to_list(20)
        r["messages"] = list(reversed(msgs))
    return reps


class ActionIn(BaseModel):
    action: Literal["dismiss", "warn", "hide", "ban"]


@router.post("/admin/reports/{rid}/action")
async def admin_action(rid: str, body: ActionIn, admin=Depends(admin_only)):
    r = await db.reports.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(404, "report not found")
    owner, pid = r.get("pet_owner"), r.get("pet_id")
    if body.action == "dismiss" and pid:
        await db.pets.update_one({"id": pid, "auto_hidden": True}, {"$set": {"hidden": False, "auto_hidden": False}})
    if body.action == "warn" and owner:
        await db.users.update_one({"owner_id": owner}, {"$push": {"notices": {"id": uuid.uuid4().hex[:8], "read": False, "created_at": now().isoformat(),
                                  "text": "friendly nudge from sniffr: someone flagged a chat. keep it kind, keep it about the pets."}}})
    if body.action == "hide" and pid:
        await db.pets.update_one({"id": pid}, {"$set": {"hidden": True}})
    if body.action == "ban" and owner:
        await db.users.update_many({"owner_id": owner}, {"$set": {"banned": True}})
        await db.pets.update_many({"owner_device": owner}, {"$set": {"hidden": True, "banned": True}})
        await db.matches.update_many({"$or": [{"a_owner": owner}, {"b_owner": owner}]}, {"$set": {"status": "closed"}})
    await db.reports.update_one({"id": rid}, {"$set": {"status": {"dismiss": "dismissed", "warn": "warned", "hide": "hidden", "ban": "banned"}[body.action],
                                                       "reviewed_at": now().isoformat()}})
    return {"ok": True}


@router.get("/admin/blocks")
async def admin_blocks(admin=Depends(admin_only)):
    return await db.blocks.find({}, {"_id": 0, "blocker": 0, "blocked": 0}).sort("created_at", -1).to_list(300)


@router.get("/admin/analytics")
async def admin_analytics(days: int = 14, admin=Depends(admin_only)):
    since = (now() - timedelta(days=days)).strftime("%Y-%m-%d")
    rows = await db.events.find({"day": {"$gte": since}}, {"_id": 0}).sort("day", -1).to_list(5000)
    return rows


@router.get("/users")
async def list_users(admin=Depends(admin_only)):
    people = await db.users.find(IN_ENV, {"_id": 0, "user_id": 1, "email": 1, "role": 1, "banned": 1, "created_at": 1}).to_list(1000)
    return {"roles": [r for r in ROLES if RANK[r] <= RANK[admin["role"]]], "users": [{**p, "role": effective_role(p.get("role"))} for p in people]}


class RoleIn(BaseModel):
    role: str


@router.patch("/users/{user_id}/role")
async def set_role(user_id: str, body: RoleIn, admin=Depends(admin_only)):
    if body.role not in ROLES or RANK[body.role] > RANK[admin["role"]]:
        raise HTTPException(403, "Not allowed")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, {"_id": 0})
    if target is None:
        raise HTTPException(404, "Not found")
    if effective_role(target.get("role")) == "admin" and body.role != "admin" and await db.users.count_documents({"role": "admin", **IN_ENV}) <= 1:
        raise HTTPException(409, "Keep at least one admin")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role}})
    return {"user_id": user_id, "role": body.role}


# ---------- daily digest cron ----------
async def run_digest(run_id: str):
    meta = await db.meta.find_one({"key": "digest"}, {"_id": 0}) or {}
    since = meta.get("last_at") or (now() - timedelta(days=1)).isoformat()
    reps = await db.reports.find({"created_at": {"$gt": since}}, {"_id": 0}).sort("created_at", -1).to_list(100)
    to = os.environ.get("ADMIN_EMAIL", "").split(",")[0].strip()
    if reps and to:
        rows = "".join(f'<tr><td style="padding:6px 0;border-bottom:1px solid #ddd">{escape(r.get("reason", ""))} &middot; '
                       f'{escape(r.get("reporter_pet") or "someone")} reported a pet' + (f': &ldquo;{escape(r["note"][:140])}&rdquo;' if r.get("note") else "")
                       + "</td></tr>" for r in reps[:30])
        html = (f'<table role="presentation" width="100%"><tr><td style="padding:24px;font-family:Arial,sans-serif;color:#1A1714">'
                f'<p style="font-size:20px;font-weight:bold">{len(reps)} new report(s) on sniffr</p><table width="100%">{rows}</table>'
                f'<p>Open the admin page of your sniffr app to review them.</p>'
                f'<p style="font-size:12px;color:#888">Sent by sniffr. We never ask for your password by email.</p></td></tr></table>')
        try:
            await send_email(to=to, subject=f"sniffr: {len(reps)} new report(s) to review", html=html)
        except Exception as e:
            logger.error("digest failed: %s", e)
            return
    await db.meta.update_one({"key": "digest"}, {"$set": {"last_at": now().isoformat(), "last_run": run_id, "last_count": len(reps)}}, upsert=True)


@router.post("/cron/digest")
async def cron_digest(request: Request):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    auth = request.headers.get("authorization", "")
    secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
    if not secret or not auth.startswith("Bearer ") or not hmac.compare_digest(auth[7:], secret):
        raise HTTPException(401, "unauthorized")
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(400, "invalid body")
    run_id = request.headers.get("x-webhook-id") or (body or {}).get("run_id") or uuid.uuid4().hex
    try:
        await db.cron_runs.insert_one({"run_id": run_id, "created_at": now().isoformat()})
    except Exception:
        return {"ok": True, "duplicate": True}
    bg(run_digest(run_id))
    return {"ok": True}


async def run_ratings_check(run_id: str):
    from world import recompute_ratings
    ids = await db.pets.distinct("id", {"country": {"$exists": True, "$ne": None}})
    await recompute_ratings(ids)
    await db.cron_runs.update_one({"run_id": run_id}, {"$set": {"done_at": now().isoformat(), "pets": len(ids)}})
    logger.info("nightly ratings recompute: %d pets", len(ids))


@router.post("/cron/ratings")
async def cron_ratings(request: Request):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    auth = request.headers.get("authorization", "")
    secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
    if not secret or not auth.startswith("Bearer ") or not hmac.compare_digest(auth[7:], secret):
        raise HTTPException(401, "unauthorized")
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(400, "invalid body")
    run_id = "ratings:" + (request.headers.get("x-webhook-id") or (body or {}).get("run_id") or uuid.uuid4().hex)
    try:
        await db.cron_runs.insert_one({"run_id": run_id, "created_at": now().isoformat()})
    except Exception:
        return {"ok": True, "duplicate": True}
    bg(run_ratings_check(run_id))
    return {"ok": True}


# ---------- link previews ----------
_og_cache = {}


async def og_png(key, build):
    if key not in _og_cache:
        if len(_og_cache) > 200:
            _og_cache.clear()
        _og_cache[key] = await asyncio.to_thread(build)
    return Response(_og_cache[key], media_type="image/png", headers={"Cache-Control": "public, max-age=3600"})


@router.get("/og/pet/{pid}.png")
async def og_pet(pid: str):
    p = await db.pets.find_one({"id": pid}, PUBLIC)
    if not p:
        raise HTTPException(404, "pet not found")
    return await og_png(f"p:{pid}:{p.get('photo_url')}", lambda: services.og_card(
        [services.sticker(p.get("photo_url"), p.get("cutout"), 420, -5)], p["name"].lower(), "swipe on me on sniffr", (p.get("bio") or "").replace("\n", " ")))


@router.get("/og/match/{mid}.png")
async def og_match(mid: str):
    m = await db.matches.find_one({"id": mid}, {"_id": 0})
    if not m:
        raise HTTPException(404, "not found")
    a, b = await pets_for(m, "a")
    rep = m.get("report") or {}
    return await og_png(f"m:{mid}:{rep.get('overall')}", lambda: services.og_card(
        [services.sticker(a.get("photo_url"), a.get("cutout"), 300, -8), services.sticker(b.get("photo_url"), b.get("cutout"), 300, 8)],
        f"{rep.get('overall', '??')}% match", f"{a['name']} x {b['name']}".lower()[:28], rep.get("verdict") or "swipe on me on sniffr"))


def origin(request: Request):
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host", "")).split(",")[0].strip()
    return f"https://{host}"


def share_html(request, title, desc, img, target):
    o = origin(request)
    t, d, i, u = escape(title), escape(desc), escape(o + img), escape(o + target)
    return HTMLResponse(f"""<!doctype html><html><head><meta charset="utf-8"><title>{t}</title>
<meta name="description" content="{d}"><meta property="og:type" content="website"><meta property="og:site_name" content="sniffr">
<meta property="og:title" content="{t}"><meta property="og:description" content="{d}"><meta property="og:image" content="{i}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:url" content="{u}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{t}"><meta name="twitter:description" content="{d}">
<meta name="twitter:image" content="{i}"><meta http-equiv="refresh" content="0;url={u}"></head>
<body><script>location.replace({u!r})</script><a href="{u}">open sniffr</a></body></html>""")


@router.get("/share/pet/{pid}")
async def share_pet(pid: str, request: Request):
    p = await db.pets.find_one({"id": pid}, PUBLIC)
    if not p:
        raise HTTPException(404, "pet not found")
    return share_html(request, f"{p['name']} on sniffr — swipe on me", (p.get("bio") or "").replace("\n", " "), f"/api/og/pet/{pid}.png", f"/pet/{pid}")


@router.get("/share/match/{mid}")
async def share_match(mid: str, request: Request):
    m = await db.matches.find_one({"id": mid}, {"_id": 0})
    if not m:
        raise HTTPException(404, "not found")
    a, b = await pets_for(m, "a")
    rep = m.get("report") or {}
    target = f"/pet/{a['id']}" if a.get("id") else f"/pet/{b['id']}"
    return share_html(request, f"{a['name']} × {b['name']}: {rep.get('overall', '??')}% compatible on sniffr", rep.get("verdict") or "swipe on me on sniffr",
                      f"/api/og/match/{mid}.png", target)


# ---------- creator demo mode ----------
class DemoIn(BaseModel):
    device_id: str = Field(min_length=8, max_length=64)


DEMO_PET = {"name": "Waffles", "species": "dog", "age": 2, "breed": "corgi", "owner_name": "you", "cutout": False, "looking_for": "partner in crime",
            "photo_url": "https://images.unsplash.com/photo-1612536057832-2ff7ead58194?w=800&q=80",
            "bio": "short legs, long list of opinions.\nwill herd you toward the snack cupboard.",
            "traits": ["zoomies at 3am", "extremely food motivated", "cuddle monster"],
            "prompts": [{"q": "my most irrational fear", "a": "the vacuum. it knows what it did."},
                        {"q": "i'm weirdly attracted to", "a": "the sound of a cheese wrapper from three rooms away"},
                        {"q": "we'll get along if", "a": "you can keep up. you can't. but try."}]}


@router.post("/demo/setup")
async def demo_setup(body: DemoIn):
    p = await db.pets.find_one({"owner_device": body.device_id, "demo": True}, PUBLIC)
    if not p:
        p = {**DEMO_PET, "id": "demo" + uuid.uuid4().hex[:6], "owner_device": body.device_id, "demo": True, "hidden": True, "is_seed": False,
             "distance": "right here", "sniffs": 0, "super_treats": 0, "matches": 0, "seed_weekly": 0, "created_at": now().isoformat()}
        await db.pets.insert_one(dict(p))
        p.pop("owner_device")
    p.pop("_id", None)
    return p


async def demo_prefill(m):
    a, b = await pets_for(m, "a")
    owner = b.get("owner_name") or "sam"
    for side, text in [("b", f"hi! {owner} here, {b['name'].lower()}'s human. {b['name'].lower()} saw {a['name'].lower()}'s profile and hasn't stopped wagging."),
                       ("a", f"{a['name'].lower()} has been staring at this screen for 10 minutes. it's serious."),
                       ("b", "park this saturday? bring snacks. they will be stolen.")]:
        msg = await save_msg(m, side, "text", text, ai=side == "b", seen_at=now().isoformat())
        await push(m, msg, side)


_ = (hub, day)
