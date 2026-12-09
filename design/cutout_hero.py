# one-off: BiRefNet cut-outs (fal via services.remove_background) for the landing hero assets
import base64, io, sys, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv; load_dotenv("/app/backend/.env")
import services
from PIL import Image
B = "https://static.prod-images.emergentagent.com/jobs/138cf0ba-4c4c-4483-b4df-350caa2c2329/images/"
A = {"ball": "bd5c1cf656404bdfabf6383dff96415460cdcc80da0c01007cdb92da91090fe6", "cat_head": "3934dbdd9cd6ab59e5fdec72018dbee10b832cadbcd5ab5256e3157ff5d1dcfd",
     "cat_tail": "2dd91f261e29c7f6175c3c5dfaa70d168fe2e4ca1a23e0ec9fcd9ec2e4093d71", "squeaky": "df33ca07530feeabb0299914883af324a1079c2f0ed13c7f36a8d1ea9a18b426",
     "bowl": "f3fcca64be2036cf140f91bd11987ed4abf98de74c95d9d42546d01e9c1d2b5c", "puppy": "a508c1bf0a1d73fe78dd03761837beca183bfefdf27bcdd5a3a84678829d7b5e",
     "collar": "4f0f5735b092b2f44c9bbd6863707c45fe11a3e9b7fdcaaf8f77adaac602d528", "cat_paw": "4854485b7c4873d4f68f76c09d107a25d1062d0b6447397c5fe8fece55ab1774",
     "cat_body": "7e4c88cf808262f8d4247b00b47fb0347054e81ee2905cf45f62b7f30b8fa90d", "dog_hang": "9768bf3c0769e9ebcb689c7dd5b8a052941c91d63f7739b8bd3e281708037b1c",
     "kitten": "88c1174dddbe3d86f8ca211b30ed375343e33b4281858448f384c045d1439cf4"}
for name in sys.argv[1:] or A:
    raw = requests.get(B + A[name] + ".jpeg", timeout=30).content
    url = services.remove_background("data:image/jpeg;base64," + base64.b64encode(raw).decode(), timeout_s=90)
    im = Image.open(io.BytesIO(requests.get(url, timeout=30).content)).convert("RGBA")
    im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox())
    im.thumbnail((512, 512))
    im.save(f"/app/frontend/public/hero/{name}.webp", "WEBP", quality=86)
    print(name, im.size)
