// How the phone is held and moved, always as its user sees the screen: x is
// right, y is down, z is into the glass.

import { state } from '../engine/machine/state.js';
import { happened } from '../engine/machine/events.js';
import { postLimited } from '../engine/machine/post.js';
import { SENSORS } from '../engine/sensors/layout.js';

export const tilt = {
  get x() { return state.memory.tilt[0]; },
  get y() { return state.memory.tilt[1]; },
};
export const gravity = {
  get x() { return state.memory.gravity[0]; },
  get y() { return state.memory.gravity[1]; },
  get z() { return state.memory.gravity[2]; },
};
export const accel = {
  get x() { return state.memory.accel[0]; },
  get y() { return state.memory.accel[1]; },
  get z() { return state.memory.accel[2]; },
};

export function shaken() { return happened('shakes'); }
export function vibrate(pattern = 100) { postLimited({ type: 'request', name: 'vibrate', value: pattern }); }
export function has(name) { return state.memory.available[SENSORS.indexOf(name)] === 1; }
