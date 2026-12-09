import io, sys, base64, json, concurrent.futures as cf
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
import requests
from PIL import Image
import services

OUT = sys.argv[2] if len(sys.argv) > 2 else "/app/frontend/public/park"
items = json.load(open(sys.argv[1]))


def one(slug, url):
    raw = requests.get(url, timeout=60).content
    if slug.startswith("park_bg") or slug.startswith("m_sky"):
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        im.save(f"{OUT}/{slug}.webp", "WEBP", quality=82)
        return slug, im.size
    du = "data:image/jpeg;base64," + base64.b64encode(raw).decode()
    cut = requests.get(services.remove_background(du, 90), timeout=60).content
    im = Image.open(io.BytesIO(cut)).convert("RGBA")
    a = im.split()[3].point(lambda v: 255 if v > 24 else 0)
    if not slug.startswith("m_dog"):
        im = im.crop(a.getbbox())
    big = slug in ("m_clouds", "m_hills", "m_meadow", "m_fore")
    im.thumbnail((1600, 1600) if big else (720, 720))
    im.save(f"{OUT}/{slug}.webp", "WEBP", quality=86)
    return slug, im.size


with cf.ThreadPoolExecutor(8) as ex:
    for f in cf.as_completed([ex.submit(one, s, u) for s, u in items.items()]):
        try:
            print(f.result(), flush=True)
        except Exception as e:
            print("ERR", e, flush=True)
