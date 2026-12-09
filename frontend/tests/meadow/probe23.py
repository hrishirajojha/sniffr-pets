"""probe: dog left-tilt + hover/wide face crops, dark glow crop, noflower/blink crops"""
import sys
sys.path.insert(0, "/app/frontend/tests/meadow")
from playwright.sync_api import sync_playwright
from test_meadow import open_page, SHOTS

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiptshader".replace("swipt", "swift")])
    ctx, page, errs = open_page(b, 1440, "dark")
    h = page.locator("[data-testid=meadow-hero]").bounding_box()
    page.mouse.move(h["x"] + 20, h["y"] + 40)
    page.wait_for_timeout(800)
    d = page.locator("[data-testid=meadow-dog]").bounding_box()
    clip = {"x": d["x"] - 30, "y": d["y"] - 30, "width": d["width"] + 60, "height": d["height"] + 60}
    print("rot", page.evaluate("getComputedStyle(document.querySelector('.m-dog-head')).rotate"))
    page.screenshot(path=f"{SHOTS}/p23_dog_left_dark.jpg", type="jpeg", quality=60, clip=clip)
    page.hover("[data-testid=meadow-dog]")
    page.wait_for_timeout(500)
    print("hover", page.get_attribute("[data-testid=meadow-dog-img]", "src"), page.evaluate("getComputedStyle(document.querySelector('.m-tail')).animationDuration"), page.evaluate("getComputedStyle(document.querySelector('.m-ear')).animationDuration"))
    page.screenshot(path=f"{SHOTS}/p23_dog_hover_dark.jpg", type="jpeg", quality=60, clip=clip)
    page.click("[data-testid=meadow-dog]")
    page.wait_for_timeout(300)
    print("click", page.get_attribute("[data-testid=meadow-dog-img]", "src"))
    page.screenshot(path=f"{SHOTS}/p23_dog_noflower.jpg", type="jpeg", quality=60, clip=clip)
    page.wait_for_timeout(800)
    print("pop", page.get_attribute("[data-testid=meadow-cta-create]", "class"))
    page.wait_for_timeout(6500)
    print("back", page.get_attribute("[data-testid=meadow-dog-img]", "src"))
    page.mouse.move(5, 5)
    page.screenshot(path=f"{SHOTS}/p23_glow.jpg", type="jpeg", quality=60, clip={"x": 0, "y": h["y"] + h["height"] - 320, "width": 1440, "height": 320})
    print("errs", errs)
    ctx.close()
    b.close()
