// Pictures from outside the program: the one its user dropped in, opened or
// pasted, and the screen as it was when the program started. Both come with the
// run; the program cannot fetch any of its own.

import { state } from '../engine/machine/state.js';

const made = new Map(); // name: { from, canvas }

// A canvas of its own for each, made once, so that its pixels can be read.
// Without the picture, it is black, and as big as the screen. The screen is
// black where nothing was painted; a picture may be see-through.
function canvasOf(name, w, h, isOpaque = false) {
  const from = state.pictures[name] ?? null;
  w ??= from?.width ?? state.W;
  h ??= from?.height ?? state.H;
  const kept = made.get(name);
  if (kept?.from === from && kept.canvas.width === w && kept.canvas.height === h) return kept.canvas;
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  if (isOpaque || !from) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
  }
  if (from) ctx.drawImage(from, 0, 0, w, h);
  made.set(name, { from, canvas });
  return canvas;
}

// image(pic(), 0, 0, W) draws it, as wide as the screen.
export function pic() { return canvasOf('given'); }

// Everything that was on the screen, as big as the program's own canvas:
// image(grab(), 0, 0), and ctx.getImageData() can read it.
export function grab() { return canvasOf('mess', state.W, state.H, true); }
