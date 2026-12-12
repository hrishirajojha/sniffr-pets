"""raw2/*.png -> webp in /public/art, plus a contact sheet."""
import io, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAW = "/app/design/raw2"; OUT = "/app/frontend/public/art"
sys.path.insert(0, "/app/design")


def key(im):
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.maximum(r, g); d = b - m
    alpha = 1 - np.clip((d - 40) / 90, 0, 1)
    b2 = np.where(d > 12, np.minimum(b, m + 12), b)
    return Image.fromarray(np.dstack([r, g, b2, alpha * 255]).astype(np.uint8), "RGBA")


def webp(im, path, cap, q=88):
    while True:
        im.save(path, "WEBP", quality=q, method=6)
        if os.path.getsize(path) <= cap or q <= 30: break
        q -= 6
    print(os.path.basename(path), im.size, os.path.getsize(path) // 1024, "KB q", q)


def cover(im, w, h, cx=0.5, cy=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = round((im.width - w) * cx); y = round((im.height - h) * cy)
    return im.crop((x, y, x + w, y + h))


def seamless(im, n):
    a = np.asarray(im.convert("RGB").resize((n, n), Image.LANCZOS)).astype(np.float32)
    r = np.roll(a, (n // 2, n // 2), (0, 1))
    t = np.clip(np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n * 0.16), 0, 1); t = t * t * (3 - 2 * t)
    w = (t[:, None] * t[None, :])[..., None]
    return Image.fromarray((a * w + r * (1 - w)).astype(np.uint8))


want = sys.argv[1:]
ok = lambda n: not want or any(w in n for w in want)
for n in ["ledge-cat-lying", "ledge-cat-hanging", "ledge-dog-lying", "ledge-cat-rolling", "float-dachshund", "float-cat", "float-golden"]:
    if not ok(n): continue
    k = key(Image.open(f"{RAW}/{n}.png"))
    al = k.split()[3].point(lambda v: 255 if v > 40 else 0)
    a = np.asarray(k).copy(); op = a[..., 3] > 40
    thin = (op.sum(0) > 0) & (op.sum(0) < 14)
    if n in ("ledge-cat-lying", "ledge-cat-rolling") and thin.sum() > 20:
        ys = np.nonzero(op[:, thin])[0]; ly = int(np.median(ys))
        a[:, thin, 3] = 0
        k = Image.fromarray(a, "RGBA"); al = k.split()[3].point(lambda v: 255 if v > 40 else 0)
        bb = al.getbbox(); print(n, "ledge at", round((ly - bb[1]) / (bb[3] - bb[1]), 3))
    k = k.crop(al.getbbox()); k.thumbnail((500, 500), Image.LANCZOS)
    webp(k, f"{OUT}/{n}.webp", 120_000, 90)
for n in ["paddle-golden", "paddle-ginger", "paddle-dachshund", "paddle-white-cat", "paddle-corgi", "paddle-tabby", "paddle-calico"]:
    if not ok(n): continue
    k = key(Image.open(f"{RAW}/{n}.png"))
    al = k.split()[3].point(lambda v: 255 if v > 40 else 0)
    k = k.crop(al.getbbox()); k.thumbnail((360, 360), Image.LANCZOS)
    webp(k, f"{OUT}/{n}.webp", 60_000, 90)
for n, (w, h, cap) in {"scene-garden-wall": (2400, 1500, 300_000), "scene-garden-wall-m": (1080, 1920, 200_000), "bg-pond": (2400, 1500, 300_000), "bg-pond-m": (1080, 2000, 200_000)}.items():
    if ok(n): webp(cover(Image.open(f"{RAW}/{n}.png").convert("RGB"), w, h), f"{OUT}/{n}.webp", cap, 80)
if ok("starry"):
    webp(seamless(Image.open(f"{RAW}/bg-starry-swirl.png"), 1200), f"{OUT}/bg-starry-swirl.webp", 300_000, 80)
if ok("lineart"):
    a = np.asarray(Image.open(f"{RAW}/pattern-lineart.png").convert("L").resize((1000, 1000), Image.LANCZOS)).astype(np.float32)
    bg = np.percentile(a, 60); al = np.clip((bg - 14 - a) / 70, 0, 1)
    al[:10] = al[-10:] = 0; al[:, :10] = al[:, -10:] = 0
    al = al[..., None]
    out = np.array([0xF7, 0xED, 0xE8], np.float32) * (1 - al) + np.array([0x9A, 0x6A, 0x52], np.float32) * al
    Image.fromarray(out.astype(np.uint8)).save(f"{OUT}/pattern-lineart.webp", "WEBP", lossless=True, method=6)
    print("pattern-lineart.webp", os.path.getsize(f"{OUT}/pattern-lineart.webp") // 1024, "KB")
if ok("autumn"):
    k = key(Image.open(f"{RAW}/pattern-golden-autumn.png")).resize((1200, 1200), Image.LANCZOS)
    a = np.asarray(k).copy(); a[:8, :, 3] = 0; a[-8:, :, 3] = 0; a[:, :8, 3] = 0; a[:, -8:, 3] = 0
    rng = np.random.default_rng(4)
    noise = rng.normal(0, 3.2, (1200, 1200, 1))
    paper = np.clip(np.array([0xF4, 0xF1, 0xEA], np.float32) + noise, 0, 255).astype(np.uint8)
    base = Image.fromarray(np.dstack([paper, np.full((1200, 1200), 255, np.uint8)]), "RGBA")
    base.alpha_composite(Image.fromarray(a, "RGBA"))
    webp(base.convert("RGB"), f"{OUT}/pattern-golden-autumn.webp", 300_000, 82)

# contact sheet
names = ["scene-garden-wall", "scene-garden-wall-m", "bg-pond", "bg-pond-m", "bg-starry-swirl", "pattern-lineart", "pattern-golden-autumn",
         "ledge-cat-lying", "ledge-cat-hanging", "ledge-dog-lying", "ledge-cat-rolling", "float-dachshund", "float-cat", "float-golden"]
cell, cols = 440, 4
rows = (len(names) + cols - 1) // cols
sheet = Image.new("RGB", (cols * cell, rows * (cell + 30)), "#DCD3C4")
d = ImageDraw.Draw(sheet)
for i, n in enumerate(names):
    im = Image.open(f"{OUT}/{n}.webp").convert("RGBA"); im.thumbnail((cell - 20, cell - 20), Image.LANCZOS)
    x = (i % cols) * cell + (cell - im.width) // 2; y = (i // cols) * (cell + 30) + (cell - im.height) // 2
    sheet.paste(im, (x, y), im)
    d.text(((i % cols) * cell + 12, (i // cols) * (cell + 30) + cell + 6), n, fill="#1F1B16")
os.makedirs("/app/frontend/public/review", exist_ok=True)
sheet.save("/app/frontend/public/review/00-new-art-contact-sheet.jpg", quality=82)
sheet.save("/tmp/sheet.jpg", quality=70)
