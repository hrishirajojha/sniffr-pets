"""Homepage 'dreamy meadow' hero checks (iteration 22; replaces the old park suite): layers per theme, wordmark/tagline/CTAs
(visible, clickable, not covered, axe contrast), dog hover/blink/click flower, cat pounce/lick, bunny/bird, particles,
pause, parallax vars, reduced motion, scroll cue, app-wide background on other pages, console errors.
Run: cd /app/frontend && /root/pwenv/bin/pytest tests/meadow/test_meadow.py -q -p no:cacheprovider -n 3"""
import json, os, re
import pytest
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL") or re.search(r"REACT_APP_BACKEND_URL=(\S+)", open("/app/frontend/.env").read()).group(1)
INIT = "sessionStorage.setItem('sniffr_intro_seen','1');sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme', %s);"
SHOTS = "/app/frontend/tests/meadow/shots"
AXE = open("/app/frontend/node_modules/axe-core/axe.min.js").read()
os.makedirs(SHOTS, exist_ok=True)
IGN = ("Failed to load resource", "clerk", "Clerk", "posthog", "ERR_", "net::")
LAYERS = ["m_sky_day", "m_sky_night", "m_clouds", "m_hills", "m_meadow", "m_fore"]
WIDTHS = [390, 1440, 1920]


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=swiftshader"])
        yield b
        b.close()


def open_page(browser, width=1440, theme="light", reduced=False, path="/", wait_hero=True):
    mobile = width < 768
    kw = dict(viewport={"width": width, "height": 844 if mobile else (1080 if width >= 1920 else 900)})
    if mobile:
        kw.update(has_touch=True, is_mobile=True, device_scale_factor=2)
    if reduced:
        kw.update(reduced_motion="reduce")
    ctx = browser.new_context(**kw)
    ctx.add_init_script(INIT % json.dumps(theme))
    page = ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" and not any(i in m.text for i in IGN) else None)
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path, wait_until="domcontentloaded")
    if wait_hero:
        page.wait_for_selector("[data-testid=meadow-hero]", timeout=25000)
        page.evaluate("Promise.all([document.fonts.ready,...[...document.querySelectorAll('[data-testid=meadow-hero] img')].map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r}))]).then(()=>1)")
    page.wait_for_timeout(1200)
    return ctx, page, errs


def hit_ok(page, tid):
    """element at the centre + 4 inner points of tid must be tid itself (nothing covering it)"""
    return page.evaluate(f"""(()=>{{const el=document.querySelector('[data-testid={tid}]');const r=el.getBoundingClientRect();
      const pts=[[.5,.5],[.2,.3],[.8,.3],[.2,.7],[.8,.7]];const bad=[];
      for(const [fx,fy] of pts){{const e=document.elementFromPoint(r.x+r.width*fx,r.y+r.height*fy);if(!e||!e.closest('[data-testid={tid}]'))bad.push(e?e.outerHTML.slice(0,120):'none')}}
      return bad}})()""")


def axe(page, sel):
    page.add_script_tag(content=AXE)
    return page.evaluate("""async (sel) => { const r = await axe.run(document.querySelector(sel), { runOnly: { type: 'rule', values: ['color-contrast'] }, resultTypes: ['violations','incomplete'] });
      return { v: r.violations.flatMap(v => v.nodes.map(n => n.target.join(' ') + ' :: ' + n.failureSummary.slice(0, 200))),
               inc: r.incomplete.flatMap(v => v.nodes.map(n => n.target.join(' '))) }; }""", sel)


# --- layers: every meadow image loads, sky crossfades by theme
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width", [390, 1440])
def test_layers_load_and_theme(browser, width, theme):
    ctx, page, errs = open_page(browser, width, theme)
    try:
        imgs = page.evaluate("[...document.querySelectorAll('[data-testid=meadow-hero] img')].map(i=>({src:i.getAttribute('src'),ok:i.complete&&i.naturalWidth>0}))")
        broken = [i["src"] for i in imgs if not i["ok"]]
        assert not broken, broken
        srcs = " ".join(i["src"] for i in imgs)
        for l in LAYERS:
            assert f"/meadow/{l}.webp" in srcs, l
        page.wait_for_timeout(900)
        op = page.evaluate("({d:+getComputedStyle(document.querySelector('.m-day')).opacity,n:+getComputedStyle(document.querySelector('.m-night')).opacity})")
        if theme == "dark":
            assert op["n"] == 1 and op["d"] == 0, op
        else:
            assert op["d"] == 1 and op["n"] == 0, op
        page.screenshot(path=f"{SHOTS}/hero_{theme}_{width}.jpg", type="jpeg", quality=40)
        assert not errs, errs
    finally:
        ctx.close()


# --- every /meadow/*.webp file is served
def test_all_meadow_files_served(browser):
    ctx, page, _ = open_page(browser, 1440)
    try:
        files = [f[:-5] for f in os.listdir("/app/frontend/public/meadow") if f.endswith(".webp")]
        res = page.evaluate("""async (fs) => Promise.all(fs.map(f => new Promise(r => { const i = new Image(); i.onload = () => r([f, i.naturalWidth]); i.onerror = () => r([f, 0]); i.src = '/meadow/' + f + '.webp'; })))""", files)
        assert all(w > 0 for _, w in res), res
    finally:
        ctx.close()


# --- copy: wordmark, tagline font, CTAs visible, not covered, navigate; contrast via axe
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width", WIDTHS)
def test_copy_ctas_contrast(browser, width, theme):
    ctx, page, errs = open_page(browser, width, theme)
    try:
        for t in ["meadow-wordmark", "meadow-tagline", "meadow-cta-create", "meadow-cta-near"]:
            assert page.locator(f"[data-testid={t}]").is_visible(), t
        tag = page.locator("[data-testid=meadow-tagline]")
        assert "that one weird lizard" in tag.inner_text()
        assert "Dancing Script" in tag.evaluate("e=>getComputedStyle(e).fontFamily")
        assert page.evaluate("document.fonts.check('700 24px \"Dancing Script\"')")
        vh = page.viewport_size["height"]
        for t in ["meadow-cta-create", "meadow-cta-near"]:
            b = page.locator(f"[data-testid={t}]").bounding_box()
            assert b["y"] + b["height"] <= vh, (t, b)
            assert hit_ok(page, t) == [], (t, hit_ok(page, t))
        # dog must not overlap the CTA bar / tagline
        d = page.locator("[data-testid=meadow-dog]").bounding_box()
        for t in ["meadow-cta-bar", "meadow-tagline"]:
            c = page.locator(f"[data-testid={t}]").bounding_box()
            assert d["y"] >= c["y"] + c["height"] - 2 or d["x"] > c["x"] + c["width"] or d["x"] + d["width"] < c["x"], (t, d, c)
        r = axe(page, "[data-testid=meadow-hero] .m-copy")
        assert r["v"] == [], r
        assert not errs, errs
    finally:
        ctx.close()


def test_cta_navigation(browser):
    ctx, page, _ = open_page(browser, 1440)
    try:
        page.click("[data-testid=meadow-cta-create]")
        page.wait_for_url("**/create", timeout=10000)
        page.go_back()
        page.wait_for_selector("[data-testid=meadow-cta-near]", timeout=20000)
        page.click("[data-testid=meadow-cta-near]")
        page.wait_for_url("**/swipe", timeout=10000)
    finally:
        ctx.close()


# --- dog: hover wide grin + is-hover, blink, click -> flower flies -> CTA pop -> regrow ~7s
def test_dog_hover_blink(browser):
    ctx, page, _ = open_page(browser, 1440)
    try:
        page.hover("[data-testid=meadow-dog]")
        page.wait_for_function("document.querySelector('[data-testid=meadow-dog-img]').getAttribute('src').includes('m_dog_head_wide')", timeout=1000)  # blink frame may briefly win
        assert "is-hover" in page.get_attribute("[data-testid=meadow-hero]", "class")
        dur_h = page.evaluate("getComputedStyle(document.querySelector('.m-tail')).animationDuration")
        page.mouse.move(5, 5)
        page.wait_for_timeout(300)
        assert "is-hover" not in page.get_attribute("[data-testid=meadow-hero]", "class")
        dur = page.evaluate("getComputedStyle(document.querySelector('.m-tail')).animationDuration")
        assert float(dur_h[:-1]) < float(dur[:-1]), (dur_h, dur)
        seen = page.evaluate("""() => new Promise(r => { const img = document.querySelector('[data-testid=meadow-dog-img]'); const t0 = Date.now();
            const iv = setInterval(() => { if (img.getAttribute('src').includes('m_dog_head_blink')) { clearInterval(iv); r(Date.now() - t0); } if (Date.now() - t0 > 9000) { clearInterval(iv); r(-1); } }, 30); })""")
        assert seen >= 0, "no blink within 9s"
        page.wait_for_timeout(400)
        assert "m_dog_head_grin" in page.get_attribute("[data-testid=meadow-dog-img]", "src")
    finally:
        ctx.close()


@pytest.mark.parametrize("how", ["click", "enter"])
def test_dog_flower(browser, how):
    ctx, page, errs = open_page(browser, 1440)
    try:
        hero = "[data-testid=meadow-hero]"
        if how == "click":
            page.click("[data-testid=meadow-dog]")
        else:
            page.focus("[data-testid=meadow-dog]")
            page.keyboard.press("Enter")
        page.wait_for_timeout(80)
        assert page.get_attribute(hero, "data-dog") == "none"
        assert "m_dog_head_noflower" in page.get_attribute("[data-testid=meadow-dog-img]", "src")
        assert page.locator("[data-testid=meadow-flower]").count() == 1
        # sample the flower's position mid/late flight; it should end near the create CTA
        pts = page.evaluate("""() => new Promise(r => { const out = []; const t0 = performance.now(); const f = () => { const e = document.querySelector('[data-testid=meadow-flower]');
            if (e) { const b = e.getBoundingClientRect(); out.push([Math.round(performance.now()-t0), Math.round(b.x+b.width/2), Math.round(b.y+b.height/2)]); requestAnimationFrame(f); } else r(out); }; f(); })""")
        cta = page.locator("[data-testid=meadow-cta-create]").bounding_box()
        cx, cy = cta["x"] + cta["width"] / 2, cta["y"] + cta["height"] / 2
        last = pts[-1] if pts else None
        print("flower path", pts[::6], "cta", cx, cy)
        assert last and abs(last[1] - cx) < 80 and abs(last[2] - cy) < 80, (last, cx, cy)
        assert "m-cta-pop" in page.get_attribute("[data-testid=meadow-cta-create]", "class")
        page.wait_for_timeout(1100)
        assert "m-cta-pop" not in page.get_attribute("[data-testid=meadow-cta-create]", "class")
        page.click("[data-testid=meadow-dog]")  # ignored while flower-less
        assert page.get_attribute(hero, "data-dog") == "none"
        page.wait_for_function("document.querySelector('[data-testid=meadow-hero]').dataset.dog!=='none'", timeout=8000)
        assert not errs, errs
    finally:
        ctx.close()


def test_flower_path_smooth(browser):
    """flower should travel continuously (no big teleport between frames)"""
    ctx, page, _ = open_page(browser, 1440)
    try:
        page.click("[data-testid=meadow-dog]")
        pts = page.evaluate("""() => new Promise(r => { const out = []; const f = () => { const e = document.querySelector('[data-testid=meadow-flower]');
            if (e) { const b = e.getBoundingClientRect(); out.push([Math.round(b.x+b.width/2), Math.round(b.y+b.height/2)]); requestAnimationFrame(f); } else r(out); }; f(); })""")
        jumps = [((a[0]-b[0])**2 + (a[1]-b[1])**2) ** .5 for a, b in zip(pts, pts[1:])]
        print("max jump", max(jumps) if jumps else None, "frames", len(pts))
        assert jumps and max(jumps) < 200, (max(jumps), pts)
    finally:
        ctx.close()


# --- cat: pounce -> lick + bubble, butterfly flees, back to curl
@pytest.mark.parametrize("how", ["click", "enter"])
def test_cat(browser, how):
    ctx, page, errs = open_page(browser, 1440)
    try:
        hero = "[data-testid=meadow-hero]"
        assert page.get_attribute(hero, "data-cat") == "curl"
        if how == "click":
            page.click("[data-testid=meadow-cat]")
        else:
            page.focus("[data-testid=meadow-cat]")
            page.keyboard.press("Enter")
        page.wait_for_timeout(100)
        assert page.get_attribute(hero, "data-cat") == "pounce"
        assert "m_cat_pounce" in page.get_attribute("[data-testid=meadow-cat] img", "src")
        assert "flee" in page.get_attribute("[data-testid=meadow-butterfly]", "class")
        page.wait_for_timeout(800)
        assert page.get_attribute(hero, "data-cat") == "lick"
        assert "i meant to do that" in page.inner_text("[data-testid=meadow-cat-say]")
        assert "m_cat_lick" in page.get_attribute("[data-testid=meadow-cat] img", "src")
        page.wait_for_function("document.querySelector('[data-testid=meadow-hero]').dataset.cat==='curl'", timeout=4000)
        assert page.locator("[data-testid=meadow-cat-say]").count() == 0
        assert "flee" not in page.get_attribute("[data-testid=meadow-butterfly]", "class")
        assert not errs, errs
    finally:
        ctx.close()


def test_cat_bubble_visible(browser):
    ctx, page, _ = open_page(browser, 390)
    try:
        page.tap("[data-testid=meadow-cat]")
        page.wait_for_selector("[data-testid=meadow-cat-say]", timeout=2000)
        b = page.locator("[data-testid=meadow-cat-say]").bounding_box()
        assert b["x"] >= 0 and b["x"] + b["width"] <= 390, b
    finally:
        ctx.close()


# --- bunny + bird animate
def test_bunny_bird_animate(browser):
    ctx, page, _ = open_page(browser, 1440)
    try:
        a = page.evaluate("['meadow-bunny','meadow-bird'].map(t=>{const s=getComputedStyle(document.querySelector(`[data-testid=${t}]`));return [s.animationName,s.animationPlayState,s.display]})")
        assert a[0][0] == "mBunny" and a[1][0] == "mBird" and all(x[1] == "running" and x[2] != "none" for x in a), a
        p1 = page.evaluate("document.querySelector('[data-testid=meadow-bird]').getBoundingClientRect().x")
        page.wait_for_timeout(1500)
        p2 = page.evaluate("document.querySelector('[data-testid=meadow-bird]').getBoundingClientRect().x")
        assert p1 != p2
    finally:
        ctx.close()


# --- particles canvas, trail, burst, pause off-screen / hidden
def test_particles_and_pause(browser):
    ctx, page, errs = open_page(browser, 1440)
    try:
        hero = "[data-testid=meadow-hero]"
        assert page.get_attribute(hero, "data-paused") == "false"
        cv = page.evaluate("(()=>{const c=document.querySelector('[data-testid=meadow-hero] canvas');return [c.width,c.height,c.clientWidth]})()")
        assert cv[0] > 0 and cv[0] / cv[2] <= 2.01, cv
        for i in range(30):
            page.mouse.move(300 + i * 20, 300 + i * 4)
        page.mouse.click(400, 200)  # upper sky -> burst
        page.wait_for_timeout(300)
        page.evaluate("document.getElementById('frame-scroll').scrollTo(0, 99999)")
        page.wait_for_timeout(700)
        assert page.get_attribute(hero, "data-paused") == "true"
        page.evaluate("document.getElementById('frame-scroll').scrollTo(0, 0)")
        page.wait_for_timeout(700)
        assert page.get_attribute(hero, "data-paused") == "false"
        page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))")
        assert page.get_attribute(hero, "data-paused") == "true"
        page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))")
        assert page.get_attribute(hero, "data-paused") == "false"
        assert not errs, errs
    finally:
        ctx.close()


def test_mobile_dpr_cap(browser):
    ctx, page, _ = open_page(browser, 390)
    try:
        cv = page.evaluate("(()=>{const c=document.querySelector('[data-testid=meadow-hero] canvas');return [c.width,c.clientWidth]})()")
        assert cv[0] / cv[1] <= 1.51, cv
    finally:
        ctx.close()


# --- parallax vars
def test_parallax_vars(browser):
    ctx, page, _ = open_page(browser, 1440)
    try:
        hero = page.locator("[data-testid=meadow-hero]")
        page.mouse.move(100, 150)
        page.wait_for_timeout(100)
        a = hero.evaluate("e=>[e.style.getPropertyValue('--mx'),e.style.getPropertyValue('--my')]")
        page.mouse.move(1300, 600)
        page.wait_for_timeout(100)
        b = hero.evaluate("e=>[e.style.getPropertyValue('--mx'),e.style.getPropertyValue('--my')]")
        assert a[0] and float(a[0]) < 0 < float(b[0]), (a, b)
        page.evaluate("document.getElementById('frame-scroll').scrollTo(0, 300)")
        page.wait_for_timeout(300)
        sy = hero.evaluate("e=>e.style.getPropertyValue('--sy')")
        assert sy and float(sy) > 0, sy
    finally:
        ctx.close()


# --- reduced motion: still frame, no canvas, bunny/bird hidden, clicks still work
@pytest.mark.parametrize("width", [390, 1440])
def test_reduced_motion(browser, width):
    ctx, page, errs = open_page(browser, width, reduced=True)
    try:
        hero = "[data-testid=meadow-hero]"
        assert page.get_attribute(hero, "data-reduced") == "true"
        assert page.get_attribute(hero, "data-paused") is None
        cw = page.evaluate("document.querySelector('[data-testid=meadow-hero] canvas').width")
        assert cw in (0, 300)  # never sized -> never animated
        st = page.evaluate("['meadow-bunny','meadow-bird'].map(t=>getComputedStyle(document.querySelector(`[data-testid=${t}]`)).display)")
        assert st == ["none", "none"], st
        an = page.evaluate("[...document.querySelectorAll('.m-layer,.m-clouds img,.m-fore img,.m-dog-img,.m-tail,.m-bfly')].map(e=>getComputedStyle(e).animationName).filter(n=>n!=='none')")
        assert an == [], an
        page.mouse.move(100, 100) if width > 768 else None
        assert page.locator(hero).evaluate("e=>e.style.getPropertyValue('--mx')") == ""
        page.click("[data-testid=meadow-dog]", force=True)
        page.wait_for_timeout(200)
        assert page.get_attribute(hero, "data-dog") == "none"
        page.click("[data-testid=meadow-cat]", force=True)
        page.wait_for_timeout(500)
        assert page.get_attribute(hero, "data-cat") == "lick"
        assert not errs, errs
    finally:
        ctx.close()


# --- scroll cue
def test_scroll_cue(browser):
    ctx, page, _ = open_page(browser, 1440)
    try:
        assert hit_ok(page, "meadow-scroll-cue") == []
        page.click("[data-testid=meadow-scroll-cue]", force=True)
        page.wait_for_timeout(1500)
        top = page.evaluate("document.getElementById('landing-near-you-anchor').getBoundingClientRect().top")
        assert 0 <= top < 200, top
    finally:
        ctx.close()


# --- below-hero sections render
def test_below_hero(browser):
    ctx, page, errs = open_page(browser, 1440)
    try:
        page.evaluate("document.getElementById('frame-scroll').scrollTo(0, 99999)")
        page.wait_for_timeout(1500)
        assert page.locator("#how-it-works").count() == 1
        txt = page.inner_text("[data-testid=landing-screen-container]")
        assert len(txt) > 400
        assert not errs, errs
    finally:
        ctx.close()


# --- app-wide dreamy background on other pages + axe contrast
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("path", ["/swipe", "/world", "/inbox", "/create"])
def test_app_background(browser, path, theme):
    ctx, page, errs = open_page(browser, 1440, theme, path=path, wait_hero=False)
    try:
        page.wait_for_selector("[data-testid=pet-scene]", state="attached", timeout=20000)
        page.wait_for_timeout(1500)
        bg = page.evaluate("getComputedStyle(document.querySelector('.scene-sky')).backgroundImage")
        if theme == "light":
            assert "255, 214, 196" in bg and "255, 246, 238" in bg, bg
            assert page.locator("[data-testid=star-field]").count() == 0
        else:
            assert "26, 22, 64" in bg, bg
            assert page.locator("[data-testid=star-field] .tw-star").count() >= 20
        page.screenshot(path=f"{SHOTS}/bg{path.replace('/', '_')}_{theme}.jpg", type="jpeg", quality=40)
        assert not errs, errs
    finally:
        ctx.close()
