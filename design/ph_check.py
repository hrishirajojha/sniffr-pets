import asyncio, subprocess
from playwright.async_api import async_playwright
URL = open('/app/frontend/.env').read().split('REACT_APP_BACKEND_URL=')[1].split()[0]
OUT = "/tmp/phshots"
DEV = "shotdevph00abcdef0123"
PY = "from dotenv import dotenv_values;from pymongo import MongoClient;e=dotenv_values('/app/backend/.env');db=MongoClient(e['MONGO_URL'])[e['DB_NAME']];"
STYLE = """(sel) => { const e = document.querySelector(sel); if (!e) return null; const p = getComputedStyle(e, '::placeholder'); const t = getComputedStyle(e);
 return { ph: e.placeholder, value: e.value, phColor: p.color, phStyle: p.fontStyle, phSize: p.fontSize, phFont: p.fontFamily.slice(0, 22), color: t.color, size: t.fontSize, style: t.fontStyle, font: t.fontFamily.slice(0, 22) }; }"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1366, "height": 768})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))

        async def shot(n): await pg.screenshot(path=f"{OUT}/{n}.jpg", type="jpeg", quality=62)
        async def st(sel, label=None): print(label or sel, await pg.evaluate(STYLE, sel), flush=True)
        async def txt(tid):
            e = await pg.query_selector(f'[data-testid="{tid}"]')
            return (await e.inner_text()) if e else None

        await pg.goto(URL + "/?demo=1")
        await pg.evaluate("localStorage.setItem('sniffr_device','%s')" % DEV)
        await pg.goto(URL + "/?demo=1"); await pg.wait_for_timeout(3000)
        subprocess.run(["/root/.venv/bin/python", "-c", PY + "db.pets.update_many({'owner_device':'%s'},{'$set':{'crop':{'focalX':.5,'focalY':.4,'zoom':1,'rotation':0},'hidden':False,'frame':4}})" % DEV])
        await pg.evaluate("sessionStorage.setItem('sniffr_intro_seen','1');sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme','light');localStorage.removeItem('sniffr_draft')")

        # ---- profile ----
        await pg.goto(URL + "/create"); await pg.wait_for_timeout(7000)
        await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(400)
        print("step1 no photo ->", await txt("error-photo"), "| title:", await txt("create-step-title"))
        await shot("01-step-1-next-without-photo-1366")
        for _ in range(3):
            await pg.set_input_files('[data-testid="photo-file-input"]', "/tmp/pet.jpg"); await pg.wait_for_timeout(9000)
            if await pg.evaluate("(localStorage.getItem('sniffr_draft') || '').includes('uploads/')"): break
            print("  upload did not stick, retrying")
        for _ in range(25):
            if "basics" in (await txt("create-step-title")): break
            await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(1200)
            e = await txt("error-photo")
            if e: print("  waiting:", e, "@", await txt("create-step-title"))
        print("title:", await txt("create-step-title"))
        for k in ("name", "breed", "age", "area"): await st(f'[data-testid="input-{k}"]')
        await shot("02-step-4-empty-1366")
        await pg.click('[data-testid="input-name"]'); await pg.wait_for_timeout(400)
        await st('[data-testid="input-name"]', "name FOCUSED")
        await shot("03-step-4-name-focused-1366")
        await pg.click('[data-testid="create-step-title"]'); await pg.wait_for_timeout(300)
        await st('[data-testid="input-name"]', "name BLURRED again")
        await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(500)
        print("next on empty ->", await txt("error-name"), "|", await txt("error-age"), "| focused:", await pg.evaluate("document.activeElement.dataset.testid"), "| title:", await txt("create-step-title"))
        print("next btn opacity/filter:", await pg.evaluate("(() => { const s = getComputedStyle(document.querySelector('[data-testid=\"create-next-btn\"]')); return [s.opacity, s.filter, s.backgroundColor, document.querySelector('[data-testid=\"create-next-btn\"]').disabled]; })()"))
        await shot("04-step-4-next-clicked-empty-1366")
        await pg.fill('[data-testid="input-name"]', "Mango"); await pg.wait_for_timeout(200)
        print("after typing name, name error:", await txt("error-name"), "| age error:", await txt("error-age"))
        await pg.fill('[data-testid="input-breed"]', "beagle"); await pg.fill('[data-testid="input-age"]', "4"); await pg.fill('[data-testid="input-area"]', "Indiranagar")
        await pg.click('[data-testid="create-step-title"]')
        await st('[data-testid="input-name"]', "name FILLED")
        await shot("05-step-4-filled-1366")
        await pg.set_viewport_size({"width": 390, "height": 844}); await pg.wait_for_timeout(900); await shot("05-step-4-filled-390")
        await pg.set_viewport_size({"width": 1366, "height": 768})
        await pg.evaluate("localStorage.setItem('sniffr_area', JSON.stringify({area:'Indiranagar',city:'Bengaluru',country:'IN',lat:12.97,lon:77.64}))")
        await pg.reload(); await pg.wait_for_timeout(3500)
        print("detected note:", await txt("area-detected-note")); await shot("06-step-4-area-detected-1366")
        await pg.fill('[data-testid="input-area"]', "Koramangala"); print("note after editing area:", await txt("area-detected-note"))
        await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(900)
        print("title:", await txt("create-step-title"))
        await st('[data-testid="input-custom-quirk"]'); await st('[data-testid="input-motto"]')
        await shot("07-step-5-empty-1366")
        await pg.evaluate("localStorage.removeItem('sniffr_draft');localStorage.removeItem('sniffr_area')")
        # phone, empty + error
        await pg.set_viewport_size({"width": 390, "height": 844})

        # ---- edit sheet ----
        await pg.set_viewport_size({"width": 1366, "height": 768})
        me = await pg.evaluate("JSON.parse(localStorage.getItem('sniffr_active_pet') || 'null')")
        if me:
            await pg.goto(f"{URL}/pet/{me['id']}"); await pg.wait_for_timeout(4500)
            await pg.click('[data-testid="edit-profile-btn"]'); await pg.wait_for_timeout(900)
            for k in ("name", "breed", "age", "area", "fav-park", "motto", "quirk-2"): await st(f'[data-testid="edit-{k}"]')
            await pg.fill('[data-testid="edit-name"]', ""); await pg.click('[data-testid="edit-save-btn"]'); await pg.wait_for_timeout(500)
            print("edit save with no name ->", await txt("edit-error-name"), "| focused:", await pg.evaluate("document.activeElement.dataset.testid"), "| sheet open:", bool(await pg.query_selector('[data-testid="edit-profile-sheet"]')))
            await shot("08-edit-sheet-empty-name-1366")
        else: print("no active pet")

        # ---- chat + playdate ----
        await pg.goto(URL + "/swipe"); await pg.wait_for_timeout(5000)
        for _ in range(4):
            try: await pg.click('[data-testid="btn-swipe-sniff"]', timeout=4000); await pg.wait_for_timeout(2500)
            except Exception as e: print("swipe", str(e)[:80])
            if await pg.query_selector('[data-testid="match-screen-overlay"]'): break
        await pg.goto(URL + "/inbox"); await pg.wait_for_timeout(4000)
        row = await pg.query_selector('[data-testid^="conversation-row-"], [data-testid^="new-match-"]')
        if row:
            await row.click(); await pg.wait_for_timeout(5000)
            await st('[data-testid="chat-input"]'); await shot("09-chat-composer-1366")
            await pg.click('[data-testid="chat-input"]'); await st('[data-testid="chat-input"]', "chat FOCUSED")
            chips = await pg.query_selector_all('[data-testid^="icebreaker-chip-"]')
            for c in chips:
                if "playdate" in (await c.inner_text()): await c.click(); break
            await pg.wait_for_timeout(2500)
            await st('[data-testid="playdate-custom-park"]')
            if await pg.query_selector('[data-testid="playdate-custom-park"]'):
                await pg.evaluate("document.querySelector('[data-testid=\"playdate-custom-park\"]').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(400); await shot("10-playdate-picker-1366")
        else: print("no chat row")

        # ---- sign-in ----
        ctx = await b.new_context(viewport={"width": 1366, "height": 768}); pg = await ctx.new_page()
        await pg.goto(URL + "/sign-in?next=/create"); await pg.wait_for_timeout(8000)
        await st('input[name="identifier"], .cl-formFieldInput', "sign-in email"); await shot("11-sign-in-email-1366")
        print("errors", errs[:5])
        await b.close()
asyncio.run(main())
