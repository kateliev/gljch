// Change the interface's lines, shadows and filled buttons, never its text. Esc puts
// everything back.

import { postLimited } from '../engine/machine/post.js';
import { toCss } from './css-colour.js';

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
