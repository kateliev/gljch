// Finds what moves in front of the camera, by comparing each picture with the
// one before it.

import { GRID_H, GRID_W } from './layout.js';

const FINE = 3; // looks at this many spots each way in every cell of the grid
const W = GRID_W * FINE;
const H = GRID_H * FINE;
const NOISE = 10; // of 255: cameras are never quite still, above all in the dark
const FULL = 45; // a change this big counts as 1
const STILL = 0.012;

// Gives a function that takes a picture and writes what moved into memory:
// movement, movementCenter and movementGrid.
export function createMovementFinder(memory) {
  const now = new Float32Array(W * H);
  const before = new Float32Array(W * H);
  let isFirst = true;

  return function look(pixels, width, height) {
    let shift = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        now[i] = greyAt(pixels, width, height, x / W, y / H);
        shift += (now[i] - before[i]) / (W * H);
      }
    }
    const { movementGrid: grid, movement, movementCenter } = memory;
    let sum = 0;
    let sumX = 0;
    let sumY = 0;
    for (let row = 0; row < GRID_H; row++) {
      for (let column = 0; column < GRID_W; column++) {
        let change = 0;
        for (let i = 0; i < FINE * FINE; i++) {
          const at = (row * FINE + Math.floor(i / FINE)) * W + column * FINE + (i % FINE);
          // Less the change of the whole picture, which is only the light.
          change += Math.max(0, Math.abs(now[at] - before[at] - shift) - NOISE);
        }
        const target = isFirst ? 0 : Math.min(1, change / (FINE * FINE) / FULL);
        const cell = row * GRID_W + column;
        grid[cell] += (target - grid[cell]) * (target > grid[cell] ? 0.7 : 0.3);
        sum += grid[cell];
        sumX += grid[cell] * (column + 0.5);
        sumY += grid[cell] * (row + 0.5);
      }
    }
    // A waving hand is a small part of the picture, and should still count.
    movement[0] = Math.min(1, (sum / grid.length) * 4);
    const isMoving = movement[0] > STILL;
    movementCenter.set(isMoving ? [sumX / sum / GRID_W, sumY / sum / GRID_H, 1] : [0, 0, 0]);
    before.set(now);
    isFirst = false;
  };
}

// How bright it is around a spot, 0..255, from four pixels of it
function greyAt(pixels, width, height, u, v) {
  const left = Math.floor((u + 0.25 / W) * width);
  const right = Math.floor((u + 0.75 / W) * width);
  const top = Math.floor((v + 0.25 / H) * height) * width;
  const bottom = Math.floor((v + 0.75 / H) * height) * width;
  let sum = 0;
  for (const i of [top + left, top + right, bottom + left, bottom + right]) {
    sum += pixels[i * 4] * 0.3 + pixels[i * 4 + 1] * 0.59 + pixels[i * 4 + 2] * 0.11;
  }
  return sum / 4;
}
