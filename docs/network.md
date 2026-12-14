# gljch Radio: networked multi-device play

**Brief for the coding agent (parked for a later phase — ask the owner before starting).**

Read `docs/handout.md` and `PHONE.md` first. Every non-negotiable still holds: plain JavaScript, sequential `while (true)` loops with no callbacks or `async`/`await`, Esc stops everything, programs inside the worker stay completely off the network (`default-src 'none'` in `app/sw.js`), and camera/microphone data must never leak to strangers.

---

## 1. Concept

Turn any two (or ten) phones — or a phone and a laptop — into micro:bit-style wireless controllers and shared screens.

- **60 fps remote interaction:** continuous state (Remote Pong paddles, using a phone's `tilt` as a steering wheel for a game on a laptop/projector) alongside discrete events (throwing a ball, card, or spark from one phone's screen onto another's).
- **One-scan pairing:** scanning **one** QR code transfers **both** the program and the shared room code (`#r=4821&c=...`). Both kids press **Run** and are immediately playing together — zero accounts, zero logins, zero IP addresses.
- **Offline two-tab development:** on a single computer, two browser tabs tuned to the same room talk locally through `BroadcastChannel` with zero internet and zero server, so a kid can build and test a two-player game alone.

---

## 2. User-facing API (`radio.*`)

Export `radio` from `app/api/radio.js`, re-export in `app/api/index.js`, and add records to `app/api/reference.json`. All reads come straight out of `SharedArrayBuffer` so `while (true)` loops never block or register callbacks.

### Discrete messages (ring buffer, consumed once like `key()` or `chirp.hear()`)
| Call | Meaning |
|---|---|
| `radio.send(value)` | Send a small JSON-serialisable value (up to 128 bytes, throttled to ~30/sec) to everyone else in the room. |
| `radio.hear()` | Next message received from another device, or `null` if none. |

### Continuous shared slots (latest value wins — never lags behind a 60 fps loop)
| Call | Meaning |
|---|---|
| `radio.set(name, number)` | Publish a numeric slot (`"y"`, `"tiltX"`, up to 8 named slots per peer), coalesced and sent at ~20–30 Hz. |
| `radio.get(name, [fallback])` | Latest value of `name` published by the other peer (default `fallback = 0`). When 3+ peers are in the room, returns the most recently updated peer's value; `radio.all(name)` returns an array of numbers, one per other peer. |

### Room awareness
| Call | Meaning |
|---|---|
| `radio.peers()` | How many *other* devices are currently in the room (`0` when alone). |
| `radio.me()` | Small stable seat number in the room (`1`, `2`, `3`…) so symmetrical code knows who serves the ball or takes the top paddle (`if (radio.me() === 1)`). |

---

## 3. Transport architecture

The program worker **never** gets network access. `app/sw.js` keeps `PROGRAM_POLICY = "default-src 'none'; script-src 'self' 'unsafe-eval'"`. Only the host page (`app/engine/radio/` wired in `app/main.js`) opens a room connection, allowed by adding the single relay host to `connect-src` in `app/index.html`.

### Tier 1: Local `BroadcastChannel` (always on, zero server)
- Every room `<id>` opens `new BroadcastChannel('gljch-room-' + id)` in the page.
- Two tabs on the same laptop or phone immediately discover each other, assign seat numbers (`1`, `2`), and exchange both `send` packets and `set` slots offline.
- Makes automated Playwright multi-page tests 100% offline and deterministic.

### Tier 2: Tiny ephemeral edge relay (WebSocket, plus optional WebRTC upgrade)
- **Relay server (`tools/relay/` or separate Cloudflare Worker + Durable Object, e.g. `wss://room.gljch.com`):**
  - ~80 lines of stateless JS; one Durable Object per room code; zero database, zero logs, zero persistent storage.
  - Rooms hold at most ~16 peers, expire automatically 60 seconds after the last peer disconnects, and drop messages larger than 256 bytes or faster than 30 messages/sec per peer.
  - **Shared infrastructure bonus:** The exact same Durable Object room architecture can carry the **Laptop → Phone Live Link (`5b` in `PHONE.md`)** on a separate system channel (`kind: 'live-code'`), where pressing Run on the laptop hot-reloads the paired phone and forwards runtime errors back.
- **Why start with WebSocket relay before WebRTC DataChannels:**
  - An edge Durable Object WebSocket typically gives ~20–45 ms RTT and punches through 100% of school Wi-Fi firewalls and symmetric 4G/5G Carrier NATs (where raw WebRTC P2P fails ~15–20% of the time without a paid TURN server).
  - **Optional fast path (Phase 2 of Radio):** Use the WebSocket room purely as a signaling channel to negotiate an `RTCDataChannel({ ordered: false, maxRetransmits: 0 })` between peers on the same LAN (~5–12 ms RTT for silky 60 fps Pong), keeping the WebSocket open as an automatic zero-config fallback whenever ICE fails.

---

## 4. Pairing & interface (`app/interface/send/` and `app/interface/link/`)

1. **One-QR "Play together":**
   - Add a **"play together"** switch (or room pill) inside the existing **Send** dialog (`app/interface/send/index.js`).
   - When switched on, generate a short human-readable room token (e.g. 4 digits or 6 unambiguous letters/digits like `K7M9`, avoiding spellable slurs by excluding vowels) and encode `#r=K7M9&c=<deflated_program>` into the QR code and copied link.
   - Also allow typing a 4-character room code manually so two kids who wrote their own programs can join the same channel (micro:bit `radio.setGroup` style, but controlled by the user in the UI rather than hardcoded by a stranger's script).
2. **Visible room switch in the masthead / senses bar:**
   - Show an unmistakable active room indicator (e.g. `room K7M9 · 2`) beside the camera and microphone switches in `app/interface/senses/`, with one tap to leave/mute the room.
   - Esc stops the running program; decide with the owner whether Esc keeps the room paired for the next Run (recommended, so live tweaking doesn't force re-scanning the QR every 10 seconds) while a dedicated Leave / Disconnect button exits the room.

---

## 5. Privacy & anti-exfiltration guardrails (non-negotiable)

Because `gljch` programs can travel as links from strangers **and** read `camPixels()`, `mic()`, and `touches`:

1. **Never auto-run and never silently transmit from an external link.**
   - Just like `#c=` links today, opening `#r=K7M9&c=...` loads the tab and shows a clear status prompt (`"came with room K7M9"`), transmitting nothing until the user presses **Run**.
2. **Camera / Microphone + Radio mutual gate on untrusted rooms:**
   - If a program uses **both** `radio.*` **and** `camera` or `mic` (`needs.radio && (needs.camera || needs.mic)`), warn clearly when turning on the room (or mute `radio` transmission while camera/mic are live unless the user explicitly taps the room sense button to allow both together).
   - That guarantees a prank link can never quietly drip-feed `camColor()` pixels or `mic()` levels to a stranger waiting in `#r=...`.
3. **Hard payload & rate caps enforced in `app/engine/radio/` (page side, outside worker control):**
   - Outgoing `radio.send`: max `128` UTF-8 bytes, max `30` packets/sec (token bucket; excess dropped).
   - Outgoing `radio.set`: numeric `Float32` values only (`NaN`/`Infinity` sanitised to `0`), max `8` distinct keys, flushed at max `25` Hz.

---

## 6. SharedArrayBuffer layout (`app/engine/sensors/layout.js`)

Add to shared memory so the worker reads everything synchronously:
- `WHOLE`:
  - `radioPeers: 1` (number of connected peers, `0..15`)
  - `radioSeat: 1` (`1..16`, `0` when offline)
  - `radioMessages: 1` (monotonic counter of incoming discrete packets)
  - `radioLengths: 8` (byte lengths of the 8 ring-buffer slots, `128` bytes each)
- `FRACTIONS` (plus a small key-hash table in `WHOLE`):
  - `radioKeys: 16` (`Int32` FNV-1a 32-bit hashes of slot names `"y"`, `"x"`, etc.)
  - `radioValues: 16 * MAX_PEERS` (`Float32` latest values per peer, so `radio.get("y")` and `radio.all("y")` are pure lock-free memory reads).

---

## 7. Phases (stop for owner approval after each)

1. **Local two-tab Radio (`BroadcastChannel` only, zero server):** SAB layout, `radio.*` API, reference entries, room badge in UI, two-tab Playwright tests, and a two-player **Remote Pong** example.
2. **Edge WebSocket Relay + One-QR Pairing:** Deploy the minimal Cloudflare Worker + Durable Object relay, update `index.html` CSP `connect-src`, add `#r=` to `link/` and `send/`, test across two real phones on Wi-Fi and 4G/5G.
3. **Optional WebRTC LAN fast-path + Laptop Live Link (`5b`):** Upgrade local-Wi-Fi peers to unreliable `RTCDataChannel` for sub-15 ms latency, and reuse the relay for laptop-to-phone live code pushing.

---

## 8. Ask the owner before building

- Relay hosting & subdomain (e.g. Cloudflare Workers free tier at `room.gljch.com`).
- Exact privacy policy when a program asks for **both** `cam()`/`mic()` and `radio.*` (hard block vs explicit toggle confirmation).
- Prefix name (`radio.*` vs `room.*` vs `beam.*`) and exact child-facing texts in `app/interface/content/` and `app/api/reference.json`.
