# gljch

A full-screen live-coding machine in the browser. You write plain JavaScript,
and it takes over the screen with pictures and noise.

```js
const name = "YOUR NAME "
size(48)

while (true) {
  color(rnd(360))
  write(name)
}
```

Programs run from top to bottom. `while (true)` never freezes the page, nothing
is cleaned up unless you call `cls()`, and Esc always stops everything.

**Try it:** <https://kateliev.github.io/gljch/>

| Key | |
|---|---|
| Ctrl+Enter | run |
| Esc | stop, and put the editor back together |
| Alt+Up, Alt+Down | change the number at the cursor, and run again; Shift for bigger steps |
| Tab, Shift+Tab | move the selected lines in or out |
| Ctrl+S, Ctrl+O | save the program as a file, load one |
| Alt+C | capture everything on the screen, effects included, as a PNG |
| Alt+N, Alt+W, Alt+1 to Alt+9 | new tab, close it, go to a tab |
| F1 | help, reference and examples |
| F2 | Screen overwrite: a running program draws over the code, or under it |
| Ctrl+Shift+H | hide or show the code |

## Run it on your computer

There is nothing to build or install. You need Python 3.11 or newer for the
development server; opening `index.html` from disk does not work.

```
python tools/serve.py
```

Then open <http://localhost:8000>. With `--pages` it behaves like GitHub Pages instead.

## Test it

```
pip install -r tests/requirements.txt
playwright install chromium firefox
python tests/smoke_test.py chromium firefox
```

Add words to run only the tests with those words in their names:
`python tests/smoke_test.py bracket tab`.

## Where things are

```
app/                    the website: everything in here is published, nothing else is
  index.html            the page
  main.js               puts the three layers together
  sw.js                 service worker: offline use, and headers GitHub Pages cannot send
  engine/               1. runs a program, shows its picture, plays its sound
    machine/            what runs inside the Web Worker
    runner/  screen/  sound/  fonts/
  api/                  2. the commands a program can use, and their reference
  interface/            3. everything around it
    editor/  tabs/  files/  link/  capture/  controls/  help/  overwrite/  offline/
    content/            what the user reads: examples and help
    shared/             fonts, icons, images, styles and scripts for all of these
archive/                the prototypes
docs/handout.md         the vision, the rules and the roadmap
tests/                  browser tests
tools/                  development server
```

Each layer uses only the ones above it in this list: the API is built on the
engine, the interface on both, and the engine on nothing. A test checks it.

Programs run in a worker (`api/worker.js` starts it), the rest in the page. They
only talk through messages, so a program can never freeze the page.

### How to add or change something

| To | Do this |
|---|---|
| use our own interface font | put it in `app/interface/shared/fonts/` and edit `fonts.css` there |
| use our own raster font | put it in `app/engine/fonts/`, edit `raster.js` there, and set its name in `app/engine/machine/state.js` |
| use our own icons | edit `app/interface/shared/icons/`; everything else asks for icons by meaning (`data-icon="run"`) |
| change the colours of the code | edit `app/interface/editor/themes/monokai.css`, or copy it and link the copy in `index.html` |
| change other colours, lines, the shadow or the window size | edit `app/interface/shared/styles/tokens.css` |
| add a command | export a function from a file in `app/api/`, and add a record to `reference.json` there |
| add an example | add a file to `app/interface/content/examples/`, with a `// DARE:` or two at the end, and list it in `index.json` there |
| add a part to the interface | make a folder in `app/interface/` that exports one `create...()` function, connect it in `main.js`, and link its CSS in `index.html` |

The tests fail if a command has no reference record, or if an example breaks.

## Publishing

Every push to `main` is tested and, if the tests pass, published to GitHub
Pages. This must be switched on once: **Settings → Pages → Source → GitHub Actions**.

## License

[MIT](LICENSE) © Vassil Kateliev. The examples in `app/interface/content/examples/` are
public domain ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): copy
them, change them, sign them. Whatever you make with gljch is yours.

Loaded from Google Fonts: IBM Plex Mono and Press Start 2P (SIL Open Font
License), Material Symbols (Apache License 2.0).
