// Changes to the code that the user did not type letter by letter.

export const INDENT = '  ';

export const lineStart = (code, at) => code.lastIndexOf('\n', at - 1) + 1;

// Replaces a part of the code and puts the cursor, or a selection, somewhere.
// kind: changes of the same kind in quick succession are undone together.
export function replace(input, from, to, text, start, end = start, kind = null) {
  input.setRangeText(text, from, to);
  input.setSelectionRange(start, end);
  input.dispatchEvent(new CustomEvent('input', { detail: kind }));
}
