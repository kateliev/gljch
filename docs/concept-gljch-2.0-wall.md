# gljch wall: brief for the coding agent

Read `HANDOUT.md` first; its non-negotiables still hold. This brief replaces the single fixed screen with an **endless wall** that the screen looks onto.

## 1. Concept

The canvas is an endless wall of pixels that remembers everything ever painted on it, like a real street wall. The screen is a window onto one patch of it.

- **Pan only.** No zoom, no minimap, no overview. You wander.
- **Run paints the visible window.** Programs start from whatever is visible and draw over it. Solid paint destroys what was under it; transparency and `blend()` mix with it.
- **Overdraw is permanent.** No undo, no layers, no history.
- **Uploaded pictures become paint.** A photo (a friend's face, a poster, anything) is stamped into the wall's pixels, ready to be massacred by code.
- **Export = a photo of the window.** Only the visible part can be saved, as a PNG.
- **Nothing persists.** Close or reload the tab and the wall is gone. No saving to storage, no warning dialog.

These constraints are deliberate. Do not add zoom, undo, a full-wall export, persistence or a minimap without the owner's explicit request.

## 2. Wall model

- The wall is a `Map` of tiles keyed by `"tx,ty"`. Each tile is 512×512 pixels, in the same pixel unit as the screen canvas.
- A tile exists only once something has been painted on it. Missing tiles read as black (#000).
- The view is an integer offset `(viewX, viewY)`: the wall coordinate of the screen's top-left corner. The start position is `(0, 0)`.
- **Off-screen tiles are compressed.** When a tile has been off-screen for a few seconds, convert it to a WebP or PNG `Blob` (`OffscreenCanvas.convertToBlob`) and drop the raw pixels. Decode it again when it comes back into view. Goal: an hour of wandering on a phone stays well under 200 MB.
- Show a small, unobtrusive memory readout in the status pill only in a debug mode.

## 3. Running a program on the wall

Keep today's runner (worker, OffscreenCanvas, frames posted as ImageBitmaps). Change only the edges:

1. **Before a run:** the main thread composes the visible tiles into one ImageBitmap the size of the screen and sends it to the worker as the starting picture. This replaces today's "screen snapshot".
2. **During a run:** the main thread shows the frames as now, and **writes the latest frame back into the tiles** under the window about once per second. It writes back immediately on stop, error or Esc.
3. **After a run:** the picture stays as it is. Nothing is cleared.

`W` and `H` are still the window size. Programs know nothing about the wall's position: `(0, 0)` is always the window's top-left corner.

### Panning while a program runs

- **Phase 1:** panning is disabled while a program runs. Trying to pan shows "break first" in the status pill for a moment.
- **Phase 2, the "brush" (only after the owner signs off phase 1):** panning is allowed during a run, and the running animation is smeared across the wall as the window moves.
  - Before each pan step, the main thread writes the current frame to the tiles, then publishes the new offset and the newly revealed edge strips through a SharedArrayBuffer.
  - The worker checks a "view generation" counter inside `flush()`. When it changes, the worker shifts its canvas by the pan delta (`drawImage` onto itself with `globalCompositeOperation = 'copy'`) and fills the revealed strips from the shared buffer.
  - Target: smooth 60 fps dragging on a laptop. On phones, reduced resolution is acceptable.

## 4. Pan controls

- Hold the space bar and drag, or drag with the middle mouse button.
- Arrow keys move one screen-eighth per press (Shift for a full screen), when focus is not in the code.
- Phones: two-finger drag. One finger stays free for `touches` in programs.
- A small **Home** button returns the view to `(0, 0)`. It's the only navigation aid.
- No inertia, no zoom gestures (block pinch-zoom on the wall with `touch-action` and `gesture*` handlers on iOS).

## 5. Uploading pictures

- Ways in: drag and drop onto the screen, a toolbar **Picture** button (file picker), and paste from the clipboard. On phones the file picker also offers the camera (`accept="image/*"`).
- The picture is stamped **centred in the current window, scaled to fit inside it** (never upscaled beyond 2×, never cropped). Holding Shift while dropping stamps it at its natural size at the drop point.
- It becomes pixels in the tiles immediately. There is no image object, no layer and no way to "remove" it afterwards.
- Pictures never leave the device: no upload, no server, no sharing beyond the local PNG export.
- HEIC from iPhones: decode through `createImageBitmap` where the browser supports it; otherwise show a clear "this picture format isn't supported here" message.
- Stamping is not allowed while a program runs (same rule as panning in phase 1).

### 5a. Photos straight from the phone camera

Bridges this brief with `PHONE.md`:
- A toolbar **Shoot** button on phones (and on laptops with a webcam) opens a live camera preview over the wall. Tap to capture, and the photo is stamped into the window by the rules above. Front and back cameras can be switched.
- From code, no new function is needed: drawing a camera frame once is already a permanent photo on the wall, because overdraw is permanent. Add this as an example: `camera({facing: "environment"}); wait(500); image(cam(), 0, 0, W, H)`.
- **Later, together with the live link (PHONE.md 5b):** a photo taken on the phone can be sent to the laptop's wall in the same session. It goes device to device only, through the relay, never stored on the server, and only when the kid taps "Send to wall".

## 6. Reading the screen (new API)

So programs can destroy what's already there (pictures, old paint, camera frames), add:

| Call | Meaning |
|---|---|
| `get(x, y)` | Colour at a pixel of the window, as a CSS `rgb()` string. |
| `getRGB(x, y)` | The same, as `[r, g, b]` numbers 0–255. |
| `pixels([x, y, w, h])` | An `ImageData` of the window (or a region). Changing it does nothing until `setPixels`. |
| `setPixels(img, [x, y])` | Put an `ImageData` back. |
| `screen()` | A snapshot of the window as a drawable (for feedback effects: draw the screen into itself, scaled or rotated). |

All of these work on the worker's own canvas, so they are synchronous and need no messages. Document in the reference that full-window `pixels()` every frame is heavy, and that regions or a lower `resolution()` are the way to animate.

## 7. Export

- A toolbar **Photo** button (and `Ctrl+S`) saves the visible window as `gljch-YYYYMMDD-HHMMSS.png`. On phones it uses the Web Share API where available, otherwise a download.
- `snap()` from the phone brief does the same thing from code (prepared, then saved through the button).
- No full-wall export, no region-beyond-the-window export.

## 8. Examples to ship (also the acceptance tests)

Each one assumes a picture has been stamped first, and says so in a comment.

1. **Pixel sort:** sort runs of pixels in each row by brightness, above a threshold.
2. **RGB split:** shift the red and blue channels apart.
3. **Melt:** pixels drip downward, faster where they are brighter.
4. **Block shuffle:** swap random 16 px blocks, like corrupted JPEG.
5. **Displacement:** warp the picture with a noise field.
6. **Feedback tunnel:** draw `screen()` into itself slightly scaled and rotated, every frame.
7. **ASCII-fy:** rebuild the picture from characters coloured with `getRGB`.
8. **Spray over it:** the spray-can example, now overdrawing a stamped photo.

## 9. Phases (stop for the owner's approval after each)

1. **Readable screen:** `get`, `getRGB`, `pixels`, `setPixels`, `screen`; the picture stamp on today's fixed screen; examples 1–7.
2. **The wall:** tiles, pan controls, Home, write-back, tile compression, Photo export; panning blocked during runs.
3. **The brush:** panning during a run (section 3, phase 2).

## 10. Tests

- Persistence within the session: paint, pan away, pan back, and the paint is still there, pixel-identical.
- Overdraw: a solid `cls("red")` in one window leaves neighbouring windows untouched.
- Write-back on Esc during an infinite loop: the last visible frame is in the tiles.
- Tile compression and decompression round-trip without visible change (allow WebP rounding, or use PNG).
- Stamping: a 4000×3000 photo is scaled to fit the window; Shift-drop keeps its natural size.
- Reload clears everything.
- Memory: a scripted one-hour pan-and-paint run stays under the 200 MB target in Chrome's task manager.

## 11. Ask the owner; do not decide alone

- Whether distant paint should **slowly fade** (a wall being buffed) as an additional creative rule. If yes: how fast, and whether it should be visible as gradual fading or happen only off-screen.
- Tile compression format (WebP is smaller but slightly lossy; PNG is exact).
- The exact Home behaviour if the start area has been painted over.
- Any change to the constraints in section 1.
