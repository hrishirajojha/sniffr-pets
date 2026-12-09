"""Contrast check: every route + major modal/sheet, light and dark, 390 and 1440, axe-core color-contrast (WCAG AA:
4.5:1 normal text, 3:1 large text >= 24px / 18.66px bold). Also flips the theme while a modal is open.
Run: pip install playwright pytest && playwright install chromium
     BASE_URL=https://<preview> pytest /app/frontend/tests/contrast/test_contrast.py -q"""
import json
import os
import re

import pytest
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL") or re.search(r"REACT_APP_BACKEND_URL=(\S+)", open("/app/frontend/.env").read()).group(1)
AXE = open("/app/frontend/node_modules/axe-core/axe.min.js").read()
PET = os.environ.get("CONTRAST_PET_ID", "seed03")
MATCH = os.environ.get("CONTRAST_MATCH_ID", "")

# (name, path, optional action that opens a modal/sheet)
SCREENS = [
    ("landing", "/", None),
    ("swipe", "/swipe", None),
    ("deck-filters", "/swipe", "[data-testid=btn-open-filters]"),
    ("map-view", "/swipe?view=map", None),
    ("inbox", "/inbox", None),
    ("sign-in-page", "/sign-in", None),
    ("world", "/world", None),
    ("country-panel", "/world?country=IT", None),
    ("country-share", "/world?share=IT", None),
    ("top", "/top", None),
    ("create", "/create", None),
    ("pet-page", f"/pet/{PET}", None),
    ("font-test", "/font-test", None),
    ("not-found", "/definitely-not-a-page", None),
    ("admin", "/admin", None),
    ("chat-gate", "/chat/b5fe454a4952", None),
    ("sign-in-email-error", "/sign-in", [("fill", "input[name=identifier]", "not-an-email"), ("click", ".cl-formButtonPrimary")]),
    ("sign-in-email-sent", "/sign-in", [("fill", "input[name=identifier]", "contrast+clerk_test@example.com"), ("click", ".cl-formButtonPrimary")]),
    ("card-more", "/swipe", "[data-testid=card-more-button]"),
    ("location-sheet", "/swipe", "[data-testid=btn-change-location]"),
] + ([("report", f"/match/{MATCH}", None), ("report-share", f"/match/{MATCH}?share=1", None)] if MATCH else [])

INIT = "sessionStorage.setItem('sniffr_intro_seen','1');sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme', %s);"


def axe_contrast(page):
    page.add_script_tag(content=AXE)
    res = page.evaluate("""async () => {
      const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] }, resultTypes: ['violations'] });
      return r.violations.flatMap(v => v.nodes.map(n => ({ target: n.target.join(' '), summary: n.failureSummary.split('\\n').slice(1).join(' ').slice(0, 220) })));
    }""")
    return res


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=swiftshader"])
        yield b
        b.close()


@pytest.mark.parametrize("width", [390, 1440])
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("name,path,action", SCREENS, ids=[s[0] for s in SCREENS])
def test_contrast(browser, theme, width, name, path, action):
    ctx = browser.new_context(viewport={"width": width, "height": 900 if width > 400 else 844})
    ctx.add_init_script(INIT % json.dumps(theme))
    page = ctx.new_page()
    page.goto(BASE + path, wait_until="domcontentloaded")
    page.wait_for_timeout(3500)
    for step in ([("click", action)] if isinstance(action, str) else action or []):
        loc = page.locator(step[1]).first
        loc.wait_for(timeout=8000)
        loc.fill(step[2]) if step[0] == "fill" else loc.click()
        page.wait_for_timeout(1500 if step[0] == "click" else 200)
    bad = axe_contrast(page)
    ctx.close()
    assert not bad, f"{name} [{theme} {width}px] contrast failures:\n" + "\n".join(f"- {b['target']}: {b['summary']}" for b in bad)


@pytest.mark.parametrize("width", [390, 1440])
def test_theme_flip_while_modal_open(browser, width):
    ctx = browser.new_context(viewport={"width": width, "height": 900})
    ctx.add_init_script(INIT % json.dumps("light"))
    page = ctx.new_page()
    page.goto(BASE + "/swipe", wait_until="domcontentloaded")
    page.wait_for_timeout(3500)
    page.locator("[data-testid=btn-open-filters]").first.click()
    page.wait_for_timeout(800)
    sheet = page.locator("[data-testid=deck-filter-sheet]").first
    before = sheet.evaluate("e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]")
    page.evaluate("document.documentElement.dataset.theme = 'dark'")  # instant flip, no transition
    page.wait_for_timeout(50)
    after = sheet.evaluate("e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]")
    assert before != after, "modal colours did not update on theme flip"
    page.wait_for_timeout(600)  # let the 150ms colour transitions settle before measuring
    bad = axe_contrast(page)
    ctx.close()
    assert not bad, "contrast failures after flipping theme with the sheet open:\n" + "\n".join(f"- {b['target']}: {b['summary']}" for b in bad)
