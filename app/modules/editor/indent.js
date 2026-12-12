// Tab and Shift+Tab. With lines selected they move the whole block in or out;
// Tab never replaces what is selected, and neither key leaves the editor.

import { INDENT, lineStart, replace } from './edit.js';

const moveIn = (line) => (line.trim() ? INDENT + line : line);
const moveOut = (line) => line.replace(/^(?:\t| {1,2})/, '');

export function addIndent(input) {
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    const { selectionStart: from, selectionEnd: to } = input;
    if (event.shiftKey) moveLines(input, moveOut);
    else if (from !== to) moveLines(input, moveIn);
    else replace(input, from, to, INDENT, from + INDENT.length);
  });
}

// The same lines stay selected.
function moveLines(input, move) {
  const { value: code, selectionStart: from, selectionEnd: to } = input;
  const first = lineStart(code, from);
  const last = to > from && code[to - 1] === '\n' ? to - 1 : to; // nothing of the line after it is selected
  const end = code.indexOf('\n', last) < 0 ? code.length : code.indexOf('\n', last);

  const before = code.slice(first, end).split('\n');
  const after = before.map(move);
  const text = after.join('\n');
  const grownFirst = after[0].length - before[0].length;
  const grown = text.length - (end - first);
  if (!grown) return;

  const start = from === first ? first : Math.max(first, from + grownFirst);
  const lastLine = first + lineStart(text, text.length);
  replace(input, first, end, text, start, Math.max(start, lastLine, to + grown));
}
