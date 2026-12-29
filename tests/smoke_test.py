"""Headless tests for gljch. They start their own server.

    pip install -r tests/requirements.txt
    playwright install chromium
    python tests/smoke_test.py                  Chromium
    python tests/smoke_test.py firefox webkit   others, or several
    python tests/smoke_test.py tab bracket      only the tests with these words in their names
    python tests/smoke_test.py --jobs 1         one at a time; normally several run at once

Screenshots of every example go to tests/shots/.
"""
import argparse
import asyncio
import base64
import hashlib
import http.server
import itertools
import json
import os
import pathlib
import re
import shutil
import sys
import tempfile
import threading

from playwright.async_api import Error as PlaywrightError, async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from serve import make_server  # noqa: E402
from pages import PAGES  # noqa: E402

EXAMPLES = json.loads((ROOT / "app/interface/content/examples/index.json").read_text("utf-8"))
SHOTS = ROOT / "tests" / "shots"
ENGINES = ["chromium", "firefox", "webkit"]
HOME = "play-js/"  # where gljch is, below the top of the site
LAPTOP = {"viewport": {"width": 1280, "height": 800}}
PHONE = {"viewport": {"width": 390, "height": 844}, "screen": {"width": 390, "height": 844}, "has_touch": True}

# A pretend camera and microphone, and nobody to ask
LAUNCH = {
    "chromium": {"args": ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]},
    "firefox": {"firefox_user_prefs": {"media.navigator.streams.fake": True, "media.navigator.permission.disabled": True}},
}
JOBS = 4  # tests at once: as many as GitHub's machines have processors

CODE = ".editor__page.is-open .editor__input"
NAME = ".tab.is-open .tab__name"

TESTS = []
PAGES_TESTS = []
PHONE_TESTS = []


def test(fn):
    if fn not in TESTS:
        TESTS.append(fn)
    return fn


def phone_test(fn):
    """Runs on a small touch screen, held upright."""
    PHONE_TESTS.append(fn)
    return test(fn)


def pages_test(fn):
    """Runs against a server that behaves like GitHub Pages (no headers)."""
    PAGES_TESTS.append(fn)
    return test(fn)


# What is at a spot of the picture: both its layers, without the interface
LOOK = """([x, y]) => { const look = (x, y) => { const ctx = new OffscreenCanvas(1, 1).getContext('2d');
    for (const id of ['screen', 'paint']) ctx.drawImage(document.getElementById(id), -x, -y);
    return [...ctx.getImageData(0, 0, 1, 1).data]; }; return """


class Gljch:
    """The page, as a user sees it."""

    def __init__(self, page, engine, problems):
        self.page = page
        self.engine = engine
        self.problems = problems

    async def open(self, url):
        await self.page.goto(url)
        await self.page.wait_for_selector("[data-load]", state="attached")
        await self.page.wait_for_timeout(800)  # the boot picture

    async def run(self, code, ms=600):
        await self.page.fill(CODE, code)
        await self.page.click("#run")
        await self.page.wait_for_timeout(ms)

    async def until(self, expression, arg=None, timeout=30000):
        """Waits until it is true in the page. Playwright's own way needs eval(), which the page forbids."""
        end = asyncio.get_running_loop().time() + timeout / 1000
        while asyncio.get_running_loop().time() < end:
            try:
                if await self.page.evaluate(expression, arg):
                    return
            except PlaywrightError:  # the page is just loading again
                pass
            await asyncio.sleep(0.03)
        raise AssertionError(f"never came true: {expression}")

    async def ended(self):
        """Waits until the program has ended by itself."""
        await self.until("document.querySelector('#status').textContent.trim() === 'ready'", timeout=10000)

    async def status(self):
        return (await self.page.text_content("#status")).strip()

    async def code(self):
        return await self.page.input_value(CODE)

    async def esc(self):
        await self.page.keyboard.press("Escape")
        await self.page.wait_for_timeout(100)

    async def pixel(self, x, y):
        return await self.page.evaluate(
            LOOK + "look(x, y); }",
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
    files = {path.name for path in (ROOT / "app/interface/content/examples").glob("*.js")}
    equal({example["file"] for example in EXAMPLES}, files)


@test
async def reference_and_api_agree(g):
    records = json.loads((ROOT / "app/api/reference.json").read_text("utf-8"))
    api = await g.page.evaluate(
        """async () => { const api = await import('/api/index.js');
            return Object.entries(api).flatMap(([name, value]) =>
              typeof value === 'function' ? [name] : Object.keys(value).map((key) => name === 'values' ? key : `${name}.${key}`)); }"""
    )
    equal(sorted(record["name"] for record in records), sorted([*api, "ctx"]))


@test
async def peek_shows_how_a_command_is_made(g):
    await g.page.keyboard.press("F1")
    await g.page.click("#tab-reference")
    peek = g.page.get_by_role("button", name="Peek inside circle")
    source = g.page.locator(".reference .listing", has_text="function circle(")
    assert not await source.is_visible()
    await peek.click()
    assert "ctx.arc(x, y" in await source.inner_text()
    await peek.click()
    assert not await source.is_visible()


# --- languages --------------------------------------------------------------

CONTENT = ROOT / "app/interface/content"
LANGUAGES = [path for path in (CONTENT / "languages").iterdir() if path.is_dir()]
CODE_IN_HTML = re.compile(r"<code>(.*?)</code>", re.S)
CODE_IN_WORDS = re.compile(r'"[^"]*"|[\w.]+\([^()]*(?:\([^()]*\)[^()]*)*\)|\{ [^}]* \}|--\w+')  # "quoted", calls(), { objects }, --properties
TITLE_IN_SOURCE = re.compile(r'\btitle="([^"$]+)"')


def code_in(text):
    return sorted(CODE_IN_WORDS.findall(text))


def shape_of(tree):
    return {key: shape_of(value) if isinstance(value, dict) else type(value).__name__ for key, value in tree.items()}


async def english_tips(g):
    """Every English UI tooltip in the page, its templates and its dynamic states."""
    in_files = {
        match[1]
        for path in [ROOT / "app" / HOME / "index.html", *(ROOT / "app/interface").rglob("*.js")]
        if "help" not in path.parts and "language" not in path.parts
        for match in TITLE_IN_SOURCE.finditer(path.read_text("utf-8"))
    }
    for make in PAGES.values():  # learn-js and the other made pages have tips of their own
        in_files |= {match[1] for match in TITLE_IN_SOURCE.finditer(make(ROOT / "app"))}
    in_page = await g.page.evaluate("""async () => {
        const { translateTips } = await import('/interface/language/index.js');
        const { offer } = await import('/interface/content/offer.js');
        const { permissions } = await import('/interface/content/permissions.js');
        translateTips({});
        const live = [...document.querySelectorAll('[title]')]
          .filter((el) => !el.closest('#help, [translate="no"]'))
          .map((el) => el.title);
        const senses = ['camera', 'mic'].flatMap((name) => [
          permissions[name].missing,
          ...Object.values(permissions.buttons).map((say) => say(permissions[name].name)),
        ]);
        return [...live, offer.close, ...senses];
    }""")
    return in_files | set(in_page)


@test
async def a_translation_never_changes_the_code(g):
    """Code is always English, in the help of every language too: only the words around it change."""
    english = (CONTENT / "help/guide.html").read_text("utf-8")
    english_help = json.loads((CONTENT / "help/help.json").read_text("utf-8"))
    records = json.loads((ROOT / "app/api/reference.json").read_text("utf-8"))
    summaries = {record["name"]: record["summary"] for record in records}
    groups = {record["group"] for record in records}
    notes = {example["file"]: example["note"] for example in EXAMPLES}
    tips = await english_tips(g)
    listed = re.findall(r"code: '(\w+)'", (CONTENT / "languages/index.js").read_text("utf-8"))
    equal(sorted(listed), sorted(["en", *(path.name for path in LANGUAGES)]))
    for folder in LANGUAGES:
        guide = (folder / "guide.html").read_text("utf-8")
        equal((folder.name, sorted(CODE_IN_HTML.findall(guide))), (folder.name, sorted(CODE_IN_HTML.findall(english))))
        help_words = json.loads((folder / "help.json").read_text("utf-8"))
        equal((folder.name, shape_of(help_words)), (folder.name, shape_of(english_help)))
        assert "{name}" in help_words["reference"]["peekInside"], folder.name
        equal((folder.name, sorted(CODE_IN_HTML.findall(help_words["reference"]["intro"]))),
              (folder.name, sorted(CODE_IN_HTML.findall(english_help["reference"]["intro"]))))
        reference = json.loads((folder / "reference.json").read_text("utf-8"))
        equal(set(reference["groups"]), groups)
        equal(set(reference["commands"]), set(summaries))
        for name, summary in reference["commands"].items():
            equal((folder.name, name, code_in(summary)), (folder.name, name, code_in(summaries[name])))
        examples = json.loads((folder / "examples.json").read_text("utf-8"))
        equal(set(examples), set(notes))
        for file, example in examples.items():
            equal((folder.name, file, code_in(example["note"])), (folder.name, file, code_in(notes[file])))
        translated_tips = json.loads((folder / "tips.json").read_text("utf-8"))
        equal((folder.name, set(translated_tips)), (folder.name, tips))
        for tip, said in translated_tips.items():
            assert said.strip(), (folder.name, tip)
            equal((folder.name, tip, code_in(said)), (folder.name, tip, code_in(tip)))


@test
async def the_help_and_the_tooltips_change_language(g):
    await g.page.keyboard.press("F1")
    code = await g.page.text_content("#page-examples .listing")
    await g.page.click(".help__language")
    await g.page.click('[data-language="bg"]')
    await g.until("document.querySelector('#tab-guide').textContent === 'наръчник'")
    equal(await g.page.get_attribute("#run", "title"), "Пусни (Ctrl+Enter)")
    equal(await g.page.get_attribute("#run", "aria-label"), "Run")  # what is on the buttons stays English
    equal(await g.page.text_content("#run .button__label"), "run")
    equal(await g.page.text_content("#page-examples .listing"), code)
    await g.page.click("#tab-reference")
    assert await g.page.get_by_role("button", name="Надникни в circle").is_visible()
    await g.page.click(".tabs__new")  # a tooltip that comes later is translated too
    await g.until("document.querySelector('.tab.is-open .tab__name').title === 'Щракни, за да смениш името'")
    await g.page.type(CODE, "//")  # editing the code keeps the tab's translated tooltip
    equal(await g.page.get_attribute(".tab.is-open .tab__name", "title"), "Щракни, за да смениш името")
    equal(await g.page.get_attribute(".tab:not(.is-open) .tab__name", "title"), "name.js")
    await g.page.reload()  # and it is remembered
    await g.page.wait_for_selector("[data-load]", state="attached")
    await g.until("document.querySelector('#tab-guide').textContent === 'наръчник'")
    await g.page.keyboard.press("F1")
    await g.page.click(".help__language")
    await g.page.click('[data-language="en"]')
    await g.until("document.querySelector('#tab-guide').textContent === 'guide'")
    equal(await g.page.get_attribute("#run", "title"), "Run (Ctrl+Enter)")
    equal(await g.page.get_attribute(".tab.is-open .tab__name", "title"), "Click to rename")
    equal(await g.page.get_attribute(".help__close", "title"), "Close help (F1)")


# --- learn-js: the lessons --------------------------------------------------

LEARN = ROOT / "app/learn-js/content"
JS_WORDS = set("""break case catch class const continue default delete do else false finally for function if in
    instanceof let new null of return switch this throw true try typeof undefined var void while""".split())
STEP_KINDS = re.compile(r"export const KINDS = \{([^}]+)\}")


def lessons():
    """Every lesson in course order, with the code of each step and its solution."""
    course = json.loads((LEARN / "course.json").read_text("utf-8"))
    for unit in course["units"]:
        for lesson_id in unit["lessons"]:
            folder = LEARN / "lessons" / lesson_id
            lesson = json.loads((folder / "lesson.json").read_text("utf-8"))
            for step in lesson["steps"]:
                if "example" in step:
                    step["code_text"] = (ROOT / "app/interface/content/examples" / step["example"]).read_text("utf-8")
                elif "code" in step:
                    step["code_text"] = (folder / step["code"]).read_text("utf-8")
                if "solution" in step:
                    step["solution_text"] = (folder / step["solution"]).read_text("utf-8")
            yield lesson_id, folder, lesson


def words_in_code(code):
    """The words of a program, without its strings, comments, the names after a dot,
    and the names it makes itself: `let beat` is the program's own beat, not beat()."""
    code = re.sub(r"//[^\n]*|/\*.*?\*/|\"(?:\\.|[^\"\\\n])*\"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`", " ", code, flags=re.S)
    own = set(re.findall(r"\b(?:let|const|var|function)\s+([A-Za-z_$][\w$]*)", code))
    return set(re.findall(r"(?<![\w$.])[A-Za-z_$][\w$]*", code)) - own


@test
async def a_lesson_uses_only_words_it_or_one_before_has_introduced(g):
    """Like TeachMe's term rule: never a command or a keyword the learner has not met."""
    commands = {record["name"].split(".")[0] for record in json.loads((ROOT / "app/api/reference.json").read_text("utf-8"))}
    vocabulary = commands | JS_WORDS | {"Math"}
    known, wrong = set(), []
    for lesson_id, _, lesson in lessons():
        new = set(lesson["introduces"])
        wrong += [f"{lesson_id} introduces {word}, which is no command or keyword" for word in sorted(new - vocabulary)]
        wrong += [f"{lesson_id} introduces {word} again" for word in sorted(new & known)]
        known |= new
        for i, step in enumerate(lesson["steps"], 1):
            for code in (step.get("code_text"), step.get("solution_text")):
                unknown = (words_in_code(code or "") & vocabulary) - known
                wrong += [f"{lesson_id}, step {i} uses {word} before it is introduced" for word in sorted(unknown)]
    equal(wrong, [])


def basics_pages():
    """Every page of the basics in topic order."""
    course = json.loads((LEARN / "course.json").read_text("utf-8"))
    for topic in course["basics"]:
        for page_id in topic["pages"]:
            folder = LEARN / "basics" / page_id
            yield page_id, folder, json.loads((folder / "lesson.json").read_text("utf-8"))


@test
async def every_lesson_is_whole(g):
    kinds = set(re.findall(r"\w+", STEP_KINDS.search((ROOT / "app/learn-js/learn/steps/index.js").read_text("utf-8"))[1])) - {"plain"}
    known_basics = {page_id for page_id, *_ in basics_pages()}
    wrong = []
    for lesson_id, folder, lesson in lessons():
        linked = lesson.get("basics", [])
        for basic_id in ([linked] if isinstance(linked, str) else linked):
            if basic_id not in known_basics:
                wrong.append(f"{lesson_id}: links to unknown basic {basic_id}")
        used = {step.get(key) for step in lesson["steps"] for key in ("code", "solution")}
        wrong += [f"{lesson_id}/{path.name} is not used" for path in folder.glob("*.js") if path.name not in used]
        for i, step in enumerate(lesson["steps"], 1):
            where = f"{lesson_id}, step {i}"
            kind = step["kind"]
            if kind not in kinds:
                wrong.append(f"{where}: no kind {kind}")
            if kind == "predict" and not 0 <= step.get("answer", -1) < len(step.get("choices", [])):
                wrong.append(f"{where}: the answer is not one of the choices")
            if kind == "gap" and ("___" not in step.get("code_text", "") or not step.get("words")):
                wrong.append(f"{where}: a gap needs ___ and words")
            if step.get("check") and kind in {"tweak", "gap", "fix", "write", "break"} and "solution" not in step:
                wrong.append(f"{where}: no solution")
            if not step.get("say"):
                wrong.append(f"{where}: says nothing")
    equal(wrong, [])


@test
async def every_basic_is_whole(g):
    kinds = set(re.findall(r"\w+", STEP_KINDS.search((ROOT / "app/learn-js/learn/steps/index.js").read_text("utf-8"))[1])) - {"plain"}
    pages = list(basics_pages())
    equal({page_id for page_id, *_ in pages}, {path.name for path in (LEARN / "basics").iterdir() if path.is_dir()})
    wrong = []
    for page_id, folder, page in pages:
        for key in ("title", "about"):
            if not isinstance(page.get(key), str) or not page[key].strip():
                wrong.append(f"basics/{page_id}: missing {key}")
        used = {step.get("code") for step in page["steps"] if "code" in step}
        wrong += [f"basics/{page_id}/{code} does not exist" for code in sorted(used) if not (folder / code).is_file()]
        wrong += [f"basics/{page_id}/{path.name} is not used" for path in folder.glob("*.js") if path.name not in used]
        for i, step in enumerate(page["steps"], 1):
            where = f"basics/{page_id}, step {i}"
            kind = step.get("kind")
            if kind not in kinds:
                wrong.append(f"{where}: no kind {kind}")
            if not step.get("say"):
                wrong.append(f"{where}: says nothing")
            if "choices" in step:
                choices = step["choices"]
                if not 0 <= step.get("answer", -1) < len(choices):
                    wrong.append(f"{where}: answer out of range")
                if "swapped" in step and (not 0 <= step["swapped"] < len(choices) or step["swapped"] == step.get("answer")):
                    wrong.append(f"{where}: invalid swapped")
            if kind == "sort":
                groups = step.get("groups", [])
                if len(groups) < 2 or not step.get("items") or any(not 0 <= item.get("group", -1) < len(groups) for item in step["items"]):
                    wrong.append(f"{where}: invalid sort groups or items")
            if kind == "list" and not 0 <= step.get("at", -1) < len(step.get("items", [])):
                wrong.append(f"{where}: list index out of range")
            if kind == "bug":
                lines = step.get("listing", "").splitlines()
                if not 0 <= step.get("wrong", -1) < len(lines) or not step.get("fix") or not step.get("found"):
                    wrong.append(f"{where}: invalid bug step")
            if kind == "trace":
                head, rows, options, ask = step.get("head", []), step.get("rows", []), step.get("options", []), step.get("ask", -1)
                if not (0 <= ask < len(head) and rows and len(rows) == len(options)):
                    wrong.append(f"{where}: invalid trace shape")
                elif any(len(row) != len(head) or row[ask] not in opts for row, opts in zip(rows, options)):
                    wrong.append(f"{where}: trace row answer missing from options")
    equal(wrong, [])


@test
async def a_basic_visit_keeps_the_lesson_tab(g):
    await g.page.evaluate("() => localStorage.setItem('gljch.learn-js.progress', JSON.stringify({ opened: ['say-hello', 'paint-it'] }))")
    await g.page.goto(g.page.url.split("#")[0].replace(HOME, "learn-js/"))
    await g.page.wait_for_selector("[data-start]", state="attached")
    await g.page.click("[data-start='paint-it']")
    equal(await g.page.input_value(NAME), "paint-it.js")
    # Visiting a basic with a cursor step must not eat an untouched lesson tab, and leaves it clean on return.
    await g.page.click("#page-learn [data-basic='colour-wheel']")
    await g.until("document.querySelector('#page-basics h2')?.textContent.includes('360')")
    await g.page.click("#page-basics .learn__dot >> nth=7")
    equal(await g.page.input_value(NAME), "colour-wheel.js")
    await g.page.click("#page-basics [data-finish]")
    equal(await g.page.input_value(NAME), "paint-it.js")
    tabs = await g.page.evaluate("() => [...document.querySelectorAll('.tab__name')].map((el) => el.value)")
    assert "colour-wheel.js" not in tabs, tabs
    # And an edited lesson tab comes back with the learner's edits intact.
    await g.page.fill(CODE, 'cls("orange")\n')
    await g.page.click("#page-learn [data-basic='colour-wheel']")
    await g.page.click("#page-basics .learn__dot >> nth=7")
    equal(await g.page.input_value(NAME), "colour-wheel.js")
    await g.page.click("#page-basics [data-return]")
    equal(await g.page.input_value(NAME), "paint-it.js")
    equal(await g.code(), 'cls("orange")\n')
    # The new corners-and-sizes page and radian orbit step render and pass interactively.
    basic_done = "(i) => document.querySelectorAll('#page-basics .learn__dot')[i].classList.contains('is-passed')"
    await g.page.click("#tab-basics")
    await g.page.click("[data-basic='corners-and-sizes']")
    await g.page.click("#page-basics .learn__dot >> nth=1")
    await g.page.click("#page-basics .learn__choices button:has-text('w 300, h 150')")
    await g.until(basic_done, 1, timeout=3000)
    await g.page.click("#page-basics [data-map]")
    await g.page.click("[data-basic='round-and-round']")
    await g.page.click("#page-basics .learn__dot >> nth=5")
    assert "π/2" in await g.page.text_content("#page-basics svg.board--orbit")
    # On a narrow screen (< 1100px), cursor and point steps offer peek buttons and reopen #help on pass.
    await g.page.set_viewport_size({"width": 600, "height": 800})
    await g.page.click("#page-basics .learn__dot >> nth=7")
    await g.page.click("#page-basics [data-peek-code]")
    assert await g.page.is_hidden("#help")
    await g.page.click(CODE)
    await g.page.evaluate("""() => {
        const el = document.querySelector('.editor__page.is-open .editor__input');
        const at = el.value.indexOf('sin') + 1;
        el.focus();
        el.setSelectionRange(at, at);
        el.dispatchEvent(new Event('keyup', { bubbles: true }));
    }""")
    await g.until("!document.querySelector('#help').hidden", timeout=4000)
    await g.until(basic_done, 7, timeout=3000)
    await g.page.click("#page-basics [data-map]")
    await g.page.click("[data-basic='coordinates']")
    await g.page.click("#page-basics .learn__dot >> nth=6")
    await g.page.click("#page-basics [data-peek-screen]")
    assert await g.page.is_hidden("#help")
    await g.page.mouse.click(200, 400)
    await g.until("!document.querySelector('#help').hidden", timeout=4000)
    await g.until(basic_done, 6, timeout=3000)


LEARN_LANGUAGES = [path for path in (LEARN / "languages").iterdir() if path.is_dir()]
IN_BACKTICKS = re.compile(r"`([^`]+)`")
PLACEHOLDER = re.compile(r"\{\w+\}")


def code_and_holes(text):
    """What a translation must keep as it is: `code`, calls(), "strings" and {placeholders}."""
    return sorted(IN_BACKTICKS.findall(text)) + code_in(text) + sorted(PLACEHOLDER.findall(text))


def leaves(tree, path=()):
    for key, value in tree.items():
        if isinstance(value, dict):
            yield from leaves(value, (*path, key))
        else:
            yield (*path, key), value


@test
async def a_lesson_translation_never_changes_the_code(g):
    """learn-js in another language: every text there, the same steps and choices, and the code as it is."""
    listed = re.findall(r"LANGUAGES = \[([^\]]*)\]", (LEARN / "index.js").read_text("utf-8"))[0]
    equal(sorted(re.findall(r"'(\w+)'", listed)), sorted(path.name for path in LEARN_LANGUAGES))
    english_texts = json.loads((LEARN / "learn.json").read_text("utf-8"))
    english_words = json.loads((LEARN / "words.json").read_text("utf-8"))
    units = json.loads((LEARN / "course.json").read_text("utf-8"))["units"]
    topics = json.loads((LEARN / "course.json").read_text("utf-8"))["basics"]
    every = {lesson_id: lesson for lesson_id, _, lesson in lessons()}
    basics = {page: json.loads((LEARN / "basics" / page / "lesson.json").read_text("utf-8")) for topic in topics for page in topic["pages"]}
    for folder in LEARN_LANGUAGES:
        wrong = []

        def same(where, english, said):
            if not isinstance(said, str) or not said.strip():
                wrong.append(f"{where}: not said")
            elif code_and_holes(said) != code_and_holes(english):
                wrong.append(f"{where}: {code_and_holes(said)} is not {code_and_holes(english)}")

        texts = json.loads((folder / "learn.json").read_text("utf-8"))
        equal((folder.name, shape_of(texts)), (folder.name, shape_of(english_texts)))
        said = dict(leaves(texts))
        for path, english in leaves(english_texts):
            same("learn.json " + ".".join(path), english, said.get(path))

        course = json.loads((folder / "course.json").read_text("utf-8"))
        equal(set(course), {unit["id"] for unit in units} | {"basics"})
        equal(set(course["basics"]), {topic["id"] for topic in topics})
        for topic in topics:
            same(f"course.json basics.{topic['id']}", topic["title"], course["basics"][topic["id"]])
        for unit in units:
            for key in ("title", "about"):
                same(f"course.json {unit['id']}.{key}", unit[key], course[unit["id"]].get(key))

        words = json.loads((folder / "words.json").read_text("utf-8"))
        for key in ("title", "intro", "try"):
            same(f"words.json {key}", english_words[key], words.get(key))
        equal(set(words["words"]), {entry["word"] for entry in english_words["words"]})
        for entry in english_words["words"]:
            own = words["words"][entry["word"]]
            same(f"words.json {entry['word']}.word", "", own.get("word"))
            same(f"words.json {entry['word']}.say", entry["say"], own.get("say"))

        equal(sorted(path.stem for path in (folder / "lessons").glob("*.json")), sorted(every))
        for lesson_id, lesson in every.items():
            own = json.loads((folder / "lessons" / f"{lesson_id}.json").read_text("utf-8"))
            same(f"{lesson_id} title", lesson["title"], own.get("title"))
            if len(own.get("steps", [])) != len(lesson["steps"]):
                wrong.append(f"{lesson_id}: {len(own.get('steps', []))} steps, not {len(lesson['steps'])}")
                continue
            for i, (step, ours) in enumerate(zip(lesson["steps"], own["steps"]), 1):
                where = f"{lesson_id}, step {i}"
                if set(ours) != {key for key in ("say", "hints", "choices") if key in step}:
                    wrong.append(f"{where}: has {sorted(ours)}")
                same(f"{where} say", step["say"], ours.get("say"))
                for key in ("hints", "choices"):
                    english, theirs = step.get(key, []), ours.get(key, [])
                    if len(english) != len(theirs):
                        wrong.append(f"{where}: {len(theirs)} {key}, not {len(english)}")
                    for n, (one, other) in enumerate(zip(english, theirs), 1):
                        same(f"{where} {key} {n}", one, other)

        # The basics: the words of every step. Choices, names and the like that are
        # only code may be left out, and then stay as they are.
        must = ("say", "hints", "found")
        may = ("choices", "groups", "names", "fix", "head")
        equal(sorted(path.stem for path in (folder / "basics").glob("*.json")), sorted(basics))
        for page_id, page in basics.items():
            own = json.loads((folder / "basics" / f"{page_id}.json").read_text("utf-8"))
            for key in ("title", "about"):
                same(f"basics {page_id} {key}", page[key], own.get(key))
            if len(own.get("steps", [])) != len(page["steps"]):
                wrong.append(f"basics {page_id}: {len(own.get('steps', []))} steps, not {len(page['steps'])}")
                continue
            for i, (step, ours) in enumerate(zip(page["steps"], own["steps"]), 1):
                where = f"basics {page_id}, step {i}"
                if not set(ours) <= {key for key in (*must, *may) if key in step}:
                    wrong.append(f"{where}: has {sorted(ours)}")
                for key in must:
                    if key in step and key not in ours:
                        wrong.append(f"{where}: no {key}")
                for key in (*must, *may):
                    english, theirs = step.get(key), ours.get(key)
                    if theirs is None:
                        continue
                    if isinstance(english, str):
                        same(f"{where} {key}", english, theirs)
                    elif len(english) != len(theirs):
                        wrong.append(f"{where}: {len(theirs)} {key}, not {len(english)}")
                    else:
                        for n, (one, other) in enumerate(zip(english, theirs), 1):
                            same(f"{where} {key} {n}", one, other)
        equal((folder.name, wrong), (folder.name, []))


@test
async def learn_js_speaks_the_language_of_the_panel(g):
    await g.page.goto(g.page.url.split("#")[0].replace(HOME, "learn-js/"))
    await g.page.wait_for_selector("[data-start]", state="attached")
    await g.page.click("[data-start='say-hello']")
    await g.page.click(".help__language")
    await g.page.click('[data-language="bg"]')
    await g.until("document.querySelector('#tab-learn').textContent === 'уроци'")
    equal(await g.page.text_content("#page-learn h2"), "Кажи здравей")  # the lesson that is open, too
    equal(await g.page.get_attribute(".who__ear", "aria-label"), "Кой програмира: още без име")
    await g.page.fill(CODE, "cls()\nprint(\"broken\"")
    await g.page.click("#run")
    await g.until("document.querySelector('.learn__explain')?.textContent.startsWith('Липсва')", timeout=6000)
    await g.page.click("#tab-words")
    assert "програма" in await g.page.text_content("#page-words h3"), "the words are not in Bulgarian"
    await g.page.click(".help__language")
    await g.page.click('[data-language="en"]')
    await g.until("document.querySelector('#tab-learn').textContent === 'learn'")
    await g.page.click("#tab-learn")
    equal(await g.page.text_content("#page-learn h2"), "Say hello")


STEP_DONE = "(i) => document.querySelectorAll('.learn__dot')[i].classList.contains('is-passed')"
ASKING = "document.querySelector('#ask')?.hidden === false"


@test
async def every_learn_step_can_be_done(g):
    """Each step with a check passes with its own solution: nothing a learner is asked is impossible."""
    every = list(lessons())
    await g.page.evaluate("(ids) => localStorage.setItem('gljch.learn-js.progress', JSON.stringify({ opened: ids }))", [lesson_id for lesson_id, *_ in every])
    await g.page.goto(g.page.url.split("#")[0].replace(HOME, "learn-js/"))
    await g.page.wait_for_selector("[data-start]", state="attached")
    failed = []
    for lesson_id, _, lesson in every:
        if await g.page.query_selector("[data-map]"):
            await g.page.click("[data-map]")
        await g.page.click(f"[data-start='{lesson_id}']")
        for i, step in enumerate(lesson["steps"]):
            if not step.get("check"):
                continue
            await g.page.click(f".learn__dot >> nth={i}")
            await g.page.fill(CODE, step.get("solution_text") or step["code_text"])
            await g.page.click("#run")
            try:
                for _ in range(5):  # a step that asks with input() gets an answer, as often as it asks
                    await g.until(f"(i) => ({STEP_DONE})(i) || {ASKING}", i, timeout=6000)
                    if not await g.page.evaluate(ASKING):
                        break
                    await g.page.fill("#ask-field", "gljch")
                    await g.page.keyboard.press("Enter")
                    await g.page.wait_for_timeout(200)
                await g.until(STEP_DONE, i, timeout=6000)
            except AssertionError:
                failed.append(f"{lesson_id}, step {i + 1} ({step['kind']}): {await g.status()}")
            await g.page.keyboard.press("Escape")
    equal(failed, [])


# --- layers -----------------------------------------------------------------

IMPORT = re.compile(r"""^\s*(?:import|export)\s*(?:[\w\s$*{},]+\bfrom\s*)?['"]([^'"]+)|\bimport\(\s*['"]([^'"]+)""", re.M)


LAYERS = {"engine": {"engine"}, "api": {"api", "engine"}, "interface": {"interface/shared", "api", "engine"},
          # gljch: the engine, the commands and the interface put together, for every page that is gljch
          "gljch": {"gljch", "interface/*", "api", "engine"},
          # play-js: gljch itself, with nothing changed
          "play-js": {"play-js", "gljch", "interface/offline"},
          # learn-js: gljch with lessons in the help's place, and a worker that watches the programs
          "learn-js": {"learn-js", "gljch", "interface/*", "api", "engine"},
          # play-html: a page of its own, which borrows parts of gljch's interface and changes none
          "play-html": {"play-html", "interface/shared", "interface/editor", "interface/help", "interface/capture", "interface/send"}}


def home(path):
    """The part of app/ a file belongs to: engine, api, interface/editor..."""
    parts = path.relative_to(ROOT / "app").parts
    return "/".join(parts[:2] if parts[0] == "interface" else parts[:1])


def is_allowed(part, uses):
    """"interface/*" allows every part of the interface."""
    return any(part == use or use.endswith("/*") and part.startswith(use[:-1]) for use in uses)


@test
async def every_folder_is_a_layer(g):
    equal({path.name for path in (ROOT / "app").iterdir() if path.is_dir()}, set(LAYERS))


@test
async def imports_go_one_way(g):
    """The rules are in docs/handout.md, section 3."""
    wrong, count = [], 0
    for layer, uses in LAYERS.items():
        for path in (ROOT / "app" / layer).rglob("*.js"):
            for match in IMPORT.finditer(path.read_text("utf-8")):
                count += 1
                target = match[1] or match[2]
                if not target.startswith(".") or not is_allowed(home((path.parent / target).resolve()), uses | {home(path)}):
                    wrong.append(f"{path.relative_to(ROOT).as_posix()} imports {target}")
    assert count > 30, f"found only {count} imports"
    equal(wrong, [])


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
    for line in ["beep()", "chirp.send(1)", "editor.invert()", "wait(0)", "write('x')"]:
        await g.run(f"while (true) {line}")
        took = await g.page.evaluate(
            "async () => { const t = performance.now(); await new Promise(requestAnimationFrame); return performance.now() - t; }"
        )
        assert took < 1000, f"{line}: next frame took {took:.0f} ms"
        await g.esc()
        equal(await g.status(), "stopped")


@test
async def hidden_tabs_and_idle_pages_stay_quiet(g):
    # 1. Truly idle: zero requestAnimationFrame wakeups.
    idle_rafs = await g.page.evaluate("""async () => {
        let count = 0;
        const orig = window.requestAnimationFrame;
        window.requestAnimationFrame = (fn) => { count++; return orig(fn); };
        await new Promise((r) => setTimeout(r, 160));
        window.requestAnimationFrame = orig;
        return count;
    }""")
    equal(idle_rafs, 0)

    # 2. Hidden tab: running worker pauses at 0 frames/s and resumes on visibility restore.
    await g.page.evaluate("""() => {
        window.__frames = 0;
        window.__audios = [];
        const OrigAudio = window.AudioContext;
        if (OrigAudio) {
            window.AudioContext = function (...args) {
                const ctx = new OrigAudio(...args);
                window.__audios.push(ctx);
                return ctx;
            };
        }
        const ctx = document.querySelector('#paint').getContext('2d');
        const origDraw = ctx.drawImage.bind(ctx);
        ctx.drawImage = (...args) => { window.__frames++; return origDraw(...args); };
    }""")
    await g.run('let n = 0; while (true) { n++; cls(n % 2 ? "red" : "blue"); frame() }', 0)
    await g.until("window.__frames >= 2", timeout=5000)

    hidden_frames = await g.page.evaluate("""async () => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((r) => setTimeout(r, 100));
        const start = window.__frames;
        await new Promise((r) => setTimeout(r, 300));
        return window.__frames - start;
    }""")
    equal(hidden_frames, 0)

    await g.page.evaluate("""() => {
        window.__resumeStart = window.__frames;
        Object.defineProperty(document, 'hidden', { configurable: true, value: false });
        document.dispatchEvent(new Event('visibilitychange'));
    }""")
    await g.until("window.__frames >= window.__resumeStart + 2", timeout=5000)

    # 3. Stopping leaves AudioContext suspended once idle (on headless Firefox without
    # a sound device, AudioContext never enters 'running' in the first place).
    await g.esc()
    await g.until("window.__audios.length > 0 && window.__audios.every((a) => a.state !== 'running')", timeout=5000)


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
        """async () => { const ctx = document.querySelector('#paint').getContext('2d'); let dark = 0;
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


# --- mouse, keys and fingers ------------------------------------------------

# Runs until the program has had time to see what happens meanwhile, then says what it saw.
WATCH = "cls('#010203')\nframe()\nconst seen = []\nconst end = time() + {seconds}\nwhile (time() < end) {{ {look}; wait(5) }}\nthrow JSON.stringify(seen)"


async def watch(g, look, act, seconds=2):
    """look: a statement that puts things in `seen`, over and over, while act() goes on."""
    await g.run(WATCH.format(look=look, seconds=seconds), 0)
    await g.until("[...document.querySelector('#paint').getContext('2d').getImageData(9, 9, 1, 1).data].join() === '1,2,3,255'")
    await g.page.wait_for_timeout(80)  # one look before anything happens
    await act()
    await g.until("document.querySelector('#status').dataset.kind === 'error'", timeout=10000)
    return json.loads((await g.status()).split(": ", 1)[1])


@test
async def writer_and_reader_agree_on_the_memory(g):
    found = await g.page.evaluate("""async () => {
        const { createBuffers, openMemory } = await import('/engine/sensors/layout.js');
        const buffers = createBuffers();
        const open = () => { const { pictures, ...slots } = openMemory(buffers); return { ...slots, one: pictures[0], two: pictures[1] }; };
        const [page, program] = [open(), open()];
        let n = 0;
        for (const slots of Object.values(page)) for (let i = 0; i < Math.min(slots.length, 2000); i++) slots[i] = ++n % 200;
        n = 0;
        const wrong = [];
        for (const [name, slots] of Object.entries(program))
          for (let i = 0; i < Math.min(slots.length, 2000); i++) if (slots[i] !== ++n % 200) wrong.push(`${name}[${i}]`);
        return { wrong: wrong.slice(0, 9), n, shared: buffers.values instanceof SharedArrayBuffer }; }""")
    equal(found["wrong"], [])
    assert found["n"] > 50 and found["shared"], found


@test
async def a_program_sees_the_mouse(g):
    async def act():
        await g.page.mouse.move(100, 50)
        await g.page.wait_for_timeout(60)
        await g.page.mouse.move(1200, 700)
        await g.page.wait_for_timeout(60)
        await g.page.mouse.down()
        await g.page.wait_for_timeout(60)
        await g.page.mouse.up()
    # Twice the same, because the page can be halfway through writing
    look = "`${mouse.x} ${mouse.y} ${mouse.down} ${touches.map((t) => [t.id, t.x, t.y])}`"
    seen = await watch(g, f"const now = {look}; wait(3); if (now === {look} && now !== seen.at(-1)) seen.push(now)", act)
    places = [place for place in seen if place.startswith(("100 ", "1200 "))]
    equal(places, ["100 50 false ", "1200 700 false ", "1200 700 true 1,1200,700", "1200 700 false "])


@test
async def a_program_gets_every_key_once(g):
    async def act():
        await g.page.keyboard.press("a")
        await g.page.wait_for_timeout(40)
        await g.page.keyboard.press("ArrowLeft")
        await g.page.wait_for_timeout(40)
        await g.page.keyboard.press("Space")
    code = "const k = key(); if (k) seen.push(k)"
    equal(await watch(g, code, act), ["a", "ArrowLeft", " "])


@test
async def a_held_key_is_held_until_it_is_let_go(g):
    async def act():
        await g.page.keyboard.down("ArrowUp")
        await g.page.keyboard.down("W")
        await g.page.wait_for_timeout(100)
        await g.page.keyboard.up("ArrowUp")
        await g.page.wait_for_timeout(100)
        await g.page.keyboard.up("W")
    # Until both are let go, not for a fixed time: a slow machine may take longer.
    look = "const now = `${held('ArrowUp')} ${held('w')} ${held('x')}`; if (now !== seen.at(-1)) seen.push(now); if (seen.length > 1 && now === 'false false false') throw JSON.stringify(seen)"
    seen = await watch(g, look, act, seconds=5)
    equal([seen[0], *seen[-3:]], ["false false false", "true true false", "false true false", "false false false"])


@test
async def letters_typed_in_the_code_are_not_for_the_program(g):
    async def act():
        await g.page.focus(CODE)
        await g.page.keyboard.press("End")
        await g.page.keyboard.type("//x")
    equal(await watch(g, "const k = key(); if (k) seen.push(k)", act), [])


@test
async def a_tap_comes_once_and_holding_is_no_tap(g):
    async def act():
        for pause in [0, 500]:
            await g.page.mouse.move(40, 400)
            await g.page.mouse.down()
            await g.page.wait_for_timeout(pause)
            await g.page.mouse.up()
            await g.page.wait_for_timeout(60)
        await g.page.click("#overwrite")  # that is for the button
    equal(await watch(g, "if (tapped()) seen.push(1)", act, 2.5), [1])


@test
async def a_program_may_use_our_names_for_itself(g):
    await g.run("let mouse = 1\nlet key = 2\ntouches = 3\nW = 4\nthrow mouse + key + touches + W")
    assert (await g.status()).endswith(": 10"), await g.status()


@test
async def the_screen_changes_its_shape_under_a_running_program(g):
    await g.run('cls("red")\ncolor("blue")\nctx.globalAlpha = 0.5\nwhile (W === 1280) frame()\nthrow [W, H, ctx.globalAlpha, ctx.canvas.width]')
    await g.page.set_viewport_size({"width": 600, "height": 900})
    await g.page.wait_for_timeout(600)
    assert (await g.status()).endswith(": 600,900,0.5,600"), await g.status()
    equal(await g.pixel(590, 890), [255, 0, 0, 255])


@test
async def resolution_makes_fewer_pixels(g):
    await g.run('cls("red")\nresolution(0.25)\ncolor("blue")\nrect(0, 0, W / 2, H)\nthrow [W, H]')
    assert (await g.status()).endswith(": 320,200"), await g.status()
    equal([await g.pixel(600, 5), await g.pixel(700, 5)], [[0, 0, 255, 255], [255, 0, 0, 255]])


# --- how the phone is held --------------------------------------------------

@test
async def down_is_down_however_the_screen_is_turned(g):
    """beta, gamma and the angle of the screen, and where down is then: x right, y down, z into the glass."""
    for beta, gamma, angle, want, tilt in [
        (0, 0, 0, [0, 0, 1], [0, 0]),  # on its back on the table
        (90, 0, 0, [0, 1, 0], [0, 1]),  # standing up
        (0, 30, 0, [0.5, 0, 0.866], [0.5, 0]),  # leaning right
        (-30, 0, 0, [0, -0.5, 0.866], [0, -0.5]),  # its top edge is low
        (0, -90, 90, [0, 1, 0], [0, 1]),  # on its left side, with the picture upright
        (0, 90, 270, [0, 1, 0], [0, 1]),  # on its right side
        (30, 0, 90, [0.5, 0, 0.866], [0.5, 0]),
        (-30, 0, 270, [0.5, 0, 0.866], [0.5, 0]),
        (0, 180, 0, [0, 0, -1], [0, 0]),  # face down
    ]:
        found = await g.page.evaluate("""async ([beta, gamma, angle]) => {
            const { downOf, toScreen, tiltOf } = await import('/engine/sensors/body.js');
            const down = toScreen(downOf({ beta, gamma }), angle);
            return [down, tiltOf(down)].map((values) => values.map((value) => Math.round(value * 1000) / 1000 + 0)); }""", [beta, gamma, angle])
        equal((beta, gamma, angle, found), (beta, gamma, angle, [want, tilt]))


MOVES = """async ({ repeat, orientation, motion }) => {
    for (let i = 0; i < repeat; i++) {
      dispatchEvent(new DeviceOrientationEvent('deviceorientation', orientation));
      if (motion) dispatchEvent(new DeviceMotionEvent('devicemotion', motion));
      await new Promise((resolve) => setTimeout(resolve, 30)); } }"""


@test
async def a_program_feels_the_phone_move(g):
    flat = {"alpha": 90, "beta": 0, "gamma": 30}
    for sign in [1, -1]:  # an iPhone turns every sign around
        rest = {"x": -4.905 * sign, "y": 0, "z": 8.496 * sign}
        push = {"x": 20 * sign, "y": 0, "z": 0}
        sending = asyncio.ensure_future(g.page.evaluate(MOVES, {"repeat": 70, "orientation": flat, "motion": {
            "accelerationIncludingGravity": {**rest, "x": rest["x"] + push["x"] * 0.1}, "acceleration": {"x": 2 * sign, "y": 0, "z": 0}}}))
        await g.run("wait(300)\nthrow JSON.stringify([tilt.x, tilt.y, heading, gravity.x, accel.x, has('motion'), shaken()])", 1500)
        found = json.loads((await g.status()).split(": ", 1)[1])
        equal([round(value, 2) for value in found], [0.5, 0, 270, 0.5, 2, True, False])
        await sending


@test
async def a_shake_comes_once(g):
    hard = {"acceleration": {"x": 30, "y": 0, "z": 0}, "accelerationIncludingGravity": {"x": 30, "y": 0, "z": 9.8}}
    still = {"alpha": 0, "beta": 0, "gamma": 0}
    sending = asyncio.ensure_future(g.page.evaluate(MOVES, {"repeat": 100, "orientation": still, "motion": None}))

    async def act():
        await g.page.evaluate(MOVES, {"repeat": 5, "orientation": still, "motion": hard})
    equal(await watch(g, "if (shaken()) seen.push(1)", act, 2.5), [1])
    await sending


@test
async def the_pretend_phone_tilts_and_shakes(g):
    async def act():
        assert await g.page.is_visible("#simulator")  # it came by itself
        await g.page.mouse.move(640, 400)
        await g.page.keyboard.down("Shift")
        await g.page.mouse.move(960, 200)
        await g.page.keyboard.up("Shift")
        await g.page.mouse.move(10, 10)
        await g.page.click("[data-shake]")
    look = "const now = `${tilt.x} ${tilt.y} ${has('motion')}`; if (now !== seen.at(-1)) seen.push(now); if (shaken()) seen.push('shaken', now)"
    seen = await watch(g, look, act, 2.5)
    equal([seen[0], seen[-1], seen.count("shaken")], ["0 0 true", "0.5 -0.5 true", 1])
    await g.page.click("#simulator [data-close]")
    await g.run("tilt.x")
    assert not await g.page.is_visible("#simulator")


@test
async def sensors_that_are_not_there_say_zero(g):
    for look, want in [("[...'xyz'].map((way) => accel[way])", [0, 0, 0]), ("[has('camera'), has('vibrate'), has('nonsense')]", [False, False, False]),
                       ("orientation", "landscape"), ("vibrate(50) ?? null", None)]:
        await g.run(f"throw JSON.stringify({look})", 900)
        equal(json.loads((await g.status()).split(": ", 1)[1]), want)


# --- the microphone, and asking for things ----------------------------------

# Remembers every track the page gets, in window.tracks, and how often it asked.
SPY = """() => {
    window.tracks = []; window.asked = [];
    const { mediaDevices } = navigator;
    const real = mediaDevices.getUserMedia.bind(mediaDevices);
    mediaDevices.getUserMedia = async (what) => {
      asked.push(Object.keys(what).join());
      if (window.refuse?.some((kind) => what[kind])) throw new DOMException('no', 'NotAllowedError');
      const stream = await real(what);
      tracks.push(...stream.getTracks());
      return stream; }; }"""


async def can_hear(g):
    """Firefox does not start any sound on a machine without a sound device, like GitHub's."""
    return await g.page.evaluate("""async () => { if (typeof AudioContext === 'undefined') return false;
        const audio = new AudioContext();
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const isRunning = audio.currentTime > 0;
        await audio.close();
        return isRunning; }""")


async def live_tracks(g):
    return await g.page.evaluate("tracks.filter((track) => track.readyState === 'live').map((track) => track.kind)")


@test
async def the_microphone_is_on_only_while_a_program_needs_it(g):
    await g.page.evaluate(SPY)
    await g.run("while (true) frame()", 300)
    equal(await g.page.evaluate("asked"), [])
    await g.run("// mic()\nlet mid = 'fft()'\nwhile (true) frame()", 300)  # it only looks like it
    equal(await g.page.evaluate("asked"), [])
    await g.run("while (true) { mic(); frame() }")
    equal((await live_tracks(g), await g.page.get_attribute("#senses .sense:last-child", "data-look")), (["audio"], "on"))
    await g.esc()
    equal(await live_tracks(g), [])
    await g.run("mic(); wait(500)", 300)
    equal(await live_tracks(g), ["audio"])
    await g.ended()
    equal(await live_tracks(g), [])


@test
async def the_text_of_a_program_says_what_it_needs(g):
    for code, want in [
        ("print(`loud: ${mic()} ${1}`)", ["mic"]),
        ("image(cam(), 0, 0)", ["camera"]),
        ("if (motionCenter()) cls()", ["camera", "movement"]),
        ("rect(tilt.x, gravity.y, 1, 1)", ["motion"]),
        ("editor.tilt(5); thing.mic(); // cam()", []),
        ("let beat = 0; function mid(a) { return a }; mid(beat); const heading = 1", []),
        ("'mic()' + `cam()`", []),
        ("while (held('a')) {", ["keys"]),
        ("chirp.hear()", ["chirp", "mic"]),
        ("chirp.send(1); chirp.mode('ghost'); chirp.busy()", []),
        ("let chirp = { hear() {} }; chirp.hear()", []),
    ]:
        needs = await g.page.evaluate("async (code) => (await import('/engine/sensors/needs.js')).needsOf(code)", code)
        equal((code, sorted(name for name, is_needed in needs.items() if is_needed is True)), (code, want))


@test
async def a_program_hears(g):
    await g.run("""let loudest = 0, bands = []
        while (time() < 3) { loudest = Math.max(loudest, mic()); bands = [...fft()].map((v, i) => Math.max(v, bands[i] ?? 0)); wait(5) }
        throw JSON.stringify([loudest, bands.length, Math.max(...bands), has("mic")])""", 4000)
    loudest, count, most, has = json.loads((await g.status()).split(": ", 1)[1])
    if await can_hear(g):
        assert 0.05 < loudest <= 1 and 0.2 < most <= 1, (loudest, most)
    equal((count, has), (32, True))


@test
async def a_beat_is_a_sudden_rise(g):
    found = await g.page.evaluate("""async () => {
        const { createBeatFinder, loudnessOf } = await import('/engine/sensors/microphone.js');
        const isBeat = createBeatFinder();
        const hits = [];
        for (let i = 0; i < 300; i++) { // 5 seconds of humming, with a clap every second
          const since = i % 60;
          const clap = i > 30 && since < 6 ? 0.6 - since * 0.1 : 0;
          const bands = Array.from({ length: 32 }, (_, band) => Math.min(1, 0.2 + 0.05 * Math.sin(i / 9 + band) + clap));
          if (isBeat(bands, i * 1000 / 60)) hits.push(i);
        }
        const tone = (size) => Float32Array.from({ length: 2048 }, (_, i) => Math.sin(i / 5) * size);
        return { hits, loud: [0, 0.001, 0.03, 0.9].map((size) => loudnessOf(tone(size))) }; }""")
    equal(found["hits"], [60, 120, 180, 240])
    equal(found["loud"], sorted(found["loud"]))
    assert found["loud"][0] == 0 and found["loud"][3] > 0.9, found


@test
async def chirp_protocol_round_trips_through_noise_and_echo(g):
    result = await g.page.evaluate("""async () => {
        const { encodePacket, createDecoder, packValue, unpackFrame } = await import('/engine/chirp/protocol.js');
        const resample = (pcm, fromRate, toRate) => {
          const outLen = Math.round(pcm.length * toRate / fromRate);
          const out = new Float32Array(outLen);
          const ratio = fromRate / toRate;
          for (let i = 0; i < outLen; i++) {
            const pos = i * ratio;
            const idx = Math.floor(pos);
            const frac = pos - idx;
            const a = pcm[idx] ?? 0;
            const b = pcm[idx + 1] ?? a;
            out[i] = a + (b - a) * frac;
          }
          return out;
        };
        const addChannel = (pcm, sr, snrDb, echoMs, echoGain, lead) => {
          const delay = Math.round(echoMs / 1000 * sr);
          const out = new Float32Array(lead + pcm.length + delay + Math.round(0.1 * sr));
          let sigPower = 0;
          for (let i = 0; i < pcm.length; i++) {
            out[lead + i] += pcm[i];
            out[lead + i + delay] += pcm[i] * echoGain;
            sigPower += pcm[i] * pcm[i];
          }
          sigPower /= pcm.length;
          const std = Math.sqrt(sigPower / (10 ** (snrDb / 10)));
          let seed = 123456789;
          const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
          for (let i = 0; i < out.length; i++) {
            const u1 = Math.max(1e-7, rand()), u2 = rand();
            out[i] += Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * std;
          }
          return out;
        };

        const values = [0, -42, 3.1415, true, false, null, 'gljch!', [0.25, -4.5, 8], { x: 1, c: 'red' }];
        const failures = [];
        for (const mode of ['audible', 'ghost']) {
          for (const [txRate, rxRate] of [[44100, 48000], [48000, 44100]]) {
            for (const val of values) {
              const enc = encodePacket(val, { mode, sampleRate: txRate });
              const noisy = addChannel(resample(enc.pcm, txRate, rxRate), rxRate, 6, 18, 0.4, 731);
              const got = [];
              const dec = createDecoder({ sampleRate: rxRate, onPacket: (v, meta) => got.push({ v, meta }) });
              for (let i = 0; i < noisy.length; i += 128) dec.push(noisy.subarray(i, i + 128));
              const ok = got.length === 1 && got[0].meta.band === mode
                && (typeof val === 'number' ? Math.abs(got[0].v - val) < 1e-4 : JSON.stringify(got[0].v) === JSON.stringify(val));
              if (!ok) failures.push({ mode, txRate, rxRate, val, got });
            }
          }
        }

        const corrupted = packValue([0.25, -4.5, 8]);
        corrupted[2] ^= 0x01;
        const corruptAccepted = unpackFrame(corrupted).ok;

        const sr = 48000;
        const junk = new Float32Array(sr * 5);
        let seed = 999;
        const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
        for (let i = 0; i < junk.length; i++) {
          const t = i / sr;
          const music = 0.2 * Math.sin(2 * Math.PI * 440 * t) + 0.15 * Math.sin(2 * Math.PI * 2200 * t + 3 * Math.sin(8 * t));
          const clap = (i % 24000) < 400 ? 0.8 * rand() : 0;
          junk[i] = music + clap + 0.1 * rand();
        }
        const falsePositives = [];
        const dec = createDecoder({ sampleRate: sr, onPacket: (v) => falsePositives.push(v) });
        for (let i = 0; i < junk.length; i += 128) dec.push(junk.subarray(i, i + 128));

        return { failures, corruptAccepted, falsePositives };
    }""")
    equal(result, {"failures": [], "corruptAccepted": False, "falsePositives": []})


@test
async def a_program_hears_chirps_in_both_modes(g):
    if not await can_hear(g):
        return
    await g.page.evaluate("""async () => {
        const { encodePacket } = await import('/engine/chirp/protocol.js');
        navigator.mediaDevices.getUserMedia = async () => {
          const ac = new AudioContext();
          if (ac.state === 'suspended') await ac.resume();
          const dest = ac.createMediaStreamDestination();
          const play = (val, mode, delaySec) => {
            const { pcm } = encodePacket(val, { mode, sampleRate: ac.sampleRate });
            const buf = ac.createBuffer(1, pcm.length, ac.sampleRate);
            buf.copyToChannel(pcm, 0);
            const src = ac.createBufferSource();
            src.buffer = buf;
            src.connect(dest);
            src.start(ac.currentTime + delaySec);
          };
          play([12, -3], 'ghost', 0.25);
          play('hi!', 'audible', 0.95);
          return dest.stream;
        };
    }""")
    await g.run("""const heard = []
        let nullsAfter = 0
        while (time() < 2.2) {
          const v = chirp.hear()
          if (v !== null) heard.push(v)
          else if (heard.length === 1) nullsAfter++
          wait(5)
        }
        throw JSON.stringify({ heard, nullsAfter })""", 0)
    await g.until("document.querySelector('#status').dataset.kind === 'error'", timeout=10000)
    result = json.loads((await g.status()).split(": ", 1)[1])
    equal(result["heard"], [[12, -3], "hi!"])
    assert result["nullsAfter"] > 0, result


@test
async def chirp_busy_esc_and_self_blanking(g):
    if not await can_hear(g):
        return
    # 1. chirp.busy() turns true while sending and false afterwards; invalid values return false.
    await g.run("""const bad = chirp.send(() => {})
        const ok = chirp.send(7)
        let sawBusy = false
        while (time() < 0.8) {
          if (chirp.busy()) sawBusy = true
          else if (sawBusy) break
          wait(5)
        }
        throw JSON.stringify({ bad, ok, sawBusy, endBusy: chirp.busy() })""", 0)
    await g.until("document.querySelector('#status').dataset.kind === 'error'", timeout=10000)
    result = json.loads((await g.status()).split(": ", 1)[1])
    equal(result, {"bad": False, "ok": True, "sawBusy": True, "endBusy": False})

    # 2. Esc silences an in-flight chirp immediately and clears busy.
    await g.run("chirp.send('abcdefghijklmnopqrstuvwx'); while (true) frame()", 150)
    await g.esc()
    equal(await g.status(), "stopped")

    # 3. Half-duplex self-blanking: a device sending into a looped-back mic ignores its own chirp.
    await g.page.evaluate("""async () => {
        const { encodePacket } = await import('/engine/chirp/protocol.js');
        const loopback = { dest: null, ac: null, mirrored: 0 };
        const origStart = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          const res = origStart.apply(this, args);
          if (loopback.dest && !this.loop && this.buffer && this.context !== loopback.ac) {
            loopback.mirrored++;
            const pcm = this.buffer.getChannelData(0);
            const buf = loopback.ac.createBuffer(1, pcm.length, this.buffer.sampleRate);
            buf.copyToChannel(pcm, 0);
            const copy = loopback.ac.createBufferSource();
            copy.buffer = buf;
            copy.connect(loopback.dest);
            copy.start(loopback.ac.currentTime);
          }
          return res;
        };
        navigator.mediaDevices.getUserMedia = async () => {
          const ac = new AudioContext();
          if (ac.state === 'suspended') await ac.resume();
          loopback.ac = ac;
          loopback.dest = ac.createMediaStreamDestination();
          // Inject an external packet well after the program's own chirp finishes.
          setTimeout(() => {
            const { pcm } = encodePacket(99, { mode: 'audible', sampleRate: ac.sampleRate });
            const buf = ac.createBuffer(1, pcm.length, ac.sampleRate);
            buf.copyToChannel(pcm, 0);
            const src = ac.createBufferSource();
            src.buffer = buf;
            src.connect(loopback.dest);
            src.start(ac.currentTime + 0.05);
          }, 900);
          return loopback.dest.stream;
        };
        window.__chirpLoopback = loopback;
    }""")
    await g.run("""const heard = []
        wait(200)
        chirp.send([1, 2])
        while (time() < 1.8) {
          const v = chirp.hear()
          if (v !== null) heard.push(v)
          wait(5)
        }
        throw JSON.stringify(heard)""", 0)
    await g.until("document.querySelector('#status').dataset.kind === 'error'", timeout=10000)
    heard = json.loads((await g.status()).split(": ", 1)[1])
    mirrored = await g.page.evaluate("window.__chirpLoopback.mirrored")
    assert mirrored >= 1, mirrored
    equal(heard, [99])


@test
async def input_asks_the_user_and_returns_their_text(g):
    await g.run('const a = input("Name?"); const b = input(); throw JSON.stringify([a, b])', 0)
    await g.until("!document.querySelector('#ask').hidden")
    equal((await g.page.text_content(".ask__prompt")).strip(), "Name?")
    await g.page.fill("#ask-field", "Ada")
    await g.page.keyboard.press("Enter")
    await g.until("!document.querySelector('#ask').hidden && document.querySelector('.ask__prompt').hidden")
    await g.page.fill("#ask-field", "gljch!")
    await g.page.click(".ask__send")
    await g.until("document.querySelector('#status').dataset.kind === 'error'", timeout=10000)
    equal(json.loads((await g.status()).split(": ", 1)[1]), ["Ada", "gljch!"])
    equal(await g.page.evaluate("document.querySelector('#ask').hidden"), True)

    # Esc while input() is waiting stops the program and hides the bar.
    await g.run('input("Waiting...")', 0)
    await g.until("!document.querySelector('#ask').hidden")
    await g.esc()
    equal(await g.status(), "stopped")
    equal(await g.page.evaluate("document.querySelector('#ask').hidden"), True)


@phone_test
async def input_sits_above_the_bar_on_a_phone(g):
    await g.run('input("say:")', 0)
    await g.until("!document.querySelector('#ask').hidden")
    boxes = await g.page.evaluate("""() => {
        const ask = document.querySelector('#ask').getBoundingClientRect();
        const bar = document.querySelector('.bar').getBoundingClientRect();
        return { askBottom: ask.bottom, barTop: bar.top, askTop: ask.top };
    }""")
    assert boxes["askTop"] > 0 and boxes["askBottom"] <= boxes["barTop"], boxes
    await g.esc()
    equal(await g.page.evaluate("document.querySelector('#ask').hidden"), True)


@test
async def input_window_follows_sidebar_and_grows_with_text(g):
    await g.run('input("Message:")', 0)
    await g.until("!document.querySelector('#ask').hidden")

    before = await g.page.evaluate("""() => {
        const b = document.querySelector('#ask').getBoundingClientRect();
        return { left: b.left, right: b.right, width: b.width, height: b.height, centerX: (b.left + b.right) / 2 };
    }""")
    equal(before["width"] % 8, 0)
    assert abs(before["centerX"] - 640) < 16, before

    # Opening the help sidebar moves the window into the center of the remaining space.
    await g.page.click("#open-help")
    await g.until("!document.querySelector('#help').hidden")
    with_help = await g.page.evaluate("""() => {
        const b = document.querySelector('#ask').getBoundingClientRect();
        const h = document.querySelector('#help').getBoundingClientRect();
        return { right: b.right, width: b.width, centerX: (b.left + b.right) / 2, helpLeft: h.left };
    }""")
    equal(with_help["width"] % 8, 0)
    assert with_help["right"] < with_help["helpLeft"], with_help
    assert abs(with_help["centerX"] - with_help["helpLeft"] / 2) < 16, with_help

    # Typing long text wraps and dynamically increases the window height.
    await g.page.fill("#ask-field", "a" * 260)
    grown = await g.page.evaluate("document.querySelector('#ask').getBoundingClientRect().height")
    assert grown > before["height"] + 30, (before["height"], grown)

    # Closing help moves the window back to the center of the screen.
    await g.page.click("#open-help")
    await g.until("document.querySelector('#help').hidden")
    after = await g.page.evaluate("""() => {
        const b = document.querySelector('#ask').getBoundingClientRect();
        return (b.left + b.right) / 2;
    }""")
    assert abs(after - 640) < 16, after

    await g.esc()
    equal(await g.page.evaluate("document.querySelector('#ask').hidden"), True)


@test
async def input_window_is_stylable_and_destroyable_by_ui_commands(g):
    await g.run("""ui.color('#ff2bd6')
        ui.thick(6)
        ui.wiggle(12)
        ui.glitch(40)
        ui.hatch(45, 4, 6)
        ui.shadow(20)
        input('wreck me:')""", 0)
    await g.until("!document.querySelector('#ask').hidden")
    styles = await g.page.evaluate("""() => {
        const winBefore = getComputedStyle(document.querySelector('#ask'), '::before');
        const headBefore = getComputedStyle(document.querySelector('.ask__prompt'), '::before');
        const shadowAfter = getComputedStyle(document.querySelector('#ask'), '::after');
        const field = getComputedStyle(document.querySelector('#ask-field'));
        return {
          borderFilter: winBefore.filter,
          headFilter: headBefore.filter,
          shadowFilter: shadowAfter.filter,
          shadowBg: shadowAfter.backgroundImage,
          borderWidth: winBefore.borderTopWidth,
          fieldFilter: field.filter,
        };
    }""")
    assert "ui-wiggle" in styles["borderFilter"] and "ui-glitch" in styles["borderFilter"], styles
    assert "ui-wiggle" in styles["headFilter"] and "ui-wiggle" in styles["shadowFilter"], styles
    assert "repeating-linear-gradient" in styles["shadowBg"], styles
    equal(styles["borderWidth"], "6px")
    equal(styles["fieldFilter"], "none")  # the typed text itself stays readable
    await g.esc()
    equal(await g.status(), "stopped")


@test
async def a_no_is_taken_for_an_answer(g):
    await g.page.evaluate(SPY)
    await g.page.evaluate("window.refuse = ['audio']")
    await g.run("while (true) { color('red'); rect(0, 0, 20, 20 + mic()); frame() }")
    equal(await g.pixel(5, 5), [255, 0, 0, 255])  # it runs all the same
    assert "without the microphone" in await g.status(), await g.status()
    await g.page.click("#run")
    await g.page.wait_for_timeout(300)
    equal(await g.page.evaluate("asked.length"), 1)  # and nobody is asked twice
    await g.page.click(".sense[data-look=denied]")
    await g.page.wait_for_timeout(200)
    equal(await g.page.evaluate("asked.length"), 2)  # unless they want to be
    assert "blocked" in await g.status(), await g.status()
    await g.page.evaluate("window.refuse = []")
    await g.page.click(".sense[data-look=denied]")
    await g.page.wait_for_timeout(300)
    equal(await live_tracks(g), ["audio"])


@test
async def a_sensor_can_be_switched_off_by_hand(g):
    await g.page.evaluate(SPY)
    await g.run("while (true) { mic(); frame() }")
    await g.page.click(".sense[data-look=on]")
    equal(await live_tracks(g), [])
    await g.page.click("#run")
    await g.page.wait_for_timeout(300)
    equal(await live_tracks(g), [])
    await g.page.click(".sense[data-look=muted]")
    await g.page.wait_for_timeout(300)
    equal(await live_tracks(g), ["audio"])


@test
async def stopping_before_the_answer_leaves_nothing_on(g):
    await g.page.evaluate(SPY)
    # The answer comes 900 ms after the question, and window.answered says when it has.
    # The test waits for each thing to happen, not for a fixed time: CI machines are slow.
    await g.page.evaluate("""() => { const { mediaDevices } = navigator; const ask = mediaDevices.getUserMedia;
        mediaDevices.getUserMedia = async (what) => {
          await new Promise((resolve) => setTimeout(resolve, 900));
          try { return await ask.call(mediaDevices, what); } finally { window.answered = true; }
        }; }""")
    await g.run("cls('red')\nwhile (true) { mic(); frame() }", 0)
    await g.until("document.querySelector('#status').textContent.includes('asks for the microphone')", timeout=5000)
    await g.esc()
    await g.until("window.answered === true", timeout=10000)  # only then can a track be left on
    try:
        await g.until("""tracks.every((track) => track.readyState !== 'live')
            && document.querySelector('#status').textContent.trim() === 'stopped'""", timeout=5000)
    except AssertionError:
        equal((await live_tracks(g), await g.status()), ([], "stopped"))  # says what is wrong
    assert await g.pixel(5, 5) != [255, 0, 0, 255], await g.pixel(5, 5)


LEAKS = {
    "fetch": "fetch(there + 'fetch', { method: 'POST', mode: 'no-cors', body: camPixels().slice(0, 99) }).catch(() => {})",
    "xhr": "const x = new XMLHttpRequest(); x.open('GET', there + 'xhr', false); try { x.send() } catch {}",
    "socket": "try { new WebSocket(there.replace('http', 'ws') + 'socket') } catch {}",
    "events": "try { new EventSource(there + 'events') } catch {}",
    "import": "import(there + 'import').catch(() => {})",
    "worker": "try { new Worker(URL.createObjectURL(new Blob([`fetch('${there}worker', { mode: 'no-cors' })`]))) } catch {}",
    "font": "new FontFace('leak', `url(${there}font)`).load().catch(() => {})",
    "css": "ui.css('--hatch', `url(${there}css)`)",
    "hatch": "ui.hatch(`url(${there}hatch)`)",
}


async def what_gets_out(g):
    """Every address on another server that a program manages to reach."""
    heard = []

    class Ear(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            heard.append(self.path)
            try:
                self.send_error(404)
            except ConnectionError:
                pass  # the program is over already
        do_POST = do_GET

        def log_message(self, *args):
            pass
    ear = http.server.ThreadingHTTPServer(("localhost", 0), Ear)
    threading.Thread(target=ear.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
    for code in LEAKS.values():
        await g.run(f"const there = 'http://localhost:{ear.server_port}/'\n{code}\nwait(100)\nsetTimeout(() => {{}}, 100)\nwait(500)", 900)
    ear.shutdown()
    return heard


@test
async def nothing_a_program_sees_can_leave(g):
    equal(await what_gets_out(g), [])


# --- the camera -------------------------------------------------------------

@test
async def a_program_sees(g):
    await g.page.evaluate(SPY)
    await g.run("""const pixels = camPixels()
        const colours = new Set()
        for (let i = 0; i < pixels.length; i += 4) colours.add(pixels.slice(i, i + 3).join())
        image(cam(), 0, 0, W, H)
        throw JSON.stringify([camW, camH, pixels.length, colours.size > 1 || !colours.has('0,0,0'), camColor(0.5, 0.5), has("camera"), cam().width])""", 2500)
    found = json.loads((await g.status()).split(": ", 1)[1])
    equal([*found[:4], *found[5:]], [320, 200, 320 * 200 * 4, True, True, 320])  # the shape of the screen
    middle = [int(value) for value in re.findall(r"\d+", found[4])]
    assert max(abs(a - b) for a, b in zip(middle, await g.pixel(640, 400))) < 60, (middle, await g.pixel(640, 400))
    equal(await g.page.evaluate("tracks.map((track) => [track.kind, track.readyState])"), [["video", "ended"]])
    equal(await g.page.evaluate("document.querySelectorAll('video').length"), 0)


@test
async def pictures_keep_coming(g):
    await g.run("""let last, changes = 0
        while (time() < 2.5) { const now = camPixels(); if (last && now !== last && now.some((v, i) => v !== last[i])) changes++; last = now; wait(5) }
        throw changes""", 4500)
    assert int((await g.status()).split(": ")[1]) > 8, await g.status()


@test
async def camera_options_count_before_the_first_picture(g):
    await g.page.evaluate(SPY)
    await g.run('camera({ facing: "environment", w: 64 })\nconst a = [camW, camH]\ncamera({ w: 9999 })\nthrow JSON.stringify([...a, camW])', 2500)
    equal(json.loads((await g.status()).split(": ", 1)[1]), [64, 40, 640])
    equal(await g.page.evaluate("[asked.length, tracks.map((track) => track.readyState)]"), [1, ["ended"]])


@test
async def without_a_camera_everything_is_black(g):
    await g.page.evaluate(SPY)
    await g.page.evaluate("window.refuse = ['video']")
    await g.run("""cls("red")
        camera({ w: 100 })
        image(cam(), 0, 0, 50)
        torch()
        throw JSON.stringify([camW, camH, [...camPixels().slice(0, 4)], camColor(2, -1), has("camera"), has("torch")])""", 1200)
    equal(json.loads((await g.status()).split(": ", 1)[1]), [100, 62, [0, 0, 0, 255], "rgb(0,0,0)", False, False])
    equal([await g.pixel(5, 5), await g.pixel(5, 40)], [[0, 0, 0, 255], [255, 0, 0, 255]])  # it kept its shape


@test
async def camera_and_microphone_are_one_question(g):
    await g.page.evaluate(SPY)
    await g.run("while (true) { cam(); mic(); frame() }", 1200)
    equal(await g.page.evaluate("asked"), ["video,audio"])
    equal(sorted(await live_tracks(g)), ["audio", "video"])
    await g.esc()
    equal(await live_tracks(g), [])
    await g.page.evaluate("window.refuse = ['video']")
    await g.run("while (true) { cam(); mic(); frame() }", 1200)
    equal((await live_tracks(g), await g.page.evaluate("asked.slice(1)")), (["audio"], ["video,audio", "video", "audio"]))
    assert "without the camera" in await g.status(), await g.status()


@test
async def esc_before_the_first_picture_turns_the_camera_off(g):
    await g.page.evaluate(SPY)
    await g.page.evaluate("HTMLVideoElement.prototype.requestVideoFrameCallback = () => {}")  # so that none ever comes
    await g.run("while (true) { cam(); mic(); frame() }", 500)
    equal(sorted(await live_tracks(g)), ["audio", "video"])
    await g.esc()
    equal(await live_tracks(g), [])
    await g.page.click("#run")  # and at once again
    await g.page.wait_for_timeout(500)
    equal(sorted(await live_tracks(g)), ["audio", "video"])
    await g.esc()
    equal(await live_tracks(g), [])


@test
async def swapping_the_camera_for_another_program_leaves_none_on(g):
    await g.page.evaluate(SPY)
    for code in ['camera({ facing: "environment" }); while (true) { cam(); frame() }', "while (true) { cam(); frame() }", "while (true) frame()"]:
        await g.run(code, 1000)
    equal(await live_tracks(g), [])
    for _ in range(3):  # quickly one after the other
        await g.page.fill(CODE, 'camera({ facing: "environment" }); while (true) { cam(); frame() }')
        await g.page.click("#run")
        await g.page.fill(CODE, "while (true) { cam(); frame() }")
        await g.page.click("#run")
    await g.page.wait_for_timeout(1500)
    equal(len(await live_tracks(g)), 1)
    await g.esc()
    equal(await live_tracks(g), [])


@test
async def movement_is_found_where_it_is(g):
    found = await g.page.evaluate("""async () => {
        const { createMovementFinder } = await import('/engine/sensors/movement.js');
        const { createBuffers, openMemory } = await import('/engine/sensors/layout.js');
        const memory = openMemory(createBuffers());
        const look = createMovementFinder(memory);
        const [w, h] = [320, 200];
        const picture = (box, light = 0) => Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => {
          const x = (i >> 2) % w, y = Math.floor((i >> 2) / w);
          return 80 + light + ((x * 7 + y * 13) % 5) + (box && Math.abs(x - box[0]) < 20 && Math.abs(y - box[1]) < 20 ? 120 : 0); });
        const now = () => [memory.movement[0], ...memory.movementCenter];
        const steps = [];
        const show = (...args) => { look(picture(...args), w, h); steps.push(now()); };
        show(); show(); show(null, 40); // the first one, the same again, a lamp goes on
        show([240, 50], 40); show([240, 50], 40);
        const spot = memory.movementGrid[6 * 32 + 24], elsewhere = memory.movementGrid[18 * 32 + 5];
        for (let i = 0; i < 12; i++) look(picture([240, 50], 40), w, h);
        steps.push(now());
        const big = picture([100, 100]);
        const start = performance.now();
        for (let i = 0; i < 50; i++) look(big, w, h);
        return { steps, spot, elsewhere, ms: (performance.now() - start) / 50 }; }""")
    steps = found["steps"]
    equal([step[0] for step in steps[:3]], [0, 0, 0])
    for step in steps[3:5]:
        assert step[0] > 0.02 and abs(step[1] - 0.75) < 0.04 and abs(step[2] - 0.25) < 0.04 and step[3] == 1, steps
    equal(steps[5][3], 0)  # still again
    assert found["spot"] > 0.3 and found["elsewhere"] == 0, found
    assert found["ms"] < 10, found  # really under 1; but a busy machine is no reason to fail


@test
async def a_program_sees_movement(g):
    if g.engine == "firefox":  # its pretend camera shows one even colour
        return
    await g.run("""let most = 0, middle = null
        while (time() < 2.5) { most = Math.max(most, motion()); middle = motionCenter() ?? middle; frame() }
        throw JSON.stringify([most > 0.02, middle?.x > 0 && middle.x < W, motionGrid.length === gridW * gridH, motionAt(9, 9)])""", 4500)
    equal(json.loads((await g.status()).split(": ", 1)[1])[:3], [True, True, True])
    await g.page.wait_for_timeout(3000)  # Chromium needs 2 s to end a worker that sleeps
    assert not [worker.url for worker in g.page.workers if "movement" in worker.url]


# --- the editor -------------------------------------------------------------

@test
async def a_program_cannot_change_the_code(g):
    for code in ["source().replace('a', 'b')\neditor.glitch(100)", "document.body.remove()", "postMessage({ type: 'code', code: 'x' })"]:
        await g.run(code, 300)
        equal(await g.code(), code)


@test
async def the_code_block_is_centred(g):
    for width, height, left, top in [(1280, 1000, 160, 200), (1280, 800, 160, 108), (900, 800, 18, 108)]:  # or as low as the masthead and the tabs need
        await g.page.set_viewport_size({"width": width, "height": height})
        await g.page.wait_for_timeout(50)
        box = await g.page.locator(".prompt").bounding_box()
        equal((box["x"], box["y"]), (left, top))


@test
async def long_code_scrolls_inside_the_block(g):
    await g.page.fill(CODE, "\n".join(f"print({i})  // {'long ' * 60}" for i in range(200)))
    run = await g.page.locator("#run").bounding_box()
    assert run["y"] + run["height"] < g.page.viewport_size["height"], run
    await g.page.evaluate("document.querySelector('.is-open .editor__input').scrollTo(99999, 99999)")
    await g.page.wait_for_timeout(100)
    text, shown = await g.page.evaluate(
        "['.is-open .editor__input', '.is-open .editor__code'].map((s) => { const e = document.querySelector(s); return [e.scrollLeft, e.scrollTop]; })"
    )
    assert max(abs(a - b) for a, b in zip(text, shown)) <= 1, (text, shown)


async def wrong_lines(g):
    """The marked lines: their numbers, and what they say."""
    return await g.page.evaluate(
        "['number', 'line'].map((part) => [...document.querySelectorAll(`.is-open .editor__${part}.is-wrong`)].map((e) => e.textContent))")


async def type_code(g, keys):
    """Types like a person. | in the result is where the cursor ends up."""
    await g.page.fill(CODE, "")
    for key in keys:
        await (g.page.keyboard.press(key) if len(key) > 1 else g.page.keyboard.type(key))
    return await g.page.evaluate(
        "() => { const e = document.querySelector('.is-open .editor__input'); return e.value.slice(0, e.selectionStart) + '|' + e.value.slice(e.selectionStart); }")


@test
async def every_line_has_a_number_beside_it(g):
    await g.page.fill(CODE, "\n".join(["print(1)"] * 120))
    tops = await g.page.evaluate(
        "['number', 'line'].map((part) => [...document.querySelectorAll(`.is-open .editor__${part}`)].map((e) => e.getBoundingClientRect().top))")
    equal(len(tops[0]), 120)
    assert all(abs(a - b) < 1 for a, b in zip(*tops)), tops
    equal(await g.page.evaluate("document.querySelector('.is-open .editor__numbers').scrollWidth <= document.querySelector('.is-open .editor__numbers').clientWidth"), True)


@test
async def the_wrong_line_is_marked_until_it_changes(g):
    if g.engine == "webkit":  # Safari does not say where
        return
    await g.run('print("hi")\nfoo()\nprint("bye")')
    equal(await wrong_lines(g), [["2"], ["foo()"]])
    await g.page.focus(CODE)
    await g.page.keyboard.press("Control+Home")
    await g.page.keyboard.type("// new")
    await g.page.keyboard.press("Enter")
    equal(await wrong_lines(g), [["3"], ["foo()"]])
    await g.page.keyboard.press("ArrowDown")
    await g.page.keyboard.type("x")
    equal(await wrong_lines(g), [[], []])


@test
async def running_again_clears_the_mark(g):
    await g.run("let x = = 2", 1500)
    await g.page.evaluate("document.querySelector('.is-open .editor__input').value = 'cls()'")  # no edit to notice
    await g.page.click("#run")
    await g.page.wait_for_timeout(600)
    equal(await wrong_lines(g), [[], []])


@test
async def a_loose_bracket_is_the_wrong_line(g):
    for code, line in [
        ("cls()\nwhile (true) {\n  frame()\n\ncls()", "2"),
        ("cls()\nif (W) {\n  cls()\n}\n}\ncls()", "5"),
        ('print("hi"\ncls()', "1"),
        ('print("(")\n// {\nconst r = /[{(]/\nprint((1)\n\ncls()', "4"),
    ]:
        await g.run(code, 1500)
        equal((await wrong_lines(g))[0], [line])
        assert f"line {line}:" in await g.status(), await g.status()


@test
async def the_wrong_line_scrolls_into_sight(g):
    if g.engine == "webkit":
        return
    await g.run("\n" * 150 + "foo()")
    mark = await g.page.locator(".is-open .editor__line.is-wrong").bounding_box()
    editor = await g.page.locator("#editor").bounding_box()
    assert editor["y"] < mark["y"] < editor["y"] + editor["height"] - mark["height"], (mark, editor)


@test
async def brackets_close_themselves(g):
    for keys, want in [
        ("print(", "print(|)"),
        ("print()", "print()|"),
        ('print("hi', 'print("hi|")'),
        ('print("hi")', 'print("hi")|'),
        (["f", "(", "Backspace"], "f|"),
        (['"', "Backspace"], "|"),
        ("// don't (", "// don't (|"),
        ('"it\'s (', '"it\'s (|"'),
        (["a", "Home", "("], "(|a"),
        (["{", "Delete", "{"], "{{|}"),
        (["{", "Enter", "a"], "{\n  a|\n}"),
        ([*"if (W) {", "Enter", *"cls()", "Enter", "}"], "if (W) {\n  cls()\n}|"),  # every character, as from paper
        ([*"{ // why", "Delete", "Delete", "Enter"], "{ // why\n  |"),
        (["{", "Enter", "{", "Enter", "a", "Enter", "}", "Enter", "}"], "{\n  {\n    a\n  }\n}|"),
        ([*"()", "ArrowLeft", "ArrowLeft", "Delete", "("], "(|)"),  # the one that was missing
    ]:
        equal(await type_code(g, keys), want)
    await g.page.keyboard.press("Control+z")
    equal(await g.code(), ")")


@test
async def the_bracket_at_the_cursor_lights_up_with_its_other_half(g):
    code = 'f(a[1], ")")\n{\n}\n('
    await g.page.fill(CODE, code)
    for cursor, want in [(1, [1, 11]), (2, [1, 11]), (12, [1, 11]), (4, [3, 5]), (3, [3, 5]), (9, []), (0, []), (15, [13, 15]), (len(code), [])]:
        await g.page.evaluate("at => { const e = document.querySelector('.is-open .editor__input'); e.focus(); e.setSelectionRange(at, at); }", cursor)
        await g.page.wait_for_timeout(60)
        equal((cursor, await g.page.evaluate("[...document.querySelectorAll('.is-open .is-pair')].map((e) => Number(e.dataset.at))")), (cursor, want))


async def select(g, start, end=None):
    await g.page.evaluate("([a, b]) => { const e = document.querySelector('.is-open .editor__input'); e.focus(); e.setSelectionRange(a, b); }", [start, start if end is None else end])


async def selected(g):
    return await g.page.evaluate("() => { const e = document.querySelector('.is-open .editor__input'); return e.value.slice(e.selectionStart, e.selectionEnd); }")


@test
async def tab_moves_the_selected_lines(g):
    code = "a()\n\n  b()\n\tc()\nd()"
    await g.page.fill(CODE, code)
    await select(g, 1, code.index("\nd"))  # from inside the first line
    await g.page.keyboard.press("Tab")
    equal(await g.code(), "  a()\n\n    b()\n  \tc()\nd()")
    equal(await selected(g), "()\n\n    b()\n  \tc()")
    for want in ["a()\n\n  b()\n\tc()\nd()", "a()\n\nb()\nc()\nd()", "a()\n\nb()\nc()\nd()"]:
        await g.page.keyboard.press("Shift+Tab")
        equal(await g.code(), want)
    await g.page.keyboard.press("Control+z")
    equal(await g.code(), code)

    await select(g, 0, 4)  # a whole line, with its end: not the next one
    await g.page.keyboard.press("Tab")
    equal(await selected(g), "  a()\n")
    await g.page.keyboard.press("Shift+Tab")
    equal(await g.code(), code)

    await select(g, code.index("b()") + 1)  # nothing selected
    await g.page.keyboard.press("Shift+Tab")
    await g.page.keyboard.type("X")
    equal(await g.code(), "a()\n\nbX()\n\tc()\nd()")


@test
async def alt_and_arrows_change_the_number_at_the_cursor(g):
    for code, at, keys, want in [
        ("size(48)", 7, ["Up"], "size(49)"),
        ("size(48)", 5, ["Shift+Up"], "size(58)"),
        ("fade(0.08)", 6, ["Up", "Up", "Up"], "fade(0.11)"),
        ("fade(.5)", 6, ["Down"], "fade(0.4)"),
        ("at(1, 0)", 6, ["Down", "Down", "Up"], "at(1, -1)"),
        ("at(1, -1)", 8, ["Up", "Up"], "at(1, 1)"),
        ("x-1", 3, ["Down", "Down"], "x- -1"),
        ("x1 + 0xff + '5' // 7", 1, ["Up"], "x1 + 0xff + '5' // 7"),
        ("x1 + 0xff + '5' // 7", 7, ["Up"], "x1 + 0xff + '5' // 7"),
        ("x1 + 0xff + '5' // 7", 20, ["Up"], "x1 + 0xff + '5' // 7"),
    ]:
        await g.page.fill(CODE, code)
        await select(g, at)
        for key in keys:
            await g.page.keyboard.press("Alt+" + (key.replace("Up", "ArrowUp").replace("Down", "ArrowDown")))
        equal(await g.code(), want)
    await g.page.fill(CODE, "size(48)")
    await select(g, 7)
    for _ in range(5):
        await g.page.keyboard.press("Alt+ArrowUp")
    equal(await g.status(), "ready")  # not run yet, so it does not start by itself
    await g.page.keyboard.press("Control+z")
    equal(await g.code(), "size(48)")


@test
async def changing_a_number_runs_again_until_esc(g):
    await g.run('const n = 1\ncls(n > 20 ? "red" : "blue")')
    equal(await g.pixel(5, 5), [0, 0, 255, 255])
    await select(g, 11)
    for _ in range(3):
        await g.page.keyboard.press("Alt+Shift+ArrowUp")
    await g.page.wait_for_timeout(1000)
    equal(await g.pixel(5, 5), [255, 0, 0, 255])
    await g.esc()
    await g.page.keyboard.press("Alt+ArrowUp")
    await g.page.wait_for_timeout(300)
    equal(await g.status(), "stopped")  # Esc is the brake


@test
async def code_is_coloured(g):
    code = 'while (true) { // a "note"\n  print("// no", `\nif`, a.of, 8 / .5) /* two\nlines */\n}\nlet b = null<b>'
    await g.page.fill(CODE, code)
    equal(await g.page.evaluate("['comment', 'keyword', 'maker', 'function', 'string', 'number'].map((kind) => [...document.querySelectorAll(`.is-open .is-${kind}`)].map((e) => e.textContent))"),
          [['// a "note"', "/* two", "lines */"], ["while"], ["let"], ["print"], ['"// no"', "`", "if`"], ["true", "8", ".5", "null"]])
    equal((await g.page.text_content(".is-open .editor__code")), code + "\n")


# --- saving and loading -----------------------------------------------------

@test
async def save_and_load_round_trip(g):
    code = 'print("здравей")\n\tcls()\n'
    await g.page.evaluate("delete window.showSaveFilePicker")  # its dialog cannot be driven from here
    await g.page.fill(CODE, code)
    async with g.page.expect_download() as download:
        await g.page.keyboard.press("Control+s")
    download = await download.value
    equal(download.suggested_filename, "name.js")
    saved = pathlib.Path(await download.path())
    equal(saved.read_bytes().decode("utf-8"), code)

    await g.page.fill(CODE, "something else")
    await load(g, "mine.js", saved.read_bytes())
    equal(await g.code(), code)
    equal(await g.page.input_value(NAME), "mine.js")
    await g.page.keyboard.press("Alt+1")
    equal(await g.code(), "something else")


@test
async def a_saved_program_keeps_its_name(g):
    await g.page.evaluate("delete window.showSaveFilePicker")
    await load(g, "mine.js", b"cls()")
    async with g.page.expect_download() as download:
        await g.page.click("#save")
    equal((await download.value).suggested_filename, "mine.js")


async def load(g, name, data):
    async with g.page.expect_file_chooser() as chooser:
        await g.page.click("#load")
    await (await chooser.value).set_files({"name": name, "mimeType": "text/javascript", "buffer": data})
    await g.until("name => document.querySelector('.tab.is-open .tab__name').value.endsWith(name)", arg=name)


# --- tabs -------------------------------------------------------------------

async def tab_names(g):
    return await g.page.evaluate("[...document.querySelectorAll('.tab__name')].map((name) => name.value)")


async def marked(g, mark):
    return await g.page.evaluate(
        "mark => [...document.querySelectorAll(`.tab.is-${mark} .tab__name`)].map((name) => name.value)", mark)


async def load_example(g, file):
    i = next(i for i, example in enumerate(EXAMPLES) if example["file"] == file)
    await g.page.evaluate(f"document.querySelector('[data-load=\"{i}\"]').click()")


@test
async def an_example_never_replaces_my_code(g):
    await g.page.fill(CODE, "my precious program")
    await load_example(g, "orbit.js")
    equal(await tab_names(g), ["name.js", "orbit.js"])
    assert "blend" in await g.code()
    await g.page.click(".tab:first-child")
    equal(await g.code(), "my precious program")


@test
async def an_untouched_example_makes_way(g):
    await load_example(g, "orbit.js")
    await load_example(g, "maze.js")
    equal(await tab_names(g), ["maze.js"])


@test
async def tabs_keep_their_own_undo_and_scroll(g):
    await g.page.fill(CODE, "")
    await g.page.keyboard.type("one")
    await g.page.keyboard.press("Alt+n")
    await g.page.keyboard.type("\n" * 60 + "two")
    await g.page.wait_for_timeout(200)  # Firefox scrolls to the cursor a little later
    scroll = await g.page.evaluate("document.querySelector('.is-open .editor__input').scrollTop")
    assert scroll > 0, scroll
    await g.page.keyboard.press("Alt+1")
    equal(await g.code(), "one")
    await g.page.keyboard.press("Control+z")
    assert await g.code() != "one", "undo did nothing"
    await g.page.keyboard.press("Alt+2")
    assert (await g.code()).endswith("two"), repr(await g.code())
    equal(await g.page.evaluate("document.querySelector('.is-open .editor__input').scrollTop"), scroll)


@test
async def undo_and_redo(g):
    await g.page.fill(CODE, "")
    await g.page.keyboard.type("one two")
    await g.page.keyboard.press("Tab")
    equal(await g.code(), "one two  ")
    await g.page.keyboard.press("Control+z")
    equal(await g.code(), "one two")
    await g.page.keyboard.press("Control+z")
    equal(await g.code(), "one ")
    await g.page.keyboard.press("Control+y")
    equal(await g.code(), "one two")
    await g.page.keyboard.press("Control+z")
    await g.page.keyboard.type("X")
    await g.page.keyboard.press("Control+Shift+Z")  # nothing left to redo
    equal(await g.code(), "one X")
    for _ in range(9):
        await g.page.keyboard.press("Control+z")
    assert (await g.code()).startswith("// Ctrl+Enter"), await g.code()


@test
async def a_program_keeps_running_while_i_look_at_another(g):
    await g.run('let n = 0\nwhile (true) { cls(n++ % 2 ? "red" : "blue"); frame() }')
    await g.page.keyboard.press("Alt+n")
    equal(await marked(g, "running"), ["name.js"])
    equal(await marked(g, "open"), ["program.js"])
    seen = set()
    for _ in range(20):
        seen.add(tuple(await g.pixel(5, 5)))
        await g.page.wait_for_timeout(20)
    equal(len(seen), 2)
    await g.run("while (true) {}")
    equal(await marked(g, "running"), ["program.js"])
    await g.esc()
    equal(await marked(g, "running"), [])


@test
async def an_error_in_another_tab_says_which(g):
    await g.run("wait(500)\nfoo()", 100)
    await g.page.keyboard.press("Alt+n")
    await g.page.wait_for_timeout(800)
    assert (await g.status()).startswith("name.js: error"), await g.status()


@test
async def tabs_are_remembered(g):
    await g.page.fill(CODE, "first")
    await g.page.keyboard.press("Alt+n")
    await g.page.fill(CODE, "second")
    await g.page.fill(NAME, "mine")
    await g.page.reload()  # at once: nothing may depend on a pause
    await g.page.wait_for_selector("[data-load]", state="attached")
    equal(await tab_names(g), ["name.js", "mine.js"])
    equal(await g.code(), "second")
    equal(await marked(g, "changed"), ["name.js", "mine.js"])
    await g.page.keyboard.press("Alt+1")
    equal(await g.code(), "first")


@test
async def nonsense_in_storage_is_ignored(g):
    for nonsense in ["{", "[]", "null", '{"programs":[{"name":1}]}', '{"active":7,"programs":[{"name":"a.js","code":"x"}]}']:
        await g.page.evaluate("text => { onpagehide = () => localStorage.setItem('gljch.tabs', text); }", nonsense)
        await g.page.reload()
        await g.page.wait_for_selector("[data-load]", state="attached")
        await g.page.wait_for_timeout(200)
        equal(len(await tab_names(g)), 1)


@test
async def a_closed_tab_can_be_brought_back(g):
    await g.page.fill(CODE, "first")
    await g.page.keyboard.press("Alt+n")
    await g.page.fill(CODE, "second")
    await g.page.click(".tab:first-child .tab__close")
    equal(await tab_names(g), ["program.js"])
    equal(await g.code(), "second")
    await g.page.click(".status__button")
    equal(await tab_names(g), ["name.js", "program.js"])
    equal(await g.code(), "first")


@test
async def closing_the_last_tab_leaves_an_empty_one(g):
    await g.run("while (true) {}")
    await g.page.keyboard.press("Alt+w")
    equal((await tab_names(g), await g.code()), (["program.js"], ""))
    equal(await marked(g, "running"), [])
    await g.page.click(CODE)
    await g.page.keyboard.type("still works")
    equal(await g.code(), "still works")


@test
async def a_tab_can_be_renamed(g):
    for typed, name in [("art", "art.js"), ("a/b:c.js", "abc.js"), ("", "abc.js"), ("рисунка", "рисунка.js")]:
        before = await g.code()
        await g.page.fill(NAME, typed)
        await g.page.keyboard.press("Enter")
        equal(await tab_names(g), [name])
        equal(await g.code(), before)


@test
async def saving_clears_the_mark(g):
    await g.page.evaluate("delete window.showSaveFilePicker")
    equal(await marked(g, "changed"), [])
    await g.page.fill(CODE, "cls()")
    equal(await marked(g, "changed"), ["name.js"])
    async with g.page.expect_download():
        await g.page.click("#save")
    equal(await marked(g, "changed"), [])


@test
async def many_tabs_stay_reachable(g):
    for _ in range(12):
        await g.page.keyboard.press("Alt+n")
        await g.page.keyboard.type("x")
    equal(len(await tab_names(g)), 13)
    strip = await g.page.locator(".tabs").bounding_box()
    new = await g.page.locator(".tabs__new").bounding_box()
    assert new["x"] + new["width"] <= strip["x"] + strip["width"], (new, strip)
    assert strip["x"] + strip["width"] <= 1280, strip


@test
async def a_program_cannot_reach_the_tabs(g):
    await g.run("localStorage.clear()")
    assert "localStorage is not defined" in await g.status(), await g.status()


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


# --- capture and links ------------------------------------------------------

# How far two pictures are apart, 0 to 255, on average and where they differ most:
# looked at from a distance, because letters are smoothed a little differently.
DIFFERENCE = """async ([a, b]) => {
    const [one, two] = await Promise.all([a, b].map(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const ctx = new OffscreenCanvas(80, 50).getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, 80, 50);
      return [image.width, image.height, ctx.getImageData(0, 0, 80, 50).data]; }));
    const apart = [...one[2]].map((value, i) => Math.abs(value - two[2][i]));
    return { sizes: [one.slice(0, 2), two.slice(0, 2)], mean: apart.reduce((a, b) => a + b) / apart.length, most: Math.max(...apart) }; }"""


async def captured(g, press):
    async with g.page.expect_download() as download:
        await press()
    return await download.value


@test
async def capture_is_the_whole_mess(g):
    await g.run('''cls("navy"); color("hotpink"); circle(300, 300, 250)
        editor.tilt(6); editor.fade(0.8); ui.color("lime"); ui.thick(6); ui.wiggle(8)
        // ''' + "long " * 60 + "\n" * 40)
    await g.ended()
    await g.page.keyboard.press("F1")
    await g.page.click("#tab-reference")
    await g.page.evaluate("document.querySelector('.help__pages').scrollTop = 300; document.querySelector('.is-open .editor__input').scrollTop = 200")
    await g.page.mouse.move(5, 795)
    await g.page.wait_for_timeout(300)
    real = await g.page.screenshot()
    download = await captured(g, lambda: g.page.keyboard.press("Alt+KeyC"))
    assert download.suggested_filename.endswith(".png"), download.suggested_filename
    picture = pathlib.Path(await download.path()).read_bytes()
    SHOTS.mkdir(parents=True, exist_ok=True)
    (SHOTS / f"{g.engine}-capture.png").write_bytes(picture)
    (SHOTS / f"{g.engine}-capture-real.png").write_bytes(real)
    found = await g.page.evaluate(DIFFERENCE, [base64.b64encode(data).decode() for data in (real, picture)])
    equal(found["sizes"], [[1280, 800]] * 2)
    assert found["mean"] < 3 and found["most"] < 60, found


@test
async def capture_works_while_everything_moves(g):
    await g.run('editor.shake(9000)\neditor.crash("oh no")\nwhile (true) { cls(rnd(360)); ui.glitch(50); frame() }')
    await captured(g, lambda: g.page.keyboard.press("Alt+KeyC"))
    assert (await g.status()).startswith("captured"), await g.status()
    await g.esc()
    await captured(g, lambda: g.page.click("#capture"))


@test
async def a_link_brings_the_program_but_does_not_run_it(g):
    code = 'print("Здравей 🙂 + / = &")\ncls("red")\n'
    await g.page.fill(CODE, code)
    await g.page.evaluate("navigator.clipboard.writeText = async (text) => { window.copied = text; }")
    await g.page.click("#link")
    await g.until("window.copied")
    link, name = await g.page.evaluate("window.copied"), await g.page.input_value(NAME)
    await g.page.evaluate("localStorage.clear()")
    await g.page.goto("about:blank")
    await g.page.goto(link)
    await g.page.wait_for_selector("[data-load]", state="attached")
    equal([await g.code(), await g.page.input_value(NAME)], [code, name])
    assert "#" not in g.page.url, g.page.url
    await g.page.wait_for_timeout(1000)
    assert await g.pixel(5, 5) != [255, 0, 0, 255]
    await g.page.evaluate("location.hash = 'code=nonsense'")
    await g.page.wait_for_timeout(200)
    assert "damaged" in await g.status(), await g.status()
    equal(await g.code(), code)


# The reference library `qrcode` draws the same squares for this text, at level L with mask 3.
QR_SAMPLES = {1: "f97989059455d2f8", 100: "7afcde8eec8a6513", 500: "27e77a2c7c41fb26"}


@test
async def a_qr_code_is_drawn_by_the_book(g):
    for length, want in QR_SAMPLES.items():
        rows = await g.page.evaluate("""async (text) => {
            const { makeQr } = await import('/interface/send/qr.js');
            return makeQr(text, { mask: 3 }).map((row) => row.map(Number).join('')); }""", ("gljch " * 100)[:length])
        equal(hashlib.sha256("\n".join(rows).encode()).hexdigest()[:16], want)


@test
async def a_program_goes_to_a_phone_through_a_qr_code(g):
    code = 'print("Здравей 🙂")\ncls("red")\n'
    await g.page.fill(CODE, code)
    await g.page.evaluate("navigator.clipboard.writeText = async (text) => { window.copied = text; }")
    await g.page.click("#send")
    await g.page.wait_for_selector("#send-panel", state="visible")
    size, dark = await g.page.evaluate("""() => { const c = document.querySelector('.send__code'); const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
        let dark = 0; for (let i = 0; i < data.length; i += 4) dark += data[i] < 128; return [c.getBoundingClientRect().width, dark / data.length * 4]; }""")
    assert size > 200 and 0.25 < dark < 0.6, (size, dark)
    assert "website" in await g.page.inner_text("#send-panel")  # localhost is no use to a phone
    await g.page.click("[data-copy]:visible")
    await g.until("window.copied")
    link = await g.page.evaluate("window.copied")
    assert "#c=" in link and len(link) < 120, link
    await g.page.evaluate("localStorage.clear()")
    await g.page.goto("about:blank")
    await g.page.goto(link)
    await g.page.wait_for_selector("[data-load]", state="attached")
    equal([await g.code(), await g.page.input_value(NAME)], [code, "name.js"])
    assert "#" not in g.page.url, g.page.url


@test
async def a_program_too_big_for_a_qr_code_says_so(g):
    await g.page.evaluate("""() => { const e = document.querySelector('.is-open .editor__input');
        e.value = Array.from({ length: 3000 }, () => Math.random().toString(36)[3]).join(''); }""")
    await g.page.click("#send")
    await g.page.wait_for_selector("#send-panel", state="visible")
    assert "too big" in await g.page.inner_text("#send-panel")
    assert not await g.page.is_visible(".send__code")
    await g.esc()
    assert not await g.page.is_visible("#send-panel")


@test
async def datasette_tape_survives_walkman_drift_wow_and_dropout(g):
    result = await g.page.evaluate("""async () => {
        const { encodeProgramToTape, createTapeDecoder, decompressProgram, decodeProgramFromPcm } = await import('/engine/chirp/tape.js');
        const simulateCassette = (pcm, txRate, rxRate, { alpha, wowDepth = 0.002, wowHz = 4, snrDb = 10, echoMs = 15, echoGain = 0.35, dropoutAtSec = 0, dropoutMs = 0 }) => {
          const outLen = Math.round(((pcm.length / txRate) / alpha + 0.2) * rxRate);
          const warped = new Float32Array(outLen);
          let srcPos = -0.05 * txRate;
          for (let i = 0; i < outLen; i++) {
            const instSpeed = alpha * (1 + wowDepth * Math.sin(2 * Math.PI * wowHz * (i / rxRate)));
            if (srcPos >= 0 && srcPos < pcm.length - 1) {
              const idx = Math.floor(srcPos), frac = srcPos - idx;
              warped[i] = pcm[idx] * (1 - frac) + pcm[idx + 1] * frac;
            }
            srcPos += (txRate / rxRate) * instSpeed;
          }
          if (dropoutMs > 0) {
            const s = Math.round(dropoutAtSec * rxRate);
            const e = Math.min(outLen, s + Math.round((dropoutMs / 1000) * rxRate));
            for (let i = s; i < e; i++) warped[i] = 0;
          }
          const out = new Float32Array(outLen);
          const delay = Math.round((echoMs / 1000) * rxRate);
          let sigPower = 0;
          for (let i = 0; i < outLen; i++) {
            out[i] += warped[i];
            if (i + delay < outLen) out[i + delay] += warped[i] * echoGain;
            sigPower += warped[i] * warped[i];
          }
          const std = Math.sqrt(Math.max(1e-6, sigPower / outLen) / (10 ** (snrDb / 10)));
          let seed = 424242;
          const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
          for (let i = 0; i < outLen; i++) {
            const u1 = Math.max(1e-7, rand()), u2 = rand();
            out[i] += Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * std;
          }
          return out;
        };

        const program = {
          name: 'walkman.js',
          code: '// Recorded on cassette! Здравей 📼\\nwhile (true) { color(rnd(360)); circle(rnd(W), rnd(H), 20); frame() }\\n',
        };
        const tape = await encodeProgramToTape(program, { sampleRate: 44100 });
        const fast = simulateCassette(tape.pcm, 44100, 48000, { alpha: 1.045, dropoutAtSec: 2.1, dropoutMs: 140 });
        let fastComp = null;
        const dec = createTapeDecoder({ sampleRate: 48000, onComplete: (c) => { fastComp = c; } });
        for (let i = 0; i < fast.length; i += 128) dec.push(fast.subarray(i, i + 128));
        const gotFast = fastComp ? await decompressProgram(fastComp) : null;

        const slow = simulateCassette(tape.pcm, 44100, 48000, { alpha: 0.96 });
        const gotSlow = await decodeProgramFromPcm(slow, 48000);
        return { want: program, gotFast, gotSlow };
    }""")
    equal(result["gotFast"], result["want"])
    equal(result["gotSlow"], result["want"])


@test
async def datasette_saves_wav_and_loads_it_into_a_new_tab_without_running(g):
    code = 'print("from tape 📼")\ncls("red")\n'
    await g.page.fill(CODE, code)
    await g.page.fill(NAME, "mixtape.js")
    await g.page.click("#tape")
    await g.page.wait_for_selector("#tape-panel", state="visible")
    download = await captured(g, lambda: g.page.click("[data-tape-wav]"))
    equal(download.suggested_filename, "mixtape.wav")
    wav_bytes = pathlib.Path(await download.path()).read_bytes()
    assert wav_bytes[:4] == b"RIFF" and wav_bytes[8:12] == b"WAVE", wav_bytes[:12]
    await g.esc()
    assert not await g.page.is_visible("#tape-panel")

    await g.page.fill(CODE, "// other tab")
    await g.page.fill(NAME, "other.js")
    async with g.page.expect_file_chooser() as chooser:
        await g.page.click("#load")
    await (await chooser.value).set_files({"name": "mixtape.wav", "mimeType": "audio/wav", "buffer": wav_bytes})
    await g.until("document.querySelector('.tab.is-open .tab__name').value === 'mixtape.js'")
    equal(await g.code(), code)
    # Never auto-runs somebody else's recording.
    await g.page.wait_for_timeout(400)
    assert await g.pixel(5, 5) != [255, 0, 0, 255]


@test
async def datasette_listens_over_the_microphone_into_a_new_tab(g):
    if not await can_hear(g):
        return
    want_code = 'print("over the air!")\ncls("red")\n'
    await g.page.evaluate("""async (code) => {
        const { encodeProgramToTape } = await import('/engine/chirp/tape.js');
        window.__tapeTracks = [];
        navigator.mediaDevices.getUserMedia = async () => {
          const ac = new AudioContext();
          if (ac.state === 'suspended') await ac.resume();
          const dest = ac.createMediaStreamDestination();
          // Play back 3% fast to mimic an off-speed cassette Walkman!
          const { pcm } = await encodeProgramToTape({ name: 'airtape.js', code }, { sampleRate: ac.sampleRate });
          const buf = ac.createBuffer(1, pcm.length, ac.sampleRate);
          buf.copyToChannel(pcm, 0);
          const src = ac.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = 1.03;
          src.connect(dest);
          src.start(ac.currentTime + 0.2);
          window.__tapeTracks.push(...dest.stream.getTracks());
          return dest.stream;
        };
    }""", want_code)
    await g.page.click("#tape")
    await g.page.wait_for_selector("#tape-panel", state="visible")
    await g.page.click("[data-tape-listen]")
    await g.until("document.querySelector('.tab.is-open .tab__name').value === 'airtape.js'", timeout=15000)
    equal(await g.code(), want_code)
    assert not await g.page.is_visible("#tape-panel")
    live = await g.page.evaluate("window.__tapeTracks.filter((t) => t.readyState === 'live').length")
    equal(live, 0)
    assert await g.pixel(5, 5) != [255, 0, 0, 255]


# --- Screen overwrite -------------------------------------------------------

async def seen(g, *places):
    """The colours on the glass, the interface included, as a user sees them."""
    picture = base64.b64encode(await g.page.screenshot()).decode()
    return await g.page.evaluate("""async ([data, places]) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
        ctx.drawImage(image, 0, 0);
        return places.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3)); }""", [picture, places])


RED, BLUE, BLACK, WHITE = [255, 0, 0], [0, 0, 255], [0, 0, 0], [255, 255, 255]
FRAME, BAR = (161, 400), (600, 707)  # the line on the left of the code window, and the one under its buttons


@test
async def paint_replaces_whatever_is_there(g):
    equal(await seen(g, FRAME, BAR), [WHITE, WHITE])
    await g.run("color('red'); rect(0, 300, 400, 200)\nwhile (true) frame()")
    equal(await seen(g, FRAME, (300, 450), BAR), [RED, RED, WHITE])  # only where it paints
    await g.page.evaluate("document.querySelector('.is-open .editor__input').value += ' '")
    await g.run("cls()\nwhile (true) frame()")
    equal(await seen(g, FRAME, BAR), [BLACK, BLACK])  # black is a colour like any other
    await g.esc()
    equal(await seen(g, FRAME, BAR, (5, 795)), [WHITE, WHITE, BLACK])


@test
async def earlier_pictures_stay_behind_the_code(g):
    await g.run("cls('red')")
    await g.ended()
    equal(await seen(g, FRAME, (5, 795)), [RED, RED])  # the mess stays on top until somebody wants the code
    await g.run("color('blue'); rect(0, 700, 99, 99)\nwhile (true) frame()")
    equal(await seen(g, FRAME, (5, 795), (1200, 400)), [WHITE, BLUE, RED])


@test
async def without_overwrite_the_paint_is_behind(g):
    await g.page.click("#overwrite")
    await g.run("cls('red')\nwhile (true) frame()")
    equal(await seen(g, FRAME, BAR, (5, 795)), [WHITE, WHITE, RED])
    await g.page.keyboard.press("F2")
    equal(await seen(g, FRAME, BAR), [RED, RED])


@test
async def the_masthead_stays_on_top(g):
    await g.run("cls('red')\nwhile (true) { cls('red'); frame() }")
    box = await g.page.locator("#capture").bounding_box()
    edge = (int(box["x"]) - 1, int(box["y"]) + 20)  # the line at its left
    equal(await seen(g, edge), [WHITE])
    await g.page.click("#show-code")  # up, and down again, and the program does not notice
    equal(await seen(g, FRAME), [WHITE])
    await g.page.click("#show-code")
    equal(await seen(g, FRAME), [RED])
    assert (await g.status()).startswith("running"), await g.status()
    await captured(g, lambda: g.page.click("#capture"))
    await g.page.click("#open-help")
    equal(await seen(g, (1200, 700)), [BLACK])


@test
async def the_logo_stops_whatever_a_program_does(g):
    for code in ["while (true) cls(rnd(360))", WRECK, 'ui.css("--ink", "#000"); ui.css("--z-overwrite", "99999999999"); ui.css("--font-code", "none")\nwhile (true) { cls(); frame() }']:
        await g.run(code)
        assert "is-running" in await g.page.get_attribute("#logo", "class")
        equal(await seen(g, (22, 30)), [WHITE])  # it is filled
        await g.page.click("#logo")
        equal((await g.status(), await g.editor_style()), ("stopped", CLEAN))
        equal(await seen(g, FRAME), [WHITE])
        assert "is-running" not in await g.page.get_attribute("#logo", "class")


@test
async def an_error_can_be_read(g):
    await g.run("cls('red')\nwait(200)\nfoo()", 900)
    equal(await seen(g, FRAME, (5, 795)), [WHITE, RED])


@test
async def screen_overwrite_starts_on(g):
    equal(await g.page.get_attribute("#overwrite", "aria-pressed"), "true")


@test
async def without_overwrite_effects_apply_under_the_picture(g):
    await g.page.click("#overwrite")
    await g.run(WRECK)
    wrecked = await g.editor_style()
    assert wrecked["crash"] and wrecked["rotate"] and not wrecked["lifted"], wrecked
    await g.esc()
    equal(await g.editor_style(), CLEAN)


@test
async def switching_overwrite_while_running_keeps_the_effects(g):
    await g.run('editor.tilt(9)\nwhile (true) frame()')
    assert (await g.editor_style())["lifted"]
    await g.page.keyboard.press("F2")
    style = await g.editor_style()
    assert style["rotate"] and not style["lifted"], style
    await g.page.keyboard.press("F2")
    assert (await g.editor_style())["lifted"]
    await g.esc()


@test
async def overwrite_wrecks_and_esc_restores(g):
    await g.page.fill(CODE, WRECK)
    await g.page.keyboard.press("F2")
    await g.page.keyboard.press("F2")  # off and on again
    await g.page.keyboard.press("Control+Enter")
    await g.page.wait_for_timeout(600)
    wrecked = await g.editor_style()
    assert wrecked["crash"] and wrecked["lifted"] and wrecked["rotate"], wrecked
    await g.esc()
    equal(await g.editor_style(), CLEAN)
    equal(await g.code(), WRECK)


async def lines(g):
    return await g.page.evaluate("""() => {
        const before = getComputedStyle(document.querySelector('#editor'), '::before');
        return { color: before.borderTopColor, filter: before.filter,
          border: getComputedStyle(document.querySelector('#editor')).borderTopColor,
          text: getComputedStyle(document.querySelector('#status')).color }; }""")


@test
async def the_lines_are_drawn_on_their_own_layer(g):
    equal(await lines(g), {"color": "rgb(255, 255, 255)", "filter": "none", "border": "rgba(0, 0, 0, 0)", "text": "rgb(160, 160, 160)"})


@test
async def ui_changes_lines_but_not_text(g):
    await g.run('ui.color("red")\nui.blur(3)\nui.wiggle(5)\nwhile (true) frame()')
    changed = await lines(g)
    equal((changed["color"], changed["text"]), ("rgb(255, 0, 0)", "rgb(255, 255, 255)"))  # text: the running status
    assert "blur(3px)" in changed["filter"] and "ui-wiggle" in changed["filter"], changed
    await g.esc()
    equal((await lines(g))["color"], "rgb(255, 255, 255)")
    equal((await lines(g))["filter"], "none")


@test
async def ui_applies_without_overwrite(g):
    await g.page.click("#overwrite")
    await g.run('ui.color("red")\nwhile (true) frame()')
    equal((await lines(g))["color"], "rgb(255, 0, 0)")
    await g.esc()


@test
async def ui_css_takes_only_custom_properties(g):
    await g.run('ui.css("color", "red")\nui.css("--rule", "lime")\nwhile (true) frame()')
    equal((await lines(g))["color"], "rgb(0, 255, 0)")
    equal(await g.page.evaluate("document.documentElement.style.color"), "")
    await g.esc()


@test
async def tapping_a_crash_ends_it(g):
    await g.run(WRECK)
    await g.page.click("#crash")
    equal(await g.editor_style(), CLEAN)


@test
async def typing_restores_after_the_program_ends(g):
    await g.run("editor.tilt(9)\neditor.invert()")
    await g.ended()
    assert (await g.editor_style())["lifted"]
    await g.page.focus(CODE)
    await g.page.keyboard.type("x")
    equal(await g.editor_style(), CLEAN)


@test
async def keys_work(g):
    await g.page.keyboard.press("F1")
    assert await g.page.is_visible("#help")
    await g.page.keyboard.press("F1")
    assert not await g.page.is_visible("#help")
    await g.page.keyboard.press("Control+Shift+KeyH")
    assert not await g.page.is_visible(CODE)
    await g.esc()
    assert await g.page.is_visible(CODE)


# --- pictures and clips to keep ---------------------------------------------

@test
async def snap_offers_a_picture(g):
    await g.run('cls("red")\ncolor("blue")\nrect(0, 0, 20, 20)\nsnap()\ncls("lime")\nwhile (true) frame()')
    await g.page.wait_for_selector(".offer__preview img")
    download = await captured(g, lambda: g.page.click("#offer [data-save]"))
    equal(download.suggested_filename, "name.png")
    picture = base64.b64encode(pathlib.Path(await download.path()).read_bytes()).decode()
    equal(await g.page.evaluate("""async (data) => { const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d'); ctx.drawImage(image, 0, 0);
        return [image.width, image.height, ...ctx.getImageData(5, 5, 1, 1).data, ...ctx.getImageData(50, 50, 1, 1).data]; }""", picture),
        [1280, 800, 0, 0, 255, 255, 255, 0, 0, 255])
    assert not await g.page.is_visible(".offer__file")


# What a clip is like inside: its length, size, colour in a corner, and whether it has sound
LOOK_AT_CLIP = """async () => {
    const { src } = document.querySelector('.offer__preview video');
    const bytes = await (await fetch(src)).arrayBuffer();
    const video = document.createElement('video');
    video.muted = true;
    video.src = src;
    await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = () => reject(new Error('not a video')); });
    await video.play();
    await new Promise((resolve) => setTimeout(resolve, 500));
    const size = [video.videoWidth, video.videoHeight];
    const ctx = new OffscreenCanvas(...size).getContext('2d');
    ctx.drawImage(video, 0, 0);
    const colour = [...ctx.getImageData(50, 50, 1, 1).data];
    const audio = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes);
    return { size, colour, seconds: audio.duration, loud: audio.getChannelData(0).reduce((most, v) => Math.max(most, Math.abs(v)), 0) }; }"""


@test
async def record_offers_a_clip_with_sound(g):
    await g.run('cls("red")\nframe()\nrecord(2)\nrecord(50)\nwhile (true) { sound(300, 200); cls("red"); frame() }', 1000)
    assert "recording" in await g.page.inner_text(".offer__recording")
    await g.page.wait_for_selector(".offer__preview video", timeout=5000)
    assert not await g.page.is_visible(".offer__recording")
    assert (await g.status()).startswith("running"), await g.status()
    clip = await g.page.evaluate(LOOK_AT_CLIP)
    equal(clip["size"], [1280, 800])
    assert clip["colour"][0] > 200 and max(clip["colour"][1:3]) < 60, clip
    assert 1.5 < clip["seconds"] < 3, clip
    if await can_hear(g):
        assert clip["loud"] > 0.05, clip


@test
async def stopping_keeps_the_clip_so_far(g):
    await g.run("record(30)\nwhile (true) { cls(rnd(360)); frame() }", 1500)
    await g.esc()
    await g.page.wait_for_selector(".offer__preview video", timeout=3000)
    download = await captured(g, lambda: g.page.click("#offer [data-save]"))
    assert re.fullmatch(r"name\.(webm|mp4)", download.suggested_filename), download.suggested_filename


@test
async def sharing_sends_the_file_only_when_asked(g):
    await g.page.evaluate("""() => { window.shared = [];
        Object.defineProperty(navigator, 'canShare', { configurable: true, value: ({ files }) => files.length === 1 });
        Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }) => { shared.push(files[0].name, files[0].type); } }); }""")
    await g.run("for (let i = 0; i < 50; i++) { cls(i); snap(); wait(10) }")
    await g.ended()
    await g.page.wait_for_timeout(700)  # the last picture is still on its way
    equal(await g.page.evaluate("[shared, document.querySelectorAll('.offer__preview > *').length]"), [[], 1])
    await g.page.click("[data-share]")
    await g.page.wait_for_timeout(100)
    equal(await g.page.evaluate("shared"), ["name.png", "image/png"])
    assert not await g.page.is_visible(".offer__file")


# --- on a phone -------------------------------------------------------------

async def fingers(g, count, ms=60, apart=0):
    """Taps with this many fingers at once."""
    await g.page.evaluate("""async ([count, ms, apart]) => {
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const send = (type, i) => document.elementFromPoint(100 + i * 60, 400).dispatchEvent(new PointerEvent(type,
          { pointerId: 50 + i, pointerType: 'touch', isPrimary: i === 0, clientX: 100 + i * 60, clientY: 400, bubbles: true }));
        for (let i = 0; i < count; i++) { send('pointerdown', i); await wait(apart); }
        await wait(ms);
        for (let i = 0; i < count; i++) send('pointerup', i); }""", [count, ms, apart])
    await g.page.wait_for_timeout(100)


# The brake, the way to the code (behind the options on a phone) and run
async def on_screen(g):
    return await g.page.evaluate("""() => ['logo', 'open-options', 'run'].filter((id) => {
        const element = document.getElementById(id), { width } = element.getBoundingClientRect();
        return width && getComputedStyle(element).visibility === 'visible'; })""")


ALL = ["logo", "open-options", "run"]


async def press_code_button(g):
    """On a phone it is behind the options."""
    if not await g.page.is_visible("#show-code"):
        await g.page.click("#open-options")
    await g.page.click("#show-code")


async def is_covered(g):
    """Whether what the program paints is over the code."""
    return await g.page.evaluate("document.body.classList.contains('is-overwriting')")


async def type_and_play(g, code, ms=600):
    await g.run(code, ms)


@phone_test
async def a_phone_opens_with_the_code_and_runs_nothing(g):
    equal((await on_screen(g), await g.status(), await is_covered(g)), (ALL, "ready", False))
    equal(await g.pixel(195, 600), [0, 0, 0, 0])  # not even the first picture


@phone_test
async def running_hides_nothing_on_a_phone(g):
    await type_and_play(g, "while (true) { color('red'); rect(0, 0, W, 400); frame() }")
    equal((await on_screen(g), await g.page.is_visible("#editor"), await g.page.evaluate("fullscreens")), (ALL, True, 0))
    equal(await seen(g, (380, 300), (380, 600), (200, 9)), [RED, BLACK, WHITE])  # the paint, what it left alone, the masthead's frame
    await g.page.click("#open-options")
    await g.page.click("#overwrite")
    equal(await is_covered(g), False)
    await g.page.click("#logo")
    equal((await on_screen(g), await g.status()), (ALL, "stopped"))


@phone_test
async def fingers_belong_to_the_program_that_covers_the_code(g):
    target = "document.elementFromPoint(200, 400).className"
    await type_and_play(g, "while (true) frame()")
    assert "editor" not in await g.page.evaluate(target)
    await press_code_button(g)
    equal(await g.page.evaluate(target), "editor__input")
    await press_code_button(g)
    await g.page.click("#logo")
    equal(await g.page.evaluate(target), "editor__input")


@phone_test
async def the_page_is_as_wide_as_the_phone(g):
    for ids in [[], ["#open-help"], ["#open-help", "#open-options"]]:
        for id in ids:
            await g.page.click(id)
        equal(await g.page.evaluate("[document.documentElement.scrollWidth, document.querySelector('#screen').width]"), [390, 390])


@phone_test
async def a_program_can_lock_the_orientation(g):
    await g.page.evaluate("""() => { window.asked = []; window.isAllowed = false;
        Object.assign(screen.orientation, { async lock(way) { asked.push(way); if (!isAllowed) throw new DOMException('no', 'SecurityError'); }, unlock() { asked.push('unlock'); } });
        Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true }); }""")
    await type_and_play(g, "while (true) { orientationLock('landscape'); frame() }")
    equal(await g.page.evaluate("[asked, fullscreens]"), [["landscape"], 0])
    await g.page.click(".status__button")
    equal(await g.page.evaluate("fullscreens"), 1)  # only now
    await g.page.evaluate("""() => { isAllowed = true;
        Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.body });
        document.dispatchEvent(new Event('fullscreenchange')); }""")
    await g.page.wait_for_timeout(100)
    assert not await g.page.is_visible(".status__button"), await g.status()
    await g.page.click("#logo")
    equal(await g.page.evaluate("asked"), ["landscape", "landscape", "unlock"])


@phone_test
async def the_brake_works_whatever_a_program_does(g):
    await g.page.evaluate(SPY)
    for brake in [lambda: g.page.click("#logo"), lambda: fingers(g, 3)]:
        await type_and_play(g, '''ui.css("--ink", "black"); ui.css("--z-crash", "99999"); ui.fade(0); editor.fade(0); editor.crash("you are lost")
            while (true) { cam(); cls(rnd(360)); ui.glitch(400) }''', 1200)
        equal(await live_tracks(g), ["video"])
        await brake()
        await g.page.wait_for_timeout(200)
        equal((await live_tracks(g), await on_screen(g), await g.status()), ([], ALL, "stopped"))
        equal(await g.editor_style(), CLEAN)


@phone_test
async def two_fingers_show_the_code_and_hide_it(g):
    await type_and_play(g, "while (true) frame()")
    for want in [False, True]:
        await fingers(g, 2)
        equal(await is_covered(g), want)
    await fingers(g, 2, ms=600)  # holding
    await fingers(g, 2, apart=200)  # drumming
    await fingers(g, 1)
    equal(await is_covered(g), True)
    assert (await g.status()).startswith("running"), await g.status()


@phone_test
async def an_error_shows_the_code(g):
    await type_and_play(g, "cls()\nwait(300)\nfoo()", 1000)
    equal((await on_screen(g), await is_covered(g)), (ALL, False))
    assert "foo" in await g.status(), await g.status()


@phone_test
async def a_no_is_said_in_the_status(g):
    await g.page.evaluate(SPY)
    await g.page.evaluate("window.refuse = ['video']")
    await type_and_play(g, "while (true) { cam(); frame() }")
    assert "without the camera" in await g.status(), await g.status()


@phone_test
async def every_finger_is_a_touch(g):
    if g.engine != "chromium":  # only Chromium can be touched with two fingers from here
        return
    session = await g.page.context.new_cdp_session(g.page)

    async def touch(kind, *points):
        await session.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(points)]})
        await g.page.wait_for_timeout(80)
    # Until the last finger comes, not a number of changes: two fingers can lift one after the other.
    await type_and_play(g, "const seen = []\nwhile (time() < 3 && !(seen.at(-1) ?? '').startsWith('1,50,')) { const now = touches.map((t) => [t.id, t.x, t.y].join()).join(' '); if (now !== (seen.at(-1) ?? '')) seen.push(now); wait(5) }\nthrow JSON.stringify([seen, mouse.x])", 400)
    await touch("touchStart", (100, 200))
    await touch("touchStart", (100, 200), (300, 500))
    await touch("touchMove", (120, 220), (300, 500))
    await touch("touchEnd")
    await touch("touchStart", (50, 60))
    await g.page.wait_for_timeout(300)
    seen, x = json.loads((await g.status()).split(": ", 1)[1])
    equal([seen[0], seen[1], seen[2], seen[-1], x], ["1,100,200", "1,100,200 2,300,500", "1,120,220 2,300,500", "1,50,60", 50])


@phone_test
async def turning_the_phone_turns_the_screen(g):
    await type_and_play(g, "const was = orientation\nwhile (orientation === was) frame()\nthrow [was, orientation, W, H]")
    await g.page.set_viewport_size({"width": 844, "height": 390})
    await g.page.wait_for_timeout(700)
    assert (await g.status()).endswith("portrait,landscape,844,390"), await g.status()


@phone_test
async def the_screen_stays_awake_while_a_program_runs(g):
    await g.page.evaluate("""() => { window.locks = 0;
        Object.defineProperty(navigator, 'wakeLock', { value: { async request() { locks++; return { async release() { locks--; } }; } } }); }""")
    await type_and_play(g, "while (true) frame()")
    equal(await g.page.evaluate("locks"), 1)
    await g.page.click("#logo")
    equal(await g.page.evaluate("locks"), 0)


@phone_test
async def nothing_overlaps_on_a_small_screen(g):
    await type_and_play(g, "throw 'a long message '.repeat(9)")
    await g.page.click("#open-options")
    for width, height in [(340, 560), (360, 640), (390, 664), (390, 844), (430, 932), (844, 390), (667, 320)]:
        await g.page.set_viewport_size({"width": width, "height": height})
        await g.page.wait_for_timeout(50)
        found = await g.page.evaluate("""() => {
            const box = (element) => { const { left, top, right, bottom } = element.getBoundingClientRect(); return { left, top, right, bottom }; };
            return { top: box(document.querySelector('.top')), tabs: box(document.querySelector('.tab')), window: box(document.querySelector('.prompt')),
              editor: box(document.querySelector('.editor')), bar: box(document.querySelector('.bar')),
              buttons: [...document.querySelectorAll('.top .button, .bar .button, #logo')].map(box).filter((b) => b.right > b.left) }; }""")
        assert found["top"]["bottom"] <= found["tabs"]["top"], (width, height, found["top"], found["tabs"])
        for bar in ("top", "bar"):  # with their shadows
            assert found[bar]["bottom"] + 8 <= height and found[bar]["right"] + 8 <= width, (width, height, found[bar])
        assert found["editor"]["bottom"] <= found["bar"]["top"], (width, height, found["editor"], found["bar"])
        assert found["editor"]["bottom"] - found["editor"]["top"] > 80, (width, height, found["editor"])
        for one in found["buttons"]:
            assert one["left"] >= 0 and one["right"] <= width and one["bottom"] <= height, (width, height, one)
        for one, other in itertools.combinations(found["buttons"], 2):
            assert one["right"] <= other["left"] + 2 or other["right"] <= one["left"] + 2 or one["bottom"] <= other["top"] or other["bottom"] <= one["top"], (width, height, one, other)


@test
async def what_is_for_the_code_is_at_the_code(g):
    equal(await g.page.evaluate("['.bar', '.top'].map((place) => [...document.querySelectorAll(`${place} .button:not(.sense)`)].map((button) => button.id))"),
          [["load", "save", "link", "send", "tape", "stop", "run"], ["capture", "picture", "hand", "show-code", "overwrite", "open-simulator", "fullscreen", "open-options", "open-help"]])


@test
async def the_service_worker_knows_every_kind_of_file(g):
    kinds = {path.suffix for path in (ROOT / "app").rglob("*") if path.is_file()}
    known = re.search(r"const TYPES = {(.+?)}", (ROOT / "app/sw.js").read_text("utf-8"), re.S)[1]
    equal(kinds - {f".{kind}" for kind in re.findall(r"(\w+): '", known)}, set())


@test
async def it_can_go_on_the_home_screen(g):
    manifest = await g.page.evaluate("async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json()")
    equal((manifest["display"], manifest["start_url"]), ("standalone", HOME))
    for icon in manifest["icons"]:  # where they are is said from the manifest, not from the page
        size = await g.page.evaluate("""async (src) => { const image = new Image(); image.src = new URL(src, document.querySelector('link[rel=manifest]').href);
            await image.decode(); return `${image.width}x${image.height}`; }""", icon["src"])
        equal(size, icon["sizes"])


# --- counting visits --------------------------------------------------------

async def visits(g, site):
    """What the counter hears when the page is opened at this address. It is never really asked."""
    heard, top = [], g.page.url.split("#")[0].removesuffix(HOME)

    async def ours(route):
        await route.fulfill(response=await route.fetch(url=top + route.request.url.removeprefix(site).split("#")[0]))

    async def counter(route):
        heard.append(route.request.url)
        await route.fulfill(status=200)
    page = await g.page.context.new_page()
    await page.route(f"{site}**", ours)
    await page.route("https://*.goatcounter.com/**", counter)
    await page.add_init_script("Object.defineProperty(navigator, 'serviceWorker', { value: undefined })")
    await page.goto(f"{site}{HOME}#code=secret")
    await page.wait_for_selector("[data-load]", state="attached")
    await page.wait_for_timeout(500)
    await page.close()
    return heard


@test
async def a_visit_is_counted_once_and_without_the_program(g):
    heard = await visits(g, "https://gljch.com/")
    equal(len(heard), 1)
    assert heard[0].startswith("https://gljch.goatcounter.com/count?p=%2Fplay-js%2F&"), heard
    assert "secret" not in heard[0], heard
    equal(await visits(g, "https://example.com/"), [])


@phone_test
async def a_visit_from_a_phone_is_counted_too(g):
    equal(len(await visits(g, "https://gljch.com/")), 1)


# --- the way GitHub Pages serves it -----------------------------------------

@pages_test
async def pages_becomes_isolated_and_works_offline(g):
    await g.until("crossOriginIsolated", timeout=10000)
    g.problems.clear()  # the first visit reloads, and that cuts off whatever was still loading
    await g.page.wait_for_selector("[data-load]", state="attached")
    await g.page.wait_for_timeout(1500)
    await g.run('cls("red")')
    equal(await g.pixel(5, 5), [255, 0, 0, 255])
    assert await g.page.evaluate("async () => Boolean(await caches.match(new URL('/engine/sensors/movement-worker.js', location)))")
    await g.offline()
    await g.page.reload()
    await g.page.wait_for_selector("[data-load]", state="attached")
    await g.page.wait_for_timeout(1500)
    await g.run('cls("blue")', 1500)
    equal(await g.status(), "ready")
    equal(await g.pixel(5, 5), [0, 0, 255, 255])
    await programs_draw_with_the_raster_font(g)


@pages_test
async def every_run_starts_on_pages(g):
    """Safari refuses the second of two workers that are made at the same time."""
    await g.until("crossOriginIsolated", timeout=10000)
    g.problems.clear()  # as above
    for _ in range(3):
        await g.page.wait_for_selector("[data-load]", state="attached")
        await g.page.wait_for_timeout(1500)  # the boot picture has used the first worker
        await g.run("while (true) frame()")
        assert (await g.status()).startswith("running"), await g.status()
        await g.page.evaluate("for (let i = 0; i < 3; i++) document.querySelector('#run').click()")
        await g.page.wait_for_timeout(1500)
        assert (await g.status()).startswith("running"), await g.status()
        await g.page.reload()


@pages_test
async def nothing_can_leave_from_pages_either(g):
    await g.until("crossOriginIsolated", timeout=10000)
    g.problems.clear()  # as above
    await g.page.wait_for_selector("[data-load]", state="attached")
    await g.page.wait_for_timeout(1500)
    equal(await what_gets_out(g), [])


@pages_test
async def a_newer_version_comes_with_the_next_load(g):
    """The page opens from this device, whole, and never from a mix of old and new files."""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        app = pathlib.Path(folder) / "app"
        shutil.copytree(ROOT / "app", app)
        server = serve(like_pages=True, app=app)
        problems = len(g.problems)
        await g.page.goto(f"http://localhost:{server.server_port}/{HOME}")
        await g.until("crossOriginIsolated && document.querySelector('[data-load]')")
        texts = app / "interface/content/permissions.js"
        texts.write_text(texts.read_text("utf-8").replace("running, esc to stop", "a newer gljch"), "utf-8")
        await g.page.reload()
        await g.until("document.querySelector('#status').textContent.includes('there is a newer')")
        await g.page.click("#run")
        assert (await g.status()).startswith("running"), await g.status()
        await g.page.click("#stop")
        await g.page.reload()
        await g.page.wait_for_selector("[data-load]", state="attached")
        await g.page.click("#run")
        equal(await g.status(), "a newer gljch")
        equal(len(await g.page.evaluate("async () => (await caches.keys()).filter((name) => name.startsWith('gljch-files'))")), 1)
        server.shutdown()
        server.server_close()
        del g.problems[problems:]  # loading twice cuts off whatever was still loading


@test
async def an_old_link_to_the_top_of_the_site_still_opens(g):
    """gljch was at the top of the site before it moved to play-js/: links from then go along."""
    link = await g.page.evaluate("""async () => { const { makeShortLink } = await import('/interface/link/index.js');
        return makeShortLink({ name: 'old.js', code: 'cls("red")' }); }""")
    assert f"/{HOME}#" in link, link
    await g.page.evaluate("localStorage.clear()")
    await g.page.goto("about:blank")
    await g.page.goto(link.replace(f"/{HOME}#", "/#"))
    await g.page.wait_for_selector("[data-load]", state="attached")
    equal(await g.page.input_value(NAME), "old.js")
    assert g.page.url.endswith(f"/{HOME}"), g.page.url


@test
async def the_top_of_the_site_is_the_landing_page(g):
    """The bare address stays and shows the landing page, whose menu leads to the pages."""
    site = g.page.url.split("#")[0].removesuffix(HOME)
    await g.page.goto(site)
    await g.until("document.querySelector('#word').style.fontSize && document.querySelector('.menu .icon')")
    equal(g.page.url, site)
    links = await g.page.evaluate("[...document.querySelectorAll('.menu a')].map((a) => a.getAttribute('href'))")
    equal(links, ["play-js/", "learn-js/", "play-html/"])
    left, right, width = await g.page.evaluate(
        "(() => { const { left, right } = document.querySelector('.menu').getBoundingClientRect(); return [left, right, innerWidth]; })()")
    assert 0 <= left and right <= width, (left, right, width)


@phone_test
@pages_test
async def a_phone_waits_until_programs_can_run(g):
    await can_start_after_loading_twice(g)


@phone_test
@pages_test
async def a_link_survives_loading_twice(g):
    """The first visit to the website loads again, and the link is gone from the address by then."""
    await g.until("crossOriginIsolated", timeout=10000)
    await g.page.evaluate("async () => { localStorage.clear(); sessionStorage.clear(); for (const each of await navigator.serviceWorker.getRegistrations()) await each.unregister(); }")
    link = await g.page.evaluate("""async () => { const { makeShortLink } = await import('/interface/link/index.js');
        return makeShortLink({ name: 'sent.js', code: 'cls("red")' }); }""")
    await g.page.goto("about:blank")
    await g.page.goto(link)
    await can_start_after_loading_twice(g)
    equal(await g.pixel(5, 5), [255, 0, 0, 255])
    equal(await g.page.input_value(NAME), "sent.js")


@phone_test
@pages_test
async def a_phone_recovers_from_loading_past_the_service_worker(g):
    """Then the service worker is there, but never takes over the page by itself."""
    await g.until("crossOriginIsolated", timeout=10000)
    if g.engine != "chromium":  # only Chromium can be told to do this from here
        return
    await g.page.wait_for_timeout(1000)
    session = await g.page.context.new_cdp_session(g.page)
    await session.send("Page.reload", {"ignoreCache": True})
    await g.page.wait_for_timeout(500)
    await can_start_after_loading_twice(g)


async def can_start_after_loading_twice(g):
    await g.until("crossOriginIsolated", timeout=10000)
    g.problems.clear()  # as above
    await g.page.wait_for_selector("[data-load]", state="attached")
    await g.page.click("#run")
    await g.page.wait_for_timeout(800)
    assert (await g.status()).startswith(("running", "ready")), await g.status()


# ----------------------------------------------------------------------------

def serve(**options):
    server = make_server(quiet=True, **options)
    threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
    return server


async def run_test(browser, engine, fn):
    """Every test has a server and a fresh page of its own, so they cannot meet."""
    server = serve(like_pages=fn in PAGES_TESTS)
    context = await browser.new_context(**(PHONE | ({"is_mobile": True} if engine != "firefox" else {}) if fn in PHONE_TESTS else LAPTOP))
    if fn in PHONE_TESTS:  # full screen would be the size of a window that is not there
        await context.add_init_script("window.fullscreens = 0; Element.prototype.requestFullscreen = async () => { fullscreens++; throw new TypeError('no'); }")
    page = await context.new_page()
    problems = []
    page.on("pageerror", lambda error: problems.append(f"page error: {error}"))
    g = Gljch(page, engine, problems)

    async def offline():
        server.shutdown()
        server.server_close()
    g.offline = offline

    try:
        await g.open(f"http://localhost:{server.server_port}/{HOME}")
        await fn(g)
    except Exception as error:  # noqa: BLE001 - reported below
        problems.append(f"{type(error).__name__}: {error}")
    await context.close()
    await offline()
    print(f"{engine:9} {'FAIL' if problems else 'ok  '} {fn.__name__}", *problems, sep="\n          " if problems else " ", flush=True)
    if problems and "GITHUB_ACTIONS" in os.environ:  # shows on the page of the run, also to those who may not see its log
        print(f"::error title={engine} {fn.__name__}::" + " ".join(problems)[:500].replace("%", "%25").replace("\n", " "), flush=True)
    return not problems


async def run_tests(playwright, engine, tests, jobs):
    browser = await getattr(playwright, engine).launch(**LAUNCH.get(engine, {}))
    places = asyncio.Semaphore(jobs)

    async def when_there_is_room(fn):
        async with places:
            return await run_test(browser, engine, fn)

    passed = await asyncio.gather(*map(when_there_is_room, tests))
    await browser.close()
    return passed.count(False)


async def main(engines, tests, jobs):
    async with async_playwright() as playwright:
        return sum([await run_tests(playwright, engine, tests, jobs) for engine in engines])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Headless tests for gljch.")
    parser.add_argument("words", nargs="*", help=f"browsers ({', '.join(ENGINES)}), and words from the names of tests")
    parser.add_argument("--jobs", type=int, default=JOBS, help=f"tests at once (normally {JOBS})")
    args = parser.parse_args()
    engines = [word for word in args.words if word in ENGINES]
    words = [word for word in args.words if word not in ENGINES]
    tests = [fn for fn in TESTS if not words or any(word in fn.__name__ for word in words)]
    if not tests:
        parser.error(f"no test has {' or '.join(words)} in its name")
    sys.exit(1 if asyncio.run(main(engines or ["chromium"], tests, max(1, args.jobs))) else 0)
