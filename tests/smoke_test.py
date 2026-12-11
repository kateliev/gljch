"""Headless tests for gljch. They start their own server.

    pip install -r tests/requirements.txt
    playwright install chromium
    python tests/smoke_test.py                  Chromium
    python tests/smoke_test.py firefox webkit   others, or several

Screenshots of every example go to tests/shots/.
"""
import asyncio
import json
import pathlib
import sys
import threading

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from serve import make_server  # noqa: E402

EXAMPLES = json.loads((ROOT / "app/content/examples/index.json").read_text("utf-8"))
SHOTS = ROOT / "tests" / "shots"

TESTS = []
PAGES_TESTS = []


def test(fn):
    TESTS.append(fn)
    return fn


def pages_test(fn):
    """Runs against a server that behaves like GitHub Pages (no headers)."""
    PAGES_TESTS.append(fn)
    return fn


class Gljch:
    """The page, as a user sees it."""

    def __init__(self, page, engine):
        self.page = page
        self.engine = engine

    async def open(self, url):
        await self.page.goto(url)
        await self.page.wait_for_selector("[data-load]", state="attached")
        await self.page.wait_for_timeout(800)  # the boot picture

    async def run(self, code, ms=600):
        await self.page.fill("#code", code)
        await self.page.click("#run")
        await self.page.wait_for_timeout(ms)

    async def status(self):
        return (await self.page.text_content("#status")).strip()

    async def code(self):
        return await self.page.input_value("#code")

    async def esc(self):
        await self.page.keyboard.press("Escape")
        await self.page.wait_for_timeout(100)

    async def pixel(self, x, y):
        return await self.page.evaluate(
            "([x, y]) => [...document.querySelector('#screen').getContext('2d').getImageData(x, y, 1, 1).data]",
            [x, y],
        )

    async def editor_style(self):
        return await self.page.evaluate(
            """() => { const e = document.querySelector('#editor');
                return { rotate: e.style.rotate, filter: e.style.filter, opacity: e.style.opacity,
                  classes: e.className, crash: !document.querySelector('#crash').hidden,
                  lifted: document.body.classList.contains('is-overwriting') }; }"""
        )


CLEAN = {"rotate": "", "filter": "", "opacity": "", "classes": "editor", "crash": False, "lifted": False}
WRECK = 'editor.tilt(9)\neditor.invert()\neditor.shake(9000)\neditor.fade(0.5)\neditor.crash("x")\nwhile (true) frame()'


def equal(got, want):
    assert got == want, f"got {got!r}, wanted {want!r}"


# --- examples and API -------------------------------------------------------

@test
async def every_example_runs(g):
    SHOTS.mkdir(parents=True, exist_ok=True)
    for i, example in enumerate(EXAMPLES):
        await g.page.evaluate(f"document.querySelector('[data-load=\"{i}\"]').click()")
        await g.page.click("#run")
        await g.page.wait_for_timeout(1000)
        status = await g.status()
        await g.page.screenshot(path=str(SHOTS / f"{g.engine}-{example['file'].removesuffix('.js')}.png"))
        assert "error" not in status, f"{example['file']}: {status}"
        await g.esc()


@test
async def every_example_file_is_listed(g):
    files = {path.name for path in (ROOT / "app/content/examples").glob("*.js")}
    equal({example["file"] for example in EXAMPLES}, files)


@test
async def reference_and_api_agree(g):
    records = json.loads((ROOT / "app/content/reference/reference.json").read_text("utf-8"))
    api = await g.page.evaluate(
        """async () => { const api = await import('/machine/api/index.js');
            return Object.entries(api).flatMap(([name, value]) =>
              typeof value === 'function' ? [name] : Object.keys(value).map((key) => `${name}.${key}`)); }"""
    )
    equal(sorted(record["name"] for record in records), sorted([*api, "W", "H", "ctx"]))


# --- running and stopping ---------------------------------------------------

@test
async def runtime_error_names_its_line(g):
    await g.run('print("hi")\nfoo()')
    status = await g.status()
    assert "foo" in status, status
    if g.engine != "webkit":  # Safari does not say where
        assert "line 2" in status, status


@test
async def syntax_error_names_its_line(g):
    await g.run('print("hi")\n\nlet x = = 2\nprint("bye")', 1500)
    status = await g.status()
    assert "syntax error" in status, status
    if g.engine != "webkit":
        assert "line 3" in status, status


@test
async def a_forever_loop_does_not_freeze_the_page(g):
    await g.run("while (true) {}")
    equal(await g.page.evaluate("1 + 1"), 2)
    await g.esc()
    equal(await g.status(), "stopped")


@test
async def a_flood_does_not_freeze_the_page(g):
    for line in ["beep()", "editor.invert()", "wait(0)", "write('x')"]:
        await g.run(f"while (true) {line}")
        took = await g.page.evaluate(
            "async () => { const t = performance.now(); await new Promise(requestAnimationFrame); return performance.now() - t; }"
        )
        assert took < 1000, f"{line}: next frame took {took:.0f} ms"
        await g.esc()
        equal(await g.status(), "stopped")


@test
async def run_again_replaces_the_program(g):
    await g.run('while (true) { cls("red"); frame() }', 300)
    await g.run('while (true) { cls("blue"); frame() }', 500)
    equal(await g.pixel(5, 5), [0, 0, 255, 255])
    await g.esc()


@test
async def the_mess_stays_between_runs(g):
    await g.run('cls("red")')
    await g.run('color("blue")\nrect(0, 0, 20, 20)')
    equal(await g.pixel(5, 5), [0, 0, 255, 255])
    equal(await g.pixel(50, 200), [255, 0, 0, 255])


@test
async def animation_does_not_flicker(g):
    # A finished picture is white at the corner. Black would be a half-drawn one.
    await g.run('while (true) { cls(); for (let i = 0; i < 3000; i++) plot(400, 400); color("white"); rect(0, 0, 20, 20); color("red"); frame() }')
    dark = await g.page.evaluate(
        """async () => { const ctx = document.querySelector('#screen').getContext('2d'); let dark = 0;
            for (let i = 0; i < 60; i++) { await new Promise(requestAnimationFrame);
              if (ctx.getImageData(5, 5, 1, 1).data[0] < 255) dark++; } return dark; }"""
    )
    equal(dark, 0)
    await g.esc()


@test
async def wait_really_waits(g):
    await g.run("const t = time()\nwait(300)\nthrow time() - t", 900)
    took = float((await g.status()).split()[-1])
    assert 0.29 < took < 0.45, took


@test
async def programs_draw_with_the_raster_font(g):
    await g.run("throw [...fonts].some((f) => /Press Start 2P/.test(f.family) && f.status === 'loaded')")
    assert (await g.status()).endswith("true"), await g.status()


# --- the editor -------------------------------------------------------------

@test
async def a_program_cannot_change_the_code(g):
    for code in ["source().replace('a', 'b')\neditor.glitch(100)", "document.body.remove()", "postMessage({ type: 'code', code: 'x' })"]:
        await g.run(code, 300)
        equal(await g.code(), code)


@test
async def the_code_block_is_centred(g):
    for width, height in [(1280, 800), (390, 844)]:
        await g.page.set_viewport_size({"width": width, "height": height})
        box = await g.page.locator(".prompt").bounding_box()
        assert abs(box["x"] + box["width"] / 2 - width / 2) < 2, box
        assert abs(box["y"] + box["height"] / 2 - height / 2) < 2, box


@test
async def long_code_scrolls_inside_the_block(g):
    await g.page.fill("#code", "\n".join(f"print({i})  // {'long ' * 60}" for i in range(200)))
    run = await g.page.locator("#run").bounding_box()
    assert run["y"] + run["height"] < g.page.viewport_size["height"], run
    await g.page.evaluate("document.querySelector('#code').scrollTo(99999, 99999)")
    await g.page.wait_for_timeout(100)
    text, shown = await g.page.evaluate(
        "['#code', '.editor__code'].map((s) => { const e = document.querySelector(s); return [e.scrollLeft, e.scrollTop]; })"
    )
    assert max(abs(a - b) for a, b in zip(text, shown)) <= 1, (text, shown)


@test
async def loading_an_example_can_be_undone(g):
    await g.page.fill("#code", "my precious program")
    await g.page.evaluate("document.querySelector('[data-load=\"2\"]').click()")
    assert "blend" in await g.code()
    await g.page.focus("#code")
    await g.page.keyboard.press("Control+z")
    equal(await g.code(), "my precious program")


# --- saving and loading -----------------------------------------------------

@test
async def save_and_load_round_trip(g):
    code = 'print("здравей")\n\tcls()\n'
    await g.page.evaluate("delete window.showSaveFilePicker")  # its dialog cannot be driven from here
    await g.page.fill("#code", code)
    async with g.page.expect_download() as download:
        await g.page.keyboard.press("Control+s")
    download = await download.value
    equal(download.suggested_filename, "name.js")
    saved = pathlib.Path(await download.path())
    equal(saved.read_bytes().decode("utf-8"), code)

    await g.page.fill("#code", "something else")
    await load(g, "mine.js", saved.read_bytes())
    equal(await g.code(), code)
    equal(await g.page.input_value("#title"), "mine.js")
    await g.page.focus("#code")
    await g.page.keyboard.press("Control+z")
    equal(await g.code(), "something else")


@test
async def a_saved_program_keeps_its_name(g):
    await g.page.evaluate("delete window.showSaveFilePicker")
    await load(g, "mine.js", b"cls()")
    async with g.page.expect_download() as download:
        await g.page.click("#save")
    equal((await download.value).suggested_filename, "mine.js")


@test
async def loading_stops_what_is_running(g):
    await g.run("while (true) {}")
    await load(g, "mine.js", b"cls()")
    assert "loaded" in await g.status(), await g.status()


async def load(g, name, data):
    async with g.page.expect_file_chooser() as chooser:
        await g.page.click("#load")
    await (await chooser.value).set_files({"name": name, "mimeType": "text/javascript", "buffer": data})
    await g.page.wait_for_function("name => document.querySelector('#title').value.endsWith(name)", arg=name)


# --- the window -------------------------------------------------------------

@test
async def the_window_is_960_by_600(g):
    box = await g.page.locator(".prompt").bounding_box()
    equal((box["width"], box["height"]), (960, 600))


@test
async def the_bar_fits_at_every_width(g):
    for width in [340, 375, 700, 800, 1100, 1280, 1920]:
        await g.page.set_viewport_size({"width": width, "height": 800})
        for _ in range(2):
            await g.page.wait_for_timeout(50)
            run = await g.page.locator("#run").bounding_box()
            box = await g.page.locator(".prompt").bounding_box()
            assert run["x"] + run["width"] < box["x"] + box["width"], f"{width}: {run} in {box}"
            if width >= 1100:
                await g.page.keyboard.press("F1")  # help open takes room too


# --- Screen overwrite -------------------------------------------------------

@test
async def without_overwrite_effects_are_ignored(g):
    await g.run(WRECK)
    equal(await g.editor_style(), CLEAN)
    await g.esc()


@test
async def overwrite_wrecks_and_esc_restores(g):
    await g.page.fill("#code", WRECK)
    await g.page.keyboard.press("F2")
    await g.page.keyboard.press("Control+Enter")
    await g.page.wait_for_timeout(600)
    wrecked = await g.editor_style()
    assert wrecked["crash"] and wrecked["lifted"] and wrecked["rotate"], wrecked
    await g.esc()
    equal(await g.editor_style(), CLEAN)
    equal(await g.code(), WRECK)


@test
async def tapping_a_crash_ends_it(g):
    await g.page.click("#overwrite")
    await g.run(WRECK)
    await g.page.click("#crash")
    equal(await g.editor_style(), CLEAN)


@test
async def typing_restores_after_the_program_ends(g):
    await g.page.click("#overwrite")
    await g.run("editor.tilt(9)\neditor.invert()")
    assert (await g.editor_style())["lifted"]
    await g.page.focus("#code")
    await g.page.keyboard.type("x")
    equal(await g.editor_style(), CLEAN)


@test
async def keys_work(g):
    await g.page.keyboard.press("F1")
    assert await g.page.is_visible("#help")
    await g.page.keyboard.press("F1")
    assert not await g.page.is_visible("#help")
    await g.page.keyboard.press("Control+Shift+KeyH")
    assert not await g.page.is_visible("#code")
    await g.esc()
    assert await g.page.is_visible("#code")


# --- the way GitHub Pages serves it -----------------------------------------

@pages_test
async def pages_becomes_isolated_and_works_offline(g):
    await g.page.wait_for_function("crossOriginIsolated", timeout=10000)
    await g.page.wait_for_selector("[data-load]", state="attached")
    await g.page.wait_for_timeout(1500)
    await g.run('cls("red")')
    equal(await g.pixel(5, 5), [255, 0, 0, 255])
    await g.offline()
    await g.page.reload()
    await g.page.wait_for_selector("[data-load]", state="attached")
    await g.page.wait_for_timeout(1500)
    await g.run('cls("blue")', 1500)
    equal(await g.status(), "ready")
    equal(await g.pixel(5, 5), [0, 0, 255, 255])
    await programs_draw_with_the_raster_font(g)


# ----------------------------------------------------------------------------

def serve(**options):
    server = make_server(quiet=True, **options)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


async def run_tests(playwright, engine):
    failures = 0
    browser = await getattr(playwright, engine).launch()
    for tests, like_pages in [(TESTS, False), (PAGES_TESTS, True)]:
        for fn in tests:
            server = serve(like_pages=like_pages)
            context = await browser.new_context(viewport={"width": 1280, "height": 800})
            page = await context.new_page()
            problems = []
            page.on("pageerror", lambda error: problems.append(f"page error: {error}"))
            g = Gljch(page, engine)

            async def offline():
                server.shutdown()
                server.server_close()
            g.offline = offline

            try:
                await g.open(f"http://localhost:{server.server_port}/")
                await fn(g)
            except Exception as error:  # noqa: BLE001 - reported below
                problems.append(f"{type(error).__name__}: {error}")
            await context.close()
            await offline()
            print(f"{engine:9} {'FAIL' if problems else 'ok  '} {fn.__name__}", *problems, sep="\n          " if problems else " ", flush=True)
            failures += bool(problems)
    await browser.close()
    return failures


async def main(engines):
    async with async_playwright() as playwright:
        return sum([await run_tests(playwright, engine) for engine in engines])


if __name__ == "__main__":
    sys.exit(1 if asyncio.run(main(sys.argv[1:] or ["chromium"])) else 0)
