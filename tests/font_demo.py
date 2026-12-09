AUD = open('/app/tests/font_audit.js').read()
U = "https://sniffr-pets--71uf70ts.preview.emergentagent.com"

async def audit(page, name):
    await page.wait_for_timeout(1200)
    a = await page.evaluate(AUD)
    print(f"== {name}: rule={a['rule'][-3:]} docOverflowX={a['docOverflowX']}")
    for o in a['over'][:15]:
        if 'flip card' not in o:
            print("   ", o)
    return a

async def demo(page, w, h, theme):
    await page.set_viewport_size({"width": w, "height": h})
    await page.add_init_script(f"localStorage.setItem('sniffr_theme','{theme}'); sessionStorage.setItem('sniffr_loc_asked','1'); sessionStorage.setItem('sniffr_intro_seen','1');")
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("response", lambda r: errs.append(f"{r.status} {r.url}") if r.status >= 400 and '/api/' in r.url else None)
    await page.goto(U + "/?demo=1")
    await page.wait_for_timeout(2000)
    if await page.locator('[data-testid=intro-skip-button]').count():
        await page.click('[data-testid=intro-skip-button]', force=True)
    await page.click('[data-testid=landing-start-swiping]')
    await page.wait_for_timeout(2500)
    nm = page.get_by_text("not now", exact=False)
    if await nm.count():
        await nm.first.click(force=True); await page.wait_for_timeout(800)
    await audit(page, f"deck_demo_{w}_{theme}")
    for i in range(2):
        print("card", await page.locator('[data-testid=card-pet-name]').first.inner_text())
        await page.click('[data-testid=btn-swipe-sniff]', force=True)
        await page.wait_for_timeout(1800)
    await page.wait_for_selector('[data-testid=match-screen-overlay]', timeout=10000)
    await page.wait_for_timeout(1500)
    await audit(page, f"match_{w}_{theme}")
    await page.screenshot(path=f".screenshots/match_{w}_{theme}.jpeg", quality=40, full_page=False)
    await page.click('[data-testid=btn-say-hi]', force=True)
    await page.wait_for_timeout(3000)
    await audit(page, f"chat_{w}_{theme}")
    await page.screenshot(path=f".screenshots/chat_{w}_{theme}.jpeg", quality=40, full_page=False)
    # report
    if await page.locator('[data-testid=chat-compat-pill]').count():
        await page.locator('[data-testid=chat-compat-pill]').first.click(force=True)
    else:
        await page.locator('[data-testid=btn-view-compatibility]').first.click(force=True)
    await page.wait_for_selector('[data-testid=report-verdict]', timeout=30000)
    await page.wait_for_timeout(2000)
    print("report url", page.url)
    await audit(page, f"report_{w}_{theme}")
    await page.screenshot(path=f".screenshots/report_{w}_{theme}.jpeg", quality=40, full_page=False)
    await page.click('[data-testid=btn-open-share-card]', force=True)
    await page.wait_for_selector('[data-testid=share-canvas-story-card]', timeout=10000)
    await page.wait_for_timeout(2500)
    await audit(page, f"share_{w}_{theme}")
    await page.locator('[data-testid=share-canvas-story-card]').screenshot(path=f".screenshots/sharecard_{w}_{theme}.jpeg", quality=40)
    async with page.expect_download(timeout=30000) as dl:
        await page.click('[data-testid=btn-download-story]', force=True)
    d = await dl.value
    p = f"/tmp/share_{w}_{theme}.png"
    await d.save_as(p)
    print("downloaded", d.suggested_filename, p)
    print("errs", errs)
