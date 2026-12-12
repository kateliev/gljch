// A helper that does nothing but look for movement, so that the page does not
// have to. It sleeps until there is a new picture.

import { openMemory } from './layout.js';
import { createMovementFinder } from './movement.js';

self.onmessage = ({ data: buffers }) => {
  const memory = openMemory(buffers);
  const look = createMovementFinder(memory);
  let count = Atomics.load(memory.pictureCount, 0);
  while (true) {
    Atomics.wait(memory.pictureCount, 0, count);
    count = Atomics.load(memory.pictureCount, 0);
    const turn = count & 1;
    look(memory.pictures[turn], memory.pictureSizes[turn * 2], memory.pictureSizes[turn * 2 + 1]);
  }
};
