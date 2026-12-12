import asyncio, subprocess, json
from playwright.async_api import async_playwright
URL = open('/app/frontend/.env').read().split('REACT_APP_BACKEND_URL=')[1].split()[0]
OUT = "/tmp/audit"
PY = "from dotenv import dotenv_values;from pymongo import MongoClient;e=dotenv_values('/app/backend/.env');db=MongoClient(e['MONGO_URL'])[e['DB_NAME']];"
FONTS = """() => { const bad = {}; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
 while (w.nextNode()) { const n = w.currentNode; if (!n.textContent.trim()) continue; const e = n.parentElement; const r = e.getBoundingClientRect(); if (!r.width) continue;
  const f = getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim(); if (f !== 'Sniffr Display' && f !== 'Instrument Serif') bad[f] = (bad[f] || 0) + 1 + 0, bad[f + ' eg'] = (e.dataset.testid || e.className.toString().slice(0, 40) || e.tagName) + ': ' + n.textContent.trim().slice(0, 24); }
 return bad; }"""
UNDER = """() => [...document.querySelectorAll('a, button')].filter(e => e.getBoundingClientRect().width && getComputedStyle(e).textDecorationLine.includes('underline')).map(e => (e.dataset.testid || '') + ':' + e.textContent.trim().slice(0, 30))"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        fonts = {}
        async def scan(pg, name):
            f = await pg.evaluate(FONTS); u = await pg.evaluate(UNDER)
            if f: fonts[name] = f
            print(f"   fonts[{name}]:", f or "ok", "| underlined:", u or "none", flush=True)

        # ---------- E: hero ----------
        print("== E hero")
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}); pg = await ctx.new_page()
        toasts = []
        t0 = asyncio.get_event_loop().time()
        await pg.goto(URL + "/?debug=1")
        async def wait_done():
            for _ in range(200):
                if await pg.evaluate("!!document.querySelector('.rh.is-done')"): return asyncio.get_event_loop().time()
                if await pg.query_selector('[data-sonner-toast]'): toasts.append(asyncio.get_event_loop().time() - t0)
                await pg.wait_for_timeout(100)
            return None
        t1 = await wait_done()
        print("   first visit: intro took %.1fs; toasts seen during intro: %s; class: %s" % ((t1 or 0) - t0, toasts[:3] or "none", await pg.evaluate("document.querySelector('.rh').className")))
        print("   debug text:", (await pg.evaluate("document.querySelector('[data-testid=\"rh-debug-text\"]')?.textContent || ''"))[:400].replace("\n", " | "))
        await pg.wait_for_timeout(900)
        print("   label centring:", await pg.evaluate("""[...document.querySelectorAll('.stk')].map(s => { const b = s.querySelector('.stk-box').getBoundingClientRect(), t = s.querySelector('.stk-text').getBoundingClientRect(); return { id: s.dataset.testid, dx: +((t.left + t.width / 2) - (b.left + b.width / 2)).toFixed(1), dy: +((t.top + t.height / 2) - (b.top + b.height / 2)).toFixed(1), overflow: t.width > b.width + 1 }; })"""))
        print("   sticker anim:", await pg.evaluate("(() => { const s = getComputedStyle(document.querySelector('.stk')); return s.animationName + ' ' + s.animationDuration; })()"))
        await pg.screenshot(path=f"{OUT}/E-hero-debug-1440.jpg", type="jpeg", quality=70)
        t0 = asyncio.get_event_loop().time(); await pg.goto(URL + "/"); t2 = await wait_done()
        print("   repeat visit same session: ready in %.1fs; class: %s" % ((t2 or 0) - t0, await pg.evaluate("document.querySelector('.rh').className")))
        await scan(pg, "home hero")
        # the bite
        await pg.click('[data-testid="rh-cta-near"]', no_wait_after=True); await pg.wait_for_timeout(250)
        print("   bite:", await pg.evaluate("(() => { const s = document.querySelector('[data-testid=\"rh-cta-near\"]'); return s ? { bit: s.dataset.bit, anim: getComputedStyle(s).animationName, biteSvg: !!s.querySelector('.stk-bite'), crumbCanvas: !!document.querySelector('.rh canvas, canvas.stk-crumbs, [data-testid=\"rh-ctas\"] canvas') || document.querySelectorAll('canvas').length } : 'gone'; })()"))
        await pg.screenshot(path=f"{OUT}/E-hero-bite-1440.jpg", type="jpeg", quality=70)
        await pg.wait_for_timeout(1500); print("   after bite ->", pg.url.replace(URL, ""))

        # ---------- L: homepage sections ----------
        print("== L home sections")
        await pg.goto(URL + "/"); await pg.wait_for_timeout(5000)
        secs = await pg.evaluate("""(() => { const sc = document.getElementById('frame-scroll'); return [...sc.querySelectorAll('section')].map(s => ({ id: s.dataset.testid, top: Math.round(s.getBoundingClientRect().top + sc.scrollTop), h: Math.round(s.offsetHeight), bg: getComputedStyle(s).backgroundColor, img: (getComputedStyle(s).backgroundImage.match(/art\\/[^"')]+/) || s.innerHTML.match(/art\\/(bg-|pattern-|scene-|park-)[a-z-]+\\.[a-z]+/) || ['-'])[0] })); })()""")
        for s in secs: print("   ", s)
        for s in secs:
            if s["id"] and ("countr" in s["id"] or "world" in s["id"]):
                await pg.evaluate(f"document.getElementById('frame-scroll').scrollTo(0, {s['top'] + s['h'] // 2})"); await pg.wait_for_timeout(900)
                print("   countries sticky heading:", await pg.evaluate("""(() => { const e = [...document.querySelectorAll('#frame-scroll [class*="sticky"]')].find(x => x.getBoundingClientRect().height > 0 && x.closest('section')); if (!e) return 'none found'; const r = e.getBoundingClientRect(); return { position: getComputedStyle(e).position, top: Math.round(r.top), text: e.textContent.trim().slice(0, 40) }; })()"""))
                await pg.screenshot(path=f"{OUT}/L-home-countries-mid-scroll-1440.jpg", type="jpeg", quality=65)
        for i, y in enumerate((950, 1900, 2850, 3800)):
            await pg.evaluate(f"document.getElementById('frame-scroll').scrollTo(0, {y})"); await pg.wait_for_timeout(1200)
            await pg.screenshot(path=f"{OUT}/L-home-{i + 1}-1440.jpg", type="jpeg", quality=60)
            await scan(pg, f"home @{y}")

        # ---------- G: sign-in first ----------
        print("== G sign-in before profile (signed out)")
        for path in ("/create", "/my-pet"):
            await pg.goto(URL + path); await pg.wait_for_timeout(5000); print("   ", path, "->", pg.url.replace(URL, ""))
        await pg.wait_for_timeout(3000); await scan(pg, "sign-in")
        await pg.goto(URL + "/"); await pg.wait_for_timeout(5000)
        await pg.click('[data-testid="rh-cta-create"]', no_wait_after=True); await pg.wait_for_timeout(4000); print("    bone sticker (signed out) ->", pg.url.replace(URL, ""))

        # ---------- H: no complete pet ----------
        print("== H no complete pet (fresh device, API + screen)")
        dev = await pg.evaluate("localStorage.getItem('sniffr_device')")
        deck = await pg.evaluate("fetch('/api/deck?device_id=' + localStorage.getItem('sniffr_device')).then(r => r.json())")
        res = []
        for pet in deck[:6]:
            r = await pg.evaluate("(id) => fetch('/api/swipe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device_id: localStorage.getItem('sniffr_device'), pet_id: id, direction: 'right' }) }).then(async r => [r.status, await r.json()])", pet["id"])
            res.append((r[0], {k: r[1].get(k) for k in ("match", "is_match", "matched", "need_pet", "detail") if k in r[1]}))
        print("    6 right swipes:", res)
        print("    GET /matches:", await pg.evaluate("fetch('/api/matches?device_id=' + localStorage.getItem('sniffr_device')).then(async r => [r.status, JSON.stringify(await r.json()).slice(0, 120)])"))
        print("    GET /inbox/badge:", await pg.evaluate("fetch('/api/inbox/badge?device_id=' + localStorage.getItem('sniffr_device')).then(async r => [r.status, JSON.stringify(await r.json()).slice(0, 80)])"))
        await pg.goto(URL + "/inbox"); await pg.wait_for_timeout(5000)
        print("    /inbox signed out shows:", await pg.evaluate("[...document.querySelectorAll('[data-testid]')].map(e => e.dataset.testid).filter(t => /gate|add-pet|sign|inbox/.test(t)).slice(0, 8)"), "|", (await pg.evaluate("document.querySelector('#frame-scroll h1, #frame-scroll h2')?.textContent || ''")))
        await pg.screenshot(path=f"{OUT}/H-matches-without-pet-1440.jpg", type="jpeg", quality=60); await scan(pg, "matches gate")
        subprocess.run(["/root/.venv/bin/python", "-c", PY + f"print('    swipes saved for that device:', db.swipes.count_documents({{'device_id':'{dev}'}}), '| matches:', db.matches.count_documents({{'$or':[{{'a_owner':'{dev}'}},{{'b_owner':'{dev}'}}]}})); db.swipes.delete_many({{'device_id':'{dev}'}}); db.treats.delete_many({{'owner':'{dev}'}}); db.devices.delete_many({{'id':'{dev}'}})"])
        await ctx.close()

        # ---------- demo device with a complete pet: G (own pet), I, J, K, O ----------
        for w, h in ((1440, 900), (390, 844)):
            dev = f"shotdevaud{w}abcdef01"
            ctx = await b.new_context(viewport={"width": w, "height": h}); pg = await ctx.new_page()
            await pg.goto(URL + "/?demo=1"); await pg.evaluate("localStorage.setItem('sniffr_device','%s')" % dev)
            await pg.goto(URL + "/?demo=1"); await pg.wait_for_timeout(3000)
            subprocess.run(["/root/.venv/bin/python", "-c", PY + "db.pets.update_many({'owner_device':'%s'},{'$set':{'crop':{'focalX':.5,'focalY':.4,'zoom':1,'rotation':0},'hidden':False,'frame':4}})" % dev])
            await pg.evaluate("sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme','light')")
            if w == 1440:
                print("== G with a pet")
                await pg.goto(URL + "/"); await pg.wait_for_timeout(6000)
                await pg.click('[data-testid="rh-cta-create"]', no_wait_after=True); await pg.wait_for_timeout(4000); print("    bone sticker ->", pg.url.replace(URL, ""))
                await pg.goto(URL + "/my-pet"); await pg.wait_for_timeout(4000); print("    /my-pet ->", pg.url.replace(URL, "")); await scan(pg, "pet page")
            print(f"== I/J/O near you + match [{w}]")
            await pg.goto(URL + "/swipe"); await pg.wait_for_timeout(5000); await scan(pg, "near you")
            print("    swipe buttons:", await pg.evaluate("""[...document.querySelectorAll('[data-testid="swipe-actions"] .swipe-btn')].map(e => { const s = getComputedStyle(e); return Math.round(e.getBoundingClientRect().width) + 'px ' + s.backgroundColor + ' border ' + s.borderTopWidth; })"""))
            jar0 = await pg.evaluate("[document.querySelector('[data-testid=\"treat-jar-count\"]').textContent, document.querySelector('[data-testid=\"treat-jar-button\"] [data-testid=\"jar-art\"]').dataset.treats, document.querySelectorAll('[data-testid=\"treat-jar-button\"] [data-testid=\"jar-treat\"]').length]")
            print("    J jar [count label, data-treats, treat images drawn]:", jar0)
            hit = None
            for _ in range(4):
                await pg.click('[data-testid="btn-swipe-sniff"]', timeout=5000)
                for k in range(30):
                    await pg.wait_for_timeout(150)
                    r = await pg.evaluate("""(() => { const a = document.querySelector('[data-testid="match-actions"]'); if (!a) return null; const ar = a.getBoundingClientRect(); const ts = [...document.querySelectorAll('[data-sonner-toast]')].map(t => t.getBoundingClientRect()).filter(r => r.width); return { toasts: ts.length, overlap: ts.some(r => r.bottom > ar.top && r.top < ar.bottom && r.right > ar.left && r.left < ar.right), toastTop: ts.map(r => Math.round(r.top)), btnBottom: Math.round(ar.bottom) }; })()""")
                    if r and r["toasts"] and not hit: hit = r; await pg.screenshot(path=f"{OUT}/O-match-with-toast-{w}.jpg", type="jpeg", quality=62)
                    if r and r.get("overlap"): hit = r; break
                if await pg.query_selector('[data-testid="match-screen-overlay"]'): break
            print("    O match shown:", bool(await pg.query_selector('[data-testid="match-screen-overlay"]')), "| toast while match up:", hit)
            await scan(pg, "it's a match")
            if not hit: await pg.screenshot(path=f"{OUT}/O-match-no-toast-{w}.jpg", type="jpeg", quality=62)
            await pg.click('[data-testid="btn-keep-sniffing"]'); await pg.wait_for_timeout(1200)
            print("    J jar after sniffing:", await pg.evaluate("[document.querySelector('[data-testid=\"treat-jar-count\"]').textContent, document.querySelector('[data-testid=\"treat-jar-button\"] [data-testid=\"jar-art\"]').dataset.treats, document.querySelectorAll('[data-testid=\"treat-jar-button\"] [data-testid=\"jar-treat\"]').length]"))
            await pg.click('[data-testid="treat-jar-button"]'); await pg.wait_for_timeout(500)
            print("    J open panel: treats drawn", await pg.evaluate("document.querySelectorAll('[data-testid=\"treat-jar-panel\"] [data-testid=\"jar-treat\"]').length"), "|", await pg.inner_text('[data-testid="treat-jar-text"]'))
            await pg.screenshot(path=f"{OUT}/J-treat-jar-open-{w}.jpg", type="jpeg", quality=62); await scan(pg, "jar panel")
            print(f"== K world [{w}]")
            await pg.goto(URL + "/world"); seen_loading = False
            for _ in range(60):
                await pg.wait_for_timeout(300)
                if await pg.query_selector('[data-testid="world-globe-loading"]'): seen_loading = True
                elif seen_loading: break
            await pg.wait_for_timeout(5000)
            print("    loading state seen:", seen_loading)
            print("    order + names:", await pg.evaluate("""(() => { const side = document.querySelector('[data-testid="world-side-panel"]'); const ids = [...side.querySelectorAll('[data-testid]')].map(e => e.dataset.testid); const cut = ids.findIndex(t => /pet-of-week|cutest-pet/.test(t)), list = ids.findIndex(t => /cutest-country-leaderboard|countr/.test(t));
              const names = [...side.querySelectorAll('[data-testid^="country-row-"], [data-testid^="leaderboard-row-"], li')].map(e => e.textContent.trim().slice(0, 28)).slice(0, 6); return { cutestIndex: cut, listIndex: list, cutestFirst: cut > -1 && cut < list, names, ids: ids.slice(0, 10) }; })()"""))
            print("    globe box:", await pg.evaluate("""(() => { const c = document.querySelector('canvas'); if (!c) return 'no canvas'; const r = c.getBoundingClientRect(); const st = document.querySelector('[data-testid="face-strip"]').getBoundingClientRect().top; return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), stripTop: Math.round(st) }; })()"""))
            await pg.screenshot(path=f"{OUT}/K-world-{w}.jpg", type="jpeg", quality=65); await scan(pg, "world")
            await pg.goto(URL + "/top"); await pg.wait_for_timeout(3500); await scan(pg, "top 10")
            await pg.goto(URL + "/inbox"); await pg.wait_for_timeout(3500)
            row = await pg.query_selector('[data-testid^="conversation-row-"], [data-testid^="new-match-"]')
            if row: await row.click(); await pg.wait_for_timeout(4500); await scan(pg, "chat")
            await ctx.close()
        print("FONTS SUMMARY:", json.dumps(fonts)[:1500] if fonts else "only Sniffr Display + Instrument Serif on every screen scanned")
        await b.close()
asyncio.run(main())
