// Names without brackets, whose value changes while a program runs.

import { state } from '../engine/machine/state.js';

export const values = {
  get W() { return state.W; },
  get H() { return state.H; },
  get touches() {
    const { touchIds, touches } = state.memory;
    return [...touchIds]
      .map((id, i) => ({ id, x: Math.round(touches[i * 2] * state.W), y: Math.round(touches[i * 2 + 1] * state.H) }))
      .filter(({ id }) => id)
      .sort((a, b) => a.id - b.id);
  },
};
