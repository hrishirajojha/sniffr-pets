"""Helper: crop screenshots of the emergent link / fore layer region (iteration 25 visual review)."""
import json
from playwright.sync_api import sync_playwright
from test_meadow import INIT, BASE, SHOTS

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    for (w, h, th) in [(820, 1180, "light"), (1920, 1080, "light"), (1440, 800, "dark"), (390, 844, "light")]:
        kw = dict(viewport={"width": w, "height": h})
        if w < 768:
            kw.update(has_touch=True, is_mobile=True, device_scale_factor=2)
        ctx = b.new_context(**kw)
        ctx.add_init_script(INIT % json.dumps(th))
        pg = ctx.new_page()
        pg.goto(BASE + "/", wait_until="domcontentloaded")
        pg.wait_for_selector("[data-testid=meadow-hero]")
        pg.wait_for_timeout(3000)
        r = pg.evaluate("""(()=>{const a=document.querySelector('[data-testid=meadow-emergent-link]').getBoundingClientRect(),d=document.querySelector('[data-testid=meadow-dog]').getBoundingClientRect();
          return {a:[a.left,a.top,a.right,a.bottom],dog:[d.left,d.top,d.right,d.bottom]}})()""")
        print(w, th, r)
        pg.screenshot(path=f"{SHOTS}/i25_crop_{th}_{w}.jpg", type="jpeg", quality=60,
                      clip={"x": max(0, w / 2 - 300), "y": h - 330, "width": min(600, w), "height": 330})
        ctx.close()
    b.close()
