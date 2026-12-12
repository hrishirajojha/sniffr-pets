import asyncio, subprocess, sys
from playwright.async_api import async_playwright
URL = open('/app/frontend/.env').read().split('REACT_APP_BACKEND_URL=')[1].split()[0]
OUT = "/tmp/btnshots"
PY = "from dotenv import dotenv_values;from pymongo import MongoClient;e=dotenv_values('/app/backend/.env');db=MongoClient(e['MONGO_URL'])[e['DB_NAME']];"
CREAM = "rgb(255, 248, 236)"
# every button-like control whose fill is not the one cream sticker (chips, nav badges and swipe buttons are the allowed exceptions)
AUDIT = """() => { const out = []; const seen = new Set();
 document.querySelectorAll('button, a.btn, a.btn-text, [role="button"], .btn, .btn-text, .cl-formButtonPrimary, .cl-socialButtonsBlockButton, .made-stk').forEach(e => {
  const r = e.getBoundingClientRect(); if (!r.width || !r.height) return; const cs = getComputedStyle(e); if (cs.visibility === 'hidden') return;
  if (e.closest('.swipe-act, .nbadge, .sbadge, .mstk, .stk, .cl-userButtonPopoverCard, .cl-footer') || e.matches('.tag, .chip, .pill, .swipe-btn')) return;
  const bg = cs.backgroundColor; const isBtn = e.matches('.btn, .btn-text, .cl-formButtonPrimary, .cl-socialButtonsBlockButton, .made-stk');
  const clear = bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent';
  const id = (e.dataset.testid || e.className.toString().slice(0, 30) || e.textContent.trim().slice(0, 20));
  let why = null;
  if (isBtn && bg !== '%s') why = 'fill ' + bg;
  else if (isBtn && cs.color !== 'rgb(59, 42, 32)' && !e.matches('.btn-danger')) why = 'label ' + cs.color;
  else if (isBtn && !e.matches('.btn-text, .made-stk') && !cs.borderTopColor.startsWith('rgb(255, 255, 255')) why = 'border ' + cs.borderTopColor;
  else if (!isBtn && !clear && bg !== '%s' && bg !== 'rgb(255, 255, 255)') why = 'plain button fill ' + bg;
  if (why && !seen.has(id + why)) { seen.add(id + why); out.push(id + ' -> ' + why); }
 }); return out; }""" % (CREAM, CREAM)
SIZES = """() => [...document.querySelectorAll('.btn')].filter(e => e.getBoundingClientRect().width).map(e => (e.dataset.testid || e.textContent.trim()) + ' ' + Math.round(e.getBoundingClientRect().height) + 'px' + (e.querySelector('.btn-peek') ? ' +peek' : ''))"""


async def run(b, w, h):
    dev = f"shotdevbtn{w}abcdef01"
    ctx = await b.new_context(viewport={"width": w, "height": h}); pg = await ctx.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    async def shot(n): await pg.screenshot(path=f"{OUT}/{n}-{w}.jpg", type="jpeg", quality=62)
    async def audit(name):
        bad = await pg.evaluate(AUDIT); print(f"[{w}] {name}:", "ok" if not bad else bad, flush=True)
    await pg.goto(URL + "/?demo=1"); await pg.evaluate("localStorage.setItem('sniffr_device','%s')" % dev)
    await pg.goto(URL + "/?demo=1"); await pg.wait_for_timeout(3000)
    subprocess.run(["/root/.venv/bin/python", "-c", PY + "db.pets.update_many({'owner_device':'%s'},{'$set':{'crop':{'focalX':.5,'focalY':.4,'zoom':1,'rotation':0},'hidden':False,'frame':4}})" % dev])
    await pg.evaluate("sessionStorage.setItem('sniffr_intro_seen','1');sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme','light');localStorage.removeItem('sniffr_draft');localStorage.setItem('sniffr_area', JSON.stringify({area:'Indiranagar',city:'Bengaluru',country:'IN',lat:12.97,lon:77.64}))")
    await pg.goto(URL + "/"); await pg.wait_for_timeout(6000); await audit("home hero")
    await pg.evaluate("document.getElementById('frame-scroll').scrollTo(0, 1400)"); await pg.wait_for_timeout(1500); await audit("home sections")
    await pg.evaluate("document.getElementById('frame-scroll').scrollTo(0, 1e6)"); await pg.wait_for_timeout(1500); await audit("home bottom")

    # profile, through to step 6
    await pg.goto(URL + "/create"); await pg.wait_for_timeout(6000); await audit("profile step 1")
    for _ in range(3):
        await pg.set_input_files('[data-testid="photo-file-input"]', "/tmp/pet.jpg"); await pg.wait_for_timeout(9000)
        if await pg.evaluate("(localStorage.getItem('sniffr_draft') || '').includes('uploads/')"): break
    for _ in range(25):
        if "basics" in (await pg.inner_text('[data-testid="create-step-title"]')): break
        await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(1200)
    await audit("profile step 4")
    await pg.fill('[data-testid="input-name"]', "Mango"); await pg.fill('[data-testid="input-age"]', "4"); await pg.fill('[data-testid="input-breed"]', "beagle")
    await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(800)
    await pg.click('[data-testid="quirk-steals-socks"]'); await pg.fill('[data-testid="input-motto"]', "zoomies at 9pm sharp"); await audit("profile step 5")
    await pg.click('[data-testid="create-next-btn"]'); await pg.wait_for_timeout(1200)
    await audit("profile step 6"); print(f"[{w}] step 6 buttons:", await pg.evaluate(SIZES)); await shot("02-profile-step-6")
    await pg.evaluate("localStorage.removeItem('sniffr_draft')")

    # near you, filter sheet, match
    await pg.goto(URL + "/swipe"); await pg.wait_for_timeout(5000); await audit("near you")
    await pg.click('[data-testid="filter-pill-radius"]'); await pg.wait_for_timeout(900)
    print(f"[{w}] filter sheet open:", bool(await pg.query_selector('[data-testid="deck-filter-sheet"]'))); await audit("filter sheet")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)
    for _ in range(4):
        try: await pg.click('[data-testid="btn-swipe-sniff"]', timeout=4000); await pg.wait_for_timeout(2500)
        except Exception as e: print("swipe", str(e)[:80])
        if await pg.query_selector('[data-testid="match-screen-overlay"]'): break
    if await pg.query_selector('[data-testid="match-screen-overlay"]'):
        await pg.wait_for_timeout(4500); await audit("it's a match")
        print(f"[{w}] match buttons:", await pg.evaluate("""[...document.querySelectorAll('[data-testid="match-actions"] .btn')].map(e => { const r = e.getBoundingClientRect(); return e.textContent.trim() + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' @' + Math.round(r.left) + ',' + Math.round(r.top) + (e.scrollWidth > e.clientWidth ? ' CLIPPED' : ''); })"""),
              "| gap:", await pg.evaluate("getComputedStyle(document.querySelector('[data-testid=\"match-actions\"]')).gap"), "| panel scroll:", await pg.evaluate("(() => { const z = document.querySelector('[data-testid=\"match-safe-zone\"]'); return z.scrollHeight - z.clientHeight; })()"))
        await shot("01-its-a-match")
    else: print(f"[{w}] NO MATCH SCREEN")

    # chat + invite card
    await pg.goto(URL + "/inbox"); await pg.wait_for_timeout(4000); await audit("matches")
    row = await pg.query_selector('[data-testid^="conversation-row-"], [data-testid^="new-match-"]')
    if row:
        await row.click(); await pg.wait_for_timeout(5000); await audit("chat")
        for c in await pg.query_selector_all('[data-testid^="icebreaker-chip-"]'):
            if "playdate" in (await c.inner_text()): await c.click(); break
        for _ in range(12):
            await pg.wait_for_timeout(1500)
            if await pg.query_selector('[data-testid="playdate-custom-park"]'): break
        await audit("playdate sheet")
        await pg.fill('[data-testid="playdate-custom-park"]', "Cubbon Park")
        await pg.evaluate("document.querySelector('[data-testid=\"btn-post-playdate\"]').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300)
        await pg.click('[data-testid="btn-post-playdate"]'); await pg.wait_for_timeout(3500)
        await audit("chat with invite card"); await shot("04-chat-invite-card")
        mid = pg.url.rsplit("/", 1)[-1]
        await pg.goto(f"{URL}/match/{mid}"); await pg.wait_for_timeout(22000); await audit("report")
    else: print(f"[{w}] no chat row")
    me = await pg.evaluate("JSON.parse(localStorage.getItem('sniffr_active_pet') || 'null')")
    if me:
        await pg.goto(f"{URL}/pet/{me['id']}"); await pg.wait_for_timeout(4500); await audit("pet page (owner)")
        await pg.click('[data-testid="edit-profile-btn"]'); await pg.wait_for_timeout(800); await audit("edit sheet"); await pg.keyboard.press("Escape")
    deck = await pg.evaluate("fetch('/api/deck?device_id=shotdevxxxxxxxx').then(r => r.json())")
    await pg.goto(f"{URL}/pet/{deck[0]['id']}"); await pg.wait_for_timeout(4500); await audit("pet page (visitor)")
    await pg.goto(URL + "/world"); await pg.wait_for_timeout(12000); await audit("world")
    await pg.goto(URL + "/top"); await pg.wait_for_timeout(4000); await audit("top 10")

    # near-you empty state
    await pg.route("**/api/deck*", lambda r: r.fulfill(status=200, content_type="application/json", body="[]"))
    await pg.goto(URL + "/swipe"); await pg.wait_for_timeout(5000)
    print(f"[{w}] empty state shown:", bool(await pg.query_selector('[data-testid="deck-empty"]')), await pg.evaluate(SIZES)); await audit("near-you empty"); await shot("03-near-you-empty")
    await ctx.close()
    c2 = await b.new_context(viewport={"width": w, "height": h}); pg = await c2.new_page()
    await pg.goto(URL + "/sign-in?next=/create"); await pg.wait_for_timeout(8000); await audit("sign-in"); await shot("05-sign-in")
    await pg.goto(URL + "/inbox"); await pg.wait_for_timeout(5000); await audit("matches (signed out gate)")
    await c2.close()
    print(f"[{w}] errors", errs[:4])


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, h in ((1440, 900), (390, 844)):
            if len(sys.argv) > 1 and str(w) not in sys.argv[1:]: continue
            await run(b, w, h)
        await b.close()
asyncio.run(main())
