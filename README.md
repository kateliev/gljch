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

**Try it:** <https://gljch.com/>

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
| F2 | Screen overwrite: a running program paints over everything but the top of the screen, or behind the code |
| Ctrl+Shift+H | hide or show the code |

The buttons at the code window are for the program in it: load, save, copy a link,
send it to a phone, stop, run. The ones at the top of the screen are for everything:
show the code, capture the screen, full screen, help. The logo is the stop button,
on every device, and no program can cover it.

## On a phone

A phone opens with the code, like a computer, and runs nothing by itself. **Run**
gives the program the whole screen, with the phone's camera, microphone and motion
sensors. The logo in the corner stops it, and so does a tap with three fingers;
two fingers show the code while it runs.

To bring a program from a computer, press **send** there and point the phone's
camera at the QR code.

Pictures, sounds and movements never leave the device: programs cannot reach the
network at all.

Phones only allow sensors over https, so `localhost` on a computer is out of
their reach. With an Android phone on a USB cable, `adb reverse tcp:8000 tcp:8000`
makes <http://localhost:8000> work on the phone itself.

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
  start.js              gets the service worker ready, then loads main.js
  main.js               puts the three layers together
  sw.js                 service worker: keeps the site on the device, sends the headers GitHub Pages cannot, and keeps programs off the network
  manifest.webmanifest  for a phone's home screen
  engine/               1. runs a program, shows its picture, plays its sound
    machine/            what runs inside the Web Worker
    sensors/            mouse, keys, touch, camera, microphone and motion
    runner/  screen/  sound/  recorder/  fonts/
  api/                  2. the commands a program can use, and their reference
  interface/            3. everything around it
    editor/  tabs/  files/  link/  capture/  controls/  help/  overwrite/  offline/
    phone/  send/  senses/  simulator/  offer/
    content/            what the user reads: examples and help
    shared/             fonts, icons, images, styles and scripts for all of these
archive/                the prototypes
docs/handout.md         the vision, the rules and the roadmap
tests/                  browser tests
tools/                  development server, and the list of files for the service worker
```

Each layer uses only the ones above it in this list: the API is built on the
engine, the interface on both, and the engine on nothing. A test checks it.

Programs run in a worker (`api/worker.js` starts it), the rest in the page. They
talk through messages, so a program can never freeze the page. A program in a loop
cannot receive any, so what the sensors say goes into memory that both share:
`engine/sensors/layout.js` says what is where.

### How to add or change something

| To | Do this |
|---|---|
| use our own interface font | put it in `app/interface/shared/fonts/` and edit `fonts.css` there |
| use our own raster font | put it in `app/engine/fonts/`, edit `raster.js` there, and set its name in `app/engine/machine/state.js` |
| use our own icons | edit `app/interface/shared/icons/`; everything else asks for icons by meaning (`data-icon="run"`) |
| change the colours of the code | edit `app/interface/editor/themes/monokai.css`, or copy it and link the copy in `index.html` |
| change other colours, lines, the shadow or the window size | edit `app/interface/shared/styles/tokens.css` |
| add a command | export a function from a file in `app/api/`, and add a record to `reference.json` there |
| add a name without brackets, like `W` | add a getter to `app/api/values.js`, and a record to `reference.json` |
| add something a sensor says | give it a slot in `app/engine/sensors/layout.js`; if it has to be asked for, list its commands in `needs.js` there |
| change what is said about the camera, the microphone and phones | edit `permissions.js`, `phone.js`, `send.js` and `offer.js` in `app/interface/content/` |
| add an example | add a file to `app/interface/content/examples/`, with a `// DARE:` or two at the end, and list it in `index.json` there |
| add a part to the interface | make a folder in `app/interface/` that exports one `create...()` function, connect it in `main.js`, and link its CSS in `index.html` |

The tests fail if a command has no reference record, or if an example breaks.

## Publishing

Every push to `main` is tested and, if the tests pass, published to GitHub
Pages, at <https://gljch.com/>. This must be switched on once: **Settings → Pages →
Source → GitHub Actions**. **Enforce HTTPS** has to be on too, or phones get no sensors.

Whoever has been there before gets the copy on their own device, at once, and the new
version with the next load; the status line says when it is there. For this, the
workflow runs `python tools/files.py`, which lists and packs all the files. There is
nothing to run by hand.

## License

[MIT](LICENSE) © Vassil Kateliev. The examples in `app/interface/content/examples/` are
public domain ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): copy
them, change them, sign them. Whatever you make with gljch is yours.

Loaded from Google Fonts: IBM Plex Mono and Press Start 2P (SIL Open Font
License), Material Symbols (Apache License 2.0).
