// Changes a number in the code without typing it: Alt+Up and Alt+Down for the
// one at the cursor, or drag it with the mouse. Shift makes the steps ten times
// bigger. A step is 1 in the last place: 48 goes to 49, 0.08 to 0.09.

import { isValue, tokenize } from '../../shared/scripts/javascript.js';
import { replace } from './edit.js';

const DRAG_PX = 4; // for one step
const BIG_STEP = 10;
const PLAIN = /^(?:(?:0|[1-9]\d*)(?:\.\d+)?|\.\d+)$/; // not 0xff, 1e3 or 1_000

export const isPlainNumber = ({ kind, text }) => kind === 'number' && PLAIN.test(text);

export function addScrubbing(input, mirror, { onChange }) {
  // Says where the number now ends.
  function change(number, steps) {
    const text = moved(number, steps, input.value);
    const end = number.from + text.length;
    replace(input, number.from, number.to, text, end, end, 'number');
    onChange();
    return end;
  }

  input.addEventListener('keydown', (event) => {
    const direction = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!direction || !event.altKey || event.ctrlKey || event.metaKey) return;
    const number = findNumber(input.value, input.selectionStart);
    if (!number) return;
    event.preventDefault();
    change(number, direction * (event.shiftKey ? BIG_STEP : 1));
  });

  // --- dragging. On a touch screen a drag scrolls, as everywhere.

  let drag = null; // { number, steps, x, cursor }: the number as it was, and how far it has moved

  // The text box covers the numbers, so they are found by where they are.
  function elementUnder({ clientX: x, clientY: y, offsetX, offsetY }) {
    const isOnText = offsetX >= 0 && offsetY >= 0 && offsetX < input.clientWidth && offsetY < input.clientHeight;
    if (!isOnText) return null; // on the line numbers or a scrollbar
    return [...mirror.querySelectorAll('.is-number[data-at]')].find((element) => {
      const box = element.getBoundingClientRect();
      return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
    }) ?? null;
  }

  input.addEventListener('pointerdown', (event) => {
    drag = null;
    if (event.pointerType === 'touch' || event.button || event.shiftKey || event.ctrlKey || event.metaKey) return;
    const element = elementUnder(event);
    if (!element) return;
    const box = element.getBoundingClientRect();
    const letters = element.textContent.length;
    const cursor = Number(element.dataset.at) + Math.round((event.clientX - box.left) / box.width * letters);
    drag = { number: findNumber(input.value, cursor), steps: 0, x: event.clientX, cursor };
    input.setPointerCapture(event.pointerId);
  });

  // Without this, dragging would select text. A double click still does.
  input.addEventListener('mousedown', (event) => {
    if (!drag) return;
    if (event.detail > 1) {
      drag = null;
      return;
    }
    event.preventDefault();
    input.focus({ preventScroll: true });
    input.setSelectionRange(drag.cursor, drag.cursor);
  });

  input.addEventListener('pointermove', (event) => {
    if (!drag) {
      if (!event.buttons) input.style.cursor = elementUnder(event) ? 'ew-resize' : '';
      return;
    }
    const steps = Math.trunc((event.clientX - drag.x) / DRAG_PX) * (event.shiftKey ? BIG_STEP : 1);
    if (steps === drag.steps) return;
    drag.steps = steps;
    drag.number.to = change(drag.number, steps); // from where the drag began: back there, the number is as it was
  });

  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    input.addEventListener(end, () => { drag = null; });
  }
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
