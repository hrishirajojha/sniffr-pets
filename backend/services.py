import base64
import io
import json
import os
import time
import uuid
from urllib.parse import urlparse

import requests
from PIL import Image, ImageOps
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone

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
    r = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage()}, timeout=60)
    if r.status_code == 404:
        r = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(force=True)}, timeout=60)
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


def remove_background(data_url: str, timeout_s: int = 35) -> str:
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


def process_upload(raw: bytes) -> dict:
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    img.thumbnail((1024, 1024))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=88)
    jpg = buf.getvalue()
    uid = uuid.uuid4().hex
    orig = put_object(f"{APP_NAME}/uploads/{uid}.jpg", jpg, "image/jpeg")["path"]
    result = {"original_path": orig, "photo_path": orig, "photo_type": "image/jpeg", "cutout": False}
    try:
        out_url = remove_background("data:image/jpeg;base64," + base64.b64encode(jpg).decode())
        png = requests.get(out_url, timeout=15)
        png.raise_for_status()
        cut = Image.open(io.BytesIO(png.content)).convert("RGBA")
        bbox = cut.getbbox()
        if bbox:
            cut = cut.crop(bbox)
        b2 = io.BytesIO()
        cut.save(b2, "PNG", optimize=True)
        result["photo_path"] = put_object(f"{APP_NAME}/cutouts/{uid}.png", b2.getvalue(), "image/png")["path"]
        result["photo_type"] = "image/png"
        result["cutout"] = True
    except Exception as e:  # fall back to organic crop
        result["error"] = str(e)
    return result


# ---------- LLM ----------
async def llm_json(system: str, prompt: str) -> dict:
    chat = LlmChat(api_key=LLM_KEY, session_id=uuid.uuid4().hex, system_message=system).with_model("anthropic", "claude-sonnet-5-5")
    text = ""
    async for ev in chat.stream_message(UserMessage(text=prompt)):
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
