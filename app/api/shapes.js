import { state } from '../engine/machine/state.js';
import { autoPresent } from '../engine/machine/display.js';

export function plot(x, y, s = 2) {
  const { ctx } = state;
  ctx.fillStyle = state.colour;
  ctx.fillRect(x - s / 2, y - s / 2, s, s);
  autoPresent();
}

export function line(x1, y1, x2, y2) {
  const { ctx } = state;
  ctx.strokeStyle = state.colour;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  autoPresent();
}

export function rect(x, y, w, h, fill = true) {
  const { ctx } = state;
  if (fill) {
    ctx.fillStyle = state.colour;
    ctx.fillRect(x, y, w, h);
  } else {
    ctx.strokeStyle = state.colour;
    ctx.strokeRect(x, y, w, h);
  }
  autoPresent();
}

export function circle(x, y, r, fill = true) {
  const { ctx } = state;
  ctx.beginPath();
  ctx.arc(x, y, Math.abs(r), 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = state.colour;
    ctx.fill();
  } else {
    ctx.strokeStyle = state.colour;
    ctx.stroke();
  }
  autoPresent();
}
