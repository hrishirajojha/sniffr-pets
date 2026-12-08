# helper snippet (pasted into browser_automation) - generic dialog checks
async def dialog_check(page, opener_sel, dlg_sel, name):
    res = {}
    await page.focus(opener_sel)
    await page.keyboard.press("Enter")
    d = page.locator(dlg_sel)
    await d.wait_for(timeout=8000)
    await page.wait_for_timeout(500)
    res["attrs"] = await d.evaluate("e=>[e.getAttribute('role'),e.getAttribute('aria-modal'),e.getAttribute('aria-label')]")
    res["focus_inside"] = await d.evaluate("e=>e.contains(document.activeElement)")
    out = 0
    for _ in range(25):
        await page.keyboard.press("Tab")
        if not await d.evaluate("e=>e.contains(document.activeElement)"):
            out += 1
    res["tab_escapes"] = out
    res["outline"] = await page.evaluate("(()=>{const s=getComputedStyle(document.activeElement);return s.outlineStyle+' '+s.outlineWidth+' '+s.outlineColor})()")
    res["backdrop"] = await page.evaluate("(()=>{const b=document.querySelector('.modal-backdrop');if(!b)return null;const s=getComputedStyle(b);return s.backgroundColor+' | '+s.backdropFilter})()")
    await page.keyboard.press("Escape")
    await page.wait_for_timeout(700)
    res["esc_closed"] = await page.locator(dlg_sel).count() == 0
    res["focus_returned"] = await page.evaluate(f"document.activeElement && document.activeElement.matches('{opener_sel}')")
    # backdrop click
    await page.focus(opener_sel)
    await page.keyboard.press("Enter")
    await d.wait_for(timeout=8000)
    await page.wait_for_timeout(500)
    await page.mouse.click(8, 8)
    await page.wait_for_timeout(700)
    res["backdrop_closed"] = await page.locator(dlg_sel).count() == 0
    print(name, res)
    return res
