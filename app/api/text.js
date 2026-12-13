import { state } from '../engine/machine/state.js';
import { autoPresent } from '../engine/machine/display.js';
import { toCss } from './css-colour.js';

const LINE_HEIGHT = 1.25;
const widths = new Map();
let widthsFont = '';

export function size(px) { state.fontSize = px; }
export function font(family) { state.fontFamily = family; }
export function at(x, y) { state.x = x; state.y = y; }
// What fills the new line when the text scrolls: a colour, or "none" to leave it see-through
export function paper(c = '#000') { state.paper = c === 'none' ? null : toCss(c); }
// A band of colour behind what write() and print() put down next; back() takes it away
export function back(c = 'none') { state.back = c === 'none' ? null : toCss(c); }

export function write(...things) {
  const { ctx, W } = state;
  usePen('top');
  for (const char of things.join(' ')) {
    if (char === '\n') {
      newLine();
      continue;
    }
    const width = widthOf(char);
    if (state.x + width > W) newLine();
    if (state.back) band(state.x, width);
    ctx.fillText(char, state.x, state.y);
    state.x += width;
  }
  autoPresent();
}

export function print(...things) {
  write(...things);
  newLine();
}

export function text(string, x, y) {
  usePen('alphabetic');
  state.ctx.fillText(String(string), x, y);
  autoPresent();
}

// Whole pixels, so neighbouring letters' bands meet without a seam
function band(x, width) {
  const { ctx } = state;
  const left = Math.floor(x);
  const top = Math.floor(state.y);
  ctx.fillStyle = state.back;
  ctx.fillRect(left, top, Math.ceil(x + width) - left, Math.ceil(state.y + state.fontSize * LINE_HEIGHT) - top);
  ctx.fillStyle = state.colour;
}

function usePen(baseline) {
  const { ctx } = state;
  ctx.font = `${state.fontSize}px ${state.fontFamily}`;
  ctx.fillStyle = state.colour;
  ctx.textBaseline = baseline;
}

function widthOf(char) {
  const { ctx } = state;
  if (ctx.font !== widthsFont) {
    widths.clear();
    widthsFont = ctx.font;
  }
  let width = widths.get(char);
  if (width === undefined) widths.set(char, width = ctx.measureText(char).width);
  return width;
}

function newLine() {
  const height = state.fontSize * LINE_HEIGHT;
  state.x = 0;
  state.y += height;
  const overflow = Math.ceil(state.y + height - state.H);
  if (overflow > 0) {
    scroll(overflow);
    state.y -= overflow;
  }
}

function scroll(distance) {
  const { ctx, canvas, W, H } = state;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(canvas, 0, -distance);
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, H - distance, W, distance);
  if (state.paper) {
    ctx.fillStyle = state.paper;
    ctx.fillRect(0, H - distance, W, distance);
  }
  ctx.restore();
}
