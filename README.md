# gljch

A full-screen live-coding machine in the browser, on a computer and on a phone. You
write plain JavaScript, and it takes over the screen with pictures and noise.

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

## About the name

It was supposed to be **gljtch**: "glitch", with a j for JavaScript - very clever, right?
Well, then a typo ate the t, and nobody noticed until it was too late. So a tool for
breaking things was broken before it had a single line of code. We could have fixed it,
but it was the first bug that did exactly what the product promises, so we shipped it.

## Keys and buttons

| Key | |
|---|---|
| Ctrl+Enter | run |
| Esc | stop, and put the editor back together |
| Alt+Up, Alt+Down | change the number at the cursor, and run again; Shift for bigger steps |
| Ctrl+Alt+Up, Ctrl+Alt+Down | move the line at the cursor, or the selected lines, up or down |
| Tab, Shift+Tab | move the selected lines in or out |
| Ctrl+S, Ctrl+O | save the program as a file, load one |
| Ctrl+V | with a picture copied: put it on the screen, like dropping a JPG, PNG or WEBP there |
| Alt+C | capture everything on the screen, effects included, as a PNG |
| Alt+N, Alt+W, Alt+1 to Alt+9 | new tab, close it, go to a tab |
| F1 | help, reference and examples |
| F2 | Screen overwrite: a running program paints over everything but the top of the screen, or behind the code |
| Ctrl+Shift+H | hide or show the code |

The buttons at the code window are for the program in it: load, save, copy a link,
send it to a phone, stop, run. The masthead at the top is for everything: show the
code, capture the screen, put a picture on it, move around the wall, a pretend phone to tilt and shake, full screen, the camera
and the microphone on or off, help. The logo is the stop button, on every device, and
no program can cover it.

The screen is a window onto a wall twice as big as the screen, both ways. The
hand at the top moves it around, between runs. Pictures land on the wall, and
programs paint on the part that is showing: `W`, `H` and `(0, 0)` are always the
screen's. A capture is what is on the screen.

## On a phone

The whole of gljch works on a phone: write a program there, run it, change it and keep
it in tabs. And a program can use what a phone has and a computer has not:

```js
orientationLock()

while (true) {
  fade(0.1)
  color(time() * 60)
  circle(W / 2 + tilt.x * W / 2, H / 2 + tilt.y * H / 2, 20 + mic() * 200)
  if (shaken()) cls()
  frame()
}
```

| | |
|---|---|
| Fingers | `touches`, `tapped()`, and `mouse` for the first one |
| How it is held and moved | `tilt`, `gravity`, `accel`, `heading`, `shaken()` |
| Camera | `cam()`, `camPixels()`, `camColor()`, `torch()` |
| Movement in front of the camera | `motion()`, `motionAt()`, `motionCenter()` |
| Microphone | `mic()`, `beat()`, `fft()`, `bass()`, `mid()`, `treble()` |
| The phone itself | `vibrate()`, `orientation`, `orientationLock()` |
| Something to show around | `snap()`, `record()` |

All of them are in the reference (help, the **?** button), and the examples use most of
them. The browser asks before a program gets the camera or the microphone. After a no,
the program still runs, with black or silence.

From top to bottom there are the masthead, the tabs, the code, and a bar with the
status and the buttons for the program. The last button of the masthead opens the
options: full screen, the camera, the microphone.

- Nothing runs until you press **run**. The picture is behind the code, or over it with
  Screen overwrite; the two bars always stay.
- The logo stops the program. So does a tap with three fingers.
- `<>` shows the code while the program runs, and hides it again. So does a tap with
  two fingers.
- `orientationLock()` keeps the screen from turning. Android allows it only in full
  screen, and an iPhone never: use the phone's own lock there.
- On an iPhone, **Share**, then **Add to Home Screen** gives gljch the whole screen.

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

Then open <http://localhost:8000>, which takes you to gljch in `play-js/`. With `--pages` it behaves like GitHub Pages instead.

## Test it

```
pip install -r tests/requirements.txt
playwright install chromium firefox
python tests/smoke_test.py chromium firefox
```

Add words to run only the tests with those words in their names:
`python tests/smoke_test.py bracket tab`.

While something is being made, `python tests/quick.py` says in a few seconds whether it
runs at all, as a phone and as a laptop. `tests/learn_quick.py` does the same for learn-js,
and `tests/play_quick.py` for play-html.

## Where things are

```
app/                    the website: everything in here is published, nothing else is
  index.html            the front door: the landing page, with play JS, learn JS and play HTML; a link to a program goes on to play-js/
  main.js               puts the front door together: interface/landing/ and the visit count
  sw.js                 service worker for every page: keeps the site on the device, sends the headers GitHub Pages cannot, and keeps programs off the network
  manifest.webmanifest  for a phone's home screen
  play-js/              gljch itself: its page, start.js (gets the service worker ready) and main.js
  learn-js/             gljch with lessons in the help's place; its page is made from play-js's (tools/pages.py)
    learn/  content/    the learn tab and its kinds of step; the course, a folder per lesson, and the words
  play-html/            web pages in plain HTML, a page of its own
  engine/               1. runs a program, shows its picture, plays its sound
    machine/            what runs inside the Web Worker
    sensors/            mouse, keys, touch, camera, microphone and motion
    runner/  screen/  sound/  recorder/  fonts/
  api/                  2. the commands a program can use, and their reference
  interface/            3. everything around it
    editor/  tabs/  files/  link/  capture/  controls/  help/  overwrite/  offline/
    phone/  send/  senses/  simulator/  offer/  visits/  language/  hand/
    landing/            the front door's styles and script, and forward.js for old links
    content/            what the user reads: examples and help, and languages/ for them
    shared/             fonts, icons, images, styles and scripts for all of these
  gljch/                4. puts the three layers together, as startGljch(): every page that is gljch calls it
archive/                the prototypes
docs/handout.md         the vision, the rules and the roadmap
tests/                  browser tests
tools/                  development server, and the list of files for the service worker
```

Each layer uses only the ones above it in this list: the API is built on the
engine, the interface on both, the engine on nothing, and `gljch/` puts them together. A test checks it.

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
| change the colours of the code | edit `app/interface/editor/themes/monokai.css`, or copy it and link the copy in `app/play-js/index.html` |
| change other colours, lines, the shadow or the window size | edit `app/interface/shared/styles/tokens.css` |
| add a command | export a function from a file in `app/api/`, and add a record to `reference.json` there |
| add a name without brackets, like `W` | add a getter to `app/api/values.js`, and a record to `reference.json` |
| add something a sensor says | give it a slot in `app/engine/sensors/layout.js`; if it has to be asked for, list its commands in `needs.js` there |
| change what is said about the camera, the microphone and phones | edit `permissions.js`, `phone.js`, `send.js` and `offer.js` in `app/interface/content/` |
| translate the help and the tooltips | add a folder to `app/interface/content/languages/` and list it in `index.js` there, which says what goes in it. Code is never translated: a test checks that every translation keeps the same code and covers every command, example and tooltip |
| add or change a tooltip | write `title="…"` in English as usual (put `translate="no"` on live status or file names), and update `tips.json` in every folder of `app/interface/content/languages/` |
| add an example | add a file to `app/interface/content/examples/`, with a `// DARE:` or two at the end, and list it in `index.json` there |
| add a part to the interface | make a folder in `app/interface/` that exports one `create...()` function, connect it in `app/gljch/index.js`, and link its CSS in `app/play-js/index.html` |

The tests fail if a command has no reference record, if a tooltip or translation drifts from English, or if an example breaks.

## Publishing

Every push to `main` is tested and, if the tests pass, published to GitHub
Pages, at <https://gljch.com/>. This must be switched on once: **Settings → Pages →
Source → GitHub Actions**. **Enforce HTTPS** has to be on too, or phones get no sensors.

Whoever has been there before gets the copy on their own device, at once, and the new
version with the next load; the status line says when it is there. For this, the
workflow runs `python tools/files.py`, which lists and packs all the files. There is
nothing to run by hand.

## License

[GNU Affero General Public License v3.0 or later](LICENSE) (`AGPL-3.0-or-later`) ©
Vassil Kateliev. If you modify gljch or run a modified version over a network, you must
make its complete source code available to users under the same license. Contributions
are accepted under the same terms, with no CLA ([CONTRIBUTING.md](CONTRIBUTING.md)).

- **Whatever you make with gljch is yours.** Programs you write, links you share, and
  pictures or clips you capture (`Alt+C`, `snap()`, `record()`) are your own work and
  are not covered by gljch's license.
- **Examples are public domain.** Everything in `app/interface/content/examples/` is
  dedicated to the public domain under
  [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): copy them, change
  them, sign them.
- **Name and brand.** The **gljch** name and `gljch.com` are covered by
  [TRADEMARK.md](TRADEMARK.md). Forks and hosted derivatives are welcome under
  `AGPL-3.0-or-later`, under a name of their own.

Loaded from Google Fonts: IBM Plex Mono and Press Start 2P (SIL Open Font
License), Material Symbols (Apache License 2.0).
