"""Pages that are made from another page, so that there is only one to keep.

learn-js/index.html is play-js/index.html with a few changes: its own name,
the help button becomes the learn button, the rulers and grid and the colour
wheel are there (interface/grid/, interface/wheel/), and there are no links,
phone or tape. files.py writes it when the site is published, and the development
server makes it fresh for every request, like files.json.

Each change must find its place exactly once. When play-js/index.html changes
so much that one no longer does, making the page fails, and so do the tests:
then this list has to follow.
"""


def remove(line):
    """Takes away the whole line that has this in it."""
    return line, None


LEARN_JS = [
    ("<title>gljch: learn and code creatively with plain JavaScript in the browser</title>",
     "<title>gljch learn-js: learn to code with plain JavaScript, step by step</title>"),
    ('<link rel="canonical" href="https://gljch.com/play-js/">', '<link rel="canonical" href="https://gljch.com/learn-js/">'),
    ('<meta name="description" content="A full-screen live-coding machine. Plain JavaScript, pictures and noise.">',
     '<meta name="description" content="Learn plain JavaScript step by step, on a full-screen live-coding machine.">'),
    ('<meta property="og:title" content="gljch">', '<meta property="og:title" content="gljch learn-js">'),
    ('<meta property="og:description" content="A full-screen live-coding machine. Plain JavaScript, pictures and noise.">',
     '<meta property="og:description" content="Learn plain JavaScript step by step, on a full-screen live-coding machine.">'),
    ('<meta property="og:url" content="https://gljch.com/play-js/">', '<meta property="og:url" content="https://gljch.com/learn-js/">'),
    ('<link rel="stylesheet" href="../interface/help/help.css">',
     '<link rel="stylesheet" href="../interface/help/help.css">\n  <link rel="stylesheet" href="learn.css">'),
    ('id="open-help" title="Help (F1)" aria-label="Help"><i data-icon="help"></i>',
     'id="open-help" title="Learn (F1)" aria-label="Learn"><i data-icon="learn"></i>'),
    ('<aside class="help" id="help" aria-label="Help" hidden>', '<aside class="help learn" id="help" aria-label="Learn" hidden>'),
    ('<link rel="stylesheet" href="../engine/screen/screen.css">',
     '<link rel="stylesheet" href="../engine/screen/screen.css">\n  <link rel="stylesheet" href="../interface/grid/grid.css">\n  <link rel="stylesheet" href="../interface/wheel/wheel.css">'),
    ('<div class="offer" id="offer"></div>', '<div class="offer" id="offer"></div>\n  <div class="wheel" id="wheel" aria-hidden="true" hidden></div>'),
    ('<canvas id="paint"></canvas>', '<canvas id="paint"></canvas>\n  <canvas id="grid" hidden></canvas>'),
    ('<button class="button button--icon" id="show-code"',
     '<button class="button button--icon" id="grid-button" title="Rulers and a grid: x is how far across from the left edge, y how far down from the top (Alt+G)" aria-label="Rulers and grid" aria-pressed="false"><i data-icon="grid"></i></button>\n        <button class="button button--icon" id="show-code"'),
    ('title="More: hide or show the code,', 'title="More: rulers and grid, hide or show the code,'),
    remove('href="../interface/send/send.css"'),
    remove('href="../interface/tape/tape.css"'),
    remove('<button class="button" id="link"'),
    remove('<button class="button" id="send"'),
    remove('<button class="button" id="tape"'),
    remove('id="send-panel"'),
    remove('id="tape-panel"'),
]

NOTE = "<!-- Made by tools/pages.py from play-js/index.html: change that one, or the list there. -->\n"


def made_from(page, changes):
    lines = page.splitlines(keepends=True)
    for old, new in changes:
        found = [i for i, line in enumerate(lines) if old in line]
        if len(found) != 1:
            raise ValueError(f"{old!r} is in {len(found)} places, not in one")
        i = found[0]
        lines[i] = "" if new is None else lines[i].replace(old, new)
    page = "".join(lines)
    return page.replace("<!DOCTYPE html>\n", "<!DOCTYPE html>\n" + NOTE, 1)


def learn_js(app):
    return made_from((app / "play-js/index.html").read_text("utf-8"), LEARN_JS)


PAGES = {"learn-js/index.html": learn_js}
