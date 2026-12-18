// Whether a step is done, from what the program did. A check is plain data in a
// lesson.json, and every part of it must hold:
//
//   calls: { print: 3 }              print() was called at least 3 times
//   arg: ["size", 0, ">=", 80]       some size() had a first argument of 80 or more (or a list of such)
//   printed: "hello"                 print() or write() wrote something with hello in it
//   sequence: [["color", "red"], ["print"]]   these calls came in this order, others between them allowed
//   uses: ["for", "let"]             these words are in the code
//   changed: true                    the code is not the code the step began with
//   gaps: true                       no ___ is left in the code
//   error: true                      the program ended with an error (for breaking things on purpose)
//
// Without error: true, a program that ended with an error never passes.

import { tokenize } from '../../engine/javascript.js';

export const GAP = '___';

const COMPARE = {
  '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b,
  '==': (a, b) => a === b, '!=': (a, b) => a !== b,
};

// run: { code, start, trace: { calls, seen } | null, end: { reason } | null while it runs }
export function passes(check = {}, { code = '', start = '', trace, end }) {
  const failed = end?.reason === 'error';
  if (check.error) return failed;
  if (failed) return false;
  const calls = trace?.calls ?? {};
  const seen = trace?.seen ?? [];
  const tests = {
    calls: (wanted) => Object.entries(wanted).every(([name, count]) => (calls[name] ?? 0) >= count),
    arg: (wanted) => (Array.isArray(wanted[0]) ? wanted : [wanted]).every(([name, index, how, value]) => seen.some(([called, ...args]) => called === name && typeof args[index] === typeof value && COMPARE[how](args[index], value))),
    printed: (text) => seen.some(([called, what]) => ['print', 'write'].includes(called) && String(what).toLowerCase().includes(text.toLowerCase())),
    sequence: (wanted) => inOrder(seen, wanted),
    uses: (words) => { const used = wordsIn(code); return words.every((word) => used.has(word)); },
    changed: (yes) => (code.trim() !== start.trim()) === yes,
    gaps: (yes) => !code.includes(GAP) === yes,
  };
  return Object.entries(check).every(([part, wanted]) => tests[part]?.(wanted) ?? false);
}

function inOrder(seen, wanted) {
  let next = 0;
  for (const [name, first] of seen) {
    const [wantedName, ...wantedArgs] = wanted[next] ?? [];
    if (name === wantedName && (!wantedArgs.length || wantedArgs[0] === first)) next++;
    if (next === wanted.length) return true;
  }
  return next === wanted.length;
}

const wordsIn = (code) => new Set(tokenize(code).filter(({ kind }) => kind === 'word' || kind === 'keyword').map(({ text }) => text));
