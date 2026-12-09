import sys, json
sys.path.insert(0, "/app/frontend/tests/meadow")
from playwright.sync_api import sync_playwright
from test_meadow import open_page

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    ctx, page, errs = open_page(b, 1440, "light", path="/world", wait_hero=False)
    page.wait_for_function("window.__beads && window.__beads.mesh", timeout=30000)
    page.wait_for_timeout(2500)
    page.evaluate("document.querySelector('[data-testid=world-globe]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));window.dispatchEvent(new PointerEvent('pointerup'))")
    for k in range(8):
        page.wait_for_timeout(700)
        print(page.evaluate("""[...document.querySelectorAll('[data-testid^=globe-pin-],[data-testid^=globe-cluster-]')].map(e=>{const r=e.getBoundingClientRect();const w=e.parentElement;
          return e.dataset.testid+' '+Math.round(r.x)+','+Math.round(r.y)+' '+r.width+' vis='+getComputedStyle(e).visibility+' wdisp='+w.style.display+' wvis='+w.style.visibility+' op='+getComputedStyle(w).opacity})"""))
    ctx.close(); b.close()
