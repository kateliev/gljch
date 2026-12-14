// Getting the program's canvas onto the real screen.
//
// The worker is usually stuck inside the user's loop, so it cannot wait for
// its own event loop: frames are pushed to the page as bitmaps.

import { state } from './state.js';
import { post } from './post.js';
import { happened, forgetEvents } from './events.js';

const FRAME_MS = self.crossOriginIsolated ? 16 : 33; // automatic frames, at most one per this long
const MIN_GAP_MS = self.crossOriginIsolated ? 8 : 33; // frames from wait(), at most one per this long
const QUIET_MS = 100;  // after a wait(), automatic frames stay off this long
const AUTO_PAUSE_MS = 2; // brief yield so unpaced loops let the GPU flush
const MAX_AUTO_DRAWS = 4000; // max draw calls per unpaced frame before yielding
const MAX_FRAMES_IN_FLIGHT = 2; // caps queued ImageBitmaps if the main thread lags
const HIDDEN_POLL_MS = 250;

const sleeper = self.crossOriginIsolated ? new Int32Array(new SharedArrayBuffer(4)) : null;

// What a canvas forgets when its size changes
const SETTINGS = ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'lineDashOffset',
  'globalAlpha', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'direction', 'filter',
  'shadowBlur', 'shadowColor', 'shadowOffsetX', 'shadowOffsetY', 'imageSmoothingEnabled', 'imageSmoothingQuality'];
const SMALLEST_SCALE = 0.02;

let out, outCtx;
let lastFrame = -Infinity;
let lastWait = -Infinity;
let autoDraws = 0;
let autoScrolled = 0;

// The canvas starts clear, and not black: what the program does not paint stays
// as it was on the page.
export function openDisplay(width, height) {
  state.W = width;
  state.H = height;
  state.canvas = new OffscreenCanvas(width, height);
  state.ctx = state.canvas.getContext('2d');
  out = new OffscreenCanvas(width, height);
  outCtx = out.getContext('2d');
  lastFrame = -Infinity;
  lastWait = -Infinity;
  autoDraws = 0;
  autoScrolled = 0;

  state.ctx.lineWidth = 2;
  forgetEvents('screenChanges');
}

// The window may change its shape while the program runs: a phone gets turned.
function followScreen() {
  if (happened('screenChanges')) fit();
}

export function setResolution(scale) {
  state.scale = Math.min(1, Math.max(SMALLEST_SCALE, Number(scale) || 1));
  fit();
}

// The old picture is stretched into the new size, and ctx stays as it was.
function fit() {
  const { canvas, ctx, memory, scale } = state;
  const [screenWidth, screenHeight] = memory.screen;
  const width = Math.max(1, Math.round(screenWidth * scale));
  const height = Math.max(1, Math.round(screenHeight * scale));
  if (width === state.W && height === state.H) return;

  outCtx.drawImage(canvas, 0, 0);
  const settings = SETTINGS.map((name) => [name, ctx[name]]);
  const dash = ctx.getLineDash();
  const transform = ctx.getTransform();
  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(out, 0, 0, width, height);
  ctx.setTransform(transform);
  ctx.setLineDash(dash);
  for (const [name, value] of settings) if (value !== undefined) ctx[name] = value;

  out.width = width;
  out.height = height;
  state.x *= width / state.W;
  state.y *= height / state.H;
  state.W = width;
  state.H = height;
}

function sendFrame() {
  lastFrame = performance.now();
  autoDraws = 0;
  autoScrolled = 0;
  outCtx.drawImage(state.canvas, 0, 0);
  const image = out.transferToImageBitmap();
  if (self.crossOriginIsolated) Atomics.add(state.memory.framesInFlight, 0, 1);
  post({ type: 'frame', image }, [image]);
}

// Copying to `out` first is needed: transferToImageBitmap() empties its canvas.
export function present() {
  sendFrame();
}

function tryPresent() {
  if (self.crossOriginIsolated && Atomics.load(state.memory.framesInFlight, 0) >= MAX_FRAMES_IN_FLIGHT) {
    lastFrame = performance.now();
    autoDraws = 0;
    autoScrolled = 0;
    return;
  }
  sendFrame();
}

function waitWhileHidden() {
  if (!self.crossOriginIsolated) return;
  const { pageHidden } = state.memory;
  if (Atomics.load(pageHidden, 0) !== 1) return;
  const pausedAt = performance.now();
  while (Atomics.load(pageHidden, 0) === 1) {
    Atomics.wait(pageHidden, 0, 1, HIDDEN_POLL_MS);
  }
  const pausedMs = performance.now() - pausedAt;
  state.startedAt += pausedMs;
  lastFrame += pausedMs;
  if (Number.isFinite(lastWait)) lastWait += pausedMs;
}

export function presentSoon() {
  if (performance.now() - lastFrame >= MIN_GAP_MS) tryPresent();
}

export function noteScroll(distance) {
  autoScrolled += distance;
}

// Runs after every drawing call, so a program with no wait() still shows up.
// A program that does call wait() or frame() decides itself when a picture is
// finished; showing half-drawn ones in between would flicker.
export function autoPresent() {
  const now = performance.now();
  if (now - lastWait < QUIET_MS) return;
  autoDraws++;
  const elapsed = now - lastFrame;
  const isFullBatch = autoDraws >= MAX_AUTO_DRAWS || (state.H > 0 && autoScrolled >= state.H);
  if (elapsed >= FRAME_MS || isFullBatch) {
    waitWhileHidden();
    const hadFrame = Number.isFinite(lastFrame);
    if (hadFrame && sleeper) {
      const remaining = FRAME_MS - (performance.now() - lastFrame);
      sleep(remaining > AUTO_PAUSE_MS ? remaining : AUTO_PAUSE_MS);
    }
    tryPresent();
    followScreen();
  }
}

export function presentAndWait(ms) {
  waitWhileHidden();
  const now = performance.now();
  const end = now + ms;
  const due = lastFrame + MIN_GAP_MS;
  if (due <= end) {
    sleep(due - now);
    tryPresent();
  }
  sleep(end - performance.now());
  followScreen();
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
