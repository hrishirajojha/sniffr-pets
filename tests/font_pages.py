AUD = open('/app/tests/font_audit.js').read()
U = "https://sniffr-pets--71uf70ts.preview.emergentagent.com"

async def audit(page, name, shot=False):
    await page.wait_for_timeout(1500)
    a = await page.evaluate(AUD)
    print(f"== {name}: rule={a['rule']} docOverflowX={a['docOverflowX']}")
    for o in a['over'][:15]:
        print("   ", o)
    if shot:
        await page.screenshot(path=f".screenshots/{name}.jpeg", quality=40, full_page=False)
    return a

async def run(page, w, h, theme, shots):
    await page.set_viewport_size({"width": w, "height": h})
    await page.add_init_script(f"localStorage.setItem('sniffr_theme','{theme}'); sessionStorage.setItem('sniffr_loc_asked','1');")
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    # intro
    await page.goto(U + "/")
    try:
        await page.wait_for_selector('[data-testid=intro-overlay]', timeout=8000)
        await page.wait_for_timeout(3000)
        await audit(page, f"intro_{w}_{theme}", "intro" in shots)
        await page.click('[data-testid=intro-skip-button]', force=True)
    except Exception as e:
        print("intro not shown", e)
    await page.wait_for_selector('[data-testid=landing-screen-container]', timeout=10000)
    await audit(page, f"landing_{w}_{theme}", "landing" in shots)
    for path, nm in [("/swipe", "swipe"), ("/world", "world"), ("/pet/seed03", "pet_sir"), ("/pet/seed13", "pet_prof"), ("/create", "create"), ("/inbox", "inbox")]:
        try:
            await page.goto(U + path)
            await page.wait_for_load_state("networkidle", timeout=15000)
        except Exception as e:
            print("nav", path, e)
        await page.wait_for_timeout(1500)
        await audit(page, f"{nm}_{w}_{theme}", nm in shots)
        if nm == "swipe":
            for pill in ["filter-pill-species", "filter-pill-radius"]:
                try:
                    await page.click(f'[data-testid={pill}]', timeout=4000)
                    await page.wait_for_timeout(800)
                    await audit(page, f"sheet_{pill}_{w}_{theme}", "sheet" in shots)
                    await page.keyboard.press("Escape")
                    await page.wait_for_timeout(500)
                    if await page.locator('[data-testid=sheet-close-button]').count():
                        await page.click('[data-testid=sheet-close-button]', force=True)
                        await page.wait_for_timeout(400)
                except Exception as e:
                    print("pill", pill, e)
    print("pageerrors", errs)
