import asyncio, base64, os, uuid, sys
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
P = ("Edit this image (a die-cut fish sticker with a peeking ginger cat, on flat blue, 16:9). Output the SAME 16:9 image, same framing and art style, nothing moved or resized. "
     "ONLY change: make the cat's striped tail MUCH SHORTER. It is a small stubby tail curl sitting at the very top-left edge of the fish next to the cat, ending well ABOVE the horizontal middle of the fish "
     "(nothing of the tail in the lower 60% of the fish body). Where the tail was removed, restore plain empty pink fish body with the dotted inner border. The tail stays inside the white die-cut outline. No text.")
async def one(i):
    chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=str(uuid.uuid4()), system_message="You are an illustrator.")
    chat.with_model("gemini", "gemini-3-pro-image-preview").with_params(modalities=["image", "text"])
    _, im = await chat.send_message_multimodal_response(UserMessage(text=P, file_contents=[ImageContent(base64.b64encode(open("fish-in.png", "rb").read()).decode())]))
    if im: open(f"fishs{i}.png", "wb").write(base64.b64decode(im[0]["data"])); print("ok", i, flush=True)
async def main(): await asyncio.gather(one(1), one(2))
asyncio.run(main()); os._exit(0)
