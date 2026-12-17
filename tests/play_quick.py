"""Does play-html work at all? A laptop and a phone, a few seconds each.

    python tests/play_quick.py

The page follows the code, suggestions come up, links between pages and frames
work, nothing in a page runs scripts, and a site saves as a zip.
"""
import asyncio
import io
import sys
import time
import zipfile

from playwright.async_api import async_playwright

from smoke_test import LAPTOP, PHONE, serve

CODE = ".editor__page.is-open .editor__input"


async def check(browser, address, device):
    context = await browser.new_context(**device, accept_downloads=True)
    page = await context.new_page()
    problems = []
    page.on("pageerror", lambda error: problems.append(f"page error: {error}"))
    page.on("console", lambda message: message.type == "error" and "404" not in message.text and "Blocked script" not in message.text and problems.append(f"console: {message.text}"))

    def expect(is_right, what):
        if not is_right:
            problems.append(what)

    async def status():
        return await page.text_content("#status")

    async def wait_for(what, test, timeout=3000):
        end = time.time() + timeout / 1000
        while time.time() < end:
            if await test():
                return True
            await page.wait_for_timeout(50)
        problems.append(what)
        return False

    shown = page.frame_locator("#page")

    # A mark on the page's window: a reload takes it away.
    async def mark():
        await page.evaluate("document.querySelector('#page').contentWindow.mark = 1")

    async def is_marked():
        return await page.evaluate("document.querySelector('#page').contentWindow.mark === 1")

    async def is_fresh():
        """The page on the screen is exactly what its code makes."""
        return await page.evaluate("""(code) => {
            const fresh = new DOMParser().parseFromString(code, 'text/html');
            return document.querySelector('#page').contentDocument.documentElement.outerHTML === fresh.documentElement.outerHTML; }""",
            await page.locator(CODE).input_value())

    async def heading():
        return await shown.locator("h1").first.text_content(timeout=1000) if await shown.locator("h1").count() else None

    await page.goto(address + "play-html/")
    await page.wait_for_selector(".tab.is-open", timeout=10000)
    expect(not await page.evaluate("crossOriginIsolated"), "the editor is still isolated: pages cannot be shown")
    await wait_for("the first page does not show", lambda: _is(heading(), "Hello, web!"))
    expect((await status()).startswith("live"), f"status: {await status()}")

    # The page follows the code, in place: it is not loaded again.
    code = page.locator(CODE)
    text = await code.input_value()
    await mark()
    await code.fill(text.replace("Hello, web!", "Hi there"))
    await wait_for("the page does not follow the code", lambda: _is(heading(), "Hi there"))
    expect(await is_marked(), "typing loaded the page again")
    expect(await is_fresh(), "the changed page is not what its code makes")

    # A hint for a tag that is not closed
    await code.fill(text.replace("<b>right now</b>", "<b>right now"))
    await wait_for(f"no hint for an open <b>: {await status()}", lambda: _has(status(), "<b> is not closed"))
    await code.fill(text)

    # Suggestions
    if device is LAPTOP:
        await code.click()
        await page.keyboard.press("Control+End")
        await page.keyboard.type("<h")
        expect(await page.is_visible("#complete"), "no suggestions after <h")
        await page.keyboard.press("Enter")
        expect((await code.input_value()).rstrip().endswith("<h1></h1>"), f"Enter did not put in <h1></h1>: {(await code.input_value())[-30:]!r}")
        await page.keyboard.type("x")
        await page.keyboard.press("End")
        await page.keyboard.type(' <p style="col')
        expect("color" in await page.text_content("#complete"), "no CSS in style=\"\"")
        await page.keyboard.press("Tab")
        expect((await code.input_value()).rstrip().endswith('<p style="color: ;'), f"Tab did not put in color: {(await code.input_value())[-30:]!r}")
        await page.keyboard.press("Escape")
        await code.fill(text)

    # No scripts, in any form
    await code.fill(text.replace("</body>", '<script>document.body.dataset.ran = 1</script><img src="x" onerror="document.body.dataset.ran = 2" alt=""></body>'))
    await page.wait_for_timeout(600)
    ran = await page.evaluate("document.querySelector('#page').contentDocument.body?.dataset.ran")
    expect(ran is None, f"a script ran in the page: {ran}")
    await code.fill(text)

    # A link to a page that is not there, then is
    await page.wait_for_timeout(400)
    await page.keyboard.press("Control+Shift+H")
    expect(not await page.is_visible("#editor"), "Ctrl+Shift+H does not hide the code")
    await shown.locator("a").first.click()
    await wait_for("a missing page does not say 404", lambda: _has(heading(), "404"))
    await page.keyboard.press("Escape")  # in the page, which has the keys now
    expect(await page.is_visible("#editor"), "Esc in the page does not show the code")
    await page.click(".tabs__new")
    expect(await page.input_value(".tab.is-open .tab__name") == "page2.html", "the new tab is not page2.html")
    await page.locator(CODE).fill('<h1>Page two</h1><a href="index.html">back</a>')
    await wait_for("page2.html does not show", lambda: _is(heading(), "Page two"))
    await page.keyboard.press("Control+Shift+H")
    await shown.locator("a").first.click()
    await wait_for("the link back does not open index.html's tab",
                   lambda: _is(page.input_value(".tab.is-open .tab__name"), "index.html"))
    expect(not await page.is_visible("#editor"), "following a link popped up the hidden code window")

    await page.keyboard.press("Escape")

    # One-click "make <file>" from a 404 link
    await page.locator(CODE).fill('<h1>Start</h1><a href="secret-room.html">enter</a>')
    await wait_for("Start does not show", lambda: _is(heading(), "Start"))
    await page.keyboard.press("Control+Shift+H")
    await shown.locator("a").first.click()
    await wait_for("secret-room.html does not 404", lambda: _has(heading(), "404"))
    await page.keyboard.press("Escape")
    expect("make secret-room.html" in (await status() or ""), f"no make button in status: {await status()}")
    await page.click(".status__button")
    expect(await page.input_value(".tab.is-open .tab__name") == "secret-room.html", "make button did not open secret-room.html")
    await wait_for("secret-room.html is still 404 after making it", lambda: _is(heading(), None))
    await page.click('.tab:has([aria-label="Open index.html"])')
    await page.locator(CODE).fill(text)
    await wait_for("index.html did not come back", lambda: _is(heading(), "Hello, web!"))

    # X-Ray boxes (F2), Alt+click jump to tag, Ctrl+/ comment toggle, and colour swatch
    if device is LAPTOP:
        await page.keyboard.press("F2")
        outline = await page.evaluate("getComputedStyle(document.querySelector('#page').contentDocument.querySelector('h1')).outlineStyle")
        expect(outline == "dashed", f"F2 did not outline boxes: {outline}")
        expect(await is_fresh(), "F2 boxes mutated the page's HTML")
        await page.keyboard.press("F2")
        outline_off = await page.evaluate("getComputedStyle(document.querySelector('#page').contentDocument.querySelector('h1')).outlineStyle")
        expect(outline_off == "none", f"second F2 did not remove boxes: {outline_off}")

        # Alt+click on <h2> in the live page jumps to <h2> in the editor
        await page.keyboard.press("Control+Shift+H")
        await shown.locator("h2").first.click(modifiers=["Alt"])
        expect(await page.is_visible("#editor"), "Alt+click did not bring back the editor")
        selected = await page.evaluate("""() => {
            const el = document.querySelector('.editor__page.is-open .editor__input');
            return el.value.slice(el.selectionStart, el.selectionEnd); }""")
        expect(selected == "<h2>", f"Alt+click selected {selected!r} instead of '<h2>'")

        # Ctrl+/ toggles HTML comments on and off
        await page.keyboard.press("ArrowRight")
        await page.keyboard.press("Control+/")
        expect("<!-- <h2>Things I like</h2> -->" in await code.input_value(), "Ctrl+/ did not comment the line")
        await page.keyboard.press("Control+/")
        expect("<!-- <h2>" not in await code.input_value(), "second Ctrl+/ did not uncomment the line")

        # Colour swatch appears when cursor sits on a CSS colour and updates live
        at_black = (await code.input_value()).index("black") + 2
        await page.evaluate(f"""() => {{
            const el = document.querySelector('{CODE}');
            el.focus();
            el.setSelectionRange({at_black}, {at_black});
            el.dispatchEvent(new KeyboardEvent('keyup', {{ key: 'ArrowRight' }}));
        }}""")
        expect(await page.is_visible(".editor__swatch"), "no colour swatch on 'black'")
        await page.evaluate("""() => {
            const picker = document.querySelector('.editor__picker');
            picker.value = '#112233';
            picker.dispatchEvent(new Event('input'));
        }""")
        expect("#112233" in await code.input_value(), "colour picker did not update code")
        await code.fill(text)
        await wait_for("restored page did not render", lambda: _is(heading(), "Hello, web!"))

    # Pause, and Ctrl+Enter
    await page.click("#play")
    expect(await page.get_attribute("#play", "aria-pressed") == "false", "play does not pause")
    await page.locator(CODE).fill(text.replace("Hello, web!", "Not yet"))
    await page.wait_for_timeout(600)
    expect(await heading() != "Not yet", "the page changed while paused")
    await mark()
    await page.locator(CODE).press("Control+Enter")
    await wait_for("Ctrl+Enter does not show it", lambda: _is(heading(), "Not yet"))
    expect(not await is_marked(), "Ctrl+Enter did not load the page fresh")
    await page.click("#play")

    # Frames: a link in the menu opens its page in the iframe
    await page.keyboard.press("F1")
    await page.click("#tab-examples")
    await page.locator("[data-load]").nth(4).click()
    if await page.is_visible("#help"):
        await page.keyboard.press("F1")
    await wait_for("the frames example does not open", lambda: _is(page.input_value(".tab.is-open .tab__name"), "frames-site.html"))
    inner = shown.frame_locator("iframe")
    await wait_for("home.html is not in the iframe", lambda: _has(inner.locator("h1").text_content(timeout=1000), "Welcome"))
    await page.keyboard.press("Control+Shift+H")
    await shown.get_by_text("About me").click()
    await wait_for("the link does not open in the iframe", lambda: _has(inner.locator("h1").text_content(timeout=1000), "About me"))

    await page.keyboard.press("Escape")
    # Typing in the page with the iframe keeps the iframe where its link took it.
    await mark()
    frames = await page.locator(CODE).input_value()
    await page.locator(CODE).fill(frames.replace(">Home<", ">Start<"))
    await wait_for("the menu does not change", lambda: _is(shown.locator(".menu a").first.text_content(timeout=1000), "Start"))
    expect(await is_marked(), "typing loaded the frames page again")
    expect(await _has(inner.locator("h1").text_content(timeout=1000), "About me"), "typing took the iframe back to its first page")

    # Send QR dialog with a 6-file multi-page site
    await page.click("#send")
    await wait_for("send did not open", lambda: page.is_visible("#send-panel"))
    expect(await page.is_visible("#send-panel canvas"), "send did not show QR code")
    await page.keyboard.press("Escape")
    expect(not await page.is_visible("#send-panel"), "Esc did not close send dialog")

    # Every example, changed in the ways typing changes a page: each time
    # without a reload, and each time exactly what the code makes.
    if device is LAPTOP:
        count = await page.locator("[data-load]").count()
        for i in range(count):
            await page.keyboard.press("F1")
            await page.click("#tab-examples")
            await page.locator("[data-load]").nth(i).click()
            if await page.is_visible("#help"):
                await page.keyboard.press("F1")
            await page.wait_for_timeout(500)
            name = await page.input_value(".tab.is-open .tab__name")
            original = await page.locator(CODE).input_value()
            is_frameset = "<frameset" in original
            body = original.find(">", original.find("<body")) + 1 if "<body" in original else original.find("<head>")
            edits = [
                original[:body] + "\n  <p>A new one, <b>bold</b></p>" + original[body:],  # put in
                original[:body] + "\n  <p class=\"x\" style=\"color: red\">A new one</p>" + original[body:],  # attributes
                original.replace("</title>", " 2</title>").replace("<h1", "<h2", 1).replace("</h1>", "</h2>", 1),  # changed
                original,  # taken out again
            ]
            for n, edit in enumerate(edits):
                await mark()
                await page.locator(CODE).fill(edit)
                await page.wait_for_timeout(450)
                await wait_for(f"{name}, edit {n}: not what the code makes", is_fresh)
                if not is_frameset:
                    expect(await is_marked(), f"{name}, edit {n}: loaded again")

    # The whole site as a zip
    async with page.expect_download() as info:
        await page.keyboard.press("Control+Shift+S")
    download = await info.value
    names = set(zipfile.ZipFile(io.BytesIO(open(await download.path(), "rb").read())).namelist())
    expect({"index.html", "page2.html", "frames-site.html", "home.html", "about.html"} <= names, f"in the zip: {names}")

    if device is LAPTOP:
        # Load "One style, two pages" (zine.html + secret.html + style.css) and verify editing style.css repaints zine.html
        await page.keyboard.press("F1")
        await page.click("#tab-examples")
        await page.locator("article.example", has_text="One style, two pages").locator("[data-load]").click()
        if await page.is_visible("#help"):
            await page.keyboard.press("F1")
        await wait_for("zine.html did not open", lambda: _has(heading(), "NEON ZINE"))
        await page.click('.tab:has([aria-label="Open style.css"])')
        css_input = page.locator(CODE)
        css_text = await css_input.input_value()
        await css_input.fill(css_text.replace("color: gold;", "color: rgb(1, 2, 3);"))
        await wait_for("editing style.css did not repaint zine.html", lambda: _is(
            page.evaluate("getComputedStyle(document.querySelector('#page').contentDocument.querySelector('h1')).color"),
            "rgb(1, 2, 3)",
        ))

        href = await page.evaluate("""async () => {
            const { makeSiteLink } = await import('./link.js');
            const made = await makeSiteLink([
                { name: 'a.html', code: '<h1>From link</h1><a href="b.html">b</a>' },
                { name: 'b.html', code: '<h1>Second from link</h1>' },
            ]);
            return made.href;
        }""")
        fresh_ctx = await browser.new_context(**LAPTOP)
        fresh_page = await fresh_ctx.new_page()
        await fresh_page.goto(href)
        await fresh_page.wait_for_selector(".tab.is-open", timeout=10000)
        await wait_for("shared link did not render a.html",
                       lambda: _is(fresh_page.frame_locator("#page").locator("h1").first.text_content(timeout=1000), "From link"))
        expect("#s=" not in fresh_page.url, f"hash stayed in url: {fresh_page.url}")
        expect(await fresh_page.locator(".tab").count() == 2, "shared link did not open both tabs")
        await fresh_ctx.close()

    if device is PHONE:
        boxes = await page.evaluate("""() => ['.top', '.tabs', '#editor', '.bar'].map((s) => {
            const { left, top, right, bottom } = document.querySelector(s).getBoundingClientRect(); return { left, top, right, bottom }; })""")
        expect(all(b["left"] >= 0 and b["right"] <= 390 and b["bottom"] <= 844 for b in boxes), f"off the screen: {boxes}")

    await context.close()
    return problems


async def _is(value, wanted):
    try:
        return await value == wanted
    except Exception:
        return False


async def _has(value, wanted):
    try:
        return wanted in (await value or "")
    except Exception:
        return False


async def main():
    server = serve()
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        address = f"http://localhost:{server.server_port}/"
        found = await asyncio.gather(*(check(browser, address, each) for each in (PHONE, LAPTOP)))
        await browser.close()
    return [f"{name}: {problem}" for name, problems in zip(("phone", "laptop"), found) for problem in problems]


if __name__ == "__main__":
    start = time.time()
    problems = asyncio.run(main())
    print(*problems or ["ok"], f"({time.time() - start:.1f} s)", sep="\n")
    sys.exit(bool(problems))
