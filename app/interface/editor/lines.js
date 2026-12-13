// Ctrl+Alt+Up and Ctrl+Alt+Down move the line at the cursor, or every line the
// selection touches, one line up or down. The selection moves with them.

import { lineStart, replace } from './edit.js';

export function addLineKeys(input, { onMove }) {
  input.addEventListener('keydown', (event) => {
    const direction = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!direction || !event.ctrlKey || !event.altKey || event.metaKey) return;
    event.preventDefault();
    if (moveLines(input, direction)) onMove();
  });
}

// Says whether anything moved: the first line cannot go up, nor the last down.
function moveLines(input, direction) {
  const { value: code, selectionStart: from, selectionEnd: to } = input;
  const first = lineStart(code, from);
  const last = to > from && code[to - 1] === '\n' ? to - 1 : to; // nothing of the line after it is selected
  const end = lineEnd(code, last);
  const block = code.slice(first, end);

  if (direction < 0) {
    if (first === 0) return false;
    const above = lineStart(code, first - 1);
    const shift = first - above;
    replace(input, above, end, `${block}\n${code.slice(above, first - 1)}`, from - shift, to - shift, 'lines');
  } else {
    if (end === code.length) return false;
    const below = lineEnd(code, end + 1);
    const shift = below - end;
    replace(input, first, below, `${code.slice(end + 1, below)}\n${block}`, from + shift, to + shift, 'lines');
  }
  return true;
}

function lineEnd(code, at) {
  const end = code.indexOf('\n', at);
  return end < 0 ? code.length : end;
}
