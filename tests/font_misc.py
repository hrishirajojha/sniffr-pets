AUD = open('/app/tests/font_audit.js').read()
U = "https://sniffr-pets--71uf70ts.preview.emergentagent.com"
TITLE = """() => {const e=document.querySelector('[data-testid=country-share-title]');if(!e) return null;const cs=getComputedStyle(e);return {text:e.innerText, fs:cs.fontSize, sh:e.scrollHeight, ch:e.clientHeight, fontsStatus: document.fonts.status}}"""

async def mclick(page, sel):
    b = await page.locator(sel).first.bounding_box()
    await page.mouse.click(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2)

async def misc(page):
    await page.add_init_script("sessionStorage.setItem('sniffr_loc_asked','1'); sessionStorage.setItem('sniffr_intro_seen','1');")
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("response", lambda r: errs.append(f"{r.status} {r.request.method} {r.url}") if r.status >= 400 and '/api/' in r.url else None)
    await page.set_viewport_size({"width": 390, "height": 844})
    for cc in ["GB", "GB", "DE", "IN", "ID", "FR"]:
        await page.goto(U + f"/world?share={cc}")
        await page.wait_for_selector('[data-testid=country-share-title]', timeout=15000)
        await page.wait_for_timeout(3500)
        t1 = await page.evaluate(TITLE)
        print("390 share", cc, t1)
    # toggle 1:1 and back
    await mclick(page, '[data-testid=country-share-ratio-1x1]') if await page.locator('[data-testid=country-share-ratio-1x1]').count() else None
    await page.wait_for_timeout(1500)
    print("after 1:1", await page.evaluate(TITLE))
    # f-serif fonts
    await page.goto(U + "/inbox"); await page.wait_for_timeout(2500)
    fs = await page.evaluate("""() => [...document.querySelectorAll('.f-serif')].filter(e=>e.offsetWidth).map(e=>e.innerText.slice(0,20)+' | '+getComputedStyle(e).fontFamily+' | '+getComputedStyle(e).fontSize)""")
    print("f-serif on inbox gate:", fs)
    # desktop gate modal
    await page.set_viewport_size({"width": 1440, "height": 900})
    await page.goto(U + "/swipe"); await page.wait_for_timeout(3000)
    try:
        await page.get_by_role("link", name="matches").first.click(timeout=3000)
    except Exception:
        try:
            await page.get_by_text("matches", exact=True).first.click(timeout=3000)
        except Exception as e:
            print("matches click", e)
    await page.wait_for_timeout(1500)
    gate = await page.locator('[data-testid=chat-sign-in-gate]').count()
    print("gate visible", gate, page.url)
    a = await page.evaluate(AUD)
    print("gate audit rule", [r for r in a['rule'] if 'sn / ı' not in r], [o for o in a['over'] if 'flip card' not in o][:6])
    await page.screenshot(path=".screenshots/gate_1440.jpeg", quality=40, full_page=False)
    # map view + filters
    await page.goto(U + "/swipe"); await page.wait_for_timeout(3000)
    await page.click('[data-testid=btn-view-map]', force=True); await page.wait_for_timeout(3000)
    print("map visible", await page.locator('[data-testid=map-view-area]').is_visible())
    await page.click('[data-testid=btn-view-list]', force=True); await page.wait_for_timeout(1500)
    await page.click('[data-testid=filter-pill-species]'); await page.wait_for_timeout(800)
    opts = await page.evaluate("""() => [...document.querySelectorAll('[data-testid]')].map(e=>e.dataset.testid).filter(t=>/species|sheet|filter-opt|opt-/.test(t))""")
    print("sheet testids", opts)
    await page.screenshot(path=".screenshots/sheet_1440.jpeg", quality=40, full_page=False)
    # swipe regression
    n0 = await page.locator('[data-testid=card-pet-name]').first.inner_text()
    if await page.locator('[data-testid=sheet-close-button]').count():
        await page.click('[data-testid=sheet-close-button]', force=True); await page.wait_for_timeout(600)
    await page.click('[data-testid=btn-swipe-pass]', force=True); await page.wait_for_timeout(1500)
    n1 = await page.locator('[data-testid=card-pet-name]').first.inner_text()
    print("swipe pass", n0, "->", n1)
    # world rating at 1440
    await page.goto(U + "/world?country=IN"); await page.wait_for_selector('[data-testid=country-panel]', timeout=15000); await page.wait_for_timeout(3000)
    r0 = await page.locator('[data-testid=country-pet-name]').first.inner_text()
    async with page.expect_response(lambda r: '/api/' in r.url and r.request.method == 'POST', timeout=10000) as rr:
        await mclick(page, '[data-testid=rate-paw-4]')
    resp = await rr.value
    print("rate resp", resp.status, resp.url)
    await page.wait_for_timeout(3000)
    r1 = await page.locator('[data-testid=country-pet-name]').first.inner_text() if await page.locator('[data-testid=country-pet-name]').count() else "(none)"
    print("1440 rated", r0, "->", r1)
    print("errs", errs)
