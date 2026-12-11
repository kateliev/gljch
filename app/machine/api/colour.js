import { state } from '../state.js';
import { autoPresent } from '../display.js';

const MODES = { normal: 'source-over', add: 'lighter' };

export function hue(h, s = 100, l = 55, a = 1) { return `hsla(${h},${s}%,${l}%,${a})`; }
export function color(c) { state.colour = toCss(c); }
export function alpha(a) { state.ctx.globalAlpha = a; }
export function blend(mode = 'normal') { state.ctx.globalCompositeOperation = MODES[mode] ?? mode; }
export function thick(px) { state.ctx.lineWidth = px; }

export function cls(c = '#000') {
  paintAll(c, 1);
  state.x = state.y = 0;
  autoPresent();
}

export function fade(a = 0.1, c = '#000') {
  paintAll(c, a);
  autoPresent();
}

// A number is a hue on the rainbow; anything else is a CSS colour.
function toCss(c) { return typeof c === 'number' ? `hsl(${c},100%,55%)` : String(c); }

function paintAll(c, a) {
  const { ctx, W, H } = state;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = a;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = toCss(c);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
