// Change the interface's lines and shadows, never its text. The page ignores
// these unless Screen overwrite is on, and Esc puts everything back.

import { postLimited } from '../post.js';
import { toCss } from '../colours.js';

const send = (name, ...args) => postLimited({ type: 'effect', name: 'ui', value: { name, args } });

export const ui = {
  color: (c = '#fff') => send('color', toCss(c)),
  thick: (px = 2) => send('thick', px),
  style: (name = 'solid') => send('style', String(name)),
  fade: (a = 0.5) => send('fade', a),
  blur: (px = 2) => send('blur', px),
  wiggle: (amount = 4) => send('wiggle', amount),
  glitch: (amount = 30) => send('glitch', amount),
  hatch: (angle = 135, width = 3, gap = 5) => send('hatch', typeof angle === 'string' ? angle : Number(angle), width, gap),
  shadow: (size = 8, start) => send('shadow', size, start),
  css: (name, value) => send('css', String(name), String(value)),
  reset: () => send('reset'),
};
