"""moon overlap probe: dream-moon vs headings/text on each page (dark)"""
import json, re
from playwright.sync_api import sync_playwright
BASE = re.search(r"REACT_APP_BACKEND_URL=(\S+)", open("/app/frontend/.env").read()).group(1)
INIT = "sessionStorage.setItem('sniffr_intro_seen','1');sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme','dark');"
JS = """() => { const m = document.querySelector('[data-testid=scene-moon]').getBoundingClientRect(); const hits = [];
  document.querySelectorAll('h1,h2,p,a,button,span').forEach(e => { if (e.closest('[data-testid=pet-scene]')) return; const r = e.getBoundingClientRect();
    if (!r.width || !e.innerText || e.children.length > 3) return; const ox = Math.min(r.right, m.right) - Math.max(r.left, m.left), oy = Math.min(r.bottom, m.bottom) - Math.max(r.top, m.top);
    if (ox > 4 && oy > 4) hits.push(e.tagName + ':' + e.innerText.slice(0, 30)); });
  return { moon: [Math.round(m.x), Math.round(m.y), Math.round(m.width)], z: getComputedStyle(document.querySelector('[data-testid=pet-scene]')).zIndex, hits: [...new Set(hits)].slice(0, 6) }; }"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    for w in [390, 1440]:
        for path in ["/", "/world", "/swipe", "/inbox", "/create", "/top"]:
            ctx = b.new_context(viewport={"width": w, "height": 844 if w < 768 else 900})
            ctx.add_init_script(INIT); pg = ctx.new_page(); pg.goto(BASE + path); pg.wait_for_timeout(3500)
            print(w, path, pg.evaluate(JS))
            if path == "/world" and w == 1440: pg.screenshot(path="/app/frontend/tests/meadow/shots/moon_world.jpg", type="jpeg", quality=40, clip={"x": 0, "y": 0, "width": 600, "height": 220})
            ctx.close()
    b.close()
