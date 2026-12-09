import sys, json
sys.path.insert(0, "/app/frontend/tests/meadow")
from playwright.sync_api import sync_playwright
from test_meadow import open_page

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    for w in (1440, 390):
        ctx, page, errs = open_page(b, w, "light", path="/world", wait_hero=False)
        page.wait_for_function("window.__beads && window.__beads.mesh", timeout=30000)
        page.wait_for_timeout(2500)
        page.evaluate("""window.__urls=[];const ps=history.pushState.bind(history),rs=history.replaceState.bind(history);
          history.pushState=(a,b,u)=>{window.__urls.push('push '+u);ps(a,b,u)};history.replaceState=(a,b,u)=>{window.__urls.push('rep '+u);rs(a,b,u)};
          document.querySelector('[data-testid=world-globe]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));window.dispatchEvent(new PointerEvent('pointerup'))""")
        page.wait_for_timeout(2500)
        for tid in ("globe-pin-IN", "globe-pin-US"):
            el = page.locator(f"[data-testid={tid}]")
            bb = el.bounding_box()
            x, y = bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2
            if w < 768:
                page.touchscreen.tap(x, y)
            else:
                page.mouse.move(x, y, steps=4); page.wait_for_timeout(400)
                tip = page.locator(".globe-tip")
                print("tip over pin:", tip.first.inner_text() if tip.count() and tip.first.is_visible() else None)
                page.mouse.click(x, y)
            page.wait_for_timeout(2500)
            print(w, tid, page.url.split("/world")[1], page.evaluate("window.__urls"))
            page.evaluate("window.__urls=[]")
            page.goto(page.url.split("?")[0]); page.wait_for_function("window.__beads && window.__beads.mesh", timeout=30000); page.wait_for_timeout(2000)
            page.evaluate("""window.__urls=[];const ps=history.pushState.bind(history);history.pushState=(a,b,u)=>{window.__urls.push('push '+u);ps(a,b,u)};
              document.querySelector('[data-testid=world-globe]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));window.dispatchEvent(new PointerEvent('pointerup'))""")
            page.wait_for_timeout(2500)
        ctx.close()
    b.close()
