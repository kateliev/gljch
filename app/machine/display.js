// Getting the program's canvas onto the real screen.
//
// The worker is usually stuck inside the user's loop, so it cannot wait for
// its own event loop: frames are pushed to the page as bitmaps.

import { state } from './state.js';
import { post } from './post.js';

const FRAME_MS = 16;   // automatic frames, at most one per this long
const MIN_GAP_MS = 8;  // frames from wait(), at most one per this long
const QUIET_MS = 100;  // after a wait(), automatic frames stay off this long

const sleeper = self.crossOriginIsolated ? new Int32Array(new SharedArrayBuffer(4)) : null;

let out, outCtx;
let lastFrame = -Infinity;
let lastWait = -Infinity;

export function openDisplay(width, height, previous) {
  state.W = width;
  state.H = height;
  state.canvas = new OffscreenCanvas(width, height);
  state.ctx = state.canvas.getContext('2d');
  out = new OffscreenCanvas(width, height);
  outCtx = out.getContext('2d');

  const { ctx } = state;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  if (previous) {
    ctx.drawImage(previous, 0, 0, width, height);
    previous.close();
  }
  ctx.lineWidth = 2;
}

// Copying to `out` first is needed: transferToImageBitmap() empties its canvas.
export function present() {
  lastFrame = performance.now();
  outCtx.drawImage(state.canvas, 0, 0);
  const image = out.transferToImageBitmap();
  post({ type: 'frame', image }, [image]);
}

export function presentSoon() {
  if (performance.now() - lastFrame >= MIN_GAP_MS) present();
}

// Runs after every drawing call, so a program with no wait() still shows up.
// A program that does call wait() or frame() decides itself when a picture is
// finished; showing half-drawn ones in between would flicker.
export function autoPresent() {
  const now = performance.now();
  if (now - lastFrame >= FRAME_MS && now - lastWait >= QUIET_MS) present();
}

export function presentAndWait(ms) {
  const now = performance.now();
  const end = now + ms;
  const due = lastFrame + MIN_GAP_MS;
  if (due <= end) {
    sleep(due - now);
    present();
  }
  sleep(end - performance.now());
  lastWait = performance.now();
}

// A real sleep where the browser allows it, otherwise spin.
function sleep(ms) {
  if (!(ms > 0)) return;
  if (sleeper) {
    Atomics.wait(sleeper, 0, 0, ms);
    return;
  }
  const end = performance.now() + ms;
  while (performance.now() < end);
}
