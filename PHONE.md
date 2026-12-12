# gljch on the phone: brief for the coding agent

Read `HANDOUT.md` first. Its non-negotiables still hold: plain JS, no DSL, English API names, sequential programs, `while (true)` never freezes anything, Esc (or its phone equivalent) is sacred, and a program can never change the code text.

This brief assumes **phase 0 (module structure, COOP/COEP headers) and phase 1 (SharedArrayBuffer input, real `wait()`)** are done. Everything below builds on the SharedArrayBuffer (SAB) channel.

## 1. Concept

Kids write code on the laptop and run it on their phone, where the code can use the phone's senses: camera, microphone, motion sensors and touch. The result is generative art triggered by the environment, live photo filters and image deformation, and "spray the real wall": tags painted over the live camera feed and recorded as a clip.

The laptop is the studio; the phone is the spray can.

## 2. The core technical constraint

User code runs in a worker that is usually **blocked** in a loop, so it can't receive `postMessage`. Every sensor value therefore reaches the worker through **SharedArrayBuffers that the main thread (or a helper worker) writes and the user worker reads synchronously**.

- One SAB holds scalar sensors: a `Float32Array` of named slots (tilt, accel, mic level, bands, motion amount, touches…), with a layout documented in one file (`runtime/sensors/layout.js`) that both sides import.
- One SAB per frame stream (camera pixels, motion grid) uses double buffering with an `Int32` sequence counter: the writer fills the back buffer, then increments the counter with `Atomics.store`; the reader copies the front buffer.
- One-shot events (`shaken()`, `tapped()`, `beat()`) are counters. The reader compares them with the last value it saw, so each event is consumed once.
- A missing sensor never throws. It returns a neutral value (0, empty array, a black frame), and `has(name)` reports availability.

If `crossOriginIsolated` is false, the phone runtime must refuse to start and show a clear message. Without SAB there are no sensors, and a busy-waiting `wait()` would cook the phone's battery.

## 3. API (all plain functions or plain objects)

Coordinates are screen pixels unless noted. Values marked 0..1 are normalised.

### Camera
| Call | Meaning |
|---|---|
| `camera(opts)` | Optional configuration, called before first use: `{facing: "user" \| "environment", w: 320}`. Default: the user-facing camera at 320 px wide. |
| `cam()` | The latest camera frame as something `image()` and `ctx.drawImage` accept (an OffscreenCanvas kept by the runtime). |
| `image(src, x, y, [w], [h])` | Draw any drawable. New and general, not camera-only. |
| `camPixels()` | The latest frame as a `Uint8ClampedArray` of RGBA, at size `camW × camH`. For pixel effects. |
| `camW`, `camH` | Camera frame size, as getters. |
| `camColor(u, v)` | The colour at normalised position (0..1, 0..1) as a CSS string. For "pick a colour from the world". |

Implementation: the main thread grabs frames from a `<video>` (or a `MediaStreamTrackProcessor` where available) into a small canvas at `w` px, reads the pixels with `getImageData`, and copies them into the camera SAB at up to 30 fps. The worker's `cam()` copies the front buffer into an `ImageData` and puts it on its own OffscreenCanvas. Mirror the user-facing camera by default, as people expect.

### Movement in front of the camera
| Call | Meaning |
|---|---|
| `motion()` | Total amount of movement in the frame, 0..1 (smoothed). |
| `motionAt(u, v)` | Movement at a normalised spot, 0..1. |
| `motionCenter()` | `{x, y}` in screen pixels: the centre of where things move. `null` if still. |
| `motionGrid` | A `Float32Array` of `gridW × gridH` cells (default 32 × 24). For advanced use. |

Implementation: frame differencing on a downscaled greyscale frame in a **helper worker** (not the main thread), with a noise threshold and light smoothing over time. The helper writes the grid and the summary values into the SAB.

### Sound in
| Call | Meaning |
|---|---|
| `mic()` | Loudness 0..1 (smoothed RMS). |
| `fft()` | A `Float32Array` of 32 bands, 0..1, low to high. |
| `bass()`, `mid()`, `treble()` | Band averages, 0..1. |
| `beat()` | `true` once per detected onset (clap, kick drum), then `false` until the next. |

Implementation: an `AnalyserNode` on the main thread, sampled every animation frame, with a simple energy-onset detector for `beat()`. Turn off echo cancellation and noise suppression in `getUserMedia`, because those filters destroy music.

### Body of the phone
| Call | Meaning |
|---|---|
| `tilt.x`, `tilt.y` | Left/right and forward/back tilt, -1..1 (from `gamma`/`beta`, clamped at ±60°). |
| `heading` | Compass-like rotation 0..360 (from `alpha`). Unreliable indoors; document that. |
| `accel.x`, `accel.y`, `accel.z` | Acceleration without gravity, in m/s². |
| `gravity.x`, `.y`, `.z` | Direction of gravity, normalised. Ideal for "paint pours downhill". |
| `shaken()` | `true` once after a shake (threshold on acceleration magnitude, with a cooldown). |
| `orientation` | `"portrait"` or `"landscape"`. `W` and `H` follow rotation. |

Map the axes to the **screen's** current orientation, so `tilt.x > 0` always means "tilted to the right as the kid sees it".

### Touch
| Call | Meaning |
|---|---|
| `touches` | An array of `{id, x, y}` for each finger currently down (up to 10). |
| `mouse.x`, `mouse.y`, `mouse.down` | Already in phase 1; on phones they follow the first finger. |
| `tapped()` | `true` once per tap. |

### Output
| Call | Meaning |
|---|---|
| `vibrate(ms or pattern)` | Android only; does nothing on iOS. |
| `torch(on)` | Android Chrome with the environment camera only (`applyConstraints({advanced:[{torch:true}]})`); does nothing elsewhere. |
| `snap()` | Save the current screen as a PNG. |
| `record(seconds)` | Record the screen, plus the microphone if it is on, for N seconds. The file is offered when done: WebM where supported, MP4 on Safari. |

`snap()` and `record()` only *prepare* files. Saving or sharing goes through an interface button (Web Share API where available, otherwise a download), so a program can't spam the gallery.

### Checks
| Call | Meaning |
|---|---|
| `has("camera" \| "mic" \| "motion" \| "touch" \| "vibrate" \| "torch")` | Whether it is available and permitted right now. |

## 4. Permissions (the hard ergonomic part)

Camera, microphone and (on iOS) motion sensors each need permission granted inside a **user gesture**.

- On **Run** (button or tap), the main thread scans the code for the sensor identifiers it uses (`cam(`, `camPixels`, `camColor`, `motion`, `mic(`, `fft(`, `bass(`, `beat(`, `tilt`, `accel`, `gravity`, `shaken(`, `heading`) and requests only those permissions, in that same click handler, before starting the worker. A simple static scan is fine: a false positive only means one extra prompt.
- On the phone, the first screen after loading a piece is one big **"Tap to start"**. That tap is the gesture.
- iOS motion: `DeviceMotionEvent.requestPermission()` and `DeviceOrientationEvent.requestPermission()` must both be called inside the gesture.
- A small sensor indicator in the toolbar (camera / mic / motion: on, off, denied) toggles each one manually and shows when something is denied, with a one-line "how to allow it again" for iOS and Android.
- Permissions are remembered by the browser. Never nag: if denied, the code keeps running with neutral values.

## 5. Getting code from the laptop to the phone

### 5a. QR hand-off (no server; build first)
- The laptop's "Send to phone" button shows a QR code of `https://<host>/#c=<payload>`. The payload is the code compressed with `CompressionStream('deflate-raw')`, base64url-encoded, plus a version byte.
- If the payload is too big for a reliable QR (about 2,000 characters of URL), say so and offer 5c.
- The phone opens gljch in **run mode** with the piece loaded and the "Tap to start" screen showing.

### 5b. Live link (needs a tiny relay; ask the owner before building)
- The laptop shows a QR for a session. The phone joins, and every Run on the laptop pushes the new code to the phone, which hot-restarts it.
- Errors and `print()` output from the phone come back to the laptop's status line.
- Relay: a minimal WebSocket room server (for example a Cloudflare Worker with a Durable Object), or WebRTC with a small signalling endpoint. Rooms are random, short-lived and carry only code and log text, never camera data.

### 5c. Named pieces
- Once any backend exists: `save("melt")` on the laptop, `load("melt")` on the phone. Until then, local-only saves on each device.

## 6. The phone interface

- **Run mode is the default on phones.** The output is full screen and the code is hidden.
- The **brake** replaces Esc: a small, always-visible corner button, plus a three-finger tap anywhere. It stops the program and shows the code. It must work even while a program is drawing over everything.
- Show and hide the code with a two-finger tap or a toolbar button. Editing on the phone is possible but secondary.
- **Screen Wake Lock** while a program runs; release it on stop.
- **Full screen:** the Fullscreen API on Android. On iOS, a web app manifest (`display: standalone`) plus a one-time "Add to Home Screen" hint.
- Handle rotation: update `W`/`H`, keep the current picture stretched into the new size (as on desktop), and remap the tilt axes.
- **Resolution policy:** render at CSS pixels by default, with `resolution(0.5)` available for heavy pixel effects. Agree the default with the owner.

## 7. Desktop fallback and simulator

Pieces must also run on the laptop so kids can develop there:
- `cam()` and `mic()` use the laptop's webcam and microphone.
- Motion sensors are simulated: a small "phone simulator" panel with sliders for tilt x/y and heading, and a Shake button. The mouse position with Shift held also drives `tilt`.
- `touches` follows the mouse (one finger).

## 8. Privacy (non-negotiable)

- Camera frames, microphone audio and sensor data **never leave the device**. Nothing is uploaded, logged or sent to the relay.
- Recordings and snapshots exist only after an explicit action, and are saved or shared only through an interface button.
- No third-party scripts in the phone runtime. The only analytics is a count of visits (the owner's decision, December 2026): that the page was opened, from which site, and how wide the screen is. Never anything about a program or a sensor.

## 9. Performance targets

- 30 fps for "camera mosaic" and "motion trails" on a mid-range Android phone from about 2022 and on an iPhone 12.
- Camera pixels at 320 px wide by default. Motion detection must not take more than about 3 ms per frame on the main thread; it belongs in the helper worker.
- No busy-waiting anywhere on phones.
- Stop the camera and microphone tracks as soon as the program stops (the browser's "in use" indicator must turn off).

## 10. Examples to ship (they are also the acceptance tests)

1. **Mirror mosaic:** the camera drawn as big coloured squares (`camPixels` sampled on a grid).
2. **Motion spray:** paint appears wherever something moves (`motionCenter`, `motionAt`).
3. **Clap bursts:** every `beat()` throws a burst of shapes; loudness sets their size.
4. **Pour:** paint particles roll downhill along `gravity` and pile up at the edges.
5. **Shake to clear:** `shaken()` calls `cls()` with a flash and a vibrate.
6. **Slit-scan:** each frame copies one column of the camera image into the screen, creating time-smeared portraits.
7. **Swirl warp:** the camera image twisted around the finger (`touches`), done at low resolution.
8. **Spray the real wall:** the environment camera full screen, the finger sprays tags over it in colours picked with `camColor`, and `record(10)` captures the clip.

## 11. Phases (stop for the owner's approval after each)

1. **Sensors without camera:** the SAB layout; touch, motion sensors, microphone; the permission flow; the desktop simulator; examples 3, 4, 5.
2. **Camera:** the camera SAB pipeline; `cam`, `image`, `camPixels`, `camColor`; the motion-detection helper worker; examples 1, 2, 6, 7.
3. **Phone interface and hand-off:** run mode, brake button, wake lock, rotation, manifest; QR hand-off (5a).
4. **Capture:** `snap()`, `record()`, the share button; example 8.
5. **Live link (5b):** only after the owner agrees on the relay hosting.

## 12. Testing

- Playwright with Chromium flags `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream` for the camera and microphone.
- Dispatch synthetic `deviceorientation`, `devicemotion` and touch events to test tilt, shake and touches.
- Unit tests for the SAB layout (writer and reader agree on every slot) and for the event counters (each event consumed exactly once).
- Check that camera and microphone tracks are stopped after the brake.
- Test by hand on one real Android phone and one real iPhone before each phase is signed off. Emulators lie about sensors.

## 13. Ask the owner; do not decide alone
- Relay hosting for the live link (5b).
- The default render resolution on phones.
- Default camera: user-facing or environment.
- Whether a GLSL "level up" for fast pixel effects comes in this round or later. If it comes, it is presented explicitly as a second real language, never hidden inside gljch functions.
- The wording of every permission message a child will see.
