"""Iteration 25 globe fixes: (a) reduced-motion still list at 390 visible + tappable; (b) pin click/tap opens THAT pin's country.
Run (slow, SwiftShader): cd /app/frontend && /root/pwenv/bin/pytest tests/world/test_world_iter25.py -q -p no:cacheprovider -n 0"""
import sys
import pytest
sys.path.insert(0, "/app/frontend/tests/meadow")
sys.path.insert(0, "/app/frontend/tests/world")
from test_meadow import browser  # noqa: F401,E402
from test_world_globe_iter24 import open_world  # noqa: E402


# --- (a) reduced motion at 390: still image + list have height and a button opens the sheet
@pytest.mark.parametrize("theme", ["light", "dark"])
def test_still_390(browser, theme):
    ctx, page, errs = open_world(browser, 390, theme, reduced=True)
    try:
        page.wait_for_selector("[data-testid=world-globe-still]", timeout=15000)
        page.wait_for_selector("[data-testid=world-still-list] button", timeout=15000)
        g = page.evaluate("""(()=>{const R=s=>{const r=document.querySelector(s).getBoundingClientRect();return {t:r.top,h:r.height,w:r.width}};
          return {img:R('[data-testid=world-globe-still] img'),list:R('[data-testid=world-still-list]'),n:document.querySelectorAll('[data-testid=world-still-list] button').length}})()""")
        assert g["img"]["h"] > 50 and g["list"]["h"] > 40 and g["n"] > 0, g
        b = page.locator("[data-testid=world-still-list] button").first
        b.scroll_into_view_if_needed()
        cc = b.get_attribute("data-testid").replace("world-still-", "")
        bb = b.bounding_box()
        top = page.evaluate(f"(()=>{{const e=document.elementFromPoint({bb['x'] + bb['width'] / 2},{bb['y'] + bb['height'] / 2});return e&&e.closest('[data-testid=world-still-{cc}]')?1:e?e.outerHTML.slice(0,120):0}})()")
        assert top == 1, top
        page.tap(f"[data-testid=world-still-{cc}]")
        page.wait_for_selector("[data-testid=country-panel]", timeout=8000)
        assert f"country={cc}" in page.url, page.url
        page.screenshot(path=f"/app/frontend/tests/world/shots/t25_still_{theme}_390.jpg", type="jpeg", quality=40)
        assert not errs, errs
    finally:
        ctx.close()


# --- (b) pin click (desktop) / tap (mobile) opens that pin's country only
@pytest.mark.parametrize("width", [1440, 390])
def test_pin_opens_own_country(browser, width):
    ctx, page, errs = open_world(browser, width, "light")
    try:
        page.wait_for_selector("[data-testid^=globe-pin-]", timeout=15000, state="attached")
        page.evaluate("document.querySelector('[data-testid=world-globe]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));window.dispatchEvent(new PointerEvent('pointerup'))")
        page.wait_for_timeout(2500)
        page.evaluate("(()=>{window.__urls=[];const o=history.pushState.bind(history),r=history.replaceState.bind(history);history.pushState=(...a)=>{window.__urls.push(String(a[2]));return o(...a)};history.replaceState=(...a)=>{window.__urls.push(String(a[2]));return r(...a)}})()")
        page.wait_for_selector("[data-testid^=globe-pin-]:visible", timeout=15000)
        info = page.evaluate("""(()=>{const g=document.querySelector('[data-testid=world-globe]').getBoundingClientRect();
          const ps=[...document.querySelectorAll('[data-testid^=globe-pin-]')].map(e=>({e,r:e.getBoundingClientRect()})).filter(o=>o.r.width>0&&o.r.left>g.left&&o.r.right<g.right&&o.r.top>g.top&&o.r.bottom<g.bottom);
          const hit=ps.find(o=>{const t=document.elementFromPoint(o.r.x+o.r.width/2,o.r.y+o.r.height/2);return t&&t.closest('[data-testid^=globe-pin-]')===o.e});
          return hit?{cc:hit.e.dataset.testid.split('-').pop(),x:hit.r.x+hit.r.width/2,y:hit.r.y+hit.r.height/2,n:ps.length}:{n:ps.length}})()""")
        assert "cc" in info, info
        cc, x, y = info["cc"], info["x"], info["y"]
        if width < 768:
            page.touchscreen.tap(x, y)
        else:
            page.mouse.click(x, y)
        page.wait_for_selector("[data-testid=country-panel]", timeout=8000)
        page.wait_for_timeout(1200)
        urls = page.evaluate("window.__urls")
        others = [u for u in urls if "country=" in u and f"country={cc}" not in u]
        assert f"country={cc}" in page.url, (cc, page.url, urls)
        assert not others, (cc, urls)
        assert not errs, errs
    finally:
        ctx.close()
