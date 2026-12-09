"""Extra contrast coverage (iteration 17): signed-in chat thread (icebreakers, speak-as-pet on, menu sheet, playdate sheet,
typing indicator), toast, Leaflet popup + zoom + attribution, globe tooltip hover, create steps with inputs filled,
tablet chat drawer at 820. axe-core color-contrast in light + dark at 390 and 1440.
Run: cd /app/frontend && /root/pwenv/bin/pytest tests/contrast/test_contrast_extra.py -q -p no:cacheprovider -n 4"""
import json
import subprocess

import pytest
from playwright.sync_api import sync_playwright

from test_contrast import AXE, BASE, INIT, axe_contrast  # noqa: F401

MID = open("/app/backend/tests/.mid").read().strip()
ALICE = "alice+clerk_test@example.com"
BOB = "bob+clerk_test@example.com"


def ticket(email):
    return subprocess.check_output(["python3", "/app/backend/tests/clerk_token.py", email, "ticket"], text=True).strip().splitlines()[-1]


def ctx_for(browser, theme, width, height=None):
    ctx = browser.new_context(viewport={"width": width, "height": height or (900 if width > 400 else 844)},
                              geolocation={"latitude": 51.5072, "longitude": -0.1276}, permissions=["geolocation", "clipboard-read", "clipboard-write"])
    ctx.add_init_script(INIT % json.dumps(theme))
    return ctx


def sign_in(page, email):
    page.goto(BASE + "/sign-in?__clerk_ticket=" + ticket(email), wait_until="domcontentloaded")
    page.wait_for_function("() => !location.pathname.startsWith('/sign-in')", timeout=30000)
    page.wait_for_timeout(1500)


def fmt(name, theme, width, bad):
    return f"{name} [{theme} {width}px] contrast failures:\n" + "\n".join(f"- {b['target']}: {b['summary']}" for b in bad)


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=swiftshader"])
        yield b
        b.close()


THEMES = ["light", "dark"]
WIDTHS = [390, 1440]


# Chat thread signed in as Alice: thread, speak-as-pet on, chat menu sheet, playdate sheet, typing indicator (Bob types)
@pytest.mark.parametrize("width", WIDTHS)
@pytest.mark.parametrize("theme", THEMES)
def test_chat_thread(browser, theme, width):
    ctx = ctx_for(browser, theme, width)
    page = ctx.new_page()
    sign_in(page, ALICE)
    page.goto(BASE + f"/chat/{MID}", wait_until="domcontentloaded")
    page.locator("[data-testid=chat-input]").first.wait_for(timeout=20000)
    page.wait_for_timeout(2000)
    fails = {}
    fails["thread"] = axe_contrast(page)
    page.locator("[data-testid=chat-input]").first.fill("TEST_ hello")
    page.wait_for_timeout(300)
    fails["thread-typed"] = axe_contrast(page)
    page.locator("[data-testid=chat-input]").first.fill("")
    tog = page.locator("[data-testid=toggle-speak-as-pet]").first
    if tog.count():
        tog.click()
        page.wait_for_timeout(600)
        fails["speak-as-pet-on"] = axe_contrast(page)
        tog.click()
    page.locator("[data-testid=chat-menu-button]").first.click()
    page.wait_for_timeout(1200)
    fails["chat-menu-sheet"] = axe_contrast(page)
    page.keyboard.press("Escape")
    page.wait_for_timeout(800)
    chip = page.get_by_text("plan a playdate", exact=False).first
    if chip.count():
        chip.click()
        page.wait_for_timeout(2500)
        fails["playdate-sheet"] = axe_contrast(page)
        page.keyboard.press("Escape")
        page.wait_for_timeout(800)
    else:
        fails["playdate-sheet-missing"] = [{"target": "plan a playdate chip", "summary": "not found"}]
    # typing indicator: Bob types in the same match
    bctx = ctx_for(browser, theme, 390)
    bp = bctx.new_page()
    sign_in(bp, BOB)
    bp.goto(BASE + f"/chat/{MID}", wait_until="domcontentloaded")
    bp.locator("[data-testid=chat-input]").first.wait_for(timeout=20000)
    bp.wait_for_timeout(1500)
    bp.locator("[data-testid=chat-input]").first.type("TEST typing", delay=40)
    try:
        page.locator("[data-testid=chat-typing-indicator]").first.wait_for(timeout=6000)
        fails["typing-indicator"] = axe_contrast(page)
    except Exception:
        fails["typing-indicator-missing"] = [{"target": "chat-typing-indicator", "summary": "did not appear"}]
    bctx.close()
    ctx.close()
    bad = {k: v for k, v in fails.items() if v}
    assert not bad, "\n".join(fmt(k, theme, width, v) for k, v in bad.items())


# Toast (sonner) after "copy link" in the card more menu
@pytest.mark.parametrize("width", WIDTHS)
@pytest.mark.parametrize("theme", THEMES)
def test_toast(browser, theme, width):
    ctx = ctx_for(browser, theme, width)
    page = ctx.new_page()
    page.goto(BASE + "/swipe", wait_until="domcontentloaded")
    page.wait_for_timeout(3500)
    page.locator("[data-testid=card-more-button]").first.click()
    page.wait_for_timeout(800)
    page.locator("[data-testid=more-copy-link]").first.click()
    page.locator("[data-sonner-toast]").first.wait_for(timeout=5000)
    page.wait_for_timeout(500)
    bad = axe_contrast(page)
    style = page.locator("[data-sonner-toast]").first.evaluate("e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]")
    ctx.close()
    assert not bad, fmt("toast", theme, width, bad)
    exp = {"light": ["rgb(255, 255, 255)", "rgb(59, 42, 37)"], "dark": ["rgb(42, 35, 48)", "rgb(255, 243, 232)"]}[theme]
    assert style == exp, f"toast colours {style} != tokens {exp}"


# Leaflet map: popup open, zoom controls, attribution
@pytest.mark.parametrize("width", WIDTHS)
@pytest.mark.parametrize("theme", THEMES)
def test_leaflet_popup(browser, theme, width):
    ctx = ctx_for(browser, theme, width)
    page = ctx.new_page()
    page.goto(BASE + "/swipe", wait_until="domcontentloaded")
    page.wait_for_timeout(3000)
    page.locator("[data-testid=btn-change-location]").first.click()
    page.locator("[data-testid=btn-location-use-gps]").first.click()
    page.wait_for_timeout(2500)
    page.locator("[data-testid=btn-view-map]").first.click()
    page.locator(".leaflet-container").first.wait_for(timeout=10000)
    page.wait_for_timeout(3000)
    for _ in range(4):
        if page.locator("[data-testid^=map-pet-bubble-]").count():
            break
        cl = page.locator("[data-testid=map-pet-cluster]")
        if not cl.count():
            break
        cl.first.click(force=True)
        page.wait_for_timeout(1500)
    page.evaluate("""() => { const m = document.querySelector('.leaflet-container').getBoundingClientRect();
      const els = [...document.querySelectorAll('.leaflet-marker-icon')].filter(e => e.querySelector('[data-testid^=map-pet-bubble-]') || (e.dataset.testid || '').startsWith('map-pet-bubble-'));
      const inside = els.find(e => { const r = e.getBoundingClientRect(); return r.left > m.left + 40 && r.right < m.right - 40 && r.top > m.top + 40 && r.bottom < m.bottom - 40; }) || els[0];
      inside.dispatchEvent(new MouseEvent('click', { bubbles: true })); }""")
    page.locator(".leaflet-popup-content").first.wait_for(timeout=5000)
    page.wait_for_timeout(600)
    bad = axe_contrast(page)
    info = page.evaluate("""() => { const cs = (s) => { const e = document.querySelector(s); return e && [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]; };
      return { popup: cs('.leaflet-popup-content-wrapper'), zoom: cs('.leaflet-control-zoom a'), attr: cs('.leaflet-control-attribution') }; }""")
    ctx.close()
    print(theme, width, info)
    assert not bad, fmt("leaflet-popup", theme, width, bad)


# Globe tooltip on hover (desktop pointer); checks tooltip colours vs tokens
@pytest.mark.parametrize("theme", THEMES)
def test_globe_tooltip(browser, theme):
    ctx = ctx_for(browser, theme, 1440)
    page = ctx.new_page()
    page.goto(BASE + "/world", wait_until="domcontentloaded")
    page.locator("[data-testid=world-globe] canvas").first.wait_for(timeout=20000)
    page.wait_for_timeout(6000)
    box = page.locator("[data-testid=world-globe] canvas").first.bounding_box()
    tip = None
    pts = [(gx, gy) for gx in range(-150, 151, 50) for gy in range(-150, 151, 50)]
    for dx, dy in pts:
        page.mouse.move(box["x"] + box["width"] / 2 + dx, box["y"] + box["height"] / 2 + dy, steps=4)
        page.wait_for_timeout(250)
        tip = page.evaluate("""() => { const e = document.querySelector('.globe-tip'); if (!e) return null; const r = e.getBoundingClientRect(); const pc = getComputedStyle(e.parentElement);
          if (!(r.width > 0 && pc.visibility !== 'hidden' && pc.display !== 'none')) return null; const c = getComputedStyle(e); return [c.backgroundColor, c.color, e.textContent]; }""")
        if tip:
            break
    bad = axe_contrast(page) if tip else []
    ctx.close()
    assert tip, "globe tooltip did not appear on hover"
    print(theme, tip)
    exp = {"light": ["rgb(255, 255, 255)", "rgb(59, 42, 37)"], "dark": ["rgb(42, 35, 48)", "rgb(255, 243, 232)"]}[theme]
    assert tip[:2] == exp, f"globe tooltip colours {tip[:2]} != {exp}"
    assert not bad, fmt("globe-tooltip", theme, 1440, bad)


# Create pet steps with inputs filled
@pytest.mark.parametrize("width", WIDTHS)
@pytest.mark.parametrize("theme", THEMES)
def test_create_steps(browser, theme, width):
    ctx = ctx_for(browser, theme, width)
    page = ctx.new_page()
    page.goto(BASE + "/create", wait_until="domcontentloaded")
    page.wait_for_timeout(3000)
    fails = {}
    for sel, val in [("creator-name-input", "TEST_Biscuit"), ("creator-age-input", "3"), ("creator-breed-input", "beagle"), ("creator-owner-name-input", "TEST_owner")]:
        loc = page.locator(f"[data-testid={sel}]")
        if loc.count() and loc.first.is_visible():
            loc.first.fill(val)
    fails["create-step-1"] = axe_contrast(page)
    for i in range(2, 5):
        nxt = page.locator("[data-testid=btn-create-next]")
        if not nxt.count() or not nxt.first.is_enabled():
            break
        nxt.first.click()
        page.wait_for_timeout(1200)
        for sel, val in [("creator-name-input", "TEST_Biscuit"), ("creator-age-input", "3"), ("creator-breed-input", "beagle"), ("creator-owner-name-input", "TEST_owner")]:
            loc = page.locator(f"[data-testid={sel}]")
            if loc.count() and loc.first.is_visible() and not loc.first.input_value():
                loc.first.fill(val)
        chip = page.locator("[data-testid^=trait-chip-]")
        if chip.count() and chip.first.is_visible():
            chip.first.click()
            chip.nth(1).click()
        lp = page.locator("[data-testid^=looking-pill-]")
        if lp.count() and lp.first.is_visible():
            lp.first.click()
        bio = page.locator("[data-testid=pet-bio-text-area]")
        if bio.count() and bio.first.is_visible():
            bio.first.fill("TEST_ a very good dog")
        pa = page.locator("[data-testid^=prompt-answer-]")
        if pa.count() and pa.first.is_visible():
            pa.first.fill("TEST_ sniffing")
        page.wait_for_timeout(300)
        fails[f"create-step-{i}"] = axe_contrast(page)
    ctx.close()
    bad = {k: v for k, v in fails.items() if v}
    assert not bad, "\n".join(fmt(k, theme, width, v) for k, v in bad.items())


# Tablet (820) chat drawer opened from the swipe page while signed in as Alice
@pytest.mark.parametrize("theme", THEMES)
def test_tablet_chat_drawer(browser, theme):
    ctx = ctx_for(browser, theme, 820, 1180)
    page = ctx.new_page()
    sign_in(page, ALICE)
    page.goto(BASE + "/swipe", wait_until="domcontentloaded")
    page.wait_for_timeout(4000)
    page.locator("[data-testid=btn-open-inbox]").first.click()
    page.locator("[data-testid=chat-drawer]").first.wait_for(timeout=8000)
    page.wait_for_timeout(1500)
    fails = {"drawer-list": axe_contrast(page)}
    item = page.locator(f"[data-testid=chat-drawer] [data-testid*='{MID}']")
    if item.count():
        item.first.click()
        page.wait_for_timeout(2500)
        fails["drawer-thread"] = axe_contrast(page)
    before = page.locator("[data-testid=chat-drawer]").first.evaluate("e => getComputedStyle(e).backgroundColor")
    page.evaluate("window.__sniffrSetTheme && window.__sniffrSetTheme(%s)" % json.dumps("dark" if theme == "light" else "light"))
    page.wait_for_timeout(700)
    after = page.locator("[data-testid=chat-drawer]").first.evaluate("e => getComputedStyle(e).backgroundColor")
    fails["drawer-after-flip"] = axe_contrast(page)
    ctx.close()
    assert before != after, "drawer did not repaint on theme flip"
    bad = {k: v for k, v in fails.items() if v}
    assert not bad, "\n".join(fmt(k, theme, 820, v) for k, v in bad.items())


# axe cannot see ::before highlights or SVG backgrounds: check .hl text vs its ::before swatch, and the landing 87% heart text vs coral
LUM = """(a, b) => { const p = (s) => s.match(/[\\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const L = (c) => { const [r, g, b2] = p(c); return .2126 * r + .7152 * g + .0722 * b2; }; const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }"""


@pytest.mark.parametrize("theme", THEMES)
def test_pseudo_and_svg_backgrounds(browser, theme):
    ctx = ctx_for(browser, theme, 390)
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_timeout(3500)
    res = page.evaluate("""(lum) => { const ratio = eval(lum); const out = [];
      document.querySelectorAll('.hl').forEach(e => out.push(['.hl ' + e.textContent.slice(0, 20), ratio(getComputedStyle(e).color, getComputedStyle(e, '::before').backgroundColor)]));
      [...document.querySelectorAll('span')].filter(e => /^\\d+%$/.test(e.textContent.trim())).forEach(e => out.push(['heart ' + e.textContent, ratio(getComputedStyle(e).color, 'rgb(255, 138, 115)')]));
      return out; }""", LUM)
    ctx.close()
    bad = [r for r in res if r[1] < 3]
    assert not bad, f"[{theme}] text on pseudo/SVG backgrounds below 3:1: {bad}"
