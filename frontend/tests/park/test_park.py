"""Homepage 'the pet park' checks (iteration 19): look per theme/size, sim behaviours, hover/touch/keyboard bubbles,
boop + /api/compat, frisbee, grass, reduced motion, pause, visitor pet, below-hero sections, contrast.
Run: cd /app/frontend && /root/pwenv/bin/pytest tests/park/test_park.py -q -p no:cacheprovider -n 4"""
import json, os, re, time
import pytest
import urllib.request, urllib.parse
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL") or re.search(r"REACT_APP_BACKEND_URL=(\S+)", open("/app/frontend/.env").read()).group(1)
INIT = "sessionStorage.setItem('sniffr_intro_seen','1');sessionStorage.setItem('sniffr_loc_asked','1');localStorage.setItem('sniffr_theme', %s);"
SHOTS = "/app/frontend/tests/park/shots"
AXE = open("/app/frontend/node_modules/axe-core/axe.min.js").read()
os.makedirs(SHOTS, exist_ok=True)
ALL = ["biscuit", "toast", "pepper", "mango", "mochi", "cotton", "kiwi", "shelly"]
MOB = ["biscuit", "toast", "mango", "kiwi", "shelly"]
def api(path, **params):
    q = ("?" + urllib.parse.urlencode(params)) if params else ""
    return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + path + q, headers={"User-Agent": "Mozilla/5.0 park-test"}), timeout=20).read())


IGN = ("Failed to load resource", "clerk", "Clerk", "posthog", "ERR_", "net::")


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=swiftshader"])
        yield b
        b.close()


def open_page(browser, width=1440, theme="light", mobile=False, reduced=False, extra="", height=None, path="/"):
    kw = dict(viewport={"width": width, "height": height or (844 if mobile else 900)})
    if mobile:
        kw.update(has_touch=True, is_mobile=True, device_scale_factor=2)
    if reduced:
        kw.update(reduced_motion="reduce")
    ctx = browser.new_context(**kw)
    ctx.add_init_script(INIT % json.dumps(theme) + extra)
    page = ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" and not any(i in m.text for i in IGN) else None)
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + path, wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid=park-hero]", timeout=25000)
    page.wait_for_selector("[data-testid^=park-pet-]", timeout=20000)
    page.evaluate("document.fonts.ready.then(()=>1)")
    page.wait_for_timeout(1200)
    return ctx, page, errs


def pet_ids(page):
    return page.evaluate("[...document.querySelectorAll('[data-park-pet]')].map(e=>e.dataset.parkPet)")


def sim(page, id_):
    return page.evaluate(f"(()=>{{const p=window.__park.pets.get('{id_}');return p&&{{x:p.x,y:p.y,z:p.z,state:p.state,role:p.role}}}})()")


def fr(page):
    return page.evaluate("(()=>{const f=window.__park.fr;return {state:f.state,loose:f.loose,gx:f.gx,gy:f.gy,z:f.z,catcher:f.catcher&&f.catcher.id}})()")


def center(page, tid):
    b = page.locator(f"[data-testid={tid}]").bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def hit_ok(page, tid):
    return page.evaluate(f"(()=>{{const r=document.querySelector('[data-testid={tid}]').getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e&&e.closest('[data-testid={tid}]')?'ok':(e?e.outerHTML.slice(0,140):'none')}})()")


def visible_count(page, sel):
    return page.evaluate(f"[...document.querySelectorAll('[data-testid=park-hero] {sel}')].filter(e=>{{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).display!=='none'}}).length")


# --- look per theme / width
@pytest.mark.parametrize("width", [390, 1440, 1920])
@pytest.mark.parametrize("theme", ["light", "dark"])
def test_look(browser, theme, width):
    m = width == 390
    ctx, page, errs = open_page(browser, width, theme, mobile=m, height=1080 if width == 1920 else None)
    hero = page.get_by_test_id("park-hero").bounding_box()
    sc = page.evaluate("(()=>{const r=document.getElementById('frame-scroll').getBoundingClientRect();return r.y+r.height})()")
    vh = sc
    assert hero["y"] + hero["height"] >= sc - 2, (hero, sc)  # fills visible scroller area under the landing header
    assert "Sniffr Display" in page.evaluate("getComputedStyle(document.querySelector('[data-testid=park-wordmark] .f-hero')||document.querySelector('[data-testid=park-wordmark]')).fontFamily")
    assert page.get_by_test_id("park-tagline").inner_text().strip() == "swipe, match and plan playdates for your pet."
    for c in ["park-cta-create", "park-cta-near", "park-wordmark"]:
        b = page.get_by_test_id(c).bounding_box()
        assert b and b["y"] >= hero["y"] - 1 and b["y"] + b["height"] <= vh, c
    for c in ["park-cta-create", "park-cta-near"]:
        assert hit_ok(page, c) == "ok", c
    ids = pet_ids(page)
    assert sorted(ids) == sorted(MOB if m else ALL), ids
    if theme == "light":
        assert visible_count(page, ".park-sun") == 1 and visible_count(page, ".park-cloud") >= 2
        assert visible_count(page, ".tw-star") == 0
    else:
        assert page.evaluate("[...document.querySelectorAll('.scene-moon')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&getComputedStyle(e).display!=='none'}).length") == 0 and visible_count(page, ".tw-star") > 10 and visible_count(page, ".firefly") > 3
        assert visible_count(page, ".park-sun") == 0
        glow = page.evaluate("(()=>{const g=getComputedStyle(document.querySelector('.pk-glow'));return g.opacity+'|'+g.display+'|'+g.backgroundImage.slice(0,40)})()")
        print("glow", glow)
    print("cta colors", page.evaluate("['park-cta-create','park-cta-near'].map(t=>getComputedStyle(document.querySelector(`[data-testid=${t}]`)).backgroundColor)"))
    page.screenshot(path=f"{SHOTS}/look_{theme}_{width}.jpg", quality=40, type="jpeg")
    assert not errs, errs
    ctx.close()


@pytest.mark.parametrize("cta,dest", [("park-cta-create", "/create"), ("park-cta-near", "/swipe")])
def test_cta_nav(browser, cta, dest):
    ctx, page, _ = open_page(browser)
    page.get_by_test_id(cta).click()
    page.wait_for_url(f"**{dest}*", timeout=10000)
    ctx.close()


# --- behaviours
def test_behaviours(browser):
    ctx, page, errs = open_page(browser, 1440)
    assert page.locator("[data-park-pet=mango]").get_attribute("data-anim") == "nap"
    assert page.locator("[data-park-pet=mochi]").get_attribute("data-anim") == "nap"
    assert page.locator("[data-park-pet=kiwi]").get_attribute("data-state") == "perch"
    a = {i: sim(page, i) for i in ["biscuit", "toast", "pepper", "shelly"]}
    page.wait_for_timeout(6000)
    b = {i: sim(page, i) for i in ["biscuit", "toast", "pepper", "shelly"]}
    moved = [i for i in ["biscuit", "toast", "pepper"] if abs(a[i]["x"] - b[i]["x"]) + abs(a[i]["y"] - b[i]["y"]) > 5]
    assert moved, (a, b)
    dx = abs(b["shelly"]["x"] - a["shelly"]["x"])
    print("tortoise dx in 6s", dx, "dogs moved", moved)
    assert 0 < dx < 120
    # parrot perch near lamp top
    lamp = page.get_by_test_id("park-lamp").bounding_box()
    par = page.locator("[data-park-pet=kiwi]").bounding_box()
    assert abs((par["x"] + par["width"] / 2) - (lamp["x"] + lamp["width"] / 2)) < 40
    assert not errs, errs
    ctx.close()


def test_hover_bubble(browser):
    ctx, page, _ = open_page(browser, 1440)
    page.wait_for_function("window.__park.pets.get('mango')")
    x, y = center(page, "park-pet-mango")  # cat on bench (static so hover is reliable)
    page.mouse.move(x, y)
    page.wait_for_selector("[data-testid=park-bubble-mango]", timeout=3000)
    st = page.locator("[data-park-pet=mango]").get_attribute("data-anim")
    assert st == "look", st
    assert page.locator("[data-testid=park-bubble-mango] a").count() == 0, "bubble should have no profile link"
    assert page.get_by_test_id("park-bubble-profile-mango").count() == 0
    bio = page.get_by_test_id("park-bubble-mango").inner_text()
    assert "Mango" in bio and "do not disturb" in bio, bio
    assert page.locator("[data-park-pet=mango]").get_attribute("data-pose") == "peek"
    # hover moving dog: frozen
    page.mouse.move(5, 5); page.wait_for_timeout(700)
    assert page.get_by_test_id("park-bubble-mango").count() == 0
    # move into bubble
    page.mouse.move(x, y); page.wait_for_selector("[data-testid=park-bubble-mango]")
    bx, by = center(page, "park-bubble-mango")
    page.mouse.move(x, y - 40, steps=4); page.mouse.move(bx, by, steps=6); page.wait_for_timeout(800)
    assert page.get_by_test_id("park-bubble-mango").count() == 1, "bubble closed while moving into it"
    page.mouse.move(5, 5); page.wait_for_timeout(800)
    assert page.get_by_test_id("park-bubble-mango").count() == 0
    assert page.locator("[data-park-pet=mango]").get_attribute("data-pose") == "sleep"
    ctx.close()


def test_hover_dog_freezes(browser):
    ctx, page, _ = open_page(browser, 1440)
    # pick dog, put pointer on it repeatedly until hovered
    for _ in range(8):
        pt = pet_point(page, "biscuit")
        if not pt:
            page.wait_for_timeout(300); continue
        page.mouse.move(5, 5); page.mouse.move(*pt)
        page.wait_for_timeout(250)
        if page.get_by_test_id("park-bubble-biscuit").count():
            break
    assert page.get_by_test_id("park-bubble-biscuit").count() == 1
    a = sim(page, "biscuit"); page.wait_for_timeout(1500); b = sim(page, "biscuit")
    assert abs(a["x"] - b["x"]) < 1 and abs(a["y"] - b["y"]) < 1, (a, b)
    ctx.close()


def pet_point(page, pid):
    """a viewport point whose top-most element belongs to pet pid"""
    return page.evaluate(f"""(()=>{{const r=document.querySelector('[data-testid=park-pet-{pid}]').getBoundingClientRect();
      for(const fy of [.5,.35,.65,.25,.75])for(const fx of [.5,.35,.65,.25,.75]){{const x=r.x+r.width*fx,y=r.y+r.height*fy;const e=document.elementFromPoint(x,y);
      if(e&&e.closest('[data-park-pet]')?.dataset.parkPet==='{pid}')return [x,y];}}return null}})()""")


def grass_point(page):
    return page.evaluate("""(()=>{const h=document.querySelector('[data-testid=park-hero]').getBoundingClientRect();
      for(const fy of [.8,.75,.85,.7])for(const fx of [.5,.3,.6,.4,.7,.2,.8]){const x=h.x+h.width*fx,y=h.y+h.height*fy;const e=document.elementFromPoint(x,y);
      if(e&&e.dataset.testid==='park-grass')return [x,y];}return null})()""")


def drag(page, frm, to, steps=12):
    page.mouse.move(*frm); page.mouse.down()
    page.mouse.move(frm[0] + 10, frm[1] + 4, steps=2)
    page.mouse.move(*to, steps=steps); page.mouse.up()


def test_drag_boop(browser):
    ctx, page, errs = open_page(browser, 1440)
    tgt = center(page, "park-pet-mango")
    page.mouse.move(*pet_point(page, "biscuit")); page.mouse.down()
    page.mouse.move(tgt[0] - 60, tgt[1], steps=4)
    page.wait_for_timeout(50)
    assert page.locator("[data-park-pet=biscuit]").get_attribute("data-pose") == "jump", "dragged dog should use jump pose"
    page.mouse.move(tgt[0], tgt[1] + 10, steps=6); page.mouse.up()
    page.wait_for_selector("[data-testid=park-boop-heart]", timeout=3000)
    say = page.evaluate("[...document.querySelectorAll('.pp-say[data-on=\"1\"]')].map(e=>e.textContent)")
    assert "boop!" in say, say
    assert page.get_by_test_id("park-boop-card").count() == 0
    page.screenshot(path=f"{SHOTS}/boop.jpg", quality=40, type="jpeg")
    page.wait_for_selector("[data-testid=park-boop-heart]", state="detached", timeout=5000)
    assert page.get_by_test_id("park-boop-card").count() == 0
    assert hit_ok(page, "park-cta-create") == "ok"
    assert not errs, errs
    ctx.close()


def test_frisbee(browser):
    ctx, page, errs = open_page(browser, 1440)
    assert page.get_by_test_id("park-frisbee-hint").is_visible()
    x, y = center(page, "park-frisbee")
    page.mouse.move(x, y); page.mouse.down()
    assert fr(page)["state"] == "held"
    for i in range(1, 7):
        page.mouse.move(x - 40 * i, y - 30 * i); page.wait_for_timeout(16)
    page.mouse.up()
    f = fr(page); print("after release", f)
    assert f["state"] == "fly" and f["loose"]
    page.wait_for_timeout(250)
    states = page.evaluate("['biscuit','toast','pepper'].map(i=>window.__park.pets.get(i).state)")
    assert states.count("chase") >= 2, states
    say = page.evaluate("[...document.querySelectorAll('.pp-say[data-on=\"1\"]')].map(e=>e.textContent)")
    assert "*opens one eye*" in say, say
    page.wait_for_timeout(300)
    assert page.get_by_test_id("park-frisbee-hint").count() == 0
    assert page.evaluate("localStorage.getItem('sniffr_frisbee_thrown')") == "1"
    seen = set(); jumped = False
    end = time.time() + 20
    page.mouse.move(700, 760)
    while time.time() < end:
        f = fr(page); seen.add(f["state"])
        if f["catcher"]:
            jumped = jumped or sim(page, f["catcher"])["z"] > 5
        if "carried" in seen and f["state"] == "rest":
            break
        page.wait_for_timeout(100)
    print("states seen", seen, "jump", jumped, "final", f)
    assert "carried" in seen
    assert f["state"] == "rest" and not f["loose"]
    assert abs(f["gx"] - 700) < 140, f  # dropped near the cursor
    assert not errs, errs
    ctx.close()


def test_frisbee_keyboard_and_hint_persist(browser):
    ctx, page, _ = open_page(browser, 1440)
    page.get_by_test_id("park-frisbee").focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(50)
    assert fr(page)["state"] in ("fly", "ground")
    page.reload(); page.wait_for_selector("[data-testid^=park-pet-]"); page.wait_for_timeout(800)
    assert page.get_by_test_id("park-frisbee-hint").count() == 0
    ctx.close()


def far_grass_point(page):
    """grass point far (>300px) from every dog"""
    return page.evaluate("""(()=>{const h=document.querySelector('[data-testid=park-hero]').getBoundingClientRect();const P=window.__park;
      const dogs=['biscuit','toast','pepper'].map(i=>P.pets.get(i));let best=null,bd=0;
      for(const fy of [.75,.8,.85])for(let fx=.05;fx<.96;fx+=.05){const x=h.x+h.width*fx,y=h.y+h.height*fy;const e=document.elementFromPoint(x,y);
        if(!e||e.dataset.testid!=='park-grass')continue;const d=Math.min(...dogs.map(p=>Math.hypot(p.x-(x-h.x),p.y-(y-h.y))));if(d>bd){bd=d;best=[x,y];}}
      return best})()""")


def test_grass_mouse_moved_away(browser):
    """click grass then move the mouse off the scene: dog runs over with paw prints and says sniff sniff"""
    ctx, page, errs = open_page(browser, 1440)
    tx, ty = far_grass_point(page)
    page.mouse.click(tx, ty)
    page.wait_for_timeout(60)
    st = page.evaluate("['biscuit','toast','pepper'].map(i=>window.__park.pets.get(i).state)")
    assert "goto" in st, st
    page.mouse.move(5, 120)
    page.wait_for_function("document.querySelectorAll('.park-print').length>0", timeout=6000)
    page.wait_for_function("[...document.querySelectorAll('.pp-say[data-on=\"1\"]')].some(e=>e.textContent==='sniff sniff')", timeout=12000)
    assert not errs, errs
    ctx.close()


def test_grass_mouse_stays(browser):
    """realistic: mouse stays where the user clicked. dog should still reach the spot and sniff (not freeze in hover/look)"""
    ctx, page, errs = open_page(browser, 1440)
    tx, ty = far_grass_point(page)
    page.mouse.click(tx, ty)
    page.wait_for_timeout(60)
    gd = [i for i in ['biscuit', 'toast', 'pepper'] if page.evaluate(f"window.__park.pets.get('{i}').state") == 'goto'][0]
    ok = False
    for _ in range(60):
        page.wait_for_timeout(200)
        if page.evaluate("[...document.querySelectorAll('.pp-say[data-on=\"1\"]')].some(e=>e.textContent==='sniff sniff')"):
            ok = True; break
    info = page.evaluate(f"(()=>{{const p=window.__park.pets.get('{gd}');return {{state:p.state,hover:!!p.hover,x:p.x,y:p.y,spot:p.spot}}}})()")
    bubble = page.get_by_test_id(f"park-bubble-{gd}").count()
    assert ok, f"dog {gd} never sniffed with cursor resting at click point: {info}, bubble open={bubble}"
    ctx.close()


def test_grass_near_dog_mouse_stays(browser):
    """click grass ~70px beside a dog with the cursor left there: dog should reach spot + sniff (bug: freezes in hover)"""
    ctx, page, errs = open_page(browser, 1440)
    pt = page.evaluate("""(()=>{const h=document.querySelector('[data-testid=park-hero]').getBoundingClientRect();const P=window.__park;
      for(const id of ['biscuit','toast','pepper']){const p=P.pets.get(id);for(const dx of [90,-90,120,-120]){const x=h.x+p.x+dx,y=h.y+p.y-10;const e=document.elementFromPoint(x,y);
        if(e&&e.dataset.testid==='park-grass')return [x,y];}}return null})()""")
    assert pt
    page.mouse.move(*pt); page.mouse.down(); page.mouse.up()
    page.wait_for_timeout(60)
    gd = [i for i in ['biscuit', 'toast', 'pepper'] if page.evaluate(f"window.__park.pets.get('{i}').state") == 'goto'][0]
    ok = False
    for _ in range(40):
        page.wait_for_timeout(200)
        if page.evaluate("[...document.querySelectorAll('.pp-say[data-on=\"1\"]')].some(e=>e.textContent==='sniff sniff')"):
            ok = True; break
    info = page.evaluate(f"(()=>{{const p=window.__park.pets.get('{gd}');return {{state:p.state,hover:!!p.hover,x:p.x,y:p.y,spot:p.spot}}}})()")
    assert ok, f"dog {gd} froze before sniffing: {info} bubble={page.get_by_test_id(f'park-bubble-{gd}').count()}"
    ctx.close()


def test_keyboard(browser):
    ctx, page, _ = open_page(browser, 1440)
    reached = set()
    for _ in range(40):
        page.keyboard.press("Tab")
        t = page.evaluate("document.activeElement?.dataset?.testid||''")
        if t.startswith("park-pet-"):
            reached.add(t[9:])
        if len(reached) == 8:
            break
    assert reached == set(ALL), reached
    page.get_by_test_id("park-pet-cotton").focus()
    page.keyboard.press("Enter")
    page.wait_for_selector("[data-testid=park-bubble-cotton]", timeout=2000)
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    assert page.get_by_test_id("park-bubble-cotton").count() == 0
    ctx.close()


@pytest.mark.parametrize("width", [390, 1440])
def test_reduced(browser, width):
    m = width == 390
    ctx, page, errs = open_page(browser, width, mobile=m, reduced=True)
    assert page.get_by_test_id("park-hero").get_attribute("data-reduced") == "true"
    assert page.evaluate("window.__park.raf") == 0
    ids = pet_ids(page)
    a = {i: sim(page, i) for i in ids}; page.wait_for_timeout(2500); b = {i: sim(page, i) for i in ids}
    assert all(abs(a[i]["x"] - b[i]["x"]) < 0.5 for i in ids)
    assert page.get_by_test_id("park-frisbee").is_disabled()
    assert page.get_by_test_id("park-frisbee-hint").count() == 0
    if m:
        page.get_by_test_id("park-pet-mango").tap()
    else:
        x, y = center(page, "park-pet-mango"); page.mouse.move(x, y)
    page.wait_for_selector("[data-testid=park-bubble-mango]", timeout=3000)
    page.get_by_test_id("park-pet-shelly").focus(); page.keyboard.press("Enter")
    page.wait_for_selector("[data-testid=park-bubble-shelly]", timeout=3000)
    assert not errs, errs
    ctx.close()


def test_pause_offscreen(browser):
    ctx, page, _ = open_page(browser, 1440)
    assert page.evaluate("window.__park.raf") != 0
    page.evaluate("document.getElementById('frame-scroll').scrollTop=3000"); page.wait_for_timeout(700)
    assert page.evaluate("window.__park.raf") == 0
    page.evaluate("document.getElementById('frame-scroll').scrollTop=0"); page.wait_for_timeout(700)
    assert page.evaluate("window.__park.raf") != 0
    page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_timeout(200)
    assert page.evaluate("window.__park.raf") == 0
    ctx.close()


def test_visitor_pet(browser):
    pet = api("/api/pets/seed04")
    extra = f"localStorage.setItem('sniffr_active_pet', {json.dumps(json.dumps(pet))});"
    ctx, page, errs = open_page(browser, 1440, extra=extra)
    page.wait_for_selector("[data-testid=park-you-tag]", timeout=5000)
    assert "seed04" in pet_ids(page)
    page.wait_for_timeout(500)
    tag = page.get_by_test_id("park-you-tag").bounding_box()
    assert tag and tag["width"] > 0
    print("you role", sim(page, "seed04"))
    page.get_by_test_id("park-pet-seed04").focus(); page.keyboard.press("Enter")
    page.wait_for_selector("[data-testid=park-bubble-seed04]", timeout=3000)
    print("you bubble", page.get_by_test_id("park-bubble-seed04").inner_text())
    assert page.locator("[data-testid=park-bubble-seed04] a").count() == 0
    assert not errs, errs
    ctx.close()


# --- mobile touch
def touch(page, pts, hold=0):
    cdp = page.context.new_cdp_session(page)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": pts[0][0], "y": pts[0][1]}]})
    if hold:
        page.wait_for_timeout(hold)
    for x, y in pts[1:]:
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y}]}); page.wait_for_timeout(16)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_mobile_touch(browser, theme):
    ctx, page, errs = open_page(browser, 390, theme, mobile=True)
    page.get_by_test_id("park-pet-mango").tap()
    page.wait_for_selector("[data-testid=park-bubble-mango]", timeout=3000)
    page.screenshot(path=f"{SHOTS}/mobile_bubble_{theme}.jpg", quality=40, type="jpeg")
    page.get_by_test_id("park-pet-mango").tap(); page.wait_for_timeout(300)
    assert page.get_by_test_id("park-bubble-mango").count() == 0, "tap again should toggle bubble off"
    # long-press tortoise (slow) then drag onto bench cat
    s = center(page, "park-pet-shelly"); t = center(page, "park-pet-mango")
    pts = [s] + [(s[0] + (t[0] - s[0]) * k / 12, s[1] + (t[1] + 8 - s[1]) * k / 12) for k in range(1, 13)]
    touch(page, pts, hold=500)
    page.wait_for_selector("[data-testid=park-boop-heart]", timeout=3000)
    assert page.get_by_test_id("park-boop-card").count() == 0
    page.wait_for_timeout(1500)
    # swipe up from frisbee
    fx, fy = center(page, "park-frisbee")
    touch(page, [(fx, fy)] + [(fx + 6 * k, fy - 25 * k) for k in range(1, 8)])
    page.wait_for_timeout(60)
    assert fr(page)["state"] in ("fly", "ground"), fr(page)
    # ctas not covered and above bottom nav
    for c in ["park-cta-create", "park-cta-near"]:
        assert hit_ok(page, c) == "ok"
    assert not errs, errs
    ctx.close()


# --- below hero
def test_near_row_no_area(browser):
    ctx, page, _ = open_page(browser, 1440)
    page.get_by_test_id("landing-near-you").scroll_into_view_if_needed()
    assert page.get_by_test_id("near-row-need-location").is_visible()
    page.get_by_test_id("near-row-use-location").click()
    page.wait_for_selector("[data-testid=btn-location-use-gps]", timeout=4000)
    ctx.close()


@pytest.mark.parametrize("width", [390, 1440])
def test_near_row_with_area(browser, width):
    extra = "localStorage.setItem('sniffr_area', JSON.stringify({lat:12.97,lon:77.59,area:'Bengaluru',country:'IN'}));"
    ctx, page, errs = open_page(browser, width, mobile=width == 390, extra=extra)
    page.get_by_test_id("landing-near-you").scroll_into_view_if_needed()
    page.wait_for_selector("[data-testid=near-row-list], [data-testid=near-row-empty]", timeout=15000)
    assert page.get_by_test_id("near-row-list").count() == 1
    d = page.locator("[data-testid=near-row-distance]").all_inner_texts()
    print("distances", d[:12])
    assert d and not any(re.search(r"\d+\.\d+\s*km|\d+\s*m\b", x) for x in d), d
    assert not errs, errs
    ctx.close()


def test_sections(browser):
    ctx, page, errs = open_page(browser, 1440)
    page.get_by_test_id("landing-how-link").click(); page.wait_for_timeout(1200)
    hw = page.get_by_test_id("landing-how-it-works").bounding_box()
    assert 0 <= hw["y"] < 500, hw
    for i in (1, 2, 3):
        assert page.get_by_test_id(f"how-card-{i}").is_visible()
    anims = page.evaluate("['.how-peel','.how-swipe','.paw-step'].map(s=>getComputedStyle(document.querySelector(s)).animationName)")
    print("how anims", anims)
    assert all(a != "none" for a in anims), anims
    page.get_by_test_id("landing-world-peek").scroll_into_view_if_needed()
    page.wait_for_selector("[data-testid=world-peek-country]", timeout=15000)
    lb = api("/api/world/leaderboard")
    cc = lb["countries"][0]["cc"]
    assert page.get_by_test_id("world-peek-link").get_attribute("href") == f"/world?country={cc}"
    assert page.locator("[data-testid^=world-peek-pet-]").count() == min(3, len(lb["countries"][0].get("top", [])))
    assert page.evaluate("getComputedStyle(document.querySelector('.mg-spin')).animationName") != "none"
    assert page.evaluate("document.querySelector('[data-testid=world-peek-globe] .mg-land').getAttribute('d').length") > 1000
    page.get_by_test_id("landing-share-example").scroll_into_view_if_needed()
    page.wait_for_timeout(2500)
    assert "utm_source" in page.get_by_test_id("share-example-emergent").get_attribute("href")
    print("tilt", page.evaluate("getComputedStyle(document.querySelector('.share-tilt')).transform"))
    page.screenshot(path=f"{SHOTS}/share.jpg", quality=40, type="jpeg")
    page.get_by_test_id("landing-footer").scroll_into_view_if_needed()
    for l in ["near-you", "world", "matches", "make-a-profile", "emergent"]:
        assert page.get_by_test_id(f"landing-footer-{l}").is_visible(), l
    page.get_by_test_id("world-peek-link").click()
    page.wait_for_url(f"**/world?country={cc}", timeout=10000)
    assert not errs, errs
    ctx.close()


def test_intro_plays(browser):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid=intro-overlay]", timeout=15000)
    assert page.get_by_test_id("park-hero").count() == 0  # intro first
    page.get_by_test_id("intro-skip-button").click()
    page.wait_for_selector("[data-testid=park-hero]", timeout=20000)
    page.wait_for_selector("[data-testid^=park-pet-]", timeout=10000)
    assert not errs, errs
    ctx.close()


@pytest.mark.parametrize("width", [390, 1440])
@pytest.mark.parametrize("theme", ["light", "dark"])
def test_contrast(browser, theme, width):
    ctx, page, _ = open_page(browser, width, theme, mobile=width == 390)
    out = []
    for y in [0, 900, 1800, 2700, 3600, 4500]:
        page.evaluate(f"document.getElementById('frame-scroll').scrollTop={y}"); page.wait_for_timeout(1500)
    page.evaluate("document.getElementById('frame-scroll').scrollTop=0"); page.wait_for_timeout(600)
    page.add_script_tag(content=AXE)
    out = page.evaluate("""async () => {
      const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] }, resultTypes: ['violations'] });
      return r.violations.flatMap(v => v.nodes.map(n => n.target.join(' ') + ' :: ' + n.failureSummary.split('\\n').slice(1).join(' ').slice(0, 200)));
    }""")
    assert not out, out
    ctx.close()


def test_frisbee_midair_catch_rate(browser):
    """throw 5 times (mouse fling); record whether the catch happened mid-air (catchBy delay>0 => jump)"""
    ctx, page, errs = open_page(browser, 1440)
    page.evaluate("(()=>{const P=window.__park;window.__catches=[];const o=P.catchBy.bind(P);P.catchBy=(p,d)=>{window.__catches.push({id:p.id,d,fz:P.fr.z,st:P.fr.state});o(p,d)}})()")
    for n in range(5):
        page.wait_for_function("window.__park.fr.state==='rest'", timeout=25000)
        x, y = center(page, "park-frisbee")
        page.mouse.move(x, y); page.mouse.down()
        dirx = -1 if x > 720 else 1
        for i in range(1, 7):
            page.mouse.move(x + dirx * 35 * i, y - 28 * i); page.wait_for_timeout(16)
        page.mouse.up()
        page.mouse.move(720 + dirx * 200, 700)
        page.wait_for_timeout(1500)
    page.wait_for_function("window.__park.fr.state==='rest'", timeout=25000)
    c = page.evaluate("window.__catches")
    print("catches", c)
    assert len(c) >= 4
    assert any(x["d"] > 0 for x in c), f"no mid-air jump catch in {len(c)} throws: {c}"
    ctx.close()


@pytest.mark.parametrize("width", [390, 1440])
def test_nav_and_pages(browser, width):
    m = width == 390
    ctx, page, errs = open_page(browser, width, mobile=m)
    links = page.evaluate("[...document.querySelectorAll('nav a')].filter(a=>{const r=a.getBoundingClientRect();return r.width>0&&r.height>0&&r.y<window.innerHeight}).map(a=>a.getAttribute('href'))")
    print(width, "nav links", links)
    for want in ["/swipe", "/world", "/inbox"]:
        assert want in links, (want, links)
    for path, tid in [("/swipe", None), ("/world", None), ("/top", None), ("/pet/biscuit", None), ("/create", None)]:
        page.goto(BASE + path, wait_until="domcontentloaded"); page.wait_for_timeout(2500)
        txt = page.evaluate("document.body.innerText.length")
        assert txt > 50, path
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_selector("[data-testid^=park-pet-]", timeout=20000)
    page.get_by_test_id("landing-start-swiping").click()
    page.wait_for_url("**/swipe*", timeout=10000)
    assert not errs, errs
    ctx.close()


@pytest.mark.parametrize("width", [390, 1440, 1920])
def test_parrot_bubble_not_covered(browser, width):
    """parrot perches high on the lamp; its bubble + see-profile link must be visible/clickable (not under the copy layer)"""
    m = width == 390
    ctx, page, _ = open_page(browser, width, mobile=m, height=1080 if width == 1920 else None)
    if m:
        page.get_by_test_id("park-pet-kiwi").tap()
    else:
        page.get_by_test_id("park-pet-kiwi").focus(); page.keyboard.press("Enter")
    page.wait_for_selector("[data-testid=park-bubble-kiwi]", timeout=3000)
    page.wait_for_timeout(400)
    r = page.get_by_test_id("park-bubble-kiwi").bounding_box()
    print(width, "parrot bubble", r, "ctas", page.get_by_test_id("park-cta-near").bounding_box())
    assert hit_ok(page, "park-bubble-kiwi") == "ok", hit_ok(page, "park-bubble-kiwi")
    assert "Kiwi" in page.get_by_test_id("park-bubble-kiwi").inner_text()
    ctx.close()


@pytest.mark.parametrize("width", [390, 1440])
def test_boop_parrot_ctas_clickable(browser, width):
    """boop the parrot (highest pet): the boop card (z 45) must not cover the CTAs (z 40)"""
    m = width == 390
    ctx, page, _ = open_page(browser, width, mobile=m)
    s = center(page, "park-pet-shelly"); t = center(page, "park-pet-kiwi")
    if m:
        pts = [s] + [(s[0] + (t[0] - s[0]) * k / 14, s[1] + (t[1] + 8 - s[1]) * k / 14) for k in range(1, 15)]
        touch(page, pts, hold=500)
    else:
        drag(page, s, (t[0], t[1] + 8), steps=16)
    page.wait_for_selector("[data-testid=park-boop-heart]", timeout=3000)
    page.screenshot(path=f"{SHOTS}/boop_parrot_{width}.jpg", quality=40, type="jpeg")
    assert page.get_by_test_id("park-boop-card").count() == 0
    for c in ["park-cta-create", "park-cta-near"]:
        assert hit_ok(page, c) == "ok", (c, hit_ok(page, c))
    ctx.close()


# --- iteration 20: painted art, poses, sniffing
def test_assets_and_props(browser):
    for theme in ["light", "dark"]:
        ctx, page, errs = open_page(browser, 1440, theme)
        page.wait_for_timeout(1500)
        bad = page.evaluate("[...document.querySelectorAll('[data-testid=park-hero] img')].filter(i=>!i.complete||i.naturalWidth===0).map(i=>i.src)")
        assert not bad, bad
        srcs = page.evaluate("[...document.querySelectorAll('[data-testid=park-hero] img')].map(i=>new URL(i.src).pathname)")
        assert all(s.startswith('/park/') and s.endswith('.webp') for s in srcs if 'park' in s), srcs
        day = page.evaluate("getComputedStyle(document.querySelector('.park-bg.park-day-only')).display")
        night = page.evaluate("getComputedStyle(document.querySelector('.park-bg.park-night-only')).display")
        print(theme, "day", day, "night", night)
        assert (day != "none") == (theme == "light") and (night != "none") == (theme == "dark")
        for t in ["park-bench", "park-lamp", "park-tree", "park-hydrant", "park-pond", "park-bush-0"]:
            b = page.get_by_test_id(t).bounding_box(); assert b and b["width"] > 5, t
        on = page.evaluate("[...document.querySelectorAll('[data-park-pet]')].map(w=>[w.dataset.parkPet,w.querySelectorAll('img[data-on=\"1\"]').length,w.dataset.pose])")
        print(on)
        assert all(n == 1 for _, n, _ in on), on
        assert not errs, errs
        ctx.close()


def test_poses_static(browser):
    ctx, page, _ = open_page(browser, 1440)
    p = lambda i: page.locator(f"[data-park-pet={i}]").get_attribute("data-pose")
    assert p("mango") == "sleep" and p("mochi") == "sleep" and p("shelly") == "walk"
    assert p("kiwi") in ("stand", "flap") and p("cotton") in ("sit", "hop")
    page.get_by_test_id("park-pet-mochi").focus(); page.keyboard.press("Enter")
    # kitten sits on hover (mouse)
    x, y = center(page, "park-pet-mochi"); page.mouse.move(x, y); page.wait_for_timeout(300)
    print("mochi hovered pose", p("mochi"))
    assert p("mochi") == "sit"
    page.mouse.move(5, 5); page.wait_for_timeout(300)
    # observe dog/bunny/parrot pose variety over 10s
    seen = {i: set() for i in ["biscuit", "toast", "pepper", "cotton", "kiwi"]}
    for _ in range(50):
        for i in seen: seen[i].add(p(i))
        page.wait_for_timeout(200)
    print("poses seen", seen)
    assert any("run" in seen[d] for d in ["biscuit", "toast", "pepper"])
    assert "hop" in seen["cotton"]
    ctx.close()


def test_frisbee_wakes_cat(browser):
    ctx, page, _ = open_page(browser, 1440)
    page.get_by_test_id("park-frisbee").focus(); page.keyboard.press("Enter")
    page.wait_for_timeout(150)
    assert page.locator("[data-park-pet=mango]").get_attribute("data-pose") == "peek"
    page.wait_for_timeout(2300)
    assert page.locator("[data-park-pet=mango]").get_attribute("data-pose") == "sleep"
    ctx.close()


def test_dogs_sniff_nose_to_nose(browser):
    ctx, page, _ = open_page(browser, 1440)
    rec = []
    end = time.time() + 40
    while time.time() < end and not rec:
        r = page.evaluate("""(()=>{const P=window.__park;const d=['biscuit','toast','pepper'].map(i=>P.pets.get(i));
          for(const a of d)for(const b of d){if(a===b||a.state!=='sniff'||b.state!=='sniff'||a.other!==b&&b.other!==a)continue;
            return {a:a.id,b:b.id,fa:a.face,fb:b.face,dx:b.x-a.x,dy:b.y-a.y,sa:a.size,sb:b.size,pa:a.wrap.dataset.pose,pb:b.wrap.dataset.pose,
              puff:getComputedStyle(a.wrap.querySelector('.pp-puff')).display}}return null})()""")
        if r: rec.append(r)
        page.wait_for_timeout(100)
    print("sniff pair", rec)
    assert rec, "no dog-dog sniff observed in 40s"
    r = rec[0]
    assert r["fa"] == -r["fb"], r
    assert (r["fa"] > 0) == (r["dx"] > 0), "dogs not facing each other: %s" % r
    assert abs(r["dx"]) < (r["sa"] + r["sb"]) * 0.5 and abs(r["dy"]) < 6, r
    assert r["pa"] == "sniff" and r["pb"] == "sniff" and r["puff"] == "block", r
    page.screenshot(path=f"{SHOTS}/sniff_pair.jpg", quality=40, type="jpeg")
    ctx.close()


def test_frisbee_pose_jump_or_run(browser):
    ctx, page, _ = open_page(browser, 1440)
    page.evaluate("(()=>{window.__poses=new Set();const P=window.__park;const o=P.draw.bind(P);P.draw=()=>{o();P.pets.forEach(p=>{if(['chase','carry'].includes(p.state))window.__poses.add(p.state+':'+p.pose)})}})()")
    for n in range(3):
        page.wait_for_function("window.__park.fr.state==='rest'", timeout=25000)
        page.get_by_test_id("park-frisbee").focus(); page.keyboard.press("Enter")
        page.wait_for_timeout(300)
    page.wait_for_function("window.__park.fr.state==='rest'", timeout=25000)
    ps = page.evaluate("[...window.__poses]")
    print("chase/carry poses", ps)
    assert "chase:run" in ps and "carry:run" in ps
    ctx.close()
