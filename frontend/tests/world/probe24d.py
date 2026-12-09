import sys, json
sys.path.insert(0, "/app/frontend/tests/meadow")
from playwright.sync_api import sync_playwright
from test_meadow import open_page

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    for th in ("light", "dark"):
        ctx, page, errs = open_page(b, 390, th, reduced=True, path="/world", wait_hero=False)
        page.wait_for_selector("[data-testid=world-still-list] button", timeout=20000)
        page.wait_for_timeout(1000)
        print(th, page.evaluate("""(()=>{const a=document.querySelector('[data-testid=world-globe-area]').getBoundingClientRect(),i=document.querySelector('[data-testid=world-globe-still] img').getBoundingClientRect(),l=document.querySelector('[data-testid=world-still-list]').getBoundingClientRect();
          return {area:[a.top,a.bottom],img:[i.top,i.bottom,i.width],list:[l.top,l.bottom,l.height],n:document.querySelectorAll('[data-testid=world-still-list] button').length}})()"""))
        page.screenshot(path=f"/app/frontend/tests/world/shots/p24_still_{th}_390.jpg", type="jpeg", quality=40)
        ctx.close()
    b.close()
