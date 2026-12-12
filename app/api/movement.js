// What moves in front of the camera

import { state } from '../engine/machine/state.js';
import { GRID_H, GRID_W } from '../engine/sensors/layout.js';

export function motion() { return state.memory.movement[0]; }

export function motionAt(u, v) {
  const column = Math.min(GRID_W - 1, Math.max(0, Math.floor(u * GRID_W)));
  const row = Math.min(GRID_H - 1, Math.max(0, Math.floor(v * GRID_H)));
  return state.memory.movementGrid[row * GRID_W + column];
}

export function motionCenter() {
  const [u, v, isMoving] = state.memory.movementCenter;
  return isMoving ? { x: Math.round(u * state.W), y: Math.round(v * state.H) } : null;
}
