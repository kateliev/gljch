// What a program is going to need, from its text alone. It is only a guess: at
// worst, the browser asks for something that is never used.

import { tokenize } from '../javascript.js';

// The commands that need something. One with () counts only when it is called.
const MOVEMENT = ['motion()', 'motionAt()', 'motionCenter()', 'motionGrid'];
const WORDS = {
  camera: ['camera()', 'cam()', 'camPixels()', 'camColor()', 'camW', 'camH', 'torch()', ...MOVEMENT],
  movement: MOVEMENT, // in front of the camera; `motion` is the phone's own
  mic: ['mic()', 'fft()', 'bass()', 'mid()', 'treble()', 'beat()', 'chirp.hear()'],
  chirp: ['chirp.hear()'],
  motion: ['tilt', 'heading', 'accel', 'gravity', 'shaken()'],
  keys: ['key()', 'held()'],
  picture: ['pic()'],
  mess: ['grab()'],
};
const MAKERS = ['let', 'const', 'var', 'function', 'class'];

// Also what is inside ${ } in strings
function meaningful(code) {
  return tokenize(code).flatMap((token) => {
    if (token.kind === 'space' || token.kind === 'comment') return [];
    if (token.kind !== 'string' || token.text[0] !== '`') return [token];
    return [token, ...[...token.text.matchAll(/\$\{([^`}]*)/g)].flatMap(([, inside]) => meaningful(`;${inside};`))];
  });
}

// { camera: false, facing: 'user', movement: false, mic: false, motion: false, keys: true, picture: false, mess: false }
export function needsOf(code) {
  const tokens = meaningful(code);
  const found = new Set();
  const own = new Set(); // a program may use any of these names for something else
  tokens.forEach(({ kind, text }, i) => {
    if (kind !== 'word') return;
    if (tokens[i - 1]?.text === '.') {
      const prefix = tokens[i - 2];
      if (prefix?.kind === 'word' && tokens[i - 3]?.text !== '.') {
        found.add(tokens[i + 1]?.text === '(' ? `${prefix.text}.${text}()` : `${prefix.text}.${text}`);
      }
      return;
    }
    if (MAKERS.includes(tokens[i - 1]?.text)) own.add(text);
    found.add(tokens[i + 1]?.text === '(' ? `${text}()` : text);
  });
  const isUsed = (word) => found.has(word) && !own.has(word.replace('()', '').split('.')[0]);
  // The camera opens before the program can say which one it wants.
  const isOutward = found.has('camera()') && tokens.some(({ kind, text }) => kind === 'string' && text.slice(1, -1) === 'environment');
  return {
    ...Object.fromEntries(Object.entries(WORDS).map(([need, words]) => [need, words.some(isUsed)])),
    facing: isOutward ? 'environment' : 'user',
  };
}
