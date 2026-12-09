"""Iteration 23 meadow checks: hills/meadow seam, dark glow flowers, white 'find pets near me' CTA, painterly bunny,
layered dog rig (body/head+ears/tail, head tilt toward cursor, ear flutter), moon hidden on all pages in dark,
cat bubble inside viewport on mobile, scroll cue bottom-right not on the dog.
Run: cd /app/frontend && /root/pwenv/bin/pytest tests/meadow/test_meadow_iter23.py -q -p no:cacheprovider -n 3"""
import pytest
from test_meadow import browser, open_page, hit_ok, SHOTS, WIDTHS  # noqa: F401


def lum(rgb):
    def ch(c):
        c = c / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def parse(s):
    import re
    return [int(float(x)) for x in re.findall(r"[\d.]+", s)[:3]]


# --- seam: meadow top edge sits above hills bottom edge
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width", WIDTHS)
def test_seam(browser, width, theme):
    ctx, page, _ = open_page(browser, width, theme)
    try:
        r = page.evaluate("""(()=>{const h=document.querySelector('.m-hills img').getBoundingClientRect(),m=document.querySelector('.m-meadow-img').getBoundingClientRect();
          return {hb:h.bottom,ht:h.top,mt:m.top,mb:m.bottom}})()""")
        assert r["mt"] < r["hb"] - 10, r
        page.screenshot(path=f"{SHOTS}/i23_seam_{theme}_{width}.jpg", type="jpeg", quality=40)
    finally:
        ctx.close()


# --- glowing flowers in dark only
@pytest.mark.parametrize("theme", ["light", "dark"])
def test_glow(browser, theme):
    ctx, page, _ = open_page(browser, 1440, theme)
    try:
        g = page.evaluate("""(()=>{const g=document.querySelector('.m-glow');const is=[...g.querySelectorAll('i')];
          return {disp:getComputedStyle(g).display,n:is.length,anim:is.map(i=>getComputedStyle(i).animationName+'/'+getComputedStyle(i).animationPlayState),bg:getComputedStyle(is[0]).backgroundImage,
          vis:is.filter(i=>{const r=i.getBoundingClientRect();return r.width>0&&r.bottom<=innerHeight+5&&r.top>=0}).length}})()""")
        if theme == "dark":
            assert g["disp"] == "block" and g["n"] >= 10, g
            assert all(a == "mGlow/running" for a in g["anim"]), g
            assert "255, 150, 210" in g["bg"], g
            assert g["vis"] >= 8, g
        else:
            assert g["disp"] == "none", g
    finally:
        ctx.close()


# --- 'find pets near me' white with dark text in both themes
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width", [390, 1440])
def test_cta_near_white(browser, width, theme):
    ctx, page, _ = open_page(browser, width, theme)
    try:
        s = page.evaluate("(()=>{const s=getComputedStyle(document.querySelector('[data-testid=meadow-cta-near]'));return {bg:s.backgroundColor,c:s.color}})()")
        bg, fg = parse(s["bg"]), parse(s["c"])
        L1, L2 = sorted([lum(bg), lum(fg)], reverse=True)
        ratio = (L1 + 0.05) / (L2 + 0.05)
        print(theme, width, s, round(ratio, 2))
        assert bg == [255, 255, 255], s
        assert ratio >= 4.5, ratio
    finally:
        ctx.close()


def test_bunny(browser):
    ctx, page, _ = open_page(browser, 1440)
    try:
        b = page.evaluate("(()=>{const i=document.querySelector('[data-testid=meadow-bunny]');const s=getComputedStyle(i);return {src:i.getAttribute('src'),ok:i.complete&&i.naturalWidth>0,a:s.animationName,p:s.animationPlayState}})()")
        assert b["src"] == "/meadow/m_bunny.webp" and b["ok"] and b["a"] == "mBunny" and b["p"] == "running", b
        page.wait_for_timeout(4000)
        x1 = page.evaluate("document.querySelector('[data-testid=meadow-bunny]').getBoundingClientRect().x")
        page.wait_for_timeout(1000)
        x2 = page.evaluate("document.querySelector('[data-testid=meadow-bunny]').getBoundingClientRect().x")
        assert x2 > x1, (x1, x2)
    finally:
        ctx.close()


# --- dog rig layers + head tilt toward cursor + ear flutter
@pytest.mark.parametrize("width", [390, 1440, 1920])
def test_dog_rig(browser, width):
    ctx, page, errs = open_page(browser, width)
    try:
        r = page.evaluate("""(()=>{const q=s=>document.querySelector(s);const head=q('[data-testid=meadow-dog-head]');
          const imgs=[q('[data-testid=meadow-dog-body]'),q('.m-tail'),...head.querySelectorAll('img')];
          return {srcs:imgs.map(i=>i.getAttribute('src')),ok:imgs.every(i=>i.complete&&i.naturalWidth>0),earL:!!head.querySelector('.m-ear.l'),earR:!!head.querySelector('.m-ear.r'),
            face:head.contains(q('[data-testid=meadow-dog-img]')),faceSrc:q('[data-testid=meadow-dog-img]').getAttribute('src'),
            ears:[...head.querySelectorAll('.m-ear')].map(e=>getComputedStyle(e).animationName+'/'+getComputedStyle(e).animationPlayState)}})()""")
        assert r["ok"] and r["earL"] and r["earR"] and r["face"], r
        assert "m_dog_head_" in r["faceSrc"], r
        assert all(e == "mEar/running" for e in r["ears"]), r
        if width >= 768:
            h = page.locator("[data-testid=meadow-hero]").bounding_box()
            page.mouse.move(h["x"] + 10, h["y"] + h["height"] / 2)
            page.wait_for_timeout(700)
            left = page.evaluate("getComputedStyle(document.querySelector('.m-dog-head')).rotate")
            page.mouse.move(h["x"] + h["width"] - 10, h["y"] + h["height"] / 2)
            page.wait_for_timeout(700)
            right = page.evaluate("getComputedStyle(document.querySelector('.m-dog-head')).rotate")
            print(width, "rotate", left, right)
            assert left != right, (left, right)
            d = page.locator("[data-testid=meadow-dog]").bounding_box()
            page.screenshot(path=f"{SHOTS}/i23_dog_{width}.jpg", type="jpeg", quality=60, clip={"x": d["x"] - 20, "y": d["y"] - 20, "width": d["width"] + 40, "height": d["height"] + 40})
        assert not errs, errs
    finally:
        ctx.close()


# --- moon hidden on every page in dark
@pytest.mark.parametrize("width", [390, 1440])
@pytest.mark.parametrize("path", ["/", "/world", "/swipe", "/top"])
def test_no_moon(browser, path, width):
    ctx, page, _ = open_page(browser, width, "dark", path=path, wait_hero=False)
    try:
        page.wait_for_selector("[data-testid=pet-scene]", state="attached", timeout=20000)
        page.wait_for_timeout(1500)
        v = page.evaluate("[...document.querySelectorAll('.scene-moon,.dream-moon')].filter(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&+s.opacity>0&&r.width>0&&!e.closest('[data-testid=meadow-hero]')}).length")
        assert v == 0, v
        if width == 390:
            page.screenshot(path=f"{SHOTS}/i23_moon{path.replace('/', '_')}_{width}.jpg", type="jpeg", quality=40)
    finally:
        ctx.close()


# --- cat bubble inside viewport at 390
def test_cat_bubble_390(browser):
    ctx, page, _ = open_page(browser, 390)
    try:
        page.tap("[data-testid=meadow-cat]")
        page.wait_for_selector("[data-testid=meadow-cat-say]", timeout=2000)
        page.wait_for_timeout(300)
        b = page.locator("[data-testid=meadow-cat-say]").bounding_box()
        assert b["x"] >= 0 and b["x"] + b["width"] <= 390, b
        page.screenshot(path=f"{SHOTS}/i23_catsay_390.jpg", type="jpeg", quality=40)
    finally:
        ctx.close()


# --- scroll cue bottom-right, not on the dog, still scrolls
@pytest.mark.parametrize("width", [390, 1440, 1920])
def test_scroll_cue_position(browser, width):
    ctx, page, _ = open_page(browser, width)
    try:
        c = page.locator("[data-testid=meadow-scroll-cue]").bounding_box()
        d = page.locator("[data-testid=meadow-dog]").bounding_box()
        h = page.locator("[data-testid=meadow-hero]").bounding_box()
        overlap = not (c["x"] > d["x"] + d["width"] or c["x"] + c["width"] < d["x"] or c["y"] > d["y"] + d["height"] or c["y"] + c["height"] < d["y"])
        assert not overlap, (c, d)
        assert c["x"] > h["x"] + h["width"] * 0.75 and c["y"] > h["y"] + h["height"] * 0.75, (c, h)
        assert hit_ok(page, "meadow-scroll-cue") == []
        page.click("[data-testid=meadow-scroll-cue]", force=True)
        page.wait_for_timeout(1500)
        top = page.evaluate("document.getElementById('landing-near-you-anchor').getBoundingClientRect().top")
        assert 0 <= top < 200, top
    finally:
        ctx.close()


# --- reduced motion: rig static, clicks still work
def test_reduced_rig(browser):
    ctx, page, _ = open_page(browser, 1440, reduced=True)
    try:
        a = page.evaluate("[...document.querySelectorAll('.m-ear,.m-dog-rig,.m-tail')].map(e=>getComputedStyle(e).animationName)")
        assert all(x == "none" for x in a), a
        page.click("[data-testid=meadow-dog]", force=True)
        page.wait_for_timeout(300)
        assert "m_dog_head_noflower" in page.get_attribute("[data-testid=meadow-dog-img]", "src")
        page.click("[data-testid=meadow-cat]", force=True)
        page.wait_for_selector("[data-testid=meadow-cat-say]", timeout=2000)
    finally:
        ctx.close()
