import { state } from '../engine/machine/state.js';
import { happened } from '../engine/machine/events.js';

const average = (from, to) => state.memory.bands.slice(from, to).reduce((a, b) => a + b) / (to - from);

export function mic() { return state.memory.loudness[0]; }
export function fft() { return Float32Array.from(state.memory.bands); }
export function bass() { return average(0, 10); }
export function mid() { return average(10, 25); }
export function treble() { return average(25, 32); }
export function beat() { return happened('beats'); }
