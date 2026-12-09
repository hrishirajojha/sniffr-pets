"""Iteration 25: full-screen meadow hero (edge-to-edge 100svh), transparent overlay nav on '/', nav goes solid after hero,
'how it works' in nav, old landing header row gone, emergent link on the scene, mobile bottom nav floating, axe contrast of
nav over sky, plus globe fixes (reduced-motion still list at 390; pin click opens the pin's country).
Run: cd /app/frontend && /root/pwenv/bin/pytest tests/meadow/test_meadow_iter25.py -q -p no:cacheprovider -n 3"""
import json
import pytest
from test_meadow import browser, INIT, BASE, IGN, SHOTS, axe, hit_ok  # noqa: F401

VPS = [(390, 844), (820, 1180), (1440, 800), (1920, 1080), (2560, 1080)]


def open_vp(browser, w, h, theme="light", path="/", reduced=False):
    mobile = w < 768
    kw = dict(viewport={"width": w, "height": h})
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
    if path == "/":
        page.wait_for_selector("[data-testid=meadow-hero]", timeout=25000)
        page.evaluate("Promise.all([document.fonts.ready,...[...document.querySelectorAll('[data-testid=meadow-hero] img')].map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r}))]).then(()=>1)")
    page.wait_for_timeout(1500)
    return ctx, page, errs


GEOM = """(()=>{const vw=innerWidth,vh=innerHeight;const R=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {t:r.top,l:r.left,r:r.right,b:r.bottom,w:r.width,h:r.height}};
  const hero=R('[data-testid=meadow-hero]'),sky=R('.m-sky img.m-day'),skyN=R('.m-sky img.m-night'),fore=R('.m-fore img');
  const pts=[[1,1],[vw/2,1],[vw-2,1],[1,vh/2],[vw-2,vh/2],[1,vh-2],[vw/2,vh-2],[vw-2,vh-2]];
  const at=pts.map(([x,y])=>{const e=document.elementFromPoint(x,y);return e?(e.closest('[data-testid=meadow-hero]')||e.closest('[data-testid=desktop-top-nav]')||e.closest('[data-testid=sniffr-header-nav]')||(e.querySelector('[data-testid=sniffr-header-nav]')&&getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)')||e.closest('[data-testid=mobile-theme-toggle]')?'ok':e.outerHTML.slice(0,80)):'none'});
  return {vw,vh,hero,sky,skyN,fore,at,docW:document.documentElement.scrollWidth}})()"""


# --- hero fills the viewport edge-to-edge at all sizes, both themes
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("vp", VPS, ids=[f"{w}x{h}" for w, h in VPS])
def test_fullscreen(browser, vp, theme):
    w, h = vp
    ctx, page, errs = open_vp(browser, w, h, theme)
    try:
        g = page.evaluate(GEOM)
        hr = g["hero"]
        assert abs(hr["t"]) < 1 and abs(hr["l"]) < 1, g
        assert abs(hr["w"] - g["vw"]) < 1.5 and abs(hr["h"] - g["vh"]) < 1.5, g
        sky = g["sky"] if theme == "light" else g["skyN"]
        assert sky["t"] <= 0 and sky["l"] <= 0 and sky["r"] >= g["vw"], g
        assert g["fore"]["b"] >= g["vh"] - 1 and g["fore"]["l"] <= 0 and g["fore"]["r"] >= g["vw"], g
        assert all(a == "ok" for a in g["at"]), g["at"]
        assert g["docW"] <= g["vw"] + 1, g
        page.screenshot(path=f"{SHOTS}/i25_full_{theme}_{w}.jpg", type="jpeg", quality=40)
        assert not errs, errs
    finally:
        ctx.close()


# --- emergent link on the scene bottom-centre, white, uncovered; Frame footer absent on '/'
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("vp", VPS, ids=[f"{w}x{h}" for w, h in VPS])
def test_emergent_link(browser, vp, theme):
    w, h = vp
    ctx, page, _ = open_vp(browser, w, h, theme)
    try:
        r = page.evaluate("""(()=>{const a=document.querySelector('[data-testid=meadow-emergent-link]');const b=a.getBoundingClientRect();const cs=getComputedStyle(a);
          return {cx:b.x+b.width/2,b:b.bottom,t:b.top,h:b.height,color:cs.color,shadow:cs.textShadow,vw:innerWidth,vh:innerHeight,
          foot:!!document.querySelector('[data-testid=footer-made-with-emergent]')}})()""")
        assert abs(r["cx"] - r["vw"] / 2) < 3, r
        assert r["b"] <= r["vh"] and r["t"] > r["vh"] * 0.75, r
        assert r["color"] == "rgb(255, 255, 255)" and r["shadow"] != "none", r
        assert not r["foot"], r
        bad = hit_ok(page, "meadow-emergent-link")
        assert not bad, bad
        if w < 1024:
            n = page.locator("[data-testid=sniffr-header-nav]").bounding_box()
            assert r["b"] <= n["y"] + 1, (r, n)
    finally:
        ctx.close()


# --- footer still on other pages
@pytest.mark.parametrize("path", ["/swipe", "/world"])
def test_footer_other_pages(browser, path):
    ctx, page, _ = open_vp(browser, 1440, 800, "light", path=path)
    try:
        page.wait_for_selector("[data-testid=footer-made-with-emergent]", timeout=10000)
        nav = page.locator("[data-testid=desktop-top-nav]")
        assert nav.get_attribute("data-overlay") == "false"
        assert nav.evaluate("e=>getComputedStyle(e).position") == "relative"
        assert page.locator("[data-testid=topnav-how]").count() == 0
    finally:
        ctx.close()


# --- desktop overlay nav: transparent over sky, how-it-works, solid after hero
@pytest.mark.parametrize("theme", ["light", "dark"])
def test_overlay_nav(browser, theme):
    ctx, page, errs = open_vp(browser, 1440, 800, theme)
    try:
        nav = page.locator("[data-testid=desktop-top-nav]")
        s = nav.evaluate("e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return {pos:c.position,top:r.top,bg:c.backgroundColor,bf:c.backdropFilter,ov:e.dataset.overlay,solid:e.dataset.solid}}")
        assert s["ov"] == "true" and s["solid"] == "false" and s["pos"] == "absolute" and s["top"] == 0, s
        assert s["bg"] in ("rgba(0, 0, 0, 0)", "transparent") and s["bf"] in ("none", ""), s
        assert page.locator("[data-testid=landing-how-link]").count() == 0
        assert page.locator("[data-testid=landing-start-swiping]").count() == 0
        sc = page.evaluate("(()=>{const s=document.querySelector('.m-topscrim');const c=getComputedStyle(s);return {h:s.getBoundingClientRect().height,bg:c.backgroundImage}})()")
        exp = "rgba(20, 16, 40, 0.35)" if theme == "dark" else "rgba(255, 240, 230, 0.3)"
        assert sc["h"] == 120 and exp in sc["bg"], sc
        page.click("[data-testid=topnav-how]")
        page.wait_for_timeout(1800)
        t, at_max = page.evaluate("(()=>{const s=document.getElementById('frame-scroll');return [document.getElementById('how-it-works').getBoundingClientRect().top, s.scrollTop >= s.scrollHeight - s.clientHeight - 2]})()")
        assert -5 < t < 200 or at_max, t  # iter26: how strip sits near page end, scroll may stop at max
        page.wait_for_function("document.querySelector('[data-testid=desktop-top-nav]').dataset.solid==='true'", timeout=3000)
        page.wait_for_timeout(500)
        s2 = nav.evaluate("e=>{const c=getComputedStyle(e);return {bg:c.backgroundColor,bf:c.backdropFilter}}")
        assert s2["bg"] not in ("rgba(0, 0, 0, 0)", "transparent") and "blur" in s2["bf"], s2
        page.screenshot(path=f"{SHOTS}/i25_nav_solid_{theme}.jpg", type="jpeg", quality=40)
        page.evaluate("document.getElementById('frame-scroll').scrollTo(0,0)")
        page.wait_for_timeout(500)
        assert nav.get_attribute("data-solid") == "false"
        assert not errs, errs
    finally:
        ctx.close()


# --- axe contrast of nav over sky
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("w", [1440, 1920])
def test_nav_contrast(browser, w, theme):
    ctx, page, _ = open_vp(browser, w, 800 if w == 1440 else 1080, theme)
    try:
        r = axe(page, "[data-testid=desktop-top-nav]")
        page.locator("[data-testid=desktop-top-nav]").screenshot(path=f"{SHOTS}/i25_navstrip_{theme}_{w}.jpg", type="jpeg", quality=50)
        assert not r["v"], r
        print("incomplete:", r["inc"])
    finally:
        ctx.close()


# --- copy upper-middle, dog bottom-centre, cue bottom-right & works
@pytest.mark.parametrize("vp", VPS, ids=[f"{w}x{h}" for w, h in VPS])
def test_layout(browser, vp):
    w, h = vp
    ctx, page, _ = open_vp(browser, w, h, "light")
    try:
        g = page.evaluate("""(()=>{const R=s=>{const r=document.querySelector(s).getBoundingClientRect();return {t:r.top,b:r.bottom,l:r.left,r:r.right,cx:r.x+r.width/2,cy:r.y+r.height/2}};
          return {vw:innerWidth,vh:innerHeight,wm:R('[data-testid=meadow-wordmark]'),cta:R('[data-testid=meadow-cta-bar]'),dog:R('[data-testid=meadow-dog]'),cue:R('[data-testid=meadow-scroll-cue]'),nav:R('[data-testid=desktop-top-nav]')}})()""")
        vw, vh = g["vw"], g["vh"]
        assert g["wm"]["t"] > 40 and g["cta"]["b"] < vh * 0.62, g
        # iter26 modern pass: hero copy is left-aligned on desktop (>=1024), centred below
        assert (g["wm"]["cx"] < vw * 0.4) if vw >= 1024 else abs(g["wm"]["cx"] - vw / 2) < 20, g
        assert abs(g["dog"]["cx"] - vw / 2) < vw * 0.06 and g["dog"]["cy"] > vh * 0.6, g
        assert g["cta"]["b"] < g["dog"]["t"] + 20, ("cta overlaps dog", g)
        assert g["cue"]["cx"] > vw * 0.75 and g["cue"]["cy"] > vh * 0.75, g
        for tid in ("meadow-cta-create", "meadow-cta-near", "meadow-scroll-cue"):
            assert not hit_ok(page, tid), (tid, hit_ok(page, tid))
        page.click("[data-testid=meadow-scroll-cue]", force=True)
        page.wait_for_timeout(1800)
        t = page.evaluate("document.getElementById('landing-near-you-anchor').getBoundingClientRect().top")
        assert -5 < t < 150, t
    finally:
        ctx.close()


# --- mobile: bottom nav floats over scene, theme toggle top-right, dog not covered
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("vp", [(390, 844), (820, 1180)], ids=["390", "820"])
def test_mobile_overlay(browser, vp, theme):
    w, h = vp
    ctx, page, _ = open_vp(browser, w, h, theme)
    try:
        g = page.evaluate("""(()=>{const R=s=>{const e=document.querySelector(s);const r=e.getBoundingClientRect();return {t:r.top,b:r.bottom,l:r.left,r:r.right,w:r.width}};
          const hero=R('[data-testid=meadow-hero]'),nav=R('[data-testid=sniffr-header-nav]'),tog=R('[data-testid=mobile-theme-toggle]'),dog=R('[data-testid=meadow-dog]');
          const navBg=getComputedStyle(document.querySelector('[data-testid=sniffr-header-nav]')).backgroundColor;
          return {vw:innerWidth,vh:innerHeight,hero,nav,tog,dog,navBg,dn:getComputedStyle(document.querySelector('[data-testid=desktop-top-nav]')).display}})()""")
        assert g["dn"] == "none", g
        assert g["nav"]["b"] <= g["vh"] and g["nav"]["t"] > g["vh"] - 110 and g["hero"]["b"] >= g["vh"] - 1, g
        assert g["tog"]["r"] > g["vw"] - 70 and g["tog"]["t"] < 60, g
        assert g["dog"]["b"] <= g["nav"]["t"] + 2, ("dog under bottom nav", g)
        assert not hit_ok(page, "meadow-dog"), hit_ok(page, "meadow-dog")
        page.screenshot(path=f"{SHOTS}/i25_mobile_{theme}_{w}.jpg", type="jpeg", quality=40)
    finally:
        ctx.close()


# --- regression: dog → flower → CTA pop; cat pounce; below-hero sections
def test_interactions_regression(browser):
    ctx, page, errs = open_vp(browser, 1440, 800, "light")
    try:
        page.click("[data-testid=meadow-dog]")
        page.wait_for_function("document.querySelector('[data-testid=meadow-cta-create]').classList.contains('m-cta-pop')", timeout=4000)
        assert page.get_attribute("[data-testid=meadow-hero]", "data-dog") == "none"
        page.click("[data-testid=meadow-cat]")
        page.wait_for_selector("[data-testid=meadow-cat-say]", timeout=4000)
        for sel in ("#landing-near-you-anchor", "#how-it-works"):
            assert page.locator(sel).count() == 1, sel
        page.evaluate("document.getElementById('how-it-works').scrollIntoView()")
        page.wait_for_timeout(800)
        assert page.locator("#how-it-works").is_visible()
        assert not errs, errs
    finally:
        ctx.close()
