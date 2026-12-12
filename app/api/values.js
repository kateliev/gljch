// Names without brackets, whose value changes while a program runs.

import { pictureSize } from '../engine/machine/camera.js';
import { state } from '../engine/machine/state.js';
import { GRID_H, GRID_W } from '../engine/sensors/layout.js';

export const values = {
  get W() { return state.W; },
  get H() { return state.H; },
  get orientation() { return state.W > state.H ? 'landscape' : 'portrait'; },
  get camW() { return pictureSize().w; },
  get camH() { return pictureSize().h; },
  get motionGrid() { return Float32Array.from(state.memory.movementGrid); },
  get gridW() { return GRID_W; },
  get gridH() { return GRID_H; },
  get heading() { return state.memory.heading[0]; },
  get touches() {
    const { touchIds, touches } = state.memory;
    return [...touchIds]
      .map((id, i) => ({ id, x: Math.round(touches[i * 2] * state.W), y: Math.round(touches[i * 2 + 1] * state.H) }))
      .filter(({ id }) => id)
      .sort((a, b) => a.id - b.id);
  },
};
