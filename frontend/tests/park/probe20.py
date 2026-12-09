"""ad-hoc probes for iteration 20 (tap/Enter freeze, moon, pose image coverage)"""
import json, sys
sys.path.insert(0, "/app/frontend/tests/park")
from test_park import open_page, sim, center, SHOTS
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader"])
    # 1. keyboard Enter on a moving dog: does it stop + look?
    ctx, page, errs = open_page(b, 1440)
    for _ in range(40):
        st = sim(page, "biscuit")
        if st["state"] in ("walk", "zoom", "toSniff"):
            break
        page.wait_for_timeout(250)
    page.get_by_test_id("park-pet-biscuit").focus(); page.keyboard.press("Enter")
    a = sim(page, "biscuit"); page.wait_for_timeout(1200); c = sim(page, "biscuit")
    print("ENTER moving dog", a["state"], "->", c["state"], "moved", round(abs(a["x"] - c["x"]) + abs(a["y"] - c["y"]), 1),
          "anim", page.locator("[data-park-pet=biscuit]").get_attribute("data-anim"), "bubble", page.get_by_test_id("park-bubble-biscuit").count())
    # cat pose when opened via keyboard
    page.keyboard.press("Escape")
    page.get_by_test_id("park-pet-mango").focus(); page.keyboard.press("Enter"); page.wait_for_timeout(200)
    print("ENTER mango pose", page.locator("[data-park-pet=mango]").get_attribute("data-pose"), "anim", page.locator("[data-park-pet=mango]").get_attribute("data-anim"))
    ctx.close()
    # 2. mobile tap on moving dog
    ctx, page, errs = open_page(b, 390, mobile=True)
    for _ in range(40):
        st = sim(page, "toast")
        if st["state"] in ("walk", "zoom", "toSniff"):
            break
        page.wait_for_timeout(250)
    x, y = center(page, "park-pet-toast")
    page.touchscreen.tap(x, y)
    page.wait_for_timeout(100)
    a = sim(page, "toast"); page.wait_for_timeout(1200); c = sim(page, "toast")
    print("TAP moving dog", a["state"], "->", c["state"], "moved", round(abs(a["x"] - c["x"]) + abs(a["y"] - c["y"]), 1),
          "bubble", page.get_by_test_id("park-bubble-toast").count(), "pose", page.locator("[data-park-pet=toast]").get_attribute("data-pose"))
    page.get_by_test_id("park-pet-mango").tap(); page.wait_for_timeout(200)
    print("TAP mango pose", page.locator("[data-park-pet=mango]").get_attribute("data-pose"))
    ctx.close()
    # 3. pepper (beagle) jump pose when dragged
    ctx, page, errs = open_page(b, 1440)
    x, y = center(page, "park-pet-pepper")
    page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + 30, y - 60, steps=5); page.wait_for_timeout(200)
    info = page.evaluate("(()=>{const w=document.querySelector('[data-park-pet=pepper]');const i=w.querySelector('img[data-on=\"1\"]');return {pose:w.dataset.pose,src:i&&i.src,nw:i&&i.naturalWidth}})()")
    print("PEPPER dragged", info)
    page.screenshot(path=f"{SHOTS}/pepper_drag.jpg", quality=40, type="jpeg", clip={"x": x - 200, "y": y - 250, "width": 400, "height": 350})
    page.mouse.up()
    ctx.close()
    # 4. moon
    for w, m in [(1440, False), (1920, False), (390, True)]:
        ctx, page, _ = open_page(b, w, "dark", mobile=m, height=1080 if w == 1920 else None)
        print("MOON", w, page.evaluate("(()=>{const i=document.querySelector('.park-bg.park-night-only');const s=getComputedStyle(i);return {nw:i.naturalWidth,nh:i.naturalHeight,fit:s.objectFit,pos:s.objectPosition,w:i.clientWidth,h:i.clientHeight}})()"),
              "scene-moon visible", page.evaluate("[...document.querySelectorAll('.scene-moon')].filter(e=>getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>0).length"))
        ctx.close()
    b.close()
