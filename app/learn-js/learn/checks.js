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

// The parts read from the code alone: they are known as soon as a run starts.
export const CODE_PARTS = ['uses', 'changed', 'gaps'];

const COMPARE = {
  '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b,
  '==': (a, b) => a === b, '!=': (a, b) => a !== b,
};

// run: { code, start, trace: { calls, seen } | null, end: { reason } | null while it runs }
export function passes(check = {}, run) {
  const failed = run.end?.reason === 'error';
  if (check.error) return failed;
  if (failed) return false;
  return missing(check, run) === null;
}

// The first part of a check that does not hold, and what is missing in it, for
// telling the learner: { part, word?, name?, have?, count?, text? }. null when
// every part holds. error is left to passes().
export function missing(check = {}, { code = '', start = '', trace }) {
  const calls = trace?.calls ?? {};
  const seen = trace?.seen ?? [];
  const used = wordsIn(code);
  const tests = {
    calls: (wanted) => {
      const short = Object.entries(wanted).find(([name, count]) => (calls[name] ?? 0) < count);
      return short && { name: short[0], count: short[1], have: calls[short[0]] ?? 0 };
    },
    arg: (wanted) => {
      const wrong = (Array.isArray(wanted[0]) ? wanted : [wanted]).find(([name, index, how, value]) => !seen.some(([called, ...args]) => called === name && typeof args[index] === typeof value && COMPARE[how](args[index], value)));
      return wrong && { name: wrong[0] };
    },
    printed: (text) => !seen.some(([called, what]) => ['print', 'write'].includes(called) && String(what).toLowerCase().includes(text.toLowerCase())) && { text },
    sequence: (wanted) => !inOrder(seen, wanted) && {},
    uses: (words) => { const word = words.find((one) => !used.has(one)); return word && { word }; },
    changed: (yes) => (code.trim() !== start.trim()) !== yes && {},
    gaps: (yes) => !code.includes(GAP) !== yes && {},
  };
  for (const [part, wanted] of Object.entries(check)) {
    if (part === 'error') continue;
    const gap = tests[part] ? tests[part](wanted) : {};
    if (gap) return { part, ...gap };
  }
  return null;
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
