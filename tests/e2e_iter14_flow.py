# iter14 E2E flow helper for browser_automation (pasted into the tool): intro -> deck -> match -> chat -> report -> share -> world -> rate -> leaderboard share -> home
BASE = "https://sniffr-pets--71uf70ts.preview.emergentagent.com"


async def flow(page, vw, vh, theme, demo, shots=False):
    R = []
    log = lambda k, v: R.append(f"{k}={v}")
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:120]))
    await page.set_viewport_size({"width": vw, "height": vh})
    dev = f"TESTiter14e2e_{vw}_{theme}_{'d' if demo else 'n'}"
    await page.goto(BASE + "/?demo=0")
    await page.evaluate("""([dev,theme,demo])=>{sessionStorage.clear();localStorage.clear();localStorage.setItem('sniffr_device',dev);localStorage.setItem('sniffr_theme',theme);sessionStorage.setItem('sniffr_loc_asked','1');}""", [dev, theme, demo])
    await page.goto(BASE + ("/?demo=1" if demo else "/"))
    try:
        await page.wait_for_selector('[data-testid=intro-overlay]', timeout=8000)
        log("intro", "shown")
        await page.click('[data-testid=intro-skip-button]', timeout=5000)
        await page.wait_for_selector('[data-testid=intro-overlay]', state="detached", timeout=6000)
        log("intro_skip", "ok")
    except Exception as e:
        log("intro", f"FAIL {str(e)[:60]}")
    log("theme", await page.evaluate("document.documentElement.dataset.theme"))
    try:
        await page.click('[data-testid=landing-start-swiping]', timeout=5000)
    except Exception:
        await page.goto(BASE + "/swipe")
    await page.wait_for_selector('[data-testid=active-swipe-card]', timeout=20000)
    log("deck", page.url.split("/")[-1])
    match = False
    for i in range(14):
        await page.wait_for_timeout(700)
        if await page.locator('[data-testid=match-screen-overlay]').count():
            match = True
            break
        try:
            await page.click('[data-testid=btn-swipe-sniff]', timeout=4000)
        except Exception:
            pass
        await page.wait_for_timeout(1300)
        if await page.locator('[data-testid=match-screen-overlay]').count():
            match = True
            break
    log("match", f"{match}@{i + 1}")
    if not match:
        return R, errs
    if shots:
        await page.screenshot(path=f".screenshots/e2e_match_{vw}_{theme}.jpg", quality=40, full_page=False)
    # chat gate / thread from match screen
    await page.click('[data-testid=btn-say-hi]')
    await page.wait_for_timeout(2500)
    thread = await page.locator('[data-testid=chat-thread-page]').count()
    gate = await page.locator('[role=dialog]').filter(has_text="sign in").count()
    log("chat_from_match", f"thread={thread} gate={gate} url={page.url.replace(BASE, '')}")
    if thread:
        try:
            await page.fill('[data-testid=chat-input]', "TEST_ hello from iter14")
            await page.click('[data-testid=btn-chat-send]')
            await page.wait_for_timeout(2000)
            log("chat_send", await page.get_by_text("TEST_ hello from iter14").count())
        except Exception as e:
            log("chat_send", f"FAIL {str(e)[:60]}")
        mid = await page.evaluate("()=>{const m=location.pathname.match(/chat\\/([^/?]+)/);return m&&m[1]}")
        await page.go_back(); await page.wait_for_timeout(1500)
        log("chat_back", page.url.replace(BASE, ""))
    else:
        await page.keyboard.press("Escape"); await page.wait_for_timeout(500)
        mid = None
    if not mid:
        mid = await page.evaluate("async(dev)=>{const r=await fetch('/api/matches?device_id='+dev);const j=await r.json();return j[0]&&j[0].match.id}", dev)
    log("mid", mid)
    if mid:
        await page.goto(BASE + f"/match/{mid}")
        try:
            await page.wait_for_selector('[data-testid=report-verdict]', timeout=40000)
            log("report", "ok")
        except Exception:
            log("report", f"FAIL loading={await page.locator('[data-testid=report-loading]').count()}")
        await page.goto(BASE + f"/match/{mid}?share=1")
        try:
            await page.wait_for_selector('[data-testid=share-canvas-story-card]', timeout=30000)
            log("share", "ok")
            if shots:
                await page.screenshot(path=f".screenshots/e2e_share_{vw}_{theme}.jpg", quality=40, full_page=False)
        except Exception:
            log("share", "FAIL")
    # world
    await page.goto(BASE + "/world")
    await page.wait_for_selector('[data-testid=world-globe] canvas', timeout=40000)
    await page.wait_for_timeout(4000)
    log("world", "ok")
    await page.goto(BASE + "/world?country=IT")
    try:
        await page.wait_for_selector('[data-testid=country-panel]', timeout=20000)
        await page.wait_for_selector('[data-testid=rate-paw-4]', timeout=15000)
        name = await page.locator('[data-testid=country-pet-name]').first.text_content()
        await page.click('[data-testid=rate-paw-4]', force=True)
        await page.wait_for_selector('[data-testid=locked-paw-1]', timeout=8000)
        await page.wait_for_timeout(400)
        log("rate", f"locked ok ({name}) score='{await page.locator('[data-testid=country-pet-score]').first.text_content()}'")
        if shots:
            await page.screenshot(path=f".screenshots/e2e_rate_{vw}_{theme}.jpg", quality=40, full_page=False)
    except Exception as e:
        log("rate", f"FAIL {str(e)[:80]}")
    try:
        await page.click('[data-testid=country-panel-close]', timeout=5000)
    except Exception:
        await page.goto(BASE + "/world")
    await page.wait_for_timeout(1500)
    try:
        if vw < 1024 and await page.locator('[data-testid=btn-see-leaderboard]').count():
            await page.click('[data-testid=btn-see-leaderboard]', timeout=3000)
            await page.wait_for_timeout(800)
        await page.click('[data-testid^=leader-share-] >> nth=0', timeout=8000)
        await page.wait_for_selector('[data-testid=country-share-modal]', timeout=8000)
        log("share_loader_or_img", f"loader={await page.locator('[data-testid=country-share-globe-loading]').count()} img={await page.locator('[data-testid=country-share-globe]').count()}")
        await page.wait_for_selector('[data-testid=country-share-globe]', timeout=30000)
        log("share_score", await page.locator('[data-testid=country-share-card]').inner_text())
        src = await page.get_attribute('[data-testid=country-share-globe]', 'src')
        log("leader_share", f"ok snap={len(src or '')}")
        if shots:
            await page.screenshot(path=f".screenshots/e2e_leader_{vw}_{theme}.jpg", quality=40, full_page=False)
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(600)
        log("leader_close", await page.locator('[data-testid=country-share-modal]').count() == 0)
    except Exception as e:
        log("leader_share", f"FAIL {str(e)[:80]}")
    # back nav + home
    await page.go_back()
    await page.wait_for_timeout(1200)
    log("back", page.url.replace(BASE, ""))
    try:
        wm = page.locator('[data-testid=topnav-wordmark]:visible, [data-testid=sniffr-wordmark-logo]:visible')
        log("wordmark_visible", await wm.count())
        await (wm.first if await wm.count() else page.locator('[data-testid=nav-deck-button]:visible').first).click(timeout=20000)
        await page.wait_for_timeout(1200)
        log("home", page.url.replace(BASE, "") or "/")
    except Exception as e:
        log("home", f"FAIL {str(e)[:60]}")
    return R, errs
