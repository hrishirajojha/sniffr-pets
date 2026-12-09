"""ad-hoc visual probe for iteration 22 (screens into tests/meadow/shots)"""
import json, re
from playwright.sync_api import sync_playwright
BASE = re.search(r"REACT_APP_BACKEND_URL=(\S+)", open("/app/frontend/.env").read()).group(1)
INIT = "sessionStorage.setItem('sniffr_intro_seen','1');sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme', %s);"
S = "/app/frontend/tests/meadow/shots/"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    for theme in ["light", "dark"]:
        ctx = b.new_context(viewport={"width": 1920, "height": 1080})
        ctx.add_init_script(INIT % json.dumps(theme))
        pg = ctx.new_page()
        pg.goto(BASE + "/"); pg.wait_for_selector("[data-testid=meadow-hero]"); pg.wait_for_timeout(2500)
        pg.screenshot(path=S + f"p_1920_{theme}.jpg", type="jpeg", quality=40)
        if theme == "light":
            pg.click("[data-testid=meadow-dog]")
            pts = pg.evaluate("""() => new Promise(r => { const out = []; const t0=performance.now(); const f = () => { const e = document.querySelector('[data-testid=meadow-flower]');
                if (e) { const b = e.getBoundingClientRect(); out.push([Math.round(performance.now()-t0),Math.round(b.x+b.width/2), Math.round(b.y+b.height/2), Math.round(b.width)]); requestAnimationFrame(f); } else r(out); }; f(); })""")
            print("flower", pts[::3])
            print("cta", pg.locator("[data-testid=meadow-cta-create]").bounding_box())
            pg.click("[data-testid=meadow-cat]"); pg.wait_for_timeout(900)
            pg.screenshot(path=S + "p_1920_cat_lick.jpg", type="jpeg", quality=40)
            # cue vs dog overlap
            print("dog", pg.locator("[data-testid=meadow-dog]").bounding_box(), "cue", pg.locator("[data-testid=meadow-scroll-cue]").bounding_box())
            # theme toggle crossfade
        ctx.close()
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    ctx.add_init_script(INIT % json.dumps("light"))
    pg = ctx.new_page(); pg.goto(BASE + "/"); pg.wait_for_selector("[data-testid=meadow-hero]"); pg.wait_for_timeout(2000)
    tg = pg.locator("[data-testid*=theme]").first
    print("toggle", tg.get_attribute("data-testid"))
    tg.click(); pg.wait_for_timeout(350)
    print("mid crossfade night opacity", pg.evaluate("getComputedStyle(document.querySelector('.m-night')).opacity"))
    pg.wait_for_timeout(900)
    print("after night opacity", pg.evaluate("getComputedStyle(document.querySelector('.m-night')).opacity"), pg.evaluate("document.documentElement.dataset.theme"))
    pg.screenshot(path=S + "p_toggle_dark.jpg", type="jpeg", quality=40)
    ctx.close()
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    ctx.add_init_script(INIT % json.dumps("dark"))
    pg = ctx.new_page(); pg.goto(BASE + "/"); pg.wait_for_selector("[data-testid=meadow-hero]"); pg.wait_for_timeout(2000)
    pg.screenshot(path=S + "p_reduced_dark.jpg", type="jpeg", quality=40)
    ctx.close()
    b.close()
