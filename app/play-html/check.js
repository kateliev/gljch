// The first thing in a page that a browser would have to guess about: a tag
// that is never closed, or an end tag that closes nothing. Browsers guess
// well, so it is a hint and never an error.

import { VOID } from './words.js';

export function problemOf(code) {
  const plain = code
    .replace(/<!--[^]*?(?:-->|$)/g, (found) => found.replace(/[^\n]/g, ' '))
    .replace(/(<style[^>]*>)([^]*?)(<\/style|$)/gi, (_, open, inside, end) => open + inside.replace(/[^\n]/g, ' ') + end);
  const lineOf = (at) => plain.slice(0, at).split('\n').length;
  const open = [];
  for (const { 0: found, 1: slash, 2: tag, index } of plain.matchAll(/<(\/?)([a-z][\w-]*)/gi)) {
    const name = tag.toLowerCase();
    if (VOID.has(name)) {
      if (slash) return `line ${lineOf(index)}: <${name}> stands alone, it needs no ${found}>`;
      continue;
    }
    if (!slash) open.push({ name, line: lineOf(index) });
    else if (open.at(-1)?.name === name) open.pop();
    else if (open.some((each) => each.name === name)) {
      const inner = open.at(-1);
      return `line ${inner.line}: <${inner.name}> is not closed before </${name}> on line ${lineOf(index)}`;
    } else return `line ${lineOf(index)}: </${name}> closes nothing, there is no <${name}> open`;
  }
  const last = open.at(-1);
  return last ? `line ${last.line}: <${last.name}> is not closed yet, </${last.name}> ends it` : null;
}
