"""Landing hero redesign checks (iteration 18): colours, objects, physics, modes, mobile, reduced motion, perf.
Run: cd /app/frontend && /root/pwenv/bin/pytest tests/hero/test_hero.py -q -p no:cacheprovider -n 4"""
import json, os, re
import pytest
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL") or re.search(r"REACT_APP_BACKEND_URL=(\S+)", open("/app/frontend/.env").read()).group(1)
INIT = "sessionStorage.setItem('sniffr_intro_seen','1');sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme', %s);"
SHOTS = "/app/frontend/tests/hero/shots"
os.makedirs(SHOTS, exist_ok=True)


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


def open_page(browser, width=1440, theme="light", mobile=False, reduced=False, height=None):
    kw = dict(viewport={"width": width, "height": height or (844 if mobile else 900)})
    if mobile:
        kw.update(has_touch=True, is_mobile=True, device_scale_factor=3)
    if reduced:
        kw.update(reduced_motion="reduce")
    ctx = browser.new_context(**kw)
    ctx.add_init_script(INIT % json.dumps(theme))
    page = ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid=hero-section]", timeout=20000)
    page.evaluate("document.fonts.ready.then(()=>1)")
    page.wait_for_timeout(1500)
    return ctx, page, errs


def rect(page, tid):
    if tid == "hero-wordmark":  # glyph ink box, not the line box
        return page.evaluate("(()=>{const e=document.querySelector('[data-testid=hero-wordmark]');const rg=document.createRange();rg.selectNodeContents(e);const r=rg.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()")
    return page.locator(f"[data-testid={tid}]").first.bounding_box()


def overlap(a, b, tol=3):
    return a and b and not (a["x"] + a["width"] - tol <= b["x"] or b["x"] + b["width"] - tol <= a["x"] or a["y"] + a["height"] - tol <= b["y"] or b["y"] + b["height"] - tol <= a["y"])


def style(page, tid, prop):
    return page.evaluate(f"getComputedStyle(document.querySelector('[data-testid={tid}]')).{prop}")


# --- look: colours, wordmark, headline, CTAs, how-it-works, footer
@pytest.mark.parametrize("width", [1440, 1920, 390])
@pytest.mark.parametrize("theme", ["light", "dark"])
def test_look(browser, theme, width):
    ctx, page, errs = open_page(browser, width, theme, mobile=width == 390)
    exp = "rgb(31, 59, 224)" if theme == "light" else "rgb(18, 26, 74)"
    assert style(page, "hero-section", "backgroundColor") == exp
    assert style(page, "hero-wordmark", "color") == "rgb(255, 255, 255)"
    assert "Sniffr Display" in style(page, "hero-wordmark", "fontFamily")
    assert page.get_by_test_id("landing-hero-tagline").inner_text().strip() == "the cutest corner of the internet"
    assert page.get_by_test_id("landing-how-it-works").count() == 1
    hero = rect(page, "hero-section")
    for c in ["landing-cta-create-profile", "landing-cta-quick-swipe"]:
        r = rect(page, c)
        assert r and r["y"] + r["height"] <= hero["y"] + hero["height"], c
        # top-most element at CTA centre must be the CTA itself
        hit = page.evaluate(f"(()=>{{const r=document.querySelector('[data-testid={c}]').getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e&&e.closest('[data-testid={c}]')?'ok':(e?e.outerHTML.slice(0,120):'none')}})()")
        assert hit == "ok", f"{c} covered by {hit}"
    page.locator("[data-testid=footer-made-with-emergent]").first.scroll_into_view_if_needed()
    assert page.locator("[data-testid=footer-made-with-emergent]").first.is_visible()
    page.evaluate("document.getElementById('frame-scroll')&&(document.getElementById('frame-scroll').scrollTop=0)")
    page.wait_for_timeout(300)
    page.screenshot(path=f"{SHOTS}/look_{theme}_{width}.jpg", quality=40, type="jpeg")
    assert not errs, errs
    ctx.close()


@pytest.mark.parametrize("cta,dest", [("landing-cta-create-profile", "/create"), ("landing-cta-quick-swipe", "/swipe")])
def test_cta_nav(browser, cta, dest):
    ctx, page, _ = open_page(browser)
    page.get_by_test_id(cta).click()
    page.wait_for_url(f"**{dest}*", timeout=8000)
    ctx.close()


@pytest.mark.parametrize("obj,dest", [("polaroid", "/pet/seed02"), ("squeaky", "/swipe"), ("ball", "/world"), ("collar", "/create"), ("bowl", "/top")])
def test_object_nav(browser, obj, dest):
    ctx, page, _ = open_page(browser, 1440)
    page.get_by_test_id(f"hero-obj-{obj}").click()
    page.wait_for_url(f"**{dest}*", timeout=8000)
    ctx.close()


# --- objects don't overlap the text/controls
@pytest.mark.parametrize("width,mobile", [(1440, False), (1920, False), (390, True)])
def test_no_overlap(browser, width, mobile):
    ctx, page, _ = open_page(browser, width, mobile=mobile)
    objs = ["hero-obj-" + o for o in ["polaroid", "squeaky", "ball", "collar", "bowl", "music"]]
    vis = [o for o in objs if page.get_by_test_id(o).is_visible()]
    if mobile:
        assert sorted(vis) == sorted(["hero-obj-polaroid", "hero-obj-ball", "hero-obj-music"]), vis
    else:
        assert len(vis) == 6, vis
    # text block = tagline's parent
    page.evaluate("document.querySelector('[data-testid=landing-hero-tagline]').parentElement.setAttribute('data-testid','hero-copy')")
    others = ["landing-hero-tagline", "landing-cta-create-profile", "landing-cta-quick-swipe", "hero-mode-toggle"] + (["hero-wordmark"] if mobile else []) + [ "hero-scroll-down"] + (["hero-tap-hint"] if mobile else ["hero-kbd-hints"])
    bad = []
    for o in vis:
        for t in others:
            if overlap(rect(page, o), rect(page, t)):
                bad.append(f"{o} x {t}")
    for i, a in enumerate(vis):
        for b in vis[i + 1:]:
            if overlap(rect(page, a), rect(page, b)):
                bad.append(f"{a} x {b}")
    for i, a in enumerate(others):
        for b in others[i + 1:]:
            if overlap(rect(page, a), rect(page, b)):
                bad.append(f"{a} x {b}")
    print(width, {o: rect(page, o) for o in vis + others})
    assert not bad, bad
    ctx.close()


def test_hints_visibility(browser):
    ctx, page, _ = open_page(browser, 1440)
    assert page.get_by_test_id("hero-kbd-hints").is_visible()
    assert not page.get_by_test_id("hero-tap-hint").is_visible()
    txt = page.get_by_test_id("hero-kbd-hints").inner_text()
    for s in ["Del / Backspace", "tidy the yarn", "the cat pounces", "sniff lens", "bigger / smaller lens"]:
        assert s in txt
    ctx.close()
    ctx, page, _ = open_page(browser, 390, mobile=True)
    assert not page.get_by_test_id("hero-kbd-hints").is_visible()
    assert page.get_by_test_id("hero-tap-hint").is_visible()
    ctx.close()


def test_music_and_tilt(browser):
    ctx, page, errs = open_page(browser, 1440)
    t = page.get_by_test_id("hero-music-toggle")
    assert t.get_attribute("aria-pressed") == "false"
    t.click(force=True); page.wait_for_timeout(400)
    assert t.get_attribute("aria-pressed") == "true"
    assert page.evaluate("getComputedStyle(document.querySelector('.hero-eq.on i')).animationName") == "eq"
    t.click(force=True); page.wait_for_timeout(200)
    assert t.get_attribute("aria-pressed") == "false"
    b = rect(page, "hero-section")
    page.mouse.move(b["x"] + 50, b["y"] + 50); page.wait_for_timeout(100)
    t1 = style(page, "hero-obj-ball", "transform")
    page.mouse.move(b["x"] + b["width"] - 50, b["y"] + b["height"] - 200); page.wait_for_timeout(100)
    t2 = style(page, "hero-obj-ball", "transform")
    assert t1 != t2
    assert not errs, errs
    ctx.close()


def tr(page, tid):
    return page.evaluate(f"document.querySelector('[data-testid={tid}]').style.transform")


def canvas_pixels(page):
    return page.evaluate("""(()=>{const c=document.querySelector('[data-testid=hero-yarn-canvas]');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return n})()""")


def test_physics(browser):
    ctx, page, errs = open_page(browser, 1440)
    b = rect(page, "hero-section")
    x0, y0 = b["x"] + 700, b["y"] + 350
    page.mouse.move(x0, y0); page.wait_for_timeout(1500)
    h0 = tr(page, "hero-hanger")
    page.mouse.move(x0 + 300, y0, steps=5); page.wait_for_timeout(40)
    c_mid = tr(page, "hero-cursor-pet")
    m = re.search(r"translate\(([-\d.]+)px", c_mid)
    assert m and float(m.group(1)) < 300 + 700 - 30, f"no lag: {c_mid}"
    assert "scaleX(1)" in c_mid
    page.wait_for_timeout(1200)
    page.mouse.move(x0 - 300, y0, steps=5); page.wait_for_timeout(80)
    assert "scaleX(-1)" in tr(page, "hero-cursor-pet")
    page.wait_for_timeout(1500)
    assert tr(page, "hero-hanger") != h0
    assert canvas_pixels(page) > 50
    assert style(page, "hero-section", "cursor") == "none"
    # pounce / boop: click at the cat's position-ish (near rope end)
    booped = False
    for _ in range(6):
        hb = rect(page, "hero-cat")
        page.mouse.move(hb["x"] + 28, hb["y"] + 120, steps=3); page.wait_for_timeout(150)
        page.mouse.down(); page.mouse.up()
        for _ in range(12):
            page.wait_for_timeout(50)
            if "boop-pop" in (page.get_by_test_id("hero-boop").get_attribute("class") or ""):
                booped = True; break
        if booped: break
        page.wait_for_timeout(500)
    assert booped, "no boop-pop after pounce"
    # trails clear on Delete
    page.mouse.move(x0 + 200, y0 + 50, steps=10); page.wait_for_timeout(800)
    page.mouse.move(x0 - 200, y0 - 50, steps=10); page.wait_for_timeout(800)
    before = canvas_pixels(page)
    page.keyboard.press("Delete"); page.wait_for_timeout(600)
    after = canvas_pixels(page)
    print("pixels before/after delete", before, after)
    assert after < before
    assert not errs, errs
    ctx.close()


def test_cursor_over_buttons(browser):
    ctx, page, _ = open_page(browser, 1440)
    for tid in ["landing-cta-create-profile", "hero-mode-dog", "hero-obj-ball", "landing-how-link"]:
        r = rect(page, tid)
        page.mouse.move(r["x"] + r["width"] / 2, r["y"] + r["height"] / 2); page.wait_for_timeout(250)
        assert style(page, tid, "cursor") == "pointer", tid
        if tid != "landing-how-link":  # header is outside hero; move handler is on hero only
            assert page.evaluate("document.querySelector('[data-testid=hero-cursor-pet]').style.opacity") == "0", tid
    ctx.close()


def test_idle(browser):
    ctx, page, _ = open_page(browser, 1440)
    b = rect(page, "hero-section")
    page.mouse.move(b["x"] + 600, b["y"] + 300)
    page.wait_for_timeout(10000)
    assert page.get_by_test_id("hero-section").get_attribute("data-idle") == "true"
    assert page.evaluate("getComputedStyle(document.querySelector('[data-testid=hero-yawn]')).opacity") == "1"
    page.mouse.move(b["x"] + 700, b["y"] + 320); page.wait_for_timeout(300)
    assert page.get_by_test_id("hero-section").get_attribute("data-idle") == "false"
    ctx.close()


def test_modes(browser):
    ctx, page, errs = open_page(browser, 1440)
    b = rect(page, "hero-section")
    page.get_by_test_id("hero-mode-dog").click()
    page.mouse.move(b["x"] + 500, b["y"] + 300); page.wait_for_timeout(2000)
    dog_box = page.get_by_test_id("hero-dog").bounding_box()
    dog_ok = bool(dog_box and dog_box["width"] > 20)
    assert "kitten.webp" in page.get_by_test_id("hero-cursor-pet").get_attribute("src")
    for i in range(6):
        page.mouse.move(b["x"] + 300 + i * 150, b["y"] + 300 + (i % 2) * 120, steps=8); page.wait_for_timeout(600)
    assert canvas_pixels(page) > 200
    page.get_by_test_id("hero-mode-sniff").click()
    page.mouse.move(b["x"] + 800, b["y"] + 300, steps=5); page.wait_for_timeout(1500)
    assert page.evaluate("document.querySelector('[data-testid=hero-lens]').style.opacity") == "1"
    assert page.evaluate("document.querySelector('[data-testid=hero-cursor-pet]').style.opacity") == "0"
    w0 = page.evaluate("document.querySelector('[data-testid=hero-lens]').style.width")
    page.keyboard.press("+"); page.wait_for_timeout(100)
    w1 = page.evaluate("document.querySelector('[data-testid=hero-lens]').style.width")
    page.keyboard.press("-"); page.keyboard.press("-"); page.wait_for_timeout(100)
    w2 = page.evaluate("document.querySelector('[data-testid=hero-lens]').style.width")
    print("lens", w0, w1, w2)
    assert float(w1[:-2]) > float(w0[:-2]) > float(w2[:-2])
    page.screenshot(path=f"{SHOTS}/sniff.jpg", quality=40, type="jpeg")
    page.keyboard.press("s"); page.wait_for_timeout(200)
    assert page.get_by_test_id("hero-section").get_attribute("data-mode") == "cat"
    page.keyboard.press("S"); page.wait_for_timeout(200)
    assert page.get_by_test_id("hero-section").get_attribute("data-mode") == "sniff"
    assert not errs, errs
    assert dog_ok, f"hero-dog renders at {dog_box} (img max-width:100% inside 0-width hanger)"
    ctx.close()


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_mobile_touch(browser, theme):
    ctx, page, errs = open_page(browser, 390, theme, mobile=True)
    b = rect(page, "hero-section")
    page.touchscreen.tap(b["x"] + 80, b["y"] + 420); page.wait_for_timeout(3500)
    m = re.search(r"translate\(([-\d.]+)px, ([-\d.]+)px", tr(page, "hero-cursor-pet"))
    assert abs(float(m.group(1)) + 22 - 80) < 30, tr(page, "hero-cursor-pet")
    # drag via CDP touch events
    cdp = ctx.new_cdp_session(page)
    pts = [(300, 300), (280, 330), (260, 360), (240, 390)]
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": b["x"] + pts[0][0], "y": b["y"] + pts[0][1]}]})
    for x, y in pts[1:]:
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": b["x"] + x, "y": b["y"] + y}]}); page.wait_for_timeout(60)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_timeout(3500)
    m = re.search(r"translate\(([-\d.]+)px, ([-\d.]+)px", tr(page, "hero-cursor-pet"))
    print("after drag", m.groups())
    assert abs(float(m.group(1)) + 22 - 240) < 40, f"drag did not move puppy: {m.groups()}"
    # pounce near cat
    booped = False
    for _ in range(5):
        hb = rect(page, "hero-cat")
        page.touchscreen.tap(hb["x"] + 28, hb["y"] + 130)
        for _ in range(14):
            page.wait_for_timeout(50)
            if "boop-pop" in (page.get_by_test_id("hero-boop").get_attribute("class") or ""):
                booped = True; break
        if booped: break
        page.wait_for_timeout(600)
    print("mobile booped", booped)
    dpr = page.evaluate("document.querySelector('[data-testid=hero-yarn-canvas]').width / document.querySelector('[data-testid=hero-yarn-canvas]').clientWidth")
    assert dpr <= 1.5, dpr
    # CTAs above bottom nav
    for c in ["landing-cta-create-profile", "landing-cta-quick-swipe"]:
        hit = page.evaluate(f"(()=>{{const r=document.querySelector('[data-testid={c}]').getBoundingClientRect();if(r.bottom>innerHeight)return 'below fold '+r.bottom;const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e&&e.closest('[data-testid={c}]')?'ok':(e?e.outerHTML.slice(0,120):'none')}})()")
        print(c, hit)
    page.screenshot(path=f"{SHOTS}/mobile_{theme}.jpg", quality=40, type="jpeg")
    assert booped
    assert not errs, errs
    ctx.close()


@pytest.mark.parametrize("width,mobile", [(1440, False), (390, True)])
def test_reduced_motion(browser, width, mobile):
    ctx, page, errs = open_page(browser, width, mobile=mobile, reduced=True)
    for t in ["hero-hanger", "hero-cursor-pet", "hero-lens"]:
        assert page.get_by_test_id(t).count() == 0, t
    assert page.get_by_test_id("hero-static-cat").is_visible()
    assert page.get_by_test_id("hero-static-puppy").is_visible()
    assert style(page, "hero-section", "cursor") != "none"
    page.screenshot(path=f"{SHOTS}/reduced_{width}.jpg", quality=40, type="jpeg")
    assert not errs, errs
    ctx.close()


def test_perf_raf_stops(browser):
    ctx, page, _ = open_page(browser, 1440)
    # count writes to hanger transform as rAF proxy
    probe = """(ms)=>new Promise(res=>{const h=document.querySelector('[data-testid=hero-yarn-canvas]');const g=h.getContext('2d');let n=0;const o=g.clearRect.bind(g);g.clearRect=(...a)=>{n++;return o(...a)};setTimeout(()=>{g.clearRect=o;res(n)},ms)})"""
    on = page.evaluate(probe, 1000)
    # how-it-works is too short to scroll the hero fully away, so add a spacer to exercise the IntersectionObserver
    page.evaluate("(()=>{const s=document.getElementById('frame-scroll');const d=document.createElement('div');d.style.height='2500px';s.firstElementChild.appendChild(d);s.scrollTop=s.scrollHeight})()")
    page.wait_for_timeout(800)
    off = page.evaluate(probe, 1000)
    print("frames on/off-screen", on, off)
    assert on > 8 and off == 0
    page.evaluate("document.getElementById('frame-scroll').scrollTop=0"); page.wait_for_timeout(800)
    assert page.evaluate(probe, 500) > 5
    # hidden tab
    page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_timeout(200)
    hid = page.evaluate(probe, 800)
    print("frames hidden", hid)
    assert hid == 0
    ctx.close()
