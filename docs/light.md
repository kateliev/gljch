# gljch Light: flashlight blinking & Timex optical beaming

**Brief for the coding agent (parked for a later phase — ask the owner before starting).**

Read `docs/handout.md` and `PHONE.md` first. Every non-negotiable holds: plain JavaScript, sequential `while (true)` programs, no callbacks or `async`/`await`, Esc stops everything and turns off the torch/camera immediately, zero backend, and zero network access from the program worker.

---

## 1. Concept

Two complementary ways for devices to talk with **light** instead of sound or radio — completely silent, 100% offline, and immune to noisy rooms (or even closed glass windows):

1. **Across the room — Rear Torch Blinking ("Lighthouse / Laser Tag"):**
   - Both the flashlight LED (`torch`) and the outward camera (`facing: "environment"`) point out the **back** of a phone.
   - Two kids standing metres apart hold their phones upright like viewfinders, watching their own screens while aiming the backs of their phones at each other — **blinking and watching at the same time**.
   - **Spatial AR superpower:** unlike sound or radio, a camera does not just decode *what* number was blinked — it sees **where `(x, y)` on the screen** the blinking light is! A wizard duel or laser-tag game can draw lightning or floating words erupting straight out of the friend's phone in live camera view.
2. **Face to face — Screen-to-Camera ("Timex Datalink / Visual Portal"):**
   - Works on **every** device — laptops, tablets, and older iPhones without `torch` support — by flashing high-contrast colour bars (1994 Timex Datalink CRT style) or drawing a tiny bold **4×4 RGB block badge** that another device's camera reads at 15–30 fps.

---

## 2. Hardware & browser constraints (do not fight physics)

### 2.1 Torch across a room (`track.applyConstraints({ advanced: [{ torch }] })`)
- **Camera rate:** `app/engine/sensors/camera.js` grabs up to **30 frames/sec** (~33.3 ms per frame).
- **OS LED driver lag:** toggling `torch` goes through the phone's camera HAL, which adds **40–100 ms** latency and ~25 ms jitter. Toggling faster than ~8–10 Hz gets coalesced or dropped by Android/iOS.
- **Platform availability:** supported on Android Chrome and **iOS 17.4+ Safari** (outward camera only). Laptops and older iPhones report `has("torch") === false`.
- **Realistic throughput:** **~5–8 bits/sec** (`110–220 ms` pulses).
  - Ideal payload: **short 4-bit to 8-bit codes** (`0..15` in ~0.5 s for laser-tag shots / team IDs / spells, or `0..255` / 1 ASCII character in ~1.2 s).

### 2.2 Timex screen strobe & 4×4 RGB glyph (close range, 10–60 cm)
- **Screen refresh is instant (60 Hz)** — zero HAL lag! The only bottleneck is the receiver's **30 fps camera** and rolling-shutter / auto-exposure.
- **Timex Datalink colour-transition strobe (no aiming precision needed):**
  - Instead of black/white flashes (which pump the camera's auto-exposure and blind it!), cycle between **isoluminant saturated colours** (`Red`, `Green`, `Blue`, `Yellow`, `Cyan`, `Magenta`).
  - Use **differential colour transitions**: every 2 camera frames (`~66 ms`, 15 symbols/sec), jump to one of **4 *other* colours** (`2 bits` per transition). Because the colour *always* changes on every symbol, the clock is self-synchronising!
  - Throughput: **~30 bits/sec (~3–4 bytes/sec)** — enough to beam a short word, colour palette, or game seed in 1 second even with blurry focus, and serves as an automatic **fallback for `blink.send()`** when `has("torch")` is false!
- **4×4 RGB Portal Badge (face-to-face high speed):**
  - A bold `4×4` grid of saturated RGBW/CMYK blocks inside a thick black-and-white bullseye/border, drawn anywhere on the screen (`blink.badge(data, x, y, size)`).
  - Even in `320×240` `camPixels()`, a `4×4` block grid needs zero QR fine-alignment math: 16 cells × 2 bits/cell (`R`, `G`, `B`, `W`) = **32 bits (4 bytes) per single frame**, or **~30–45 bytes/sec** with sequence + CRC framing!

---

## 3. User-facing API (`blink.*`)

Export `blink` from `app/api/blink.js`, re-export from `app/api/index.js`, and add records to `app/api/reference.json`.

| Call | Meaning |
|---|---|
| `blink.send(code)` | Blink a small integer (`0..255`, or 4-bit fast code `0..15` when `blink.fast()` is set) using the rear `torch` — or a screen strobe strip if the device has no torch. Non-blocking; newest wins if already blinking. |
| `blink.see()` | Next blink caught by the camera, consumed once: `{ code, x, y }` (where `x, y` are screen pixels matching `image(cam(), 0, 0, W, H)`!), or `null` if none. |
| `blink.aim([box])` | Optional: `blink.aim(true)` restricts detection to the middle target box of the screen (sniper / laser-tag sight, faster and immune to lamps at the edges); `blink.aim(false)` watches the whole camera view (default). |
| `blink.busy()` | `true` while a blink sequence is currently flashing. |
| `blink.timex(value)` | *(Phase 2 — Timex mode)* Draw the current frame's Timex colour-strobe bar/patch for `value` (or schedule an overlay strobe) and read incoming Timex packets via `blink.see()`. |

*(Note: Just like `camera({ facing: "environment" })`, static analysis in `app/engine/sensors/needs.js` should default `needs.facing = 'environment'` whenever `blink.*` is used unless the program explicitly called `camera({ facing: "user" })`!)*

### Example: AR Wizard Duel / Laser Tag

```js
camera({ facing: "environment" })

while (true) {
  image(cam(), 0, 0, W, H)
  // Sight in the middle
  color("lime")
  circle(W / 2, H / 2, 28, false)

  if (tapped() && !blink.busy()) {
    beep()
    blink.send(7) // my wizard mark (0..15)
  }

  const hit = blink.see()
  if (hit) {
    vibrate(150)
    color("hotpink")
    circle(hit.x, hit.y, 60)
    text(`HIT BY #${hit.code}!`, hit.x - 50, hit.y - 70)
  }
  frame()
}
```

---

## 4. Zero-main-thread decoding (`app/engine/sensors/movement-worker.js`)

Do **not** scan pixels on the main thread! `gljch` already has `app/engine/sensors/movement-worker.js` sleeping on `Atomics.wait(memory.pictureCount, 0, count)` and waking up on every fresh 30 fps camera frame in shared memory.

### 4.1 Torch spot tracker (`app/engine/sensors/blink-finder.js`)
Across a lit room, a distant phone's LED does **not** raise the average brightness of the whole image — it creates a **tiny local hotspot** (`2×2` to `8×8` pixels jumping to luma `> 220` while surrounding ring pixels stay darker).

1. **Candidate grid (`32 × 24` cells, matching `GRID_W × GRID_H`):**
   - For each cell, compute **peak pixel luma minus local ring median** ("point-light prominence"). Steady windows and white walls have wide flat luma (low prominence); a distant LED flashlight has high prominence and sharp temporal edges!
2. **Per-cell edge state machine:**
   - Track cells whose prominence snaps above `+70` (`ON`) and drops back (`OFF`) within valid pulse windows (`80 ms .. 360 ms`). Steady ceiling lights stay `ON` forever (`> 400 ms`) and are ignored; waving hands lack sharp `ON-OFF-ON` cadence and are ignored.
3. **Pulse-width modulation + parity (4-bit fast packet & 8-bit standard packet):**
   - **Start pulse:** `260 ms ON`, `120 ms OFF` (unmistakable wake-up header).
   - **Data bits:** `0` = `100 ms ON` + `110 ms OFF`; `1` = `200 ms ON` + `110 ms OFF`.
   - **Check bits:** 3-bit CRC / parity nibble so random glints off glass or jewellery never trigger false hits.
   - Measure `ON` durations using real `performance.now()` frame timestamps written alongside `pictureCount` in `layout.js`, so slight frame-rate dips (`24–30 fps`) do not corrupt bit widths!
4. **Output into SAB (`layout.js`):**
   - Map winning cell centroid `(u, v)` to normalized `0..1` coordinates (`blinkSpot: [u, v]`), store `blinkCode`, and `Atomics.add(memory.blinks, 0, 1)`. The worker's `blink.see()` scales `(u * W, v * H)` just like `motionCenter()`.

### 4.2 Torch transmitter (`app/engine/sensors/camera.js`)
- Schedule pulse timings on the page side (`blinkTorch(bits)`), awaiting or spacing `track.applyConstraints({ advanced: [{ torch }] })` calls cleanly so overlapping requests never queue up in the browser camera driver.
- On `stop()` / Esc, cancel any pending timer immediately and call `setTorch(false)`.

---

## 5. Phases (stop for owner approval after each)

1. **Phase 1 — Rear Torch Blinking & AR Spot Finder:**
   - `blink.send`, `blink.see`, `blink.aim`, `blink.busy`.
   - Spot-prominence decoder inside `movement-worker.js` (started whenever `needs.movement || needs.blink`).
   - Screen-flash fallback when `has("torch")` is false so laptops can transmit blinks to phones during development.
   - Synthetic camera-frame Playwright tests (injecting a blinking 4×4 white spot moving slowly across a noisy background into `getUserMedia` canvas stream, verifying `{ code, x, y }` accuracy and zero false positives on steady lamps or moving shapes).
   - Ship **Wizard Duel / Firefly** example.
2. **Phase 2 — Timex Datalink Colour Strobe & 4×4 Portal Badge:**
   - Differential 6-colour transition encoder/decoder (`blink.timex`) for multi-byte strings/arrays between any two screens + cameras (including user-facing laptop webcams!).
   - Optional `4×4` RGB portal badge for fast face-to-face state transfer.

---

## 6. Ask the owner before building

- Whether Phase 1 (Torch across the room) and Phase 2 (Timex colour strobe) share the `blink.*` prefix or split into `blink.*` and `beam.*` / `timex.*`.
- Whether `blink.send()` on a device *without* a rear torch should automatically flash a screen banner/box, or do nothing unless `blink.timex()` is called.
- Exact child-facing summaries in `app/api/reference.json`.
