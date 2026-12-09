AUD = open('/app/tests/font_audit.js').read()
U = "https://sniffr-pets--71uf70ts.preview.emergentagent.com"

async def audit(page, name):
    await page.wait_for_timeout(1200)
    a = await page.evaluate(AUD)
    print(f"== {name}: rule={[r for r in a['rule'] if 'sn / ı' not in r]} docOverflowX={a['docOverflowX']}")
    for o in a['over'][:12]:
        if 'flip card' not in o:
            print("   ", o)
    return a

async def mclick(page, sel):
    b = await page.locator(sel).first.bounding_box()
    await page.mouse.click(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2)

async def world(page, w, h, theme, cc="GB"):
    await page.set_viewport_size({"width": w, "height": h})
    await page.add_init_script(f"localStorage.setItem('sniffr_theme','{theme}'); sessionStorage.setItem('sniffr_loc_asked','1'); sessionStorage.setItem('sniffr_intro_seen','1');")
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("response", lambda r: errs.append(f"{r.status} {r.url}") if r.status >= 400 and '/api/' in r.url else None)
    await page.goto(U + "/world")
    await page.wait_for_selector('[data-testid=world-title]', timeout=15000)
    await page.wait_for_timeout(3000)
    await audit(page, f"world_{w}_{theme}")
    await page.screenshot(path=f".screenshots/world_{w}_{theme}.jpeg", quality=40, full_page=False)
    # leaderboard visible? scroll on mobile
    lb = page.locator('[data-testid=cutest-country-leaderboard]')
    if await lb.count():
        await lb.first.scroll_into_view_if_needed()
        await page.wait_for_timeout(600)
        await lb.first.screenshot(path=f".screenshots/leader_{w}_{theme}.jpeg", quality=40)
    # country panel
    await page.goto(U + f"/world?country={cc}")
    await page.wait_for_selector('[data-testid=country-panel]', timeout=15000)
    await page.wait_for_timeout(3000)
    await audit(page, f"country_{cc}_{w}_{theme}")
    await page.screenshot(path=f".screenshots/country_{cc}_{w}_{theme}.jpeg", quality=40, full_page=False)
    # rate
    try:
        name0 = await page.locator('[data-testid=country-pet-name]').first.inner_text()
        await mclick(page, '[data-testid=rate-paw-5]')
        await page.wait_for_timeout(2500)
        name1 = await page.locator('[data-testid=country-pet-name]').first.inner_text() if await page.locator('[data-testid=country-pet-name]').count() else "(none)"
        print("rated", name0, "->", name1)
    except Exception as e:
        print("rate err", e)
    # share window
    await page.goto(U + f"/world?share={cc}")
    await page.wait_for_selector('[data-testid=country-share-card]', timeout=15000)
    await page.wait_for_timeout(4000)
    t = await page.evaluate("""() => {const e=document.querySelector('[data-testid=country-share-title]');const cs=getComputedStyle(e);return {text:e.innerText, fs:cs.fontSize, fam:cs.fontFamily, h:e.scrollHeight, ch:e.clientHeight, lines: Math.round(e.scrollHeight/parseFloat(cs.lineHeight))}}""")
    print("share title", t)
    await audit(page, f"share_{cc}_{w}_{theme}")
    await page.locator('[data-testid=country-share-card]').screenshot(path=f".screenshots/cshare_{cc}_{w}_{theme}.jpeg", quality=40)
    async with page.expect_download(timeout=40000) as dl:
        await mclick(page, '[data-testid=btn-country-share-download]')
    d = await dl.value
    await d.save_as(f"/tmp/cshare_{cc}_{w}_{theme}.png")
    print("downloaded", d.suggested_filename)
    print("errs", errs)
