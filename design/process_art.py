"""raw/*.png (blue chroma) -> transparent, cropped, quantised PNGs in /public/art (+ stickers) and a contact sheet."""
import glob, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

RAW = "/app/design/raw"; OUT = "/app/frontend/public/art"; STK = "/app/frontend/public/stickers"


def key(im):
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.maximum(r, g)
    d = b - m
    alpha = 1 - np.clip((d - 40) / 90, 0, 1)
    b2 = np.where(d > 12, np.minimum(b, m + 12), b)
    out = np.dstack([r, g, b2, alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def bbox(im, pad=6):
    al = im.split()[3].point(lambda v: 255 if v > 40 else 0)
    x0, y0, x1, y1 = al.getbbox()
    return max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)


def save(im, path, colors=256):
    q = im.quantize(colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    q.save(path, optimize=True)
    if os.path.getsize(path) > 195_000 and colors > 16: save(im, path, colors // 2)


def size_for(n):
    if n.startswith("face") or n.startswith("prop") or n == "icon-dog-face": return 400
    if n.startswith("badge"): return 500
    return 600


names = [os.path.basename(f)[:-4] for f in sorted(glob.glob(f"{RAW}/*.png"))]
if len(sys.argv) > 1: names = [n for n in names if any(w in n for w in sys.argv[1:])]
for n in names:
    im = Image.open(f"{RAW}/{n}.png")
    if n.startswith("pattern"):
        s = min(im.size); t = im.convert("RGB").crop(((im.width - s) // 2, (im.height - s) // 2, (im.width + s) // 2, (im.height + s) // 2)).resize((600, 600), Image.LANCZOS)
        tile = Image.new("RGB", (1200, 1200))
        tile.paste(t, (0, 0)); tile.paste(t.transpose(Image.FLIP_LEFT_RIGHT), (600, 0))
        tile.paste(t.transpose(Image.FLIP_TOP_BOTTOM), (0, 600)); tile.paste(t.transpose(Image.ROTATE_180), (600, 600))
        from PIL import ImageFilter
        continue  # tile is built once by hand (see PRD), keep it
    k = key(im)
    if n.startswith("sticker"):
        k = k.resize((1280, 720), Image.LANCZOS).crop((40, 0, 1240, 720))
        save(k, f"/app/design/new-{n}.png"); continue
    k = k.crop(bbox(k)); k.thumbnail((size_for(n),) * 2, Image.LANCZOS)
    save(k, f"{OUT}/{n}.png")

# contact sheet
files = sorted(glob.glob(f"{OUT}/*.png")) + sorted(glob.glob("/app/design/new-sticker*.png"))
cell, cols = 220, 8
rows = (len(files) + cols - 1) // cols
sheet = Image.new("RGB", (cols * cell, rows * (cell + 22)), "#E2D1B3")
dr = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert("RGBA"); im.thumbnail((cell - 16, cell - 16))
    x, y = (i % cols) * cell, (i // cols) * (cell + 22)
    sheet.paste(im, (x + (cell - im.width) // 2, y + (cell - im.height) // 2), im)
    dr.text((x + 6, y + cell + 4), os.path.basename(f)[:-4].replace("critter-", "").replace("new-", "")[:30], fill="#1F1B16")
sheet.save("/app/design/contact.jpg", quality=85)
half = rows // 2
sheet.crop((0, 0, sheet.width, half * (cell + 22))).save("/app/design/contact-1.jpg", quality=80)
sheet.crop((0, half * (cell + 22), sheet.width, sheet.height)).save("/app/design/contact-2.jpg", quality=80)
big = [(os.path.basename(f), os.path.getsize(f) // 1024) for f in files if os.path.getsize(f) > 200_000]
print(len(files), "files; over 200KB:", big)
