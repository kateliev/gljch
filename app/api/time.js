import { state } from '../engine/machine/state.js';
import { presentAndWait } from '../engine/machine/display.js';

export function rnd(n) { return n == null ? Math.random() : Math.floor(Math.random() * n); }
export function time() { return (performance.now() - state.startedAt) / 1000; }
export function wait(ms = 0) { presentAndWait(Number(ms) || 0); }
export function frame() { wait(16); }
