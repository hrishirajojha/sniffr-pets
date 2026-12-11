"""Generate sniffr art. usage: python gen_art.py [name-substring ...]  (only missing files are generated)"""
import asyncio, base64, io, os, sys, uuid
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from PIL import Image
import numpy as np
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent

KEY = os.environ["EMERGENT_LLM_KEY"]
MODEL = os.environ.get("ART_MODEL", "gemini-3-pro-image-preview")
RAW = "/app/design/raw"
OUT = "/app/frontend/public/art"
STK = "/app/frontend/public/stickers"
os.makedirs(RAW, exist_ok=True); os.makedirs(OUT, exist_ok=True)

STYLE = ("Hand-drawn cute pet illustration exactly in the style of the reference image _.jpeg: dry-brush crayon texture, "
         "flat muted warm colours, no outlines, solid black rounded nose, small black dot eyes, simple thick black 'w'-shaped "
         "mouth stroke, loose marker strokes for fur. Transparent background, no text, no shadow. ")
BG = ("IMPORTANT: you cannot output real transparency, so paint the whole background as one perfectly flat solid pure blue "
      "#0000FF colour (it will be removed afterwards). Never draw a checkerboard, never a white box, no ground, no shadow, "
      "no border, no frame, no text, no letters. Do not use blue anywhere in the subject. ONE single subject only, centred, "
      "fully inside the canvas with margin unless told otherwise. Chubby, simplified, friendly, slightly goofy. Palette: cream, "
      "white, tan, caramel, rust, chocolate brown, warm grey, charcoal, tiny soft-pink accents. No big shiny anime eyes, "
      "no gradients, no 3D shading, no glossy highlights, no black outlines, not vector clip-art.")
PROP = ("Hand-drawn illustration of an object in the same style as the reference image: dry-brush crayon texture inside flat "
        "muted warm colour fills, slightly uneven soft edges like marker on paper, NO outlines, no gradients, no 3D shading, "
        "no gloss. Transparent background, no text, no shadow. ")

C = {  # critters
 "critter-dachshund-peek": "A black-and-tan dachshund seen from the front, only head, chest and two front paws visible, peeking over an invisible horizontal ledge with both front paws hanging over it. The body is cut off in a straight horizontal line at the bottom of the subject.",
 "critter-dachshund-lying": "A chocolate-brown dachshund lying down flat on its belly, long sausage body in side view, head turned to the viewer.",
 "critter-golden-sitting": "A golden retriever sitting upright, front view, tongue out.",
 "critter-golden-in-box": "A golden retriever puppy sitting inside an open plain brown cardboard box, head and front paws sticking out over the box rim.",
 "critter-corgi-lying": "A corgi lying flat on its belly in a 'sploot', front view, big upright ears, short legs.",
 "critter-pug-standing": "A fawn pug standing upright on its hind legs with front paws raised, body slightly turned but the round face fully FRONT-FACING and tilted up: a symmetrical dark charcoal muzzle mask in the middle of the face, two black dot eyes, a solid black nose, a small w-shaped mouth stroke, two small folded dark charcoal ears. Fawn body, curly tail. Symmetrical face, no lopsided grey patch.",
 "critter-beagle-lying": "A tricolour beagle lying down in side view, head resting on its front paws, long floppy ears.",
 "critter-husky-peek": "A grey-and-white husky seen from the front, only head and two front paws visible, peeking over an invisible horizontal ledge with both paws over it. Cut off in a straight horizontal line at the bottom. Eyes are small black dots.",
 "critter-indie-dog-lying": "A tan Indian street dog (indie, short coat, pointed half-folded ears, slim) lying down in a small tuft of muted olive-green grass.",
 "critter-poodle-sitting": "A cream curly poodle sitting, front view, curly fur drawn with loose loops.",
 "critter-tabby-cat-sitting": "A grey tabby cat sitting upright, front view, tail curled around, a few darker stripes.",
 "critter-black-cat-loaf": "A charcoal-grey (not pure black) cat sitting in a compact bread-loaf pose, paws tucked under, front view, drawn as a soft dry-brush charcoal shape with NO outline stroke around it, slightly lighter grey marker strokes for fur, two tiny cream dot eyes and a small cream w-shaped mouth, soft pink ear insides.",
 "critter-calico-cat-peek": "A calico cat (white with rust and charcoal patches) seen from the front, only head and two front paws visible, peeking over an invisible horizontal ledge. Cut off in a straight horizontal line at the bottom.",
 "critter-white-cat-sleeping": "A white-cream cat sleeping curled up lying down, eyes closed as two small curved black strokes, soft pink ear insides; body clearly visible with warm grey marker strokes.",
 "critter-cat-party-hat": "A ginger cat sitting, front view, wearing a small striped party hat and holding the string of one small rust-red balloon that floats above it.",
 "critter-bunny-sitting": "A cream-and-tan bunny rabbit sitting, front view, long upright ears with soft pink insides.",
 "critter-hamster-in-pot": "A chubby golden hamster sitting inside a small terracotta flower pot, head and tiny paws over the rim.",
 "critter-parrot": "A small parrot perched, side view: muted green body and wings, warm yellow chest, a hooked curved orange beak, ONE small black dot eye. It has NO mouth stroke and NO w-shaped mark anywhere: the chest is plain yellow. Ignore the w-mouth rule for this bird.",
}
FACES = ["golden retriever", "black-and-tan dachshund", "white fluffy samoyed with pink tongue out", "grey schnauzer with bushy eyebrows",
         "rust-and-white spaniel with long ears", "caramel curly poodle", "grey-and-white french bulldog with big upright ears",
         "tan Indian street dog with pointed ears"]
CATS = ["grey tabby cat", "ginger cat", "calico cat", "charcoal black cat with cream dot eyes"]
for i, f in enumerate(FACES): C[f"face-dog-{i+1:02d}"] = f"FACE ONLY: just the head of a {f}, front-facing, filling most of the canvas, no body, no neck."
C["peek-golden"] = "PEEKING OVER A LEDGE: only the head of a golden retriever puppy with floppy ears, front-facing, and directly below the chin its two small front paws side by side resting on an invisible straight horizontal ledge, as if peeking over the top of a wall. Nothing below the paws: no body, no legs, no ledge drawn. Head and paws only, centred."
C["peek-tabby"] = "PEEKING OVER A LEDGE: only the head of a grey tabby cat with darker stripes, pointed ears and a few whisker strokes, front-facing, and directly below the chin its two small front paws side by side resting on an invisible straight horizontal ledge, as if peeking over the top of a wall. Nothing below the paws: no body, no legs, no ledge drawn. Head and paws only, centred."
C["peek-pug"] = "PEEKING OVER A LEDGE: only the head of a fawn pug with a charcoal muzzle mask and small folded dark ears, front-facing, and directly below the chin its two small front paws side by side resting on an invisible straight horizontal ledge, as if peeking over the top of a wall. Nothing below the paws: no body, no legs, no ledge drawn. Head and paws only, centred."
C["peek-bunny"] = "PEEKING OVER A LEDGE: only the head of a white-and-tan bunny with two long upright ears, front-facing, and directly below the chin its two small front paws side by side resting on an invisible straight horizontal ledge, as if peeking over the top of a wall. Nothing below the paws: no body, no legs, no ledge drawn. Head and paws only, centred."
C["peek-indie"] = "PEEKING OVER A LEDGE: only the head of a tan Indian street dog with pointed upright ears, front-facing, and directly below the chin its two small front paws side by side resting on an invisible straight horizontal ledge, as if peeking over the top of a wall. Nothing below the paws: no body, no legs, no ledge drawn. Head and paws only, centred."
for i, f in enumerate(CATS): C[f"face-cat-{i+1:02d}"] = f"FACE ONLY: just the head of a {f}, front-facing, with pointed ears and a few whisker strokes, filling most of the canvas, no body, no neck."
PAWS = ["grey tabby cat with darker stripes", "calico cat with rust and charcoal patches", "white dog with charcoal spots", "chocolate brown dog",
        "ginger cat", "cream dog", "warm grey cat", "tan and white dog"]
for i, f in enumerate(PAWS):
    C[f"paw-reach-{i+1:02d}"] = (f"ONE single foreleg of a {f}, a straight chubby arm coming up vertically from the bottom edge of the canvas "
        "(the arm touches and is cut off by the bottom edge), ending at the top in a round paw shown from the PAD SIDE: four small soft-pink bean toe pads "
        "and one big soft-pink heart-shaped pad. No body, no face, just the arm and the paw.")
P = {  # props
 "prop-ball": "A tennis ball in muted yellow-green with a cream curved seam.",
 "prop-bone": "A cream-white dog bone, horizontal.",
 "prop-bowl": "A rust-red pet food bowl filled with brown kibble, front view.",
 "prop-balloon": "One flat matte caramel-orange party balloon with a short wavy string, no shine, no highlight.",
 "prop-gift": "A soft pink gift box with a cream ribbon bow.",
 "prop-kennel": "A small wooden dog kennel house with a rust roof and a dark arched doorway, front view.",
 "prop-donut-float": "A pool float ring shaped like a pink-frosted donut with sprinkles, seen from above at a slight angle.",
 "prop-frisbee": "A toy frisbee flying disc in bright teal #4FB3B0, seen at a slight tilt as an ellipse, with two concentric ridge rings on its top. Clearly a plastic toy frisbee, not a plate, not brown.",
 "prop-heart": "A simple chunky heart in muted coral red.",
 "prop-sausage-toy": "A chunky plush squeaky dog toy: FOUR plump red-brown sausage links joined by short knotted cream strings, arranged in a loose S curve, soft fabric feel with a few stitch marks. Clearly a soft dog toy.",
 "prop-jar-empty": "An EMPTY glass treat jar with a cork lid, front view. The glass is drawn as a pale cream-grey flat shape with a slightly darker rim line, clearly empty inside, tall and wide.",
 "prop-treat": "One small caramel-brown bone-shaped dog biscuit treat with a few dots on it.",
 "prop-leash": "A rust-red dog leash loosely coiled, with a loop handle and a small grey metal clip.",
 "prop-paw-stamp": "One ink-stamped paw print in dark chocolate brown: one big pad and four toe pads, slightly uneven ink texture like a rubber stamp.",
 "prop-tag": "A round silver-grey pet ID tag with a small metal ring attached at the top, blank, front view.",
}
B = {  # badges
 "badge-first-sniff": "a caramel dog sniffing a small pink flower",
 "badge-first-match": "a tan dog and a grey tabby cat touching noses, a tiny coral heart above",
 "badge-first-playdate": "two dogs (one golden, one charcoal) holding one tennis ball between them",
 "badge-streak-7": "a corgi sitting next to a glass jar full of bone-shaped treats",
 "badge-streak-30": "a poodle wearing a small golden crown next to a very big glass jar overflowing with bone-shaped treats",
 "badge-pet-of-the-day": "a ginger cat sitting proudly on a little winner's podium",
 "badge-globetrotter": "a beagle standing next to a tiny rust-red suitcase",
 "badge-park-regular": "a tan dog sitting on a wooden park bench",
}
BADGE_BG = ["#F2CFD6", "#F6E7B8", "#C6D4B4", "#EFD5C8", "#D8D2EC", "#D5E3DA", "#C8CDE7", "#F2CFD6"]


def jobs():
    j = {}
    for n, d in C.items(): j[n] = (STYLE + d + " " + BG, None, "1:1")
    for n, d in P.items(): j[n] = (PROP + d + " " + BG.replace("Chubby, simplified, friendly, slightly goofy. ", ""), None, "1:1")
    for i, (n, d) in enumerate(B.items()):
        j[n] = (STYLE + f"A perfectly circular die-cut sticker badge: a flat {BADGE_BG[i]} pastel circle with a thick pure white border ring around it "
                f"(the white ring is 4% of the width), and inside the circle {d}, small enough to sit fully inside the circle. The whole circle including its white ring is fully visible with blue margin on all four sides; it fills about 75% of the canvas width. No text, no letters, no numbers. " + BG, None, "1:1")
    j["pattern-watercolour-swirl"] = ("A square abstract texture, 1:1: loose, airy hand-painted watercolour brush swirls, short curved dabs and "
        "comma-shaped strokes in soft pink, pale coral and a few peach-orange strokes, with plenty of white paper showing between the strokes, like a tropical abstract wallpaper. "
        "NOT roses, not flowers, no objects, no text, no border, evenly spread edge to edge.", None, "1:1")
    for n, what, where in (("sticker-bone-dog", "golden retriever", "the TOP-CENTRE edge of the bone"),
                           ("sticker-fish-cat", "ginger cat", "the TOP-CENTRE edge of the oval fish body (not the tail fin). Its striped tail is short and curls down over the far LEFT tip of the fish body, drawn ON the sticker and completely INSIDE the white die-cut outline: nothing hangs below or outside the fish")):
        j[n] = (f"Edit the FIRST image (a die-cut sticker on a flat blue background, wide 16:9). Output the SAME 16:9 image, same framing, nothing moved or resized: "
                f"keep the sticker shape, its size and position on the canvas, the white die-cut border, the dotted inner border and the EMPTY plain body exactly as they are (never add text; the lower-middle of the body must stay empty). "
                f"The ONLY change: replace the animal with a BIG {what} drawn in the hand-drawn art style of the SECOND image: dry-brush crayon texture, flat muted warm colours, "
                "NO dark outline around the animal, solid black rounded nose, two small solid black dot eyes, one simple thick black 'w'-shaped mouth stroke, loose marker strokes for fur. "
                f"The animal's head is LARGE: about 38% of the sticker's height (as large as in the first image or larger). It peeks over {where}, with BOTH chubby front paws resting over the edge. "
                "Keep a white die-cut border around the animal too. Keep the flat pure blue #0000FF background. Do not copy the animals of the second image.", f"/app/design/old169-{n}.png", None)
    j["park-strip"] = ("A very wide panoramic horizontal illustration strip, drawn " + STYLE.split("exactly ")[1].split("Transparent")[0] +
        "The scene is ONE continuous sunny park edge seen from the side, running edge to edge from the far left to the far right of the canvas, sitting on one straight flat baseline: "
        "a row of rounded lollipop trees in muted sage and olive greens with short brown trunks, one wooden park bench, one old-fashioned lamp post, many small grass tufts along the baseline, one yellow-green tennis ball on the ground, "
        "and exactly THREE small pets spaced well apart: a tan dog sniffing the ground, a grey tabby cat sitting, and a caramel dog running. The pets are small compared with the trees. "
        "The whole scene is a LOW, THIN band: it occupies only the middle third of the canvas height, with flat pure blue #0000FF above AND below it (it will be removed). No sky, no clouds, no sun, no ground fill below the baseline, no hills, no text. "
        "Wide 21:9 landscape image. Do not use blue anywhere in the scene. No outlines, no gradients, flat muted warm colours with dry-brush crayon texture.", None, "21:9")
    j["wallpaper-doodles"] = ("A flat pattern sheet of about 40 small separate doodles, hand-drawn with a dry-brush crayon, every doodle in the SAME single warm brown colour #8A6A4E, simple solid shapes with tiny white details: "
        "dog bones, paw prints, tennis balls, hearts, little fish, tiny round dog faces, tiny cat faces with pointed ears, small five-petal flowers and stars. The doodles are small, evenly spaced in a loose grid with generous gaps, each one slightly rotated, none touching each other and none touching or crossing the edges of the image. "
        "Flat pure blue #0000FF background (it will be removed). No text, no shadows, no gradients, no outlines, no other colours. Square image.", None, "1:1")
    j["icon-dog-face"] = (STYLE + "FACE ONLY: the head of a caramel-and-white dog with floppy ears, front-facing, with a thick pure white die-cut sticker border around the silhouette. " + BG, None, "1:1")
    return j


def b64(path, flatten=False):
    if flatten:
        im = Image.open(path).convert("RGBA"); bg = Image.new("RGBA", im.size, (0, 0, 255, 255)); bg.alpha_composite(im)
        buf = io.BytesIO(); bg.convert("RGB").save(buf, "PNG"); return base64.b64encode(buf.getvalue()).decode()
    return base64.b64encode(open(path, "rb").read()).decode()


STYLE_B64 = b64("/app/design/refs/style-sq.jpg")
sem = asyncio.Semaphore(6)


async def gen(name, prompt, second, ar):
    path = f"{RAW}/{name}.png"
    if os.path.exists(path): return
    async with sem:
        for attempt in range(3):
            try:
                chat = LlmChat(api_key=KEY, session_id=str(uuid.uuid4()), system_message="You are an illustrator.")
                chat.with_model("gemini", MODEL).with_params(modalities=["image", "text"])
                files = [ImageContent(b64(second)), ImageContent(STYLE_B64)] if second else ([] if name.startswith("pattern") else [ImageContent(STYLE_B64)])
                _, images = await chat.send_message_multimodal_response(UserMessage(text=prompt, file_contents=files) if files else UserMessage(text=prompt))
                if images:
                    open(path, "wb").write(base64.b64decode(images[0]["data"])); print("ok", name, flush=True); return
                print("noimg", name, flush=True)
            except Exception as e:
                print("ERR", name, str(e)[:200], flush=True)
        print("FAILED", name, flush=True)


async def main():
    want = sys.argv[1:]
    js = {n: v for n, v in jobs().items() if not want or any(w in n for w in want)}
    await asyncio.gather(*[gen(n, *v) for n, v in js.items()])

asyncio.run(main()); os._exit(0)
