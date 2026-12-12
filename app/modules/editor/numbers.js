// Alt+Up and Alt+Down change the number at the cursor. Shift makes the steps ten
// times bigger. A step is 1 in the last place: 48 goes to 49, 0.08 to 0.09.

import { isValue, tokenize } from '../../shared/scripts/javascript.js';
import { replace } from './edit.js';

const BIG_STEP = 10;
const PLAIN = /^(?:(?:0|[1-9]\d*)(?:\.\d+)?|\.\d+)$/; // not 0xff, 1e3 or 1_000

const isPlainNumber = ({ kind, text }) => kind === 'number' && PLAIN.test(text);

export function addNumberKeys(input, { onChange }) {
  input.addEventListener('keydown', (event) => {
    const direction = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!direction || !event.altKey || event.ctrlKey || event.metaKey) return;
    const number = findNumber(input.value, input.selectionStart);
    if (!number) return;
    event.preventDefault();
    const text = moved(number, direction * (event.shiftKey ? BIG_STEP : 1), input.value);
    const end = number.from + text.length;
    replace(input, number.from, number.to, text, end, end, 'number');
    onChange();
  });
}

// The number a place in the code touches, with its minus: where it is, and its
// value counted in steps. Or null.
function findNumber(code, cursor) {
  const tokens = tokenize(code);
  const i = tokens.findIndex((token) => isPlainNumber(token) && token.at <= cursor && cursor <= token.at + token.text.length);
  if (i < 0) return null;
  const { text, at } = tokens[i];
  const before = tokens.slice(0, Math.max(0, i - 1)).findLast(({ kind }) => kind !== 'space' && kind !== 'comment');
  const isNegative = tokens[i - 1]?.text === '-' && !isValue(before); // in x-5 the minus is not the number's
  const places = text.split('.')[1]?.length ?? 0;
  const steps = Math.round(Number(text) * 10 ** places) * (isNegative ? -1 : 1);
  return { from: isNegative ? at - 1 : at, to: at + text.length, steps, places };
}

function moved({ from, steps, places }, by, code) {
  const text = ((steps + by) / 10 ** places).toFixed(places);
  return text.startsWith('-') && code[from - 1] === '-' ? ` ${text}` : text; // x--1 would be something else
}
