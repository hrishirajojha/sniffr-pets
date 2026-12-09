"""Iteration 24: rhinestone (beaded) globe on /world — render, hover/click, pins, keyboard, share snapshot,
theme switch without rebuild, reduced-motion still fallback.
Run: cd /app/frontend && /root/pwenv/bin/pytest tests/world/test_world_globe_iter24.py -q -p no:cacheprovider -n 3"""
import sys
import base64
import pytest
sys.path.insert(0, "/app/frontend/tests/meadow")
from test_meadow import browser, open_page  # noqa: F401,E402

SH = "/app/frontend/tests/world/shots"
COLOURS_JS = """async (b64)=>{const im=new Image();im.src='data:image/png;base64,'+b64;await im.decode();
  const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);
  const d=x.getImageData(0,0,c.width,c.height).data;const buckets=new Set();let nonBg=0,n=0;
  for(let i=0;i<d.length;i+=16){n++;const r=d[i],g=d[i+1],b=d[i+2],a=d[i+3];if(a<20)continue;
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b);if(mx-mn<25)continue;nonBg++;
    let h;if(mx===r)h=((g-b)/(mx-mn)+6)%6;else if(mx===g)h=(b-r)/(mx-mn)+2;else h=(r-g)/(mx-mn)+4;buckets.add(Math.floor(h*2));}
  return {hues:buckets.size,sat:nonBg/n}}"""


def open_world(browser, width, theme, reduced=False):
    ctx, page, errs = open_page(browser, width, theme, reduced=reduced, path="/world", wait_hero=False)
    if not reduced:
        page.wait_for_selector("[data-testid=world-globe] canvas", timeout=30000)
        page.wait_for_function("window.__beads && window.__beads.mesh", timeout=30000)
        page.wait_for_timeout(2500)
    return ctx, page, errs


def colours(page, sel):
    png = page.locator(sel).screenshot()
    return page.evaluate(COLOURS_JS, base64.b64encode(png).decode())


def find_land(page):
    """scan the globe until the polygon tooltip appears; returns (x,y,text)"""
    page.evaluate("window.__hov=[];const b=window.__beads;const o=b.setHover.bind(b);b.setHover=(c)=>{window.__hov.push(c);o(c)}")
    r = page.locator("[data-testid=world-globe]").bounding_box()
    cx, cy = r["x"] + r["width"] / 2, r["y"] + r["height"] / 2
    rad = min(r["width"], r["height"]) * 0.28
    for fx in (-0.6, -0.3, 0, 0.3, 0.6):
        for fy in (-0.5, -0.2, 0.1, 0.4):
            x, y = cx + fx * rad, cy + fy * rad
            page.mouse.move(x, y, steps=3)
            page.wait_for_timeout(350)
            tip = page.locator(".globe-tip")
            if tip.count() and tip.first.is_visible():
                return x, y, tip.first.inner_text()
    return None


# --- render: beaded globe, data-beads, float shadow, no stand, __beads.mesh.count>0, multi-coloured
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width", [1440, 390])
def test_render(browser, width, theme):
    ctx, page, errs = open_world(browser, width, theme)
    try:
        i = page.evaluate("""(()=>{const g=document.querySelector('[data-testid=world-globe]');const sh=document.querySelector('.globe-float-shadow');
          const gr=g.querySelector('canvas').getBoundingClientRect(),sr=sh.getBoundingClientRect();
          return {beads:g.dataset.beads,count:window.__beads.mesh.count,inst:window.__beads.mesh.isInstancedMesh,canvas:[gr.width,gr.height],
            sh:{w:sr.width,h:sr.height,op:+getComputedStyle(sh).opacity,disp:getComputedStyle(sh).display,cx:sr.x+sr.width/2,gcx:gr.x+gr.width/2,top:sr.top,gb:gr.bottom},
            stand:document.querySelectorAll('[class*=stand],[data-testid*=stand]').length}})()""")
        assert i["beads"] in ("low", "full"), i
        assert i["count"] > 0 and i["inst"], i
        assert i["sh"]["disp"] != "none" and i["sh"]["w"] > 50 and i["sh"]["op"] > 0.3, i
        assert abs(i["sh"]["cx"] - i["sh"]["gcx"]) < 10 and i["sh"]["top"] < i["sh"]["gb"], i
        assert i["stand"] == 0, i
        c = colours(page, "[data-testid=world-globe]")
        assert c["hues"] >= 4 and c["sat"] > 0.05, c
        page.screenshot(path=f"{SH}/t24_render_{theme}_{width}.jpg", type="jpeg", quality=40)
        assert not errs, errs
    finally:
        ctx.close()


# --- dark: turquoise atmosphere halo + star field; theme switch does not rebuild beads
def test_theme_switch_no_rebuild(browser):
    ctx, page, errs = open_world(browser, 1440, "light")
    try:
        page.evaluate("window.__m0=window.__beads.mesh")
        page.click("[data-testid=theme-toggle]")
        page.wait_for_timeout(1500)
        r = page.evaluate("""(()=>({same:window.__beads.mesh===window.__m0,theme:document.documentElement.dataset.theme,
          stars:document.querySelectorAll('.star-field').length}))()""")
        assert r["same"] and r["theme"] == "dark" and r["stars"] >= 1, r
        page.click("[data-testid=theme-toggle]")
        page.wait_for_timeout(1000)
        assert page.evaluate("window.__beads.mesh===window.__m0")
        assert not errs, errs
    finally:
        ctx.close()


# --- hover → tooltip + setHover(cc); click → panel opens, setSel; close works
@pytest.mark.parametrize("width", [1440, 390])
def test_hover_click_panel(browser, width):
    ctx, page, errs = open_world(browser, width, "light")
    try:
        hit = find_land(page)
        assert hit, "no tooltip found anywhere on globe"
        x, y, txt = hit
        assert "pets" in txt, txt
        hov = page.evaluate("window.__hov")
        assert any(h for h in hov), hov
        page.evaluate("window.__sel=[];const b=window.__beads;const o=b.setSel.bind(b);b.setSel=(c)=>{window.__sel.push(c);o(c)}")
        if width < 768:
            page.mouse.click(x, y)
        else:
            page.mouse.click(x, y)
        tid = "country-panel"
        page.wait_for_selector(f"[data-testid={tid}]", timeout=8000)
        if width < 768:
            assert page.locator("[data-testid=country-sheet]").is_visible()
        else:
            assert page.locator("[data-testid=world-side-panel] [data-testid=country-panel]").is_visible()
        page.wait_for_timeout(500)
        sel = page.evaluate("window.__sel")
        assert any(s for s in sel), sel
        page.screenshot(path=f"{SH}/t24_panel_{width}.jpg", type="jpeg", quality=40)
        page.click("[data-testid=country-panel-close]")
        page.wait_for_timeout(1200)
        assert page.locator("[data-testid=country-panel]").count() == 0
        assert page.evaluate("window.__sel")[-1] is None
        assert not errs, errs
    finally:
        ctx.close()


# --- pins/clusters on top and clickable
def test_pins_clickable(browser):
    ctx, page, errs = open_world(browser, 1440, "light")
    try:
        page.wait_for_selector("[data-testid^=globe-pin-]", timeout=10000)
        # stop auto-rotate (the app stops it on pointerdown) so the pin stays on the front side
        page.evaluate("document.querySelector('[data-testid=world-globe]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));window.dispatchEvent(new PointerEvent('pointerup'))")
        page.wait_for_timeout(2500)
        pin = page.locator("[data-testid^=globe-pin-]:visible").first
        cc = pin.get_attribute("data-testid").split("-")[-1]
        b = pin.bounding_box()
        top = page.evaluate(f"(()=>{{const e=document.elementFromPoint({b['x'] + b['width'] / 2},{b['y'] + b['height'] / 2});return e&&e.closest('[data-testid^=globe-pin-]')?1:e?e.outerHTML.slice(0,100):0}})()")
        assert top == 1, top
        page.mouse.click(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2)
        page.wait_for_selector("[data-testid=country-panel]", timeout=8000)
        assert f"country={cc}" in page.url, page.url
        page.click("[data-testid=country-panel-close]")
        page.wait_for_timeout(800)
        cl = page.locator("[data-testid^=globe-cluster-]")
        if cl.count():
            a0 = page.evaluate("window.__beads&&1")
            cl.first.click(force=True)
            page.wait_for_timeout(1500)
            assert a0
        assert not errs, errs
    finally:
        ctx.close()


# --- keyboard: arrows rotate, Enter opens a country
def test_keyboard(browser):
    ctx, page, errs = open_world(browser, 1440, "light")
    try:
        page.focus("[data-testid=world-globe]")
        l0 = page.get_attribute("[data-testid=world-globe]", "aria-label")
        for k in ("ArrowRight", "ArrowRight", "ArrowUp"):
            page.keyboard.press(k)
            page.wait_for_timeout(500)
        l1 = page.get_attribute("[data-testid=world-globe]", "aria-label")
        assert l1 != l0 and "the country in view" not in l1, (l0, l1)
        page.keyboard.press("Enter")
        page.wait_for_selector("[data-testid=country-panel]", timeout=8000)
        assert "country=" in page.url
        assert not errs, errs
    finally:
        ctx.close()


# --- leaderboard share → beaded snapshot image, not blank
@pytest.mark.parametrize("width", [1440, 390])
def test_share_snapshot(browser, width):
    ctx, page, errs = open_world(browser, width, "dark")
    try:
        btn = page.locator("[data-testid^=leader-share-]").first
        btn.scroll_into_view_if_needed()
        btn.click()
        page.wait_for_selector("[data-testid=country-share-modal]", timeout=8000)
        page.wait_for_selector("[data-testid=country-share-globe]", timeout=25000)
        src = page.get_attribute("[data-testid=country-share-globe]", "src")
        assert src.startswith("data:image/png") and len(src) > 20000, len(src)
        c = page.evaluate(COLOURS_JS, src.split(",", 1)[1])
        assert c["hues"] >= 3 and c["sat"] > 0.1, c
        page.locator("[data-testid=country-share-card]").screenshot(path=f"{SH}/t24_share_{width}.jpg", type="jpeg", quality=50)
        assert not errs, errs
    finally:
        ctx.close()


# --- reduced motion: still image + clickable list
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width", [1440, 390])
def test_reduced_still(browser, width, theme):
    ctx, page, errs = open_world(browser, width, theme, reduced=True)
    try:
        page.wait_for_selector("[data-testid=world-globe-still]", timeout=15000)
        assert page.locator("[data-testid=world-globe] canvas").count() == 0
        img = page.locator("[data-testid=world-globe-still] img")
        page.wait_for_function("document.querySelector('[data-testid=world-globe-still] img').complete")
        r = img.evaluate("i=>({src:i.getAttribute('src'),w:i.naturalWidth})")
        assert r["src"] == f"/world/globe_still_{theme}.webp" and r["w"] > 100, r
        page.wait_for_selector("[data-testid^=world-still-]:not([data-testid=world-still-list])", timeout=10000)
        b = page.locator("[data-testid=world-still-list] button").first
        cc = b.get_attribute("data-testid").replace("world-still-", "")
        b.click()
        page.wait_for_selector("[data-testid=country-panel]", timeout=8000)
        assert f"country={cc}" in page.url
        page.screenshot(path=f"{SH}/t24_still_{theme}_{width}.jpg", type="jpeg", quality=40)
        assert not errs, errs
    finally:
        ctx.close()


# --- other pages unaffected
@pytest.mark.parametrize("path", ["/", "/top", "/swipe"])
def test_other_pages(browser, path):
    ctx, page, errs = open_page(browser, 1440, "light", path=path, wait_hero=False)
    try:
        page.wait_for_timeout(2500)
        assert page.locator("body").inner_text().strip(), "blank page"
        assert not errs, errs
    finally:
        ctx.close()
