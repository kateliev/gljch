"""Does learn-js work at all? The first lesson, as a learner goes through it, on a
laptop and on a phone, in a few seconds.

    python tests/learn_quick.py

For while something is being made, like quick.py.
"""
import asyncio
import sys
import time

from playwright.async_api import async_playwright

from smoke_test import CODE, LAPTOP, PHONE, serve

# The tabs of the learner who is coding (learners/store.js), and gljch's own
LEARNER_TABS = """() => { const { current } = JSON.parse(localStorage.getItem('gljch.learn-js.learners'));
    return [localStorage.getItem('gljch.learn-js.tabs.' + current), localStorage.getItem('gljch.tabs')]; }"""
STEP_PASSED = "(n) => document.querySelectorAll('.learn__dot')[n]?.classList.contains('is-passed')"


async def check(browser, address, device):
    page = await browser.new_page(**device)
    problems = []
    page.on("pageerror", lambda error: problems.append(f"page error: {error}"))
    page.on("console", lambda message: message.type == "error" and problems.append(f"console: {message.text}"))

    def expect(is_right, what):
        if not is_right:
            problems.append(what)

    async def until(expression, arg=None, what="", ms=5000):
        try:
            await page.wait_for_function(expression, arg=arg, timeout=ms)
        except Exception:  # noqa: BLE001 - said below
            problems.append(what or f"never came true: {expression}")

    async def run(code=None):
        if code is not None:
            await page.fill(CODE, code)
        await page.click("#run")

    await page.goto(address + "learn-js/")
    await page.wait_for_selector("[data-start]", state="attached")
    expect(await page.title() != "", "no title")
    expect(not await page.query_selector("#link, #send, #tape, #send-panel, #tape-panel"), "link, send or tape is there")
    expect(await page.get_attribute("#open-help i", "data-icon") == "learn", "the help button is not the learn button")
    expect(await page.is_visible("#page-learn"), "the learn panel is not open")

    await page.click("[data-start='say-hello']")
    await until("() => document.querySelector('.learn__dots')", what="the lesson does not open")
    if device is PHONE:  # the panel covers the code there
        await page.click("#open-help")
    await run()
    await until(STEP_PASSED, 0, "running the first step does not pass it")

    # a number dragged to the right grows, in the code too
    if device is LAPTOP:
        await page.click(".learn__dot >> nth=2")
        chip = await page.locator(".learn__number").first.bounding_box()
        await page.mouse.move(chip["x"] + 5, chip["y"] + 5)
        await page.mouse.down()
        await page.mouse.move(chip["x"] + 125, chip["y"] + 5, steps=8)
        await page.mouse.up()
        expect("size(40)" in await page.input_value(CODE), f"dragging the number does nothing: {await page.input_value(CODE)!r}")

    # put in order: mixed up at first, and right once the lines are
    await page.click("#open-help") if device is PHONE else None
    await page.click(".learn__dot >> nth=4")
    mixed = await page.input_value(CODE)
    right = 'cls()\nsize(48)\ncolor("red")\nprint("red")\ncolor("lime")\nprint("green")\n'
    expect(mixed != right and sorted(mixed.split("\n")) == sorted(right.split("\n")), f"not mixed up: {mixed!r}")
    expect(await page.locator(".learn__card").count() == 6, "no cards to put in order")
    if device is LAPTOP:  # a card dragged to the bottom takes its line there
        first, last = page.locator(".learn__card").first, page.locator(".learn__card").last
        line = await first.get_attribute("data-line")
        box, end = await first.bounding_box(), await last.bounding_box()
        await page.mouse.move(box["x"] + 20, box["y"] + box["height"] / 2)
        await page.mouse.down()
        for y in range(1, 11):
            await page.mouse.move(box["x"] + 20, box["y"] + (end["y"] + end["height"] - box["y"]) * y / 10)
        floating = await page.evaluate("""() => [document.querySelector('.learn__card.is-lifted.shadow') !== null,
            [...document.querySelectorAll('.learn__card:not(.is-lifted)')].filter((card) => card.style.translate).length]""")
        expect(floating[0] and floating[1] == 5, f"not lifted, or the others do not make room: {floating}")
        await page.mouse.up()
        await page.wait_for_timeout(400)  # it settles first
        dragged = await page.input_value(CODE)
        expect(dragged.rstrip("\n").split("\n")[-1] == line, f"dragging does not move the line: {dragged!r}")
        await page.keyboard.press("Control+Alt+ArrowUp")
        moved = await page.input_value(CODE)
        expect(moved.rstrip("\n").split("\n")[-2] == line, f"Ctrl+Alt+Up does not move the card: {moved!r}")
    if device is PHONE:
        await page.click("#open-help")
    await run()
    await page.wait_for_timeout(300)
    expect(not await page.evaluate(STEP_PASSED, 4), "mixed-up lines pass")
    await run(right)
    await until(STEP_PASSED, 4, "the right order does not pass")

    # break it on purpose, and hear why
    await page.click("#open-help") if device is PHONE else None
    await page.click(".learn__dot >> nth=5")
    if device is PHONE:
        await page.click("#open-help")
    await run('print("break me"\n')
    await until(STEP_PASSED, 5, "breaking it does not pass")
    if device is PHONE:
        await page.click("#open-help")
    expect("never closed" in (await page.text_content(".learn__explain") or "") or "missing" in (await page.text_content(".learn__explain") or ""),
           f"no plain words for the error: {await page.text_content('.learn__news')}")

    tabs = await page.evaluate(LEARNER_TABS)
    await page.wait_for_timeout(500)
    tabs = await page.evaluate(LEARNER_TABS)
    expect(tabs[0] and not tabs[1], f"the tabs are not kept apart from gljch's: {tabs}")

    # a keeper goes to gljch, into a tab of its own there
    if device is LAPTOP:
        await page.click("[data-map]")
        await page.click("[data-jump='paint-it'], [data-start='paint-it']")
        await page.click(".learn__dot >> nth=-1")
        await page.click("[data-keep='gljch']")
        kept = await page.evaluate("JSON.parse(localStorage.getItem('gljch.tabs'))")
        expect(kept and kept["programs"][kept["active"]]["name"].startswith("paint-it"), f"not in gljch's tabs: {kept}")
        expect(await page.is_visible("a[href='../play-js/']"), "no way to gljch")
    await page.close()
    return problems


async def main():
    server = serve()
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        address = f"http://localhost:{server.server_port}/"
        found = await asyncio.gather(*(check(browser, address, each) for each in (PHONE, LAPTOP)))
        await browser.close()
    server.shutdown()
    for device, problems in zip(("phone", "laptop"), found):
        for problem in problems:
            print(f"{device}: {problem}")
    return not any(found)


if __name__ == "__main__":
    start = time.perf_counter()
    ok = asyncio.run(main())
    print("ok" if ok else "FAILED", f"({time.perf_counter() - start:.1f} s)")
    sys.exit(0 if ok else 1)
