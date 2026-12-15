# gljch: handout for the coding agent

## 1. What gljch is

gljch is a full-screen live-coding machine in the browser. Teenagers (about 13+) learn **plain JavaScript** by making visuals and noise: abstract art, digital graffiti, demoscene-style effects. It is not a game engine, not a database course and not a framework to fill in.

Reference points: Hydra (code floats on top of the output), VJ tools (dark, minimal interface, blending, trails), and the BASIC prompt of old home computers (a program runs top to bottom and takes over the screen; the first program writes your name all over it in rainbow colours).

The owner is a type designer and Python/JS developer. He builds this for his own kids and other people's kids. It is a separate project from his Bulgarian-language and maths learning game: no shared code, no shared repo. Patterns may be copied, but no code dependency is allowed.

## 2. Non-negotiables

1. **Plain JS, no DSL.** Every command is an ordinary JS function. `ctx` (the real Canvas 2D context) is always exposed. Never add a custom language, parser or transpiler. Strudel-style mini-notation is out of scope.
2. **English keywords and API names**, always. Interface text may later be Bulgarian and English.
3. **The screen is the program's.** Full window, with no output box. Nothing is cleared unless the program calls `cls()`. The mess stays between runs.
4. **Sequential programs.** Code runs top to bottom. `while (true)` is normal and must never freeze the page. There are no `setup()`/`draw()` callbacks and no async/await for the user.
5. **Esc is sacred.** It always stops the program, removes every editor effect and shows the code again.
6. **A program can never change the code text.** It can wreck how the editor *looks*, never what it *contains*.
7. **No locks, no parental controls, no supervision features.** Mischief is the point. Fake crashes are fine; nothing may touch anything outside the page.
8. **Not school.** No scores, no grades, no points. Lessons are dares, not tests.
9. **Raw feel over polish** in content, but a modern dark VJ-style interface. No retro-computer cosplay (the raster prototype was rejected for looking too Commodore).
10. **Static site.** No backend, no accounts. It must work offline once loaded.
    It lives at <https://gljch.com/>, on GitHub Pages.
11. **No documentation or release notes** unless the owner asks for them.

## 3. Where things are now

Phase 0 is built, in `app/`. The README says how to run and test it. The prototypes this document describes are kept in `archive/`:

```
archive/prototype.html      the starting point for phase 0: full-screen, Hydra-style, one file
archive/raster-v0.1.html    first prototype: 320x200, 16-colour palette, 8x8 text (reference only)
```

Both are self-contained and open straight from disk.

Since then, Safe and Wild mode have become one switch, **Screen overwrite**: off is what this document calls Safe, on is Wild. Later the Safe/Wild split went away: `editor.*` and `ui.*` effects always apply, and the switch decides only whether the program's picture is drawn over the code or under it. The editor has tabs, each a program of its own; the open ones are remembered in localStorage, which a running program cannot reach (that is why it is not IndexedDB, see rule 6). Programs can be saved to files and loaded back. The rest of phase 3 is still open.

**Overwrite really overwrites** (the owner's decision, December 2026). It used to be blended over the code, which only tinted the dark places. Now it works like the one text screen of an Apple II: what a program paints replaces whatever is there, black included, and what it does not paint stays. For that, a program starts on a clear canvas (`#paint`), and the pictures of earlier programs are on another one (`#screen`), behind the interface; Esc, or the next run, moves the paint there. So `blend()` mixes only with what the same run has painted. The masthead stays on top, with capture and show code. **The logo is the stop button on every device**, above everything, and takes nothing from custom properties, because `ui.css()` can change those.

### The three layers

gljch is plain JavaScript with shortcuts. It stays in one repository, in three layers:

| Layer | What it is | Where |
|---|---|---|
| **Engine** | runs a program, shows its picture, plays its sound | `app/engine/` |
| **API** | the shortcuts a program can use, such as `circle`, `write` and `ui.wiggle`, with their reference | `app/api/` |
| **Interface** | everything around it: editor, tabs, files, help, examples, and what `editor.*` and `ui.*` do to the page | `app/interface/` |

Only `index.html`, `start.js`, `main.js` and `sw.js` are outside the layers: they put them together.

Rules, so that it can grow without getting out of hand:

1. **Imports go one way.** The engine imports only from itself. The API imports from the engine, and the interface from both. Inside the interface, a part imports only from itself and `shared/`, never from another part. Only `main.js` knows them all. A test checks this.
2. **The engine does not know the other two.** It gets what it needs as arguments, even the commands (`api/worker.js` hands them over), and reports back through callbacks (`onEnd`, `onSound`, `onEffect`).
3. **Command names are a promise.** Adding a command is safe: a program that already uses the name for a variable of its own still works. Renaming or removing one, or changing what its arguments mean, breaks programs people have saved. Ask the owner first, and keep the old name working.
4. **Few basic commands.** A command without a prefix is for something most programs need. A family of commands gets a prefix, like `editor.` and `ui.`. Anything big is an optional library (phase 6).
5. **A shortcut stays a shortcut.** It is a short function over what the browser already has, and the raw way stays open beside it (`ctx`, `ui.css`).
6. **Every command has a reference record.** A test checks this too.
7. **Peek shows one level.** In the reference, peek shows the command's own function, exactly as it is in `app/api/`, and never the helpers it calls. If that says too little, write the command more clearly; do not make peek go deeper.

## 4. How the current prototype works

**Layers (bottom to top):** a full-window `<canvas id="screen">`, then the editor (`#ed`), the toolbar, the status pill, the help panel and the fake-crash overlay.

**Editor.** A `<textarea>` with transparent text sits over a `<pre id="hl">` mirror. The mirror wraps each non-empty line in a `<span>` with a dark background (the Hydra look). Scrolling is synced. Wild effects are CSS on `#ed`: classes `shake` and `glitch`, plus inline `rotate`, `filter: invert(1)` and `opacity`.

**Runner.** User code runs in a **Web Worker** made from a Blob URL. The worker source lives in `<script id="wsrc" type="text/plain">`. The code is executed with `new Function(code)`, and the helper functions are worker globals.

**Drawing and frames.** The worker owns a persistent `OffscreenCanvas` (`cv`, the same size as the window, in CSS pixels). To present a frame it copies `cv` into a second OffscreenCanvas (`out`), calls `out.transferToImageBitmap()` and posts the bitmap. (`transferToImageBitmap` clears its canvas, which is why a separate `out` is needed.) Every drawing call runs `flush()`, which sends at most one frame every 16 ms. `wait()` and `frame()` force a flush. The main thread keeps only the newest bitmap and draws it in `requestAnimationFrame`.

Because the worker is often blocked in a loop, presentation must not depend on the worker's event loop. That is why frames are pushed with `postMessage` and not drawn into a transferred, visible canvas.

**Persistence.** Before each run, the main thread makes `createImageBitmap(screen)` and sends it to the new worker, which draws it first. When the window is resized, the old content is stretched into the new size.

**wait().** If `crossOriginIsolated` is true, `wait()` is a real sleep (`Atomics.wait` on a SharedArrayBuffer). Otherwise it busy-waits.

**Sound.** The worker posts `{t:'snd'}` messages, and the main thread plays them with Web Audio: an oscillator or a noise buffer with an exponential decay, at most about 12 voices. The AudioContext is created on the first run the user starts.

**Wild mode.** While a program runs in Wild, `body.wildrun` lifts the screen canvas above the editor with `mix-blend-mode: screen`, so black is see-through and colours wash over the code. Worker `editor.*` calls post `{t:'fx'}` messages, and the main thread ignores them in Safe mode. Esc, typing, or switching to Safe restores everything.

**Errors.** Runtime errors report a line number taken from the Chrome stack (`<anonymous>:L:C`, minus the 2 lines of the `new Function` wrapper). Syntax errors come through `worker.onerror`. Firefox and Safari stacks are not parsed yet.

**Boot.** On load, a short non-looping script paints a soft background and the word "gljch". It does not loop, to save battery.

## 5. Current API (prototype)

| Group | Function | Meaning |
|---|---|---|
| Text | `print(...)`, `write(...)` | Text at the cursor; wraps and scrolls the whole screen at the bottom |
| | `at(x, y)`, `text(s, x, y)` | Move the cursor; text at an exact spot |
| | `size(px)`, `font(css)` | Text size and family |
| Colour | `color(c)` | A CSS colour string, or a number meaning hue 0–360 |
| | `hue(h, s, l, a)` | Returns an `hsla()` string |
| | `alpha(a)`, `blend(mode)`, `thick(px)` | `blend`: normal, add, screen, multiply, difference, xor, or any composite operation |
| | `cls(c)`, `fade(a, c)` | Paint the whole screen; translucent paint for trails |
| Shapes | `plot(x, y, s)`, `line(...)`, `rect(x, y, w, h, fill)`, `circle(x, y, r, fill)` | `fill` is true by default |
| Raw | `ctx` | The worker's real `CanvasRenderingContext2D` |
| Time | `rnd(n)`, `time()`, `wait(ms)`, `frame()` | `frame()` = `wait(16)` |
| Sound | `beep()`, `sound(freq, ms, wave, vol)`, `noise(ms, vol)` | |
| Machine | `W`, `H`, `source()` | |
| Wild | `editor.shake/tilt/invert/glitch/fade/crash` | Effects on the editor's look |

**Keys:** Ctrl+Enter to run, Esc to break, F1 for help, F2 for Safe/Wild, Ctrl+Shift+H to hide the code. Every key has a matching toolbar button, for phones.

## 6. Known gaps and bugs

- `wait()` busy-waits on hosting that isn't cross-origin isolated, and there are no sensors there either. Phones refuse to run programs then.
- `write()` calls `measureText` once per character. It is fine for now, but slow for huge strings.
- `print` scrolling copies the canvas onto itself. Check that this works in Safari.
- Error line numbers only work in Chromium.
- The canvas is at CSS-pixel resolution, so it looks soft on high-DPI screens. Decide on a `devicePixelRatio` policy with the owner (performance versus sharpness).
- Fonts inside the worker are system fonts only. Load web fonts in the worker with `FontFace` + `self.fonts` if needed.
- The help content is hard-coded in the HTML, and there is no automated check that reference and examples agree.

## 7. The legacy raster prototype

Kept for its ideas, not its look:
- a palette-indexed `vram` (palette cycling, `peek`/`poke`);
- `defchar()` for user-defined characters;
- index 0 being transparent in the Wild overlay.

These may come back later as an optional `raster` mode or library, and only if the owner asks. Do not merge it into the main build.

## 8. Roadmap

Work in phases. At the end of each phase, show the owner a running build and wait for approval before starting the next.

### Phase 0: repository and structure
- Split the single file into plain ES modules with **no build step** (or Vite only if the owner agrees): `index.html`, `ui/`, `runtime/worker.js`, `runtime/api/*.js`, `content/`.
- Serve with COOP/COEP headers from day one (a tiny static server for development; document the headers for production hosting).
- The smoke test runs in CI on every push.
- **Done when:** the behaviour is identical to `prototype/gljch.html` and the smoke test passes.

### Phase 1: input and real sleep
**Done** (December 2026), except Web MIDI: keyboard, mouse, touch, camera, microphone and motion sensors, through one block of shared memory (`app/engine/sensors/layout.js`). See also "The phone" below.

- SharedArrayBuffer input block, written by the main thread and read by the worker: `key()` (last key pressed, consumed), `held("a")`, `mouse.x`, `mouse.y`, `mouse.down`.
- `wait()` uses `Atomics.wait` when isolated; keep the busy-wait fallback.
- Optional live inputs, after asking the owner: `mic()` level 0–1, `cam()` as a drawable image, Web MIDI.
- **Done when:** an "etch-a-sketch" example and a "move a dot with the arrow keys" example work in a plain `while (true)` loop.

### Phase 2: editor
Built in small steps on the textarea, not all at once on CodeMirror 6.

**Done** (December 2026): line numbers; the line with the error is marked, and a missing or extra bracket is found where it is, not at the end of the program; brackets and quotes close themselves; the bracket at the cursor and its other half light up; Enter keeps the indentation; Tab and Shift+Tab move the selected lines; the number at the cursor changes with Alt+Up and Alt+Down, and the program runs again at once, until Esc; simple Monokai-like colours for functions, keywords, strings and numbers, with comments grey.

**Next: small, and for beginners first**
- The error message right under the marked line. The status line is short and cuts long messages off.
- Comment a line out and back in with one key (Ctrl+/). It is the quickest way to ask "what does this line do?".
- One button that tidies the indentation of the whole program.
- Changing a number on a phone, which has no Alt+Up. Not by dragging it: that was tried with the mouse in December 2026 and dropped, as too distracting.
- A colour swatch beside `"hotpink"`, `"#0ff"` and `color(200)`. Clicking it picks another colour.
- Show the line that is running now, and a slow-motion run. Good for explaining loops; it needs a way to know the line without changing the program.
- Bigger and smaller code text (Ctrl+plus, Ctrl+minus), for a projector and for small children.

**Later**
- Command suggestions while typing, generated from the reference data (phase 4).
- Tab completion: the rest of a command name, then its arguments.
- Full code styling: gljch commands told apart from other functions, so that a misspelled command is visible before the program runs; code inside `${ }` in strings.
- Editor themes the user can swap. Prepared: a theme is one CSS file in `app/interface/editor/themes/` that sets every `--code-…` colour, and `editor.css` has no colours of its own. Still to do:
  - a list of themes (name and file), and a place to choose one; switching changes only which file is linked;
  - remember the choice in localStorage and link it before the first paint, so that the old colours do not flash;
  - keep every theme in the offline cache, not only the one in use;
  - a test that each theme sets all the same names;
  - perhaps "make your own": change the colours in the page, and save them as a theme. Ask the owner which themes to ship.
- Hover tips: what a command does, from the same reference data.
- Find and replace.

**Much later**
- Errors in plain words, with the browser's own message still there: "`colr` is not a command. Did you mean `color`?", "this `{` never closes". Chromium, Firefox and Safari word the same error differently, so each needs matching. Mistakes worth catching: a word without quotes (`color(red)`), `sin` without `Math.`, a name that hides a command (`let color = 1`), curly quotes, and Cyrillic letters that look like Latin ones. The text goes to the owner first (section 9).

Before suggestions and completion, decide with the owner whether to move to CodeMirror 6. It brings both, but it is a dependency, and it must keep the black strip behind each line.

- **Done when:** typing still feels as fast as in a plain textarea, and editor effects still apply.

### Phase 3: save and share
**Done** (December 2026): a program travels as a link, with the code compressed after the `#`; a link opens in a tab of its own and is never run by itself, because it is somebody else's code. The capture button saves a PNG of the whole page: canvas, code, interface and effects.

- Go through all the command names with the owner. Programs travel as links now, so a name is hard to change.
- A pretend disk in IndexedDB: `save("name")`, `load("name")`, `dir()`, callable from programs and from the interface.
- Done: a clip, as the command `record(seconds)`, with the sound. It has only the canvas: the code, the interface and the effects are missing. Not every chat plays WebM; iPhones record MP4.

### Phase 4: content as data
- One record per API function (YAML or JSON): `name`, `signature`, `summary` (one line, for a 13-year-old), `example`, `group`, `since`, `verified: false`.
- The help panel, hover tips and **printable A4 cheat cards** are all generated from these records.
- Every example in the content runs in CI in a headless browser. A failure fails the build.
- Done: the reference shows the actual source of each command (peek).

### Phase 5: lessons as a map
- A concept graph in data: `id`, `title`, `requires`, `order`, `text`, `starter`, `dares` (3 open-ended "mutate it" prompts).
- Suggested order: print and colour → loops → `rnd` → own functions → arrays → maths and motion (sin/cos) → objects → input and events → the raw `ctx` API → libraries.
- Each lesson prints as one A4 sheet to keep beside the keyboard (the owner prefers paper for learning).
- Done: the examples end with dares, as `// DARE:` comments.
- One open "weekly dare" slot.
- No scores, no progress percentages, no badges.

### Phase 6: libraries are just someone's JS
- `await use("hydra")` and `await use("strudel")` load extra layers. Hydra needs WebGL on the main thread, so a second canvas layer is driven by messages from the worker. Present them as other people's code.
- This is the one place `await` appears for the user. Decide with the owner how to keep the sequential model intact.

### Phase 7: the room
- Jam mode: projector, a 5-minute timer, the keyboard passed on; the next person must change the code, not replace it.
- Later, an optional shared session (several laptops feeding one wall). Ask before adding anything networked.
- Done (December 2026): help and tooltips in Bulgarian, German, French and Russian (`app/interface/content/languages/`, `app/interface/language/`). Buttons, status, code and comments stay English; `tips.js` translates every `title` outside `#help` and `translate="no"`, and `smoke_test.py` checks code tokens and tooltip keys against drift.

### The phone
**Done** (December 2026): phones run programs, and programs can use the phone's senses. A program gets there as a QR code with all of it inside.

A phone opens with the code and **runs nothing by itself** (the owner's decision, December 2026: the first version had a "tap to start" screen).

How it works, where it is not obvious:
- **Loading.** The site is more than a hundred small files, so it must not ask the network for each. The service worker collects whole versions (`sw.js`, `tools/files.py`), and the page always opens from the device. A new version changes places with the old one only when a page loads.
- **Buttons.** What is about the program is at the code window; what is about the whole screen is at the top. On a small screen (the owner's layout, December 2026) both are bars with a frame and a hatched shadow, one at the top and one at the bottom. Between them are the tabs, as rectangles, and the code, which has no frame. A button is never narrower than it is high. Paint covers the tabs and the code, never the bars. A phone 360px wide has room for the logo and six buttons, so full screen, the camera and the microphone are behind an options button there (`controls/options.css`); on a big screen the same buttons are in the masthead.
- **Running hides nothing** (the owner's decision, December 2026). Phones used to hide the code and go to full screen on every Run. Now they work like computers: Screen overwrite decides what is covered, and only the button goes to full screen. While paint is over the code, all fingers belong to the program (`phone.css`).
- **Turning.** There is no button for it, because phones have one. A program can ask with `orientationLock()`. Browsers allow that only in full screen, so the status line offers it; iPhones never allow it.
- **Permissions.** `needs.js` reads the program's text and finds what it is going to use. Only that is asked for, inside the tap or click that runs it. After a no, the program runs all the same and gets zeros, silence or black; nobody is asked twice unless they press the sensor's button.
- **Directions.** Everything is turned to the screen as its user sees it: x right, y down, z into the glass. `tilt` comes from where gravity points, not straight from beta and gamma, which jump when a phone stands upright.
- **Camera pictures have the shape of the screen.** The rest is cut off. So `image(cam(), 0, 0, W, H)` never stretches a face, and `motionCenter()` is the same place on the screen.
- **Nothing leaves.** A program can come from a stranger's link and see through the camera. So programs cannot reach the network at all: the worker they run in gets a content security policy (`app/sw.js`, and the development server), and the page has one in `index.html`, because an address in `ui.css()` would be a way out too. Anything new that loads from another host has to be added there. Libraries (phase 6) will have to go through the page.

Still to do:
- **Try it on a real Android phone and a real iPhone.** Nothing of it has been yet; the tests use pretend sensors.
- Speed, on real phones: 30 pictures a second for the mosaic and motion spray.
- A live link: every Run on the laptop runs on the phone at once, and errors come back. It needs a small relay server, or WebRTC with one to introduce the two. Rooms are random and short-lived, and carry only code and messages, never pictures or sound.
- Decide: the resolution on phones (now one pixel of the program for each CSS pixel), the camera at the start (now the one facing the user), GLSL for fast pixel effects, and every text in `app/interface/content/permissions.js` and `phone.js`.

### TODO: a font of our own
Possible, if the owner wants it. Building the *interface* from box-drawing characters was tried and dropped in December 2026: font glyphs do not land on whole pixels, so every line looked soft. The interface stays drawn with CSS.

- **Box characters for programs.** Press Start 2P has none, so `print("╔══╗")` falls back to a system font. Draw them on its 8 x 8 grid, so that they stay sharp at multiples of 8. Start from Adobe's recipes (<https://github.com/adobe-type-tools/box-drawing>, MIT) and the owner's FontLab version of the generator.
- **Interface icons**, to replace Google's in `app/interface/shared/icons/`. Needed now: run, stop, load, save, screen overwrite, hide code, full screen, help, close, copy. The owner's TypeRig Icons has most of them to start from.
- **How:** Claude drafts in Python and writes a VFJ; the owner polishes it in FontLab, which becomes the master, and exports the WOFF2.

### TODO: the engine as a package
Not now: only when a second site or project needs the engine. Until then, keeping to the layers (section 3) is all the preparation it takes. Then:

- Publish `app/engine/` and `app/api/` together, as plain ES modules; there is still no build step. The interface is their first user.
- Offer the engine without our commands too, for someone who wants their own.
- To solve: a browser does not start a worker from another site's address; the raster font comes from Google Fonts; `wait()` really sleeps only on a site that sends the COOP/COEP headers; the `editor.*` and `ui.*` effects are carried out by our interface, so another page must bring its own or go without.

### TODO: filled buttons that wobble too
Not now (the owner's decision, December 2026). `ui.color()` recolours the filled buttons, through `--fill`, but `ui.wiggle()`, `ui.glitch()`, `ui.blur()` and `ui.fade()` change only the lines and shadows. A CSS filter changes everything inside its element, and a fill is the background of the same element as its label.

- **How:** draw each fill on a layer of its own behind the label, as `lines.css` does for the lines, and put `--ui-filter` on that layer.
- **Leave `ui.fade()` out.** The label is black, and so is the page behind the fill: at `ui.fade(0)` the label would be gone.
- To check: the labels stay readable with strong wiggle, glitch and blur, for the same reason.

## 9. Ask the owner; do not decide alone
- Any change to the non-negotiables in section 2, or to the rules for the layers in section 3.
- Renaming or removing a command.
- Publishing the engine as a package.
- The `devicePixelRatio` policy.
- Hosting and domain, and a relay server for the phone's live link.
- Visual identity: logo, fonts, accent colours. The current ones (Space Grotesk, JetBrains Mono, acid lime `#d4ff3f`, magenta `#ff2bd6`) are placeholders. The owner is a type designer and may supply his own fonts.
- Every child-facing text (lesson texts, function summaries) before it is marked `verified`.
- Adding any dependency beyond CodeMirror, Hydra and Strudel.

## 10. Testing rules
- The smoke test must stay green. Extend it with every new example and API function.
- Add tests for: Esc during an infinite loop restores the editor; a program cannot change `#code.value`; persistence across runs; error line numbers; effects apply with Screen overwrite on or off, and the switch changes only whether the picture covers the code.
- Test in Chromium, Firefox and Safari before each phase is signed off.
