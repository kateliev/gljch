// What a program is going to need, from its text alone. It is only a guess: at
// worst, the browser asks for something that is never used.

import { tokenize } from '../javascript.js';

// The commands that need something. One with () counts only when it is called.
const WORDS = {
  mic: ['mic()', 'fft()', 'bass()', 'mid()', 'treble()', 'beat()'],
  motion: ['tilt', 'heading', 'accel', 'gravity', 'shaken()'],
  keys: ['key()', 'held()'],
};
const MAKERS = ['let', 'const', 'var', 'function', 'class'];

// { mic: false, motion: false, keys: true }
export function needsOf(code) {
  const tokens = tokenize(code).filter(({ kind }) => kind !== 'space' && kind !== 'comment');
  const found = new Set();
  const own = new Set(); // a program may use any of these names for something else
  tokens.forEach(({ kind, text }, i) => {
    if (kind !== 'word' || tokens[i - 1]?.text === '.') return;
    if (MAKERS.includes(tokens[i - 1]?.text)) own.add(text);
    found.add(tokens[i + 1]?.text === '(' ? `${text}()` : text);
  });
  const isUsed = (word) => found.has(word) && !own.has(word.replace('()', ''));
  return Object.fromEntries(Object.entries(WORDS).map(([need, words]) => [need, words.some(isUsed)]));
}
