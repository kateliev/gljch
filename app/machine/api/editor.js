// Change how the editor looks, never what it contains. Esc puts it back.

import { presentSoon } from '../display.js';
import { postLimited } from '../post.js';

function effect(name, value) {
  presentSoon();
  postLimited({ type: 'effect', name, value });
}

export const editor = {
  shake: (ms = 400) => effect('shake', ms),
  tilt: (degrees = 8) => effect('tilt', degrees),
  invert: () => effect('invert'),
  glitch: (ms = 800) => effect('glitch', ms),
  fade: (a = 0.3) => effect('fade', a),
  crash: (...lines) => effect('crash', lines.length ? lines.map(String) : ['SYSTEM HALTED']),
};
