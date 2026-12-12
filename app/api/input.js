import { state } from '../engine/machine/state.js';
import { happened } from '../engine/machine/events.js';
import { keyToNumber, numberToKey } from '../engine/sensors/keys.js';

export const mouse = {
  get x() { return Math.round(state.memory.mouse[0] * state.W); },
  get y() { return Math.round(state.memory.mouse[1] * state.H); },
  get down() { return state.memory.mouse[2] > 0; },
};

export function key() { return happened('keyPresses') ? numberToKey(state.memory.lastKey[0]) : ''; }
export function held(name) { return state.memory.heldKeys.includes(keyToNumber(String(name).toLowerCase()) || -1); }
export function tapped() { return happened('taps'); }
