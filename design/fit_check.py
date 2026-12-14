import asyncio, sys, subprocess, json
from playwright.async_api import async_playwright
URL = open('/app/frontend/.env').read().split('REACT_APP_BACKEND_URL=')[1].split()[0]
OUT = "/tmp/fitshots"
SIZES = [(1280, 720), (1366, 768), (1440, 900), (1536, 864), (1920, 1080), (2560, 1440)]
SHOT = {1366, 1920}
DEV = "shotdevfit0abcdef0123"
only = sys.argv[1:]
CHECK = """() => { const fs = document.getElementById('frame-scroll'); const strip = document.querySelector('[data-testid="face-strip"]'); const st = strip ? strip.getBoundingClientRect().top : innerHeight;
 const clipped = (e, r) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if (o === 'auto' || o === 'hidden' || o === 'scroll') { const b = p.getBoundingClientRect(); if (r.bottom > b.bottom + 1 || r.top < b.top - 1) return true; } } return false; };
 const bad = [...document.querySelectorAll('#frame-scroll button, #frame-scroll a.btn, #frame-scroll input:not([type=file])')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || e.closest('.scroll-panel') || e.closest('[data-testid="icebreaker-chips"]') || e.closest('[data-testid="deck-filter-row"]')) return false; return r.bottom > st + 1 || r.right > innerWidth + 1 || clipped(e, r); }).map(e => e.dataset.testid || e.textContent.slice(0, 20));
 return { page: document.documentElement.scrollHeight - innerHeight, inner: fs ? fs.scrollHeight - fs.clientHeight : -1, strip: !!strip, footer: !!document.querySelector('[data-testid="site-footer"]'), bad }; }"""
PY = "from dotenv import dotenv_values;from pymongo import MongoClient;e=dotenv_values('/app/backend/.env');db=MongoClient(e['MONGO_URL'])[e['DB_NAME']];"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1366, "height": 768})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        fails = []

        async def probe(name):
            for w, h in SIZES:
                await pg.set_viewport_size({"width": w, "height": h}); await pg.wait_for_timeout(900)
                r = await pg.evaluate(CHECK)
                okk = r["page"] <= 0 and r["inner"] <= 1 and r["strip"] and not r["footer"] and not r["bad"]
                if not okk: fails.append((name, w, h, r))
                print(("ok  " if okk else "FAIL"), name, f"{w}x{h}", "" if okk else r, flush=True)
                if w in SHOT:
                    await pg.screenshot(path=f"{OUT}/{name}-{w}x{h}.jpg", type="jpeg", quality=60)

        async def go(path, wait=3500):
            await pg.goto(URL + path); await pg.wait_for_timeout(wait)

        want = lambda k: not only or k in only
        await pg.goto(URL + "/?demo=1")
        await pg.evaluate("localStorage.setItem('sniffr_device','%s')" % DEV)
        await pg.goto(URL + "/?demo=1"); await pg.wait_for_timeout(3000)
        subprocess.run(["/root/.venv/bin/python", "-c", PY + "db.pets.update_many({'owner_device':'%s'},{'$set':{'crop':{'focalX':.5,'focalY':.4,'zoom':1,'rotation':0},'hidden':False,'frame':4}})" % DEV])
        await pg.evaluate("sessionStorage.setItem('sniffr_intro_seen','1');sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme','light');localStorage.removeItem('sniffr_draft')")
        if want("create"):
            await go("/create"); await probe("01-profile-step-1")
            async def upto(word):
                for _ in range(30):
                    if word in (await pg.inner_text('[data-testid="create-step-title"]')): return
                    await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(1300)
            for _ in range(3):
                await pg.set_input_files('[data-testid="photo-file-input"]', "/tmp/pet.jpg"); await pg.wait_for_timeout(9000)
                if await pg.evaluate("(localStorage.getItem('sniffr_draft') || '').includes('uploads/')"): break
            await upto("good"); await probe("01-profile-step-2")
            await upto("frame"); await probe("01-profile-step-3")
            await upto("basics")
            await pg.fill('[data-testid="input-name"]', "Biscuit"); await pg.fill('[data-testid="input-breed"]', "Indie"); await pg.fill('[data-testid="input-age"]', "3"); await pg.fill('[data-testid="input-area"]', "Indiranagar")
            await probe("01-profile-step-4")
            await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(800)
            for q in ("zoomies-at-9pm", "steals-socks"): await pg.click(f'[data-testid="quirk-{q}"]')
            await pg.fill('[data-testid="input-custom-quirk"]', "barks at the moon"); await pg.click('[data-testid="add-quirk-btn"]'); await pg.fill('[data-testid="input-motto"]', "zoomies at 9pm sharp")
            await probe("01-profile-step-5")
            await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(1000); await probe("01-profile-step-6")
            await pg.evaluate("localStorage.removeItem('sniffr_draft')")
        if want("swipe"):
            await go("/swipe", 5000); await probe("02-near-you"); await go("/swipe?view=cards", 5000); await probe("02b-cards")
        if want("world"):
            await go("/world", 14000); await probe("03-world")
        mid = None
        if want("chat"):
            await pg.set_viewport_size({"width": 1366, "height": 768})
            await go("/swipe?view=cards", 5000)
            for _ in range(4):
                try: await pg.click('[data-testid="btn-swipe-sniff"]', timeout=4000); await pg.wait_for_timeout(2500)
                except Exception as e: print("swipe", str(e)[:80])
                if await pg.query_selector('[data-testid="match-screen-overlay"]'): break
            if await pg.query_selector('[data-testid="match-screen-overlay"]'):
                await pg.wait_for_timeout(4500)
                for w, h in ((1280, 720),):
                    await pg.set_viewport_size({"width": w, "height": h}); await pg.wait_for_timeout(800)
                    await pg.screenshot(path=f"{OUT}/09-its-a-match-{w}x{h}.jpg", type="jpeg", quality=60)
            await go("/inbox", 4000); await probe("04-inbox-no-chat-open")
            row = await pg.query_selector('[data-testid^="conversation-row-"], [data-testid^="new-match-"]')
            if row:
                await row.click(); await pg.wait_for_timeout(5000); await probe("04-inbox-chat-open")
                mid = pg.url.rsplit("/", 1)[-1]
            else: print("no chat row")
        if want("report") and mid:
            await go(f"/match/{mid}", 25000); await probe("07-report")
        if want("top"):
            await go("/top", 4000); await probe("06-top-10")
        if want("pet"):
            deck = await pg.evaluate("fetch('/api/deck?device_id=shotdevxxxxxxxx').then(r => r.json())")
            await go(f"/pet/{deck[0]['id']}", 4500); await probe("05-pet-page-visitor")
            me = await pg.evaluate("JSON.parse(localStorage.getItem('sniffr_pet') || localStorage.getItem('sniffr_active_pet') || 'null')")
            if me: await go(f"/pet/{me['id']}", 4500); await probe("05-pet-page-owner")
            else: print("no active pet key", await pg.evaluate("Object.keys(localStorage)"))
        if want("signin"):
            await pg.set_viewport_size({"width": 1280, "height": 720})
            await go("/sign-in?next=/my-pet", 6000)
            print("signin overflow", await pg.evaluate("(() => { const e = document.querySelector('[data-testid=\"auth-page\"]'); return e.scrollHeight - e.clientHeight; })()"))
            await pg.screenshot(path=f"{OUT}/08-sign-in-1280x720.jpg", type="jpeg", quality=60)
        print("errors", errs[:5]); print("FAILS", len(fails))
        await b.close()
asyncio.run(main())
