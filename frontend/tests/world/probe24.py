"""quick probe of the rhinestone globe on /world"""
import sys, json
sys.path.insert(0, "/app/frontend/tests/meadow")
from playwright.sync_api import sync_playwright
from test_meadow import open_page

SH = "/app/frontend/tests/world/shots"
import os; os.makedirs(SH, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    for w in (1440, 390):
        for th in ("light", "dark"):
            ctx, page, errs = open_page(b, w, th, path="/world", wait_hero=False)
            page.wait_for_selector("[data-testid=world-globe] canvas", timeout=30000)
            page.wait_for_function("window.__beads && window.__beads.mesh", timeout=30000)
            page.wait_for_timeout(3500)
            info = page.evaluate("""(()=>{const g=document.querySelector('[data-testid=world-globe]');const r=g.getBoundingClientRect();
              const sh=document.querySelector('.globe-float-shadow');const sr=sh.getBoundingClientRect();
              return {beads:g.dataset.beads,count:window.__beads.mesh.count,box:[r.x,r.y,r.width,r.height],shadow:[sr.x,sr.y,sr.width,sr.height,getComputedStyle(sh).opacity,getComputedStyle(sh).backgroundImage.slice(0,80)],
              pins:document.querySelectorAll('[data-testid^=globe-pin-]').length,clusters:document.querySelectorAll('[data-testid^=globe-cluster-]').length,
              stars:document.querySelectorAll('.star-field,.tw-star').length,starVis:[...document.querySelectorAll('.star-field')].map(e=>getComputedStyle(e).display)}})()""")
            print(w, th, json.dumps(info), errs[:5])
            page.screenshot(path=f"{SH}/p24_{th}_{w}.jpg", type="jpeg", quality=40)
            ctx.close()
    b.close()
