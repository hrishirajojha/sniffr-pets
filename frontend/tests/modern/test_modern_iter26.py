"""Iteration 26 — modern UI pass: typography, buttons, cards, hero copy + phone mockup, bento, how strip, footer,
report score ring, app pages consistency, screenshots (both themes) into /app/test_reports/screens_iter26/.
Run: cd /app/frontend && /root/pwenv/bin/pytest tests/modern/test_modern_iter26.py -q -p no:cacheprovider -n 4"""
import json
import os
import re
import subprocess
import sys

import pytest
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "contrast"))
from test_contrast import AXE, BASE, INIT  # noqa: E402

MID = open("/app/backend/tests/.mid").read().strip()
ALICE = "alice+clerk_test@example.com"
SHOTS = "/app/test_reports/screens_iter26"
os.makedirs(SHOTS, exist_ok=True)
CARTOON = re.compile(r"gluten|gaegu|dancing script|nunito|fredoka", re.I)

FONT_AUDIT = """() => {
  const bad = [], seen = new Set();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    if (el.closest('.f-wm, script, style, noscript, [data-testid=font-test-page]')) continue;
    if (el.closest('svg')) continue; // decorative svg glyphs (theme-toggle / sleeping-pet 'z') reported separately
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const first = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    if (first.toLowerCase() !== 'geist') bad.push({ txt: n.textContent.trim().slice(0, 40), font: cs.fontFamily, cls: (el.className && el.className.baseVal === undefined ? el.className : '').slice(0, 80) });
  }
  return bad;
}"""


def ticket(email):
    return subprocess.check_output(["python3", "/app/backend/tests/clerk_token.py", email, "ticket"], text=True).strip().splitlines()[-1]


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=swiftshader"])
        yield b
        b.close()


def new_page(browser, theme="light", width=1440, height=None):
    ctx = browser.new_context(viewport={"width": width, "height": height or (900 if width > 400 else 844)},
                              geolocation={"latitude": 51.5072, "longitude": -0.1276}, permissions=["geolocation"])
    ctx.add_init_script(INIT % json.dumps(theme))
    page = ctx.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and page.errors.append(m.text))
    return ctx, page


def sign_in(page, email=ALICE):
    page.goto(BASE + "/sign-in?__clerk_ticket=" + ticket(email), wait_until="domcontentloaded")
    page.wait_for_function("() => !location.pathname.startsWith('/sign-in')", timeout=30000)
    page.wait_for_timeout(1500)


def reveal_all(page):
    page.evaluate("""async () => { const s = document.getElementById('frame-scroll');
      for (let y = 0; y <= s.scrollHeight; y += 400) { s.scrollTop = y; await new Promise(r => setTimeout(r, 120)); } }""")
    page.wait_for_timeout(900)


# ---- typography ----
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("path", ["/", "/swipe", "/world", "/inbox", "/pet/seed03"])
def test_fonts(browser, path, theme):
    ctx, page = new_page(browser, theme)
    page.goto(BASE + path, wait_until="domcontentloaded")
    page.wait_for_timeout(4000)
    if path == "/":
        reveal_all(page)
    info = page.evaluate("""() => ({ body: getComputedStyle(document.body).fontFamily, lh: getComputedStyle(document.body).lineHeight,
      fs: getComputedStyle(document.body).fontSize, geist: document.fonts.check('16px Geist'),
      btn: [...document.querySelectorAll('.btn')].map(b => getComputedStyle(b).fontFamily),
      cards: [...document.querySelectorAll('.card-paper')].map(b => getComputedStyle(b).fontFamily),
      nav: [...document.querySelectorAll('[data-testid^=topnav-]:not([data-testid=topnav-wordmark])')].map(b => getComputedStyle(b).fontFamily),
      wm: [...document.querySelectorAll('[class*=f-wm]')].map(b => getComputedStyle(b).fontFamily) })""")
    bad = page.evaluate(FONT_AUDIT)
    ctx.close()
    assert info["body"].startswith("Geist"), info["body"]
    assert info["geist"], "Geist webfont not loaded"
    assert all(f.startswith("Geist") for f in info["btn"] + info["cards"] + info["nav"]), info
    assert all("Sniffr Display" in f for f in info["wm"]), info["wm"]
    assert not bad, f"non-Geist visible text on {path}: {bad[:15]}"


# ---- buttons / cards ----
@pytest.mark.parametrize("theme", ["light", "dark"])
def test_buttons_cards(browser, theme):
    ctx, page = new_page(browser, theme)
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(3500)
    reveal_all(page)
    r = page.evaluate("""() => {
      const lum = (c) => { const m = c.match(/[\\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
        return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
      const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
      const btns = [...document.querySelectorAll('.btn')].map(b => { const s = getComputedStyle(b); return { cls: b.className, sh: s.boxShadow, rad: s.borderRadius, bf: s.backdropFilter, bg: s.backgroundColor, color: s.color }; });
      const red = document.querySelector('[data-testid=meadow-cta-create]'), rs = getComputedStyle(red);
      const cards = [...document.querySelectorAll('.card-paper')].map(c => { const s = getComputedStyle(c); return { rad: s.borderRadius, bw: s.borderTopWidth, bc: s.borderTopColor, bf: s.backdropFilter }; });
      const chips = [...document.querySelectorAll('[data-testid=bento-india] .chip')].map(c => getComputedStyle(c).fontSize);
      return { btns, cards, chips, redCR: cr(rs.color, rs.backgroundColor) };
    }""")
    # active state
    page.locator("[data-testid=meadow-cta-near]").scroll_into_view_if_needed()
    ctx.close()
    for b in r["btns"]:
        assert not re.search(r"\b\d+px 5px 0px|0px [4-7]px 0px 0px", b["sh"]), f"ledge shadow on {b}"
        assert b["rad"] in ("999px", "9999px") or float(b["rad"].rstrip("px")) >= 20, b
        if "btn-paper" in b["cls"]:
            assert "blur(16px)" in b["bf"], b
    assert r["redCR"] >= 4.5, r["redCR"]
    assert r["cards"], "no .card-paper on landing"
    for c in r["cards"]:
        assert c["rad"] == "18px" and c["bw"] == "1px", c
        if theme == "dark":
            assert "blur(16px)" in c["bf"], c
    assert r["chips"] and all(float(f.rstrip("px")) <= 13 for f in r["chips"]), r["chips"]


def test_button_press_scale(browser):
    ctx, page = new_page(browser)
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(3500)
    css = page.evaluate("""() => { const out = []; for (const s of document.styleSheets) { try { for (const r of s.cssRules) if (r.selectorText === '.btn:active') out.push(r.style.transform); } catch (e) {} } return out; }""")
    ctx.close()
    assert css and css[-1] == "scale(0.98)", css


# ---- hero ----
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width,height", [(1440, 900), (1920, 1080), (390, 844)])
def test_hero_layout(browser, width, height, theme):
    ctx, page = new_page(browser, theme, width, height)
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid=meadow-headline]", timeout=15000)
    page.wait_for_timeout(3500)
    r = page.evaluate("""() => { const q = (t) => document.querySelector(`[data-testid=${t}]`); const box = (t) => { const b = q(t).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
      const ph = q('meadow-phone'), img = ph.querySelector('img'), ps = getComputedStyle(ph);
      return { head: box('meadow-headline'), headTA: getComputedStyle(q('meadow-headline')).textAlign, headTxt: q('meadow-headline').textContent,
        cta1: box('meadow-cta-create'), cta2: box('meadow-cta-near'), tag: box('meadow-tagline'), wm: box('meadow-wordmark'),
        phDisp: ps.display, ph: box('meadow-phone'), rot: ps.rotate, imgOk: img.complete && img.naturalWidth > 0, imgSrc: img.currentSrc, vw: innerWidth }; }""")
    tag = f"{width}_{theme}"
    page.screenshot(path=f"{SHOTS}/hero_{tag}.jpg", quality=50, type="jpeg")
    ctx.close()
    assert r["headTxt"] == "playdates for pets who sniff first."
    if width >= 1024:
        assert r["headTA"] in ("left", "start"), r
        assert r["head"][0] < r["vw"] * 0.4 and r["cta1"][0] < r["vw"] * 0.4, r
        assert r["phDisp"] == "block" and r["imgOk"] and r["imgSrc"].endswith("/meadow/phone_swipe.webp"), r
        assert r["rot"] not in ("none", "0deg"), r
        right_of_copy = max(r["head"][2], r["cta2"][2], r["tag"][2], r["wm"][2])
        assert r["ph"][0] > right_of_copy, f"phone overlaps copy: {r}"
    else:
        assert r["phDisp"] == "none", r
        assert r["headTA"] == "center", r
        mid = (r["head"][0] + r["head"][2]) / 2
        assert abs(mid - r["vw"] / 2) < 8, r


def test_hero_ctas(browser):
    for tid, dest in (("meadow-cta-create", "/create"), ("meadow-cta-near", "/swipe")):
        ctx, page = new_page(browser)
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(3000)
        page.click(f"[data-testid={tid}]")
        page.wait_for_url(f"**{dest}*", timeout=8000)
        ctx.close()


# ---- bento ----
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width", [1440, 1920, 390])
def test_bento(browser, width, theme):
    ctx, page = new_page(browser, theme, width)
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(3500)
    reveal_all(page)
    page.locator("[data-testid=landing-bento]").scroll_into_view_if_needed()
    page.wait_for_timeout(1200)
    r = page.evaluate("""() => { const q = (t) => document.querySelector(`[data-testid=${t}]`); const b = q('landing-bento');
      const tiles = ['bento-swipe','bento-chat','bento-report','bento-world','bento-parks','bento-india'];
      return { cols: getComputedStyle(b.querySelector('.bento-grid')).gridTemplateColumns.split(' ').length,
        href: Object.fromEntries(tiles.map(t => [t, q(t)?.getAttribute('href')])),
        boxes: Object.fromEntries(tiles.map(t => { const r = q(t).getBoundingClientRect(); return [t, [r.left, r.width]]; })),
        petImgs: [...q('bento-swipe').querySelectorAll('img')].map(i => i.complete && i.naturalWidth > 0),
        score: q('bento-score')?.textContent, scoreSvg: q('bento-score')?.querySelectorAll('circle').length,
        globe: (() => { const i = q('bento-world').querySelector('img'); return [i.currentSrc, i.complete && i.naturalWidth > 0]; })(),
        mapSvg: !!q('bento-parks').querySelector('svg'), chips: q('bento-india').querySelectorAll('.chip').length,
        bubbles: q('bento-chat').querySelectorAll('.bento-bubble').length,
        reveal: [...b.querySelectorAll('.reveal')].map(e => e.classList.contains('in') && getComputedStyle(e).opacity === '1'),
        overflow: document.getElementById('frame-scroll').scrollWidth > innerWidth + 1 }; }""")
    page.evaluate("(()=>{const s=document.getElementById('frame-scroll'),b=document.querySelector('[data-testid=landing-bento]');s.scrollTop+=b.getBoundingClientRect().top-80})()")
    page.wait_for_timeout(600)
    page.screenshot(path=f"{SHOTS}/bento_{width}_{theme}.jpg", quality=50, type="jpeg")
    ctx.close()
    assert r["href"]["bento-swipe"] == "/swipe" and r["href"]["bento-chat"] == "/inbox" and r["href"]["bento-report"] == "/create"
    assert r["href"]["bento-world"].startswith("/world") and r["href"]["bento-parks"] == "/swipe", r["href"]
    assert len(r["petImgs"]) == 3 and all(r["petImgs"]), r["petImgs"]
    assert r["score"] and re.search(r"\d+%", r["score"]) and r["scoreSvg"] == 2, r["score"]
    assert "globe_still_" + theme in r["globe"][0] and r["globe"][1], r["globe"]
    assert r["mapSvg"] and r["chips"] == 5 and r["bubbles"] == 3
    assert all(r["reveal"]), r["reveal"]
    assert not r["overflow"], "horizontal overflow"
    if width >= 1024:
        assert r["cols"] == 12, r["cols"]
        assert r["boxes"]["bento-chat"][0] > r["boxes"]["bento-swipe"][0] + 100
    else:
        assert r["cols"] == 1
        lefts = {round(v[0]) for v in r["boxes"].values()}
        assert len(lefts) == 1, r["boxes"]


def test_bento_tile_links(browser):
    for tid, dest in (("bento-swipe", "/swipe"), ("bento-chat", "/inbox"), ("bento-report", "/create"), ("bento-world", "/world")):
        ctx, page = new_page(browser)
        page.goto(BASE + "/", wait_until="domcontentloaded")
        page.wait_for_timeout(3000)
        page.locator(f"[data-testid={tid}]").scroll_into_view_if_needed()
        page.wait_for_timeout(700)
        page.click(f"[data-testid={tid}]")
        page.wait_for_url(f"**{dest}*", timeout=8000)
        ctx.close()


# ---- how strip + footer ----
def test_how_and_footer(browser):
    ctx, page = new_page(browser)
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(3500)
    page.click("[data-testid=topnav-how]")
    page.wait_for_timeout(1500)
    top, at_max = page.evaluate("(()=>{const s=document.getElementById('frame-scroll');return [document.querySelector('[data-testid=landing-how-it-works]').getBoundingClientRect().top, s.scrollTop >= s.scrollHeight - s.clientHeight - 2]})()")
    nums = [page.locator(f"[data-testid=how-card-{i}] span").first.text_content() for i in (1, 2, 3)]
    reveal_all(page)
    link = page.locator("[data-testid=landing-footer-emergent]")
    href = link.get_attribute("href")
    assert page.locator("[data-testid=landing-footer]").is_visible()
    old = page.evaluate("['landing-near-you','landing-world-peek','landing-share-example'].map(t => !!document.querySelector(`[data-testid=${t}]`))")
    ctx.close()
    assert -10 < top < 200 or at_max, top
    assert nums == ["01", "02", "03"], nums
    assert "utm" in (href or "") and "emergent" in href, href
    assert not any(old), old


# ---- report ring + app screens + screenshots ----
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width", [1440, 390])
def test_signed_screens(browser, theme, width):
    ctx, page = new_page(browser, theme, width)
    sign_in(page)
    page.goto(BASE + f"/match/{MID}", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid=report-score-percentage]", timeout=60000)
    page.wait_for_timeout(2500)
    ring = page.evaluate("""() => { const e = document.querySelector('[data-testid=report-score-percentage]');
      const num = e.querySelector('.f-display'); return { circles: e.querySelectorAll('svg circle').length, txt: e.textContent,
      font: getComputedStyle(num).fontFamily, fw: getComputedStyle(num).fontWeight, heart: !!e.querySelector('[class*=heart]') }; }""")
    rep_bad = page.evaluate(FONT_AUDIT)
    page.screenshot(path=f"{SHOTS}/report_{width}_{theme}.jpg", quality=50, type="jpeg")
    page.goto(BASE + f"/chat/{MID}", wait_until="domcontentloaded")
    page.wait_for_timeout(5000)
    chat_bad = page.evaluate(FONT_AUDIT)
    page.screenshot(path=f"{SHOTS}/chat_{width}_{theme}.jpg", quality=50, type="jpeg")
    page.goto(BASE + "/swipe", wait_until="domcontentloaded")
    page.wait_for_timeout(5000)
    page.screenshot(path=f"{SHOTS}/deck_{width}_{theme}.jpg", quality=50, type="jpeg")
    errs = [e for e in page.errors if "clerk" not in e.lower() and "favicon" not in e.lower()]
    ctx.close()
    assert ring["circles"] == 2 and re.search(r"\d+%", ring["txt"]) and ring["font"].startswith("Geist") and ring["fw"] == "600", ring
    assert not rep_bad, f"report non-Geist: {rep_bad[:10]}"
    assert not chat_bad, f"chat non-Geist: {chat_bad[:10]}"
    assert not errs, errs


@pytest.mark.parametrize("path", ["/", "/swipe", "/world", "/pet/seed03", "/inbox"])
def test_no_console_errors(browser, path):
    ctx, page = new_page(browser, "light", 1440)
    page.goto(BASE + path, wait_until="domcontentloaded")
    page.wait_for_timeout(5000)
    errs = [e for e in page.errors if "favicon" not in e.lower()]
    ctx.close()
    assert not errs, errs


# ---- axe contrast on a report (signed in as alice) ----
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("width", [1440, 390])
def test_report_contrast(browser, theme, width):
    ctx, page = new_page(browser, theme, width)
    sign_in(page)
    page.goto(BASE + f"/match/{MID}", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid=report-score-percentage]", timeout=60000)
    page.wait_for_timeout(3000)
    page.add_script_tag(content=AXE)
    bad = page.evaluate("""async () => { const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] }, resultTypes: ['violations'] });
      return r.violations.flatMap(v => v.nodes.map(n => n.target.join(' ') + ' :: ' + n.failureSummary.split('\\n').slice(1).join(' ').slice(0, 160))); }""")
    ctx.close()
    assert not bad, bad
