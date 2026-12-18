"""Does it run at all? One page as a phone and one as a laptop, a few seconds.

    python tests/quick.py

For while something is being made. The real tests are in smoke_test.py.
"""
import asyncio
import sys
import time

from playwright.async_api import async_playwright

from smoke_test import HOME, LAPTOP, PHONE, serve

BOX = "(s) => { const { left, top, right, bottom } = document.querySelector(s).getBoundingClientRect(); return { left, top, right, bottom }; }"
NOT_SQUARE = """() => [...document.querySelectorAll('.top .button, .bar .button')]
    .map((b) => [b.id, b.clientWidth, b.clientHeight]).filter(([, w, h]) => w !== h)"""  # without the lines between them


async def check(browser, address, device):
    page = await browser.new_page(**device)
    problems = []
    page.on("pageerror", lambda error: problems.append(f"page error: {error}"))
    page.on("console", lambda message: message.type == "error" and problems.append(f"console: {message.text}"))

    def expect(is_right, what):
        if not is_right:
            problems.append(what)

    await page.goto(address)
    await page.wait_for_selector("[data-load]", state="attached")
    await page.fill(".editor__page.is-open .editor__input", "orientationLock()\nwhile (true) { circle(W / 2, H / 2, 40); frame() }")
    await page.click("#run")
    await page.wait_for_timeout(500)
    expect((await page.text_content("#status")).startswith("running"), f"status: {await page.text_content('#status')}")
    expect(await page.is_visible("#editor"), "running hides the code")
    expect(not await page.evaluate("Boolean(document.fullscreenElement)"), "running goes to full screen")
    if device is PHONE:
        boxes = [await page.evaluate(BOX, s) for s in (".top", ".tabs", "#editor", ".bar")]
        expect(all(a["bottom"] <= b["top"] for a, b in zip(boxes, boxes[1:])), f"not one below the other: {boxes}")
        expect(all(b["left"] >= 0 and b["right"] <= 390 and b["bottom"] <= 844 for b in boxes), f"off the screen: {boxes}")
        others = await page.evaluate(NOT_SQUARE)
        expect(not others, f"not square: {others}")
        await page.tap("#open-options")
        expect(await page.is_visible("#fullscreen"), "the options do not open")
        await page.tap("#status")
        expect(not await page.is_visible("#fullscreen"), "the options do not close")
    await page.click("#logo")
    await page.wait_for_timeout(100)
    expect((await page.text_content("#status")) == "stopped", "the logo does not stop it")
    await page.close()
    return problems


async def main():
    server = serve()
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        found = await asyncio.gather(*(check(browser, f"http://localhost:{server.server_port}/{HOME}", each) for each in (PHONE, LAPTOP)))
        await browser.close()
    return [f"{name}: {problem}" for name, problems in zip(("phone", "laptop"), found) for problem in problems]


if __name__ == "__main__":
    start = time.time()
    problems = asyncio.run(main())
    print(*problems or ["ok"], f"({time.time() - start:.1f} s)", sep="\n")
    sys.exit(bool(problems))
