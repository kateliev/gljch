// The page's side of the sensors: it writes what they say into shared memory,
// where the running program finds it.

import { createBuffers, openMemory } from './layout.js';
import { listenToInput } from './input.js';

export function createSensors() {
  const buffers = createBuffers();
  const memory = openMemory(buffers);
  let isRunning = false;

  listenToInput(memory, { isRunning: () => isRunning });

  return {
    // Memory that is not shared would be copied for every program, for nothing.
    buffers: crossOriginIsolated ? buffers : null,

    setScreen(width, height) {
      memory.screen.set([width, height]);
      Atomics.add(memory.screenChanges, 0, 1);
    },
    start() { isRunning = true; },
    stop() { isRunning = false; },
  };
}
