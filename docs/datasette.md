# gljch Datasette: acoustic phone-to-phone communication

**Brief for the coding agent (ready to build).**

Read `docs/handout.md` and `PHONE.md` first. Every non-negotiable holds: plain JavaScript, no DSL, sequential `while (true)` programs, no callbacks or `async`/`await` for the user, Esc stops everything at once, static site with zero backend, and the program worker stays completely off the network.

---

## 1. Concept

Two (or twenty) phones in the same room talk through the air using their speakers and microphones — like a 1983 Commodore Datasette tape screech or two R2-D2 droids arguing, with a near-ultrasonic **"ghost"** switch when they want to pass things silently.

- **Zero servers, zero Wi-Fi, zero pairing screens.** It works offline in a forest, on a school bus, or between a laptop and a phone.
- **Privacy stays airtight.** Sound does not cross walls or go onto the internet. Whoever is in the room can hear it; nobody else exists.
- **Two-screen games work cleanly.** Two-phone Pong does not stream paddles 60 times a second: each phone runs its own half of the court at 60 fps and chirps **one short packet** (`[x, vx, vy]`) at the moment the ball flies off the top edge of the screen.
- **Cassette mischief is a feature.** In audible mode, an outgoing message is real sound: a kid can record a chirp in Voice Memos (or send it as a voice note in a chat) and play it back into a phone later to spawn whatever was inside.

---

## 2. User-facing API

Follow rule 4 in `docs/handout.md`: a family of commands gets a prefix (`chirp.*`), exported from `app/api/chirp.js`, re-exported from `app/api/index.js`, and documented in `app/api/reference.json` under group `"Sound"` (or a new group `"Chirp"` — see section 10).

| Call | Meaning |
|---|---|
| `chirp.send(value)` | Chirp a small value (`number`, `boolean`, short `string`, small array of numbers, or small plain object) through the speaker. If a chirp is already playing, queues at most 1 waiting packet (newest wins) so tight `while (true)` loops cannot stack minutes of audio. |
| `chirp.hear()` | Next value heard by the microphone, consumed once (like `key()`), or `null` if nothing new arrived. |
| `chirp.mode([kind])` | `"audible"` (default: retro Datasette / droid warble, ~1.8–5 kHz) or `"ghost"` (near-ultrasonic whisper, ~16.6–19.6 kHz). Affects **sending** only; the receiver always listens to **both** bands at once so two kids never fail to connect because they forgot to pick the same mode. |
| `chirp.busy()` | `true` while this device is chirping (including its short room-echo guard), `false` otherwise. |

*(Note: Every member on `chirp` is a function, including `chirp.busy()`, so `peek` in the reference panel works on all of them without special cases in `app/interface/help/index.js`.)*

### Example: Two-phone Pong handoff

```js
let ball = { x: W / 2, y: H / 2, vx: 4, vy: -6 }

while (true) {
  cls()
  rect(mouse.x - 45, H - 24, 90, 12)

  const incoming = chirp.hear()
  if (incoming) {
    ball = { x: (1 - incoming[0]) * W, y: 12, vx: -incoming[1], vy: Math.abs(incoming[2]) }
  }

  if (ball) {
    ball.x += ball.vx
    ball.y += ball.vy
    if (ball.x < 10 || ball.x > W - 10) ball.vx *= -1
    if (ball.y > H - 34 && Math.abs(ball.x - mouse.x) < 50) ball.vy = -Math.abs(ball.vy)
    if (ball.y > H) ball.y = H / 2 // missed: serve again
    if (ball.y < 0) {
      chirp.send([ball.x / W, ball.vx, ball.vy])
      ball = null
    }
    if (ball) circle(ball.x, ball.y, 10)
  }
  frame()
}
```

---

## 3. Architecture & layer boundaries

Respect the one-way import rules tested by `imports_go_one_way` in `tests/smoke_test.py`:

```
app/
  engine/
    chirp/
      protocol.js       pure JS: pack/unpack values, CRC-16, symbol <-> frequency mapping, PCM synthesis & frame decoder (no DOM, easy to unit-test)
      modem.js          WebAudio transmitter + AudioWorklet/ScriptProcessor receiver tap, half-duplex self-blanking
      worklet.js        tiny AudioWorkletProcessor (optional if main-thread Analyser/ScriptProcessor tap meets timing; see section 5)
    sensors/
      layout.js         add SAB ring-buffer slots for received chirps + busy flag
      needs.js          teach needsOf() dotted calls so chirp.hear() asks for mic, while chirp.send() alone does NOT
      index.js          wire decoder into the microphone stream when chirp.hear() is used
  api/
    chirp.js            chirp.send, chirp.hear, chirp.mode, chirp.busy
    index.js            export * from './chirp.js'
    reference.json      4 records (chirp.send, chirp.hear, chirp.mode, chirp.busy)
```

- `app/engine/` never imports from `app/api/` or `app/interface/`.
- `app/main.js` routes worker `{ type: 'request', name: 'chirp', value }` messages (for `send` and `mode`) to the modem, passing `sound.wake()`'s `AudioContext`.
- On `stop()` / Esc / program end, any in-flight chirp stops immediately (`sound.silence()` / modem `stop()`), and `chirpBusy` resets to `0`.

---

## 4. The acoustic protocol (`app/engine/chirp/protocol.js`)

Phone speakers, tiny MEMS microphones, room echoes, and different hardware sample rates (`44100 Hz` vs `48000 Hz`) punish naive FSK. Build the protocol around four rules:

### 4.1 Always define frequencies in absolute Hz (never FFT bin numbers)
An iPhone running at `44100 Hz` and an Android phone running at `48000 Hz` must agree on exact Hertz. Compute oscillator frequencies and receiver Goertzel / DFT frequencies from `sampleRate` at runtime.

### 4.2 Dual-tone / alternating-bank MFSK (no consecutive identical tones)
Room reverb smears a tone over ~15–25 ms. If the same frequency plays twice in a row, symbol boundaries blur together.

Use **dual-tone bytes with alternating banks** (the `ggwave` principle):
- Each symbol lasts **`T_SYM = 0.032` s (32 ms)**, giving ~31 symbols/sec.
- Shape every symbol's amplitude envelope with a **4 ms raised-cosine (Hann) ramp** at start and end (`24 ms` flat core + `2 × 4 ms` tapers). **Never** hard-switch an oscillator: phase clicks create an audible pop that ruins `"ghost"` mode.
- Within a band, define **32 frequencies** spaced by `Δf = 93.75 Hz` (`3 / T_SYM`, orthogonal over the 32 ms window):
  - **Low group (16 tones, `f[0..15]`):** encodes the low nibble (`0..15`).
  - **High group (16 tones, `f[16..31]`):** encodes the high nibble (`0..15`).
  - **Even symbols** use the base grid `f_base`; **odd symbols** shift up by half a step or use a second interleaved grid (or swap/XOR nibble mask with a distinct pilot step) so **no frequency ever repeats across two consecutive symbols**. That makes every symbol edge crisp even in an echoey classroom.
- **Frequency bands (both well below 44.1 kHz's 22,050 Hz Nyquist limit):**
  - `"audible"`: `1875 Hz` to `4875 Hz` (`f[k] = 1875 + k * 93.75` Hz; interleaved odd-symbol offset `+46.875` Hz or 64-slot grid at `46.875` Hz spacing where even symbols pick even slots and odd symbols pick odd slots).
  - `"ghost"`: `16500 Hz` to `19500 Hz` (`f[k] = 16500 + k * 46.875` Hz across 64 slots: even symbols use even slots `2m`, odd symbols use odd slots `2m + 1`).
  - Keep peak gain per tone modest (`~0.15` each, sum `≤ 0.30`) so phone speakers never clip into audible intermodulation distortion in `"ghost"` mode!

### 4.3 Compact binary wire packet (max 24 payload bytes)
Do not send raw JSON text over the air when 3 numbers only need 6 bytes. Pack values tightly, then unpack back to real JS values on the receiving side:

```
[ Preamble: 3 symbols ] [ Header: 1 byte ] [ Payload: 0..24 bytes ] [ CRC-16: 2 bytes ]
```

- **Preamble (3 symbols = 96 ms):** A fixed, unmistakable 3-symbol chord sequence (`[0x0F, 0xF0, 0xA5]`) with high spectral contrast. Used to detect packet start and align the 32 ms symbol window.
- **Header (1 byte):** `(type << 5) | byteLength` (`byteLength` is `0..24`):
  - `type = 0` (`null` / `true` / `false`): length `0` or `1` (`0` = `false`, `1` = `true`).
  - `type = 1` (small integer `-32768..32767`): `Int16` big-endian, **2 bytes** (or 1 byte `Int8` when length = 1).
  - `type = 2` (number): `Float32` big-endian, **4 bytes**.
  - `type = 3` (array of up to 6 numbers): packed `Float32` (or `Float16` for up to 12 numbers), **`4 × N` or `2 × N` bytes**. (Use `Float16` when values fit `±65504`, so `[x, vx, vy]` is only **6 bytes**!)
  - `type = 4` (short UTF-8 string, up to 24 bytes): raw UTF-8 bytes.
  - `type = 5` (small plain object / mixed array): UTF-8 JSON string, up to 24 bytes.
- **If a value is too large** (e.g. a 500-character string or `camPixels()`): truncate strings to 24 UTF-8 bytes; clamp arrays; drop unserializable / oversized objects silently (never throw inside a kid's game loop, or throw a clear `RangeError` only for completely invalid types like functions — pick one consistent rule and document it in `reference.json`). Returning `false` from `chirp.send()` when dropped/oversized and `true` when queued is very friendly.
- **Checksum (2 bytes):** Standard **CRC-16-CCITT** (`0x1021`) over `[Header, ...Payload]`. Never use an 8-bit checksum: in a noisy room, CRC-16 keeps false-positive packets below 1 in 65,536.

Air-time check:
- `chirp.send(7)` → 3 preamble + 1 header + 1 payload + 2 CRC = **7 symbols = 224 ms**.
- `chirp.send([0.42, -4, 6])` (Pong handoff) → 3 + 1 + 6 + 2 = **12 symbols = 384 ms**.

---

## 5. Transmitter, receiver & half-duplex blanking (`app/engine/chirp/modem.js`)

1. ** already-raw microphone:** `app/engine/sensors/microphone.js` already requests `RAW = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }`. **Share** its live `MediaStream` track (or tap the same `MediaStreamSource` node) rather than opening a second `getUserMedia` stream, which fails or restarts audio on mobile Safari.
2. **Do not sample on `requestAnimationFrame`!** `rAF` runs every ~16.7 ms (and drops frames under load), which is too coarse to align 32 ms symbols cleanly.
   - Preferred: an **`AudioWorkletNode`** (`app/engine/chirp/worklet.js`, registered once per `AudioContext`) feeding 128-sample blocks into a sliding window hopped every **8 ms** (`4` hops per symbol), running Goertzel energy detectors on the active audible + ghost tone grids.
   - Fallback (if `audioWorklet` is unavailable in an older context): a `setInterval(..., 8)` reading `ear.getFloatTimeDomainData(...)` from a `2048`-sample `AnalyserNode` (`smoothingTimeConstant: 0`).
   - *(Check `app/sw.js` and `tools/files.py`: any new `.js` file under `app/` is automatically picked up by `tools/files.py` and cached by the service worker!)*
3. **Sample-accurate transmit:** Generate the whole packet into a single mono `AudioBuffer` in `protocol.js` (`encodePacket(value, { mode, sampleRate })`) and play it through one `AudioBufferSourceNode` connected to `sound`'s master gain (or a dedicated chirp gain node that `sound.silence()` also stops). One buffer means zero main-thread timer jitter and exact phase/Hann windowing.
4. **Half-duplex self-blanking (mandatory!):**
   - A phone's own microphone sits centimetres from its own speaker. Without blanking, every `chirp.send()` is immediately heard by its own `chirp.hear()`.
   - When playing an `AudioBuffer` of duration `D` seconds starting at `t0 = audio.currentTime`, set `deafUntil = t0 + D + 0.055` (55 ms guard for room echo tail) and set `memory.chirpBusy[0] = 1` until `deafUntil`.
   - Drop any decoder state/frames whose timestamp overlaps `[t0 - 0.01, deafUntil]`.

---

## 6. SharedArrayBuffer ring buffer (`app/engine/sensors/layout.js`)

Because the user program is blocked in `while (true)`, received packets must cross into the worker via `SharedArrayBuffer`:

- Add to `WHOLE` in `app/engine/sensors/layout.js`:
  - `chirps: 1` — monotonic counter of packets received (`Atomics.add` on arrival, just like `keyPresses` or `taps`).
  - `chirpBusy: 1` — `1` while transmitting + echo guard, `0` otherwise.
  - `chirpLengths: CHIRP_SLOTS` (e.g. `CHIRP_SLOTS = 8`) — UTF-8 byte length in each slot.
- Add a small byte area (`CHIRP_SLOTS * CHIRP_MAX_JSON_BYTES`, e.g. `8 * 128 = 1024` bytes as `Uint8Array` views in `openMemory`, or inside `WHOLE` as `chirpBytes`).
- **Writer (page):** When CRC-16 passes on a decoded packet, `JSON.stringify(decodedValue)` into UTF-8 bytes, write into slot `(count) % CHIRP_SLOTS`, store byte length in `chirpLengths[slot]`, then `Atomics.store` / `Atomics.add(memory.chirps, 0, 1)`.
- **Reader (worker, `chirp.hear()`):**
  - On program start (`app/engine/machine/index.js`), reset the reader cursor to `Atomics.load(state.memory.chirps, 0)` (just like `forgetEvents`), so chirps from *before* pressing Run are ignored.
  - On `chirp.hear()`, compare local cursor `seen` with `total = Atomics.load(state.memory.chirps, 0)`.
  - If `seen >= total`, return `null`.
  - If `total - seen > CHIRP_SLOTS`, jump `seen = total - CHIRP_SLOTS` (drop oldest overwritten slots).
  - Read slot `seen % CHIRP_SLOTS`, advance `seen++`, decode UTF-8 and `JSON.parse(...)`, and return the value.

---

## 7. Permissions & static code scan (`app/engine/sensors/needs.js`)

- **Sending (`chirp.send`) needs NO permission.** Any device can chirp right away inside a run gesture.
- **Hearing (`chirp.hear`) needs the microphone (`needs.mic = true`).**
- **Watch out for a trap in `app/engine/sensors/needs.js`!**
  Currently, line 32 of `needs.js` ignores every word after a dot:
  ```js
  if (kind !== 'word' || tokens[i - 1]?.text === '.') return;
  ```
  That exists so `thing.mic()` does not trigger a false microphone prompt (tested by `the_text_of_a_program_says_what_it_needs` in `tests/smoke_test.py`!).
  Extend `needs.js` carefully so dotted calls whose object is **not** declared locally (`!own.has(prefix)`) record `${prefix}.${text}()` (e.g. `'chirp.hear()'`), and add `'chirp.hear()'` to `WORDS.mic`!
  - Check: `chirp.send(42)` → `needs.mic === false` (no mic prompt!).
  - Check: `chirp.hear()` → `needs.mic === true` (asks for mic on Run!).
  - Check: `const chirp = { hear() {} }; chirp.hear()` → `needs.mic === false`!
  - Check: `thing.mic()` → still `needs.mic === false` (existing test stays green!).

---

## 8. Example to ship

Add one playful example to `app/interface/content/examples/` (and list it in `index.json` with two `// DARE:` prompts at the bottom), e.g. **`pass.js` ("Pass it on")** or **`chirp-pong.js`**:
- Works immediately on **one** device (tapping slingshots a glowing spark off the screen with an R2-D2 warble) **and** comes alive across **two or more phones** (when another phone chirps, the spark flies in from the top of your screen in the exact colour and speed they threw it!).
- Must run cleanly for 1 second in headless CI without errors (`every_example_runs` in `tests/smoke_test.py`).

---

## 9. Testing (`tests/smoke_test.py`)

Keep every existing test green across Chromium, Firefox, and WebKit, and add:

1. **Pure DSP & protocol unit test (via `g.page.evaluate` importing `/engine/chirp/protocol.js`):**
   - Round-trip numbers (`0`, `-42`, `3.1415`), booleans, short strings (`"gljch!"`), arrays (`[0.25, -4.5, 8]`), and small objects (`{ x: 1, c: "red" }`) in **both** `"audible"` and `"ghost"` modes at **cross sample rates** (encode at `44100 Hz`, resample or evaluate frequency decode at `48000 Hz`, and vice versa).
   - Add synthetic white noise (`SNR ≈ 6 dB`), room-echo copy (delayed by `18 ms` at `0.4×` gain), and arbitrary start-offset padding (`731` samples of leading silence) — packet still decodes 100% intact.
   - Corrupt 1 byte or feed 5 seconds of music/claps/speech — CRC-16 rejects 100% of false packets (`0` false positives).
2. **`needsOf()` tests:**
   - `chirp.hear()` requires `["mic"]`; `chirp.send(1)` and `chirp.mode("ghost")` require `[]`; `let chirp = ...` shadowing requires `[]`.
3. **End-to-end WebAudio loopback test in the browser:**
   - Override `getUserMedia` in the test page to return a `MediaStream` fed by a synthetic `AudioBuffer` encoded by `encodePacket([12, -3], { mode: 'ghost', sampleRate })` (and another in `'audible'`).
   - Run a `while (true)` program calling `chirp.hear()`, verify it receives `[12, -3]` once and then `null`.
4. **Self-blanking & flood safety:**
   - `while (true) chirp.send(1)` does not freeze the page (`a_flood_does_not_freeze_the_page`), `chirp.busy()` turns `true` while sending, Esc silences the chirp immediately, and a phone transmitting into looped-back audio ignores its own outgoing packet.

---

## 10. Ask the owner if unsure

- Prefix name: `chirp.*` (`chirp.send`, `chirp.hear`, `chirp.mode`, `chirp.busy`) vs `tape.*`. Default in this brief is `chirp.*`.
- Reference group in `app/api/reference.json`: under existing `"Sound"`, or its own `"Chirp"` heading.
- Exact child-facing one-line summaries in `app/api/reference.json` before marking `verified: true`.
