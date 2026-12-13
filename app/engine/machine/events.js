// Things that happen once: a tap, a key, a shake. The page counts them. A
// program hears of each only one time, because the last count is remembered here.

import { state } from './state.js';

const seen = new Map();

// Whatever happened before the program started is not its business.
export function forgetEvents(...names) {
  for (const name of names) seen.set(name, Atomics.load(state.memory[name], 0));
}

export function happened(name) {
  const count = Atomics.load(state.memory[name], 0);
  if (count === seen.get(name)) return false;
  seen.set(name, count);
  return true;
}

export function seenCount(name) {
  return seen.get(name) ?? 0;
}

export function advanceSeen(name, next) {
  seen.set(name, next);
}
