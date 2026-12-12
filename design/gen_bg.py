"""Backgrounds + ledge/float critters. usage: python gen_bg.py [name-substring ...] (only missing raw files are generated)"""
import asyncio, base64, os, sys, uuid
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent

KEY = os.environ["EMERGENT_LLM_KEY"]
MODEL = "gemini-3-pro-image-preview"
RAW = "/app/design/raw2"
os.makedirs(RAW, exist_ok=True)
b64 = lambda p: base64.b64encode(open(p, "rb").read()).decode()
STYLE_IMG = b64("/app/design/refs/style-sq.jpg")
R = lambda n: b64(f"/app/design/refs2/{n}.jpg")

PET = ("Every animal is drawn in the hand-drawn style of the STYLE image: dry-brush crayon texture, flat muted warm colours, NO outlines at all, "
       "solid black rounded nose, two small solid black dot eyes, one simple thick black 'w'-shaped mouth stroke, loose marker strokes for fur, chubby and simplified. "
       "No big anime eyes, no gradients, no 3D shading, no gloss, not vector clip-art. ")
BLUE = ("You cannot output real transparency, so paint the whole background as one perfectly flat solid pure blue #0000FF colour (it will be removed). "
        "No checkerboard, no white box, no ground, no cast shadow, no border, no text, no letters. Do not use blue anywhere in the subject. ONE single subject, centred, fully inside the canvas with margin. Square image. ")
ONE = "Hand-drawn cute pet illustration. " + PET
COMP = "The FIRST image is only a loose COMPOSITION reference: follow its layout idea but draw everything new and original, never copy its characters or its drawing style. The SECOND image is the STYLE image. "
NOTEXT = "Absolutely no text, no letters, no words, no numbers, no logos, no people. "

J = {
 "ledge-cat-lying": (ONE + "A cream-and-ginger cat lying flat on its belly along the top of an invisible straight horizontal ledge, side view with the face turned to the viewer, eyes as dot eyes, front paws tucked forward, "
    "and its long ginger tail hanging straight DOWN below the ledge line. The belly sits on one perfectly straight horizontal line. The ledge itself is NOT drawn. " + BLUE, None),
 "ledge-cat-hanging": (ONE + "A grey tabby cat seen from BEHIND, hanging from an invisible straight horizontal ledge by its two front paws: the two paws are at the very top gripping the ledge line, the head just below them (back of the head with two pointed ears), "
    "then the long stretched body, back legs and striped tail dangling straight down. Tall narrow subject. The ledge itself is NOT drawn. " + BLUE, None),
 "ledge-dog-lying": (ONE + "A caramel-and-white floppy-eared dog seen from the front, only its head and two front paws: the chin rests on an invisible straight horizontal ledge and the two chubby front paws hang over the ledge, one on each side of the chin, pointing down. "
    "Sleepy happy face. Nothing else below the paws: no body, no ledge drawn. " + BLUE, None),
 "ledge-cat-rolling": (ONE + "A white-and-grey cat lying on its BACK on an invisible straight horizontal floor line, belly up, four paws in the air, side view, happily batting a small rust-red ball of yarn toy held between its front paws. "
    "Its back rests on one perfectly straight horizontal line at the bottom of the subject. The floor itself is NOT drawn. " + BLUE, None),
 "float-dachshund": (ONE + "A chocolate-brown dachshund seen from the front, floating weightless and happy: belly up towards the viewer, a lighter tan oval belly patch, all four short legs spread wide like a starfish with little paw pads showing, long floppy ears flying out, long body. Full body. " + BLUE, None),
 "float-cat": (ONE + "A ginger tabby cat seen from the front, floating weightless and happy: belly up towards the viewer, a cream oval belly patch, all four legs spread wide like a starfish with soft pink paw pads showing, tail curling to one side. Full body. " + BLUE, None),
 "float-golden": (ONE + "A golden retriever puppy seen from the front, floating weightless and happy: belly up towards the viewer, a cream oval belly patch, all four legs spread wide like a starfish with paw pads showing, floppy ears flying out, tongue out. Full body. " + BLUE, None),
 "scene-garden-wall": (COMP + "Draw a wide LANDSCAPE 16:9 illustration. Top 35%: a flat soft sky blue #A9CDE8 with one fluffy white cloud on the right. Below it a long cream wall (#F6EFDF) that spans the whole width, with 4 very faint thin horizontal lines across it, "
    "and small painted flowers (red, yellow, blue, pink, purple) dotted only near the LEFT and RIGHT thirds of the wall. On top of the wall, lying along its top edge, exactly four pets spaced out: a grey tabby cat asleep with its tail hanging down, "
    "a golden retriever lying with its chin and paws over the edge, a calico cat lying stretched out, and a black-and-tan dachshund lying down. One ginger cat is climbing up the wall on the far left, seen from behind, front paws on the top edge. "
    "At the very bottom a thin grassy strip with small white, yellow and pink wildflowers, and one white-and-grey cat rolling on its back in the grass at the far right. "
    "The CENTRE of the wall (the middle 50% of the width, from below the wall top to above the grass) is completely calm and EMPTY: plain cream wall, no flowers, no animals. " + PET + NOTEXT + "Soft dry-brush crayon texture everywhere, no outlines.", "wall"),
 "scene-garden-wall-m": (COMP + "Draw a tall PORTRAIT 9:16 illustration. Top 28%: a flat soft sky blue #A9CDE8 with one fluffy white cloud on the right. Below it a tall cream wall (#F6EFDF) across the whole width, with 5 very faint thin horizontal lines, "
    "and a few small painted flowers (red, yellow, blue, pink, purple) only close to the left and right edges of the wall. On top of the wall, lying along its top edge, three pets: a grey tabby cat asleep with its tail hanging down, a golden retriever lying with chin and paws over the edge, and a calico cat lying stretched out. "
    "One ginger cat climbs up the wall near the left edge just below the top, seen from behind. At the very bottom a grassy strip with small white, yellow and pink wildflowers and one white-and-grey cat rolling on its back in the grass. "
    "The big middle area of the wall is completely calm and EMPTY: plain cream wall, no flowers, no animals. " + PET + NOTEXT + "Soft dry-brush crayon texture everywhere, no outlines.", "wall"),
 "bg-pond": (COMP + "Draw a wide LANDSCAPE 16:9 illustration seen from directly above: ONLY a painterly pond surface filling the whole canvas, medium blue #3F79B8 painted in visible gouache brush strokes, with fine short white ripple lines and tiny white speckles. "
    "A few soft dusty-pink cloud reflections float on the water as flat irregular patches near the left and right edges. About 8 small round green lily pads scattered near the edges. Tall green grass with little orange-yellow flowers fills the TOP-LEFT corner and the BOTTOM-RIGHT corner. "
    "There are NO animals, NO pets, NO fish, NO birds anywhere: water, ripples, lily pads, pink patches and grass only. The whole middle of the image is calm plain water with ripples. " + NOTEXT, "pond"),
 "bg-pond-m": (COMP + "Draw a tall PORTRAIT 9:16 illustration seen from directly above: ONLY a painterly pond surface filling the whole canvas, medium blue #3F79B8 painted in visible gouache brush strokes, with fine short white ripple lines and tiny white speckles. "
    "A few soft dusty-pink cloud reflections as flat irregular patches near the left and right edges, about 6 small round green lily pads near the edges, tall green grass with little orange-yellow flowers in the TOP-LEFT corner and the BOTTOM-RIGHT corner. "
    "There are NO animals, NO pets, NO fish, NO birds anywhere: water, ripples, lily pads, pink patches and grass only. " + NOTEXT, "pond"),
 "paddle-golden": (ONE + "A golden retriever PADDLING in water, seen from slightly above and from the side: ONLY the head, the top of the back and the tail tip stick out; everything below the water line is simply not drawn (cut off along a soft wavy line). A few short white curved ripple strokes sit around it at the water line. Happy face. Wide low subject. " + BLUE, None),
 "paddle-ginger": (ONE + "A ginger tabby cat PADDLING in water, seen from slightly above and from the side: ONLY the head, the top of the back and the tail tip stick out; everything below the water line is simply not drawn (cut off along a soft wavy line). A few short white curved ripple strokes sit around it at the water line. Happy face. Wide low subject. " + BLUE, None),
 "paddle-dachshund": (ONE + "A black-and-tan dachshund with long floppy ears PADDLING in water, seen from slightly above and from the side: ONLY the head, the top of the back and the tail tip stick out; everything below the water line is simply not drawn (cut off along a soft wavy line). A few short white curved ripple strokes sit around it at the water line. Happy face. Wide low subject. " + BLUE, None),
 "paddle-white-cat": (ONE + "A fluffy white cat PADDLING in water, seen from slightly above and from the side: ONLY the head, the top of the back and the tail tip stick out; everything below the water line is simply not drawn (cut off along a soft wavy line). A few short white curved ripple strokes sit around it at the water line. Happy face. Wide low subject. " + BLUE, None),
 "paddle-corgi": (ONE + "A corgi with big upright ears PADDLING in water, seen from slightly above and from the side: ONLY the head, the top of the back and the tail tip stick out; everything below the water line is simply not drawn (cut off along a soft wavy line). A few short white curved ripple strokes sit around it at the water line. Happy face. Wide low subject. " + BLUE, None),
 "paddle-tabby": (ONE + "A grey tabby cat PADDLING in water, seen from slightly above and from the side: ONLY the head, the top of the back and the tail tip stick out; everything below the water line is simply not drawn (cut off along a soft wavy line). A few short white curved ripple strokes sit around it at the water line. Happy face. Wide low subject. " + BLUE, None),
 "paddle-calico": (ONE + "A calico cat (white, ginger and black patches) PADDLING in water, seen from slightly above and from the side: ONLY the head, the top of the back and the tail tip stick out; everything below the water line is simply not drawn (cut off along a soft wavy line). A few short white curved ripple strokes sit around it at the water line. Happy face. Wide low subject. " + BLUE, None),
 "bg-starry-swirl": ("The image is only a loose reference for the kind of texture: ignore its animals and its strong orange. Paint a SQUARE abstract texture that fills the whole canvas edge to edge: a hand-painted swirling sky made of thick visible gouache brush strokes forming many spirals of different sizes, "
    "with little four-point stars scattered between the spirals. SOFT warm palette only: amber #E9A64B, honey #F2C46D, peach #F4D3B2, cream #FFF1DC, with a few rust #C9743A accent strokes. Light and airy overall, not dark, not saturated orange. "
    "NO animals, no pets, no objects, no border, no frame. " + NOTEXT, "starry!"),
 "pattern-lineart": ("The image is only a loose reference for the kind of pattern. Draw a SQUARE pattern sheet on a perfectly flat pale blush-cream #F7EDE8 background: about 30 separate small MONOLINE outline doodles, every one drawn with the same thin even warm-brown #9A6A52 line, no fills, no shading: "
    "sitting dogs, a dachshund, a walking dog, a sitting cat, a sleeping cat, dog bones, tennis balls, food bowls and small paw prints. Spread evenly with generous gaps, slightly rotated, none touching each other, and NONE touching or crossing the edges of the image (leave a clear margin all around). "
    "NO people, NO packaging, NO speech bubbles. " + NOTEXT, "lineart!"),
 "pattern-golden-autumn": (COMP + "Draw a SQUARE pattern sheet on a perfectly flat pure blue #0000FF background (it will be removed, do not use blue anywhere else): about 7 golden retrievers (two sitting, two lying down, one standing, two happy faces with tongue out), "
    "scattered with autumn maple and oak leaves in ochre, rust and brown, a few acorns, dried twigs and seed heads, and 4 LARGE paw prints drawn only as thin warm-grey #9C9A94 OUTLINES (one big pad outline and four toe outlines, empty inside, nothing written inside). "
    "Everything is spread evenly with generous gaps, and NOTHING touches or crosses the edges of the image (leave a clear blue margin all around). " + PET + NOTEXT, "autumn"),
}


sem = asyncio.Semaphore(9)


async def gen(name, prompt, ref):
    path = f"{RAW}/{name}.png"
    if os.path.exists(path): return
    files = [ImageContent(STYLE_IMG)]
    if ref and ref.endswith("!"): files = [ImageContent(R(ref[:-1]))]
    elif ref: files = [ImageContent(R(ref)), ImageContent(STYLE_IMG)]
    async with sem:
        for _ in range(3):
            try:
                chat = LlmChat(api_key=KEY, session_id=str(uuid.uuid4()), system_message="You are an illustrator.")
                chat.with_model("gemini", MODEL).with_params(modalities=["image", "text"])
                _, images = await chat.send_message_multimodal_response(UserMessage(text=prompt, file_contents=files))
                if images:
                    open(path, "wb").write(base64.b64decode(images[0]["data"])); print("ok", name, flush=True); return
                print("noimg", name, flush=True)
            except Exception as e:
                print("ERR", name, str(e)[:200], flush=True)
        print("FAILED", name, flush=True)


async def main():
    want = sys.argv[1:]
    await asyncio.gather(*[gen(n, *v) for n, v in J.items() if not want or any(w in n for w in want)])

asyncio.run(main()); os._exit(0)
