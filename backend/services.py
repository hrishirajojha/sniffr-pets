import base64
import io
import json
import os
import time
import uuid
from urllib.parse import urlparse

import requests
from PIL import Image, ImageOps
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone, ImageContent
from PIL import ImageDraw, ImageFilter, ImageFont

APP_NAME = "sniffr"
LLM_KEY = os.environ["EMERGENT_LLM_KEY"]
PROXY_BASE = ((os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com").rstrip("/")
STORAGE_URL = PROXY_BASE + "/objstore/api/v1/storage"
FAL_BASE = PROXY_BASE + "/api/v1/fal"
FAL_QUEUE_BASE = FAL_BASE + "/queue"
BG_ENDPOINT = "fal-ai/birefnet"
_storage_key = None


# ---------- object storage ----------
def init_storage(force: bool = False):
    global _storage_key
    if _storage_key and not force:
        return _storage_key
    r = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": LLM_KEY}, timeout=30)
    r.raise_for_status()
    _storage_key = r.json()["storage_key"]
    return _storage_key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    r = requests.put(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(), "Content-Type": content_type}, data=data, timeout=120)
    r.raise_for_status()
    return r.json()


def get_object(path: str):
    for attempt in range(3):
        r = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage()}, timeout=60)
        if r.status_code == 404:
            r = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(force=True)}, timeout=60)
        if r.status_code < 500:
            break
        time.sleep(0.4 * (attempt + 1))
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "application/octet-stream")


# ---------- fal background removal (Universal Key: queue inference via Emergent proxy only) ----------
def _fal_headers(extra=None):
    h = {"Authorization": f"Bearer {LLM_KEY}", "Content-Type": "application/json"}
    if os.environ.get("job_id"):
        h["X-App-ID"] = h["X-Job-ID"] = os.environ["job_id"]
    if os.environ.get("run_id"):
        h["X-Environment-ID"] = os.environ["run_id"]
    if extra:
        h.update(extra)
    return h


def _trusted(url: str) -> str:
    c, q = urlparse(url), urlparse(FAL_QUEUE_BASE)
    if c.scheme != q.scheme or c.netloc != q.netloc or not c.path.startswith(q.path.rstrip("/") + "/") or c.username or c.fragment:
        raise RuntimeError("untrusted queue url")
    return url


def _get_retry(url, deadline):
    delay = 1
    for attempt in range(5):
        try:
            return requests.get(url, headers=_fal_headers(), timeout=max(1, min(30, deadline - time.monotonic())))
        except (requests.ConnectTimeout, requests.ReadTimeout, requests.ConnectionError):
            if attempt == 4 or time.monotonic() + delay > deadline:
                raise
            time.sleep(delay)
            delay *= 2


def remove_background(data_url: str, timeout_s: int = 55) -> str:
    r = requests.post(f"{FAL_BASE}/proxy", headers=_fal_headers({"X-Fal-Target-Url": f"https://queue.fal.run/{BG_ENDPOINT}"}),
                      json={"image_url": data_url, "output_format": "png"}, timeout=20)
    if r.status_code == 402:
        raise RuntimeError("insufficient credits")
    r.raise_for_status()
    sub = r.json()
    status_url, response_url = _trusted(sub["status_url"]), _trusted(sub["response_url"])
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        s = _get_retry(status_url, deadline)
        s.raise_for_status()
        st = (s.json().get("status") or "").upper()
        if st in {"COMPLETED", "OK"}:
            res = _get_retry(response_url, deadline)
            res.raise_for_status()
            return res.json()["image"]["url"]
        if st in {"FAILED", "CANCELLED", "CANCELED", "ERROR"}:
            raise RuntimeError(f"bg removal failed: {st}")
        time.sleep(1.5)
    raise RuntimeError("bg removal timed out")


def luma(jpg: bytes) -> float:
    # average brightness 0..1, used to skip photos that read as a dark square at thumbnail size
    px = Image.open(io.BytesIO(jpg)).convert("L").resize((64, 64)).getdata()
    return round(sum(px) / (64 * 64 * 255), 3)


def normalize(raw: bytes) -> bytes:
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    img.thumbnail((1600, 1600))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=88)
    return buf.getvalue()


THUMB = 400


def thumb_path(path: str) -> str:
    return path.rsplit(".", 1)[0] + "_t.webp"


def to_webp(jpg: bytes, max_side: int = 1600) -> bytes:
    img = Image.open(io.BytesIO(jpg))
    img.thumbnail((max_side, max_side))
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=82, method=4)
    return buf.getvalue()


def save_original(raw: bytes, folder: str = "uploads"):
    jpg = normalize(raw)
    uid = uuid.uuid4().hex
    path = put_object(f"{APP_NAME}/{folder}/{uid}.webp", to_webp(jpg), "image/webp")["path"]
    put_object(thumb_path(path), to_webp(jpg, THUMB), "image/webp")
    return uid, jpg, path


def make_cutout(uid: str, jpg: bytes) -> str:
    out_url = remove_background("data:image/jpeg;base64," + base64.b64encode(jpg).decode())
    png = requests.get(out_url, timeout=15)
    png.raise_for_status()
    cut = Image.open(io.BytesIO(png.content)).convert("RGBA")
    bbox = cut.getchannel("A").getbbox()
    if not bbox or (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) < 0.04 * cut.width * cut.height:
        raise ValueError("cutout came back empty")
    cut = cut.crop(bbox)
    cut.thumbnail((900, 900))
    b2 = io.BytesIO()
    cut.save(b2, "WEBP", quality=82, method=4)
    return put_object(f"{APP_NAME}/cutouts/{uid}.webp", b2.getvalue(), "image/webp")["path"]


# ---------- LLM ----------
async def llm_json(system: str, prompt: str, images=None) -> dict:
    chat = LlmChat(api_key=LLM_KEY, session_id=uuid.uuid4().hex, system_message=system).with_model("anthropic", "claude-sonnet-5-5")
    text = ""
    msg = UserMessage(text=prompt, file_contents=images) if images else UserMessage(text=prompt)
    async for ev in chat.stream_message(msg):
        if isinstance(ev, TextDelta):
            text += ev.content
        elif isinstance(ev, StreamDone):
            break
    return json.loads(text[text.find("{"): text.rfind("}") + 1])


VOICE = ("You write for sniffr, a dating app for pets. Tone: dry, funny, wholesome, never mean, never crude. "
         "All lowercase. No emojis, no hashtags. Respond with ONLY a valid JSON object, no prose, no code fences.")


def pet_desc(p: dict) -> str:
    return (f"name: {p.get('name')}, species: {p.get('species')}, age: {p.get('age')}, breed: {p.get('breed') or 'unknown'}, "
            f"traits: {', '.join(p.get('traits') or [])}, looking for: {p.get('looking_for')}, bio: {p.get('bio') or '-'}")


async def check_pet(jpg: bytes) -> str:
    img = Image.open(io.BytesIO(jpg))
    img.thumbnail((512, 512))
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=80)
    r = await llm_json("You are an image safety classifier. Respond with ONLY a JSON object.",
                       'classify this uploaded photo for a pet dating app. return {"verdict": "pet" | "person" | "screenshot" | "unsafe" | "other"}. '
                       '"pet" = a real animal is the clear main subject (people may appear in the background). '
                       '"screenshot" = a screen capture, meme or text image. "unsafe" = nudity, gore, violence.',
                       [ImageContent(image_base64=base64.b64encode(buf.getvalue()).decode())])
    return str(r.get("verdict", "pet")).lower()


# ---------- open graph images ----------
FONT_DIR = os.path.join(os.path.dirname(__file__), "fonts")


def _font(name, size, var=None):
    f = ImageFont.truetype(os.path.join(FONT_DIR, name), size)
    if var:
        try:
            f.set_variation_by_name(var)
        except Exception:
            pass
    return f


def load_image(url: str):
    if url.startswith("/api/files/"):
        data, _ = get_object(url[len("/api/files/"):])
    else:
        r = requests.get(url, timeout=20)
        r.raise_for_status()
        data = r.content
    return Image.open(io.BytesIO(data))


def sticker(url, cutout: bool, size: int, rot: float):
    try:
        img = load_image(url).convert("RGBA") if url else None
    except Exception:
        img = None
    if img is None:
        img = Image.new("RGBA", (size, size), (244, 238, 226, 255))
    if cutout:
        img.thumbnail((size - 24, size - 24))
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        canvas.paste(img, ((size - img.width) // 2, (size - img.height) // 2), img)
        alpha = canvas.split()[3].filter(ImageFilter.MaxFilter(17))
        out = Image.new("RGBA", (size, size), (255, 255, 255, 0))
        out.paste((255, 255, 255, 255), (0, 0), alpha)
        out.alpha_composite(canvas)
    else:
        img = ImageOps.fit(img, (size - 20, size - 20))
        mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.width, img.height), radius=img.width // 3, fill=255)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        ImageDraw.Draw(out).rounded_rectangle((0, 0, size - 1, size - 1), radius=size // 3, fill=(255, 255, 255, 255))
        out.paste(img, (10, 10), mask)
    shadow = Image.new("RGBA", (size + 40, size + 40), (0, 0, 0, 0))
    sh = out.split()[3].point(lambda a: 70 if a else 0)
    shadow.paste((26, 23, 20, 255), (26, 30), sh)
    shadow = shadow.filter(ImageFilter.GaussianBlur(8))
    shadow.alpha_composite(out, (10, 10))
    return shadow.rotate(rot, resample=Image.BICUBIC, expand=True)


def og_card(stickers, title: str, sub: str, note: str) -> bytes:
    W, H = 1200, 630
    im = Image.new("RGBA", (W, H), (244, 238, 226, 255))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((40, 40, 600, 590), radius=36, fill=(31, 63, 214, 255), outline=(26, 23, 20, 255), width=5)
    if len(stickers) == 1:
        s = stickers[0]
        im.alpha_composite(s, (320 - s.width // 2, 315 - s.height // 2))
    else:
        a, b = stickers
        im.alpha_composite(a, (200 - a.width // 2, 300 - a.height // 2))
        im.alpha_composite(b, (440 - b.width // 2, 330 - b.height // 2))
    big = _font("bric.ttf", 92, "ExtraBold")
    d.text((650, 150), title[:14], font=big, fill=(26, 23, 20, 255))
    tw = d.textlength(sub, font=_font("bric.ttf", 40, "Bold"))
    d.rectangle((646, 290, 662 + min(tw, 520), 345), fill=(215, 245, 91, 255))
    d.text((654, 290), sub, font=_font("bric.ttf", 40, "Bold"), fill=(26, 23, 20, 255))
    y = 380
    for line in _wrap(note, 30)[:3]:
        d.text((652, y), line, font=_font("caveat.ttf", 44, "Bold"), fill=(212, 50, 31, 255))
        y += 50
    d.text((652, 540), "sniffr", font=_font("bric.ttf", 48, "ExtraBold"), fill=(26, 23, 20, 255))
    d.text((960, 556), "made with emergent", font=_font("dmmono.ttf", 20), fill=(110, 104, 95, 255))
    buf = io.BytesIO()
    im.convert("RGB").save(buf, "PNG", optimize=True)
    return buf.getvalue()


def _wrap(text, n):
    words, lines, cur = (text or "").split(), [], ""
    for w in words:
        if len(cur) + len(w) + 1 > n:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    if cur:
        lines.append(cur)
    return lines
