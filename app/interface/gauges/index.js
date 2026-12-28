// Gauges: while the cursor is on a number in the code, a small picture under it
// shows what that number means, for numbers that school has not explained yet.
// What a number is for comes from the editor (editor/roles.js):
//
//   hue        the colour wheel (wheel.js)
//   ms         a bar of time against seconds (time.js)
//   range      rnd(n): the n numbers it can give (range.js)
//   remainder  i % n: a dial of n places (dial.js)
//   rounds     for (let i = 0; i < 5; i++): each i the loop goes through (rounds.js)
//   turn       Math.sin, Math.cos, Math.PI: a point going round (turn.js)
//   below      a minus number, on a line with 0 in the middle (line.js)
//   part       a number between 0 and 1, on a ruler from 0 to 1 (line.js)
//
// An x or a y has the grid instead (interface/grid/). Only a page that has it
// (#gauge) shows them: learn-js. The basics draw the same gauges in their steps,
// with gaugeHtml().

import { wheel } from './wheel.js';
import { below, part } from './line.js';
import { time } from './time.js';
import { dial } from './dial.js';
import { range } from './range.js';
import { rounds } from './rounds.js';
import { turn } from './turn.js';

export const GAUGES = { hue: wheel, ms: time, range, remainder: dial, rounds, turn, below, part };
const GAP = 10; // between the number and the gauge

// The gauge for what a number is for, first come first: [name, value], or null.
export function gaugeOf(meaning) {
  const name = meaning && Object.keys(GAUGES).find((one) => one in meaning);
  return name ? [name, meaning[name]] : null;
}

// The same gauge, standing in a page, not floating over the code.
export function gaugeHtml(name, value, ...more) {
  return `<div class="gauge gauge--${name} is-inline" aria-hidden="true"><div class="gauge__body">${GAUGES[name].html(value, ...more)}</div></div>`;
}

export function createGauges(element) {
  let stop = null; // ends what the gauge that is shown does by itself
  let shown = '';
  document.body.classList.add('is-gauges'); // the code shows each hue in its colour: editor.css

  function hide() {
    stop?.();
    stop = null;
    shown = '';
    element.hidden = true;
  }

  // meaning: what the number at the cursor is for, with box: where it is (a DOMRect).
  function show(meaning) {
    const gauge = gaugeOf(meaning);
    if (!gauge || !meaning.box) return hide();
    const [name, value] = gauge;
    const key = `${name} ${value}`;
    if (key !== shown) {
      stop?.();
      shown = key;
      element.className = `gauge gauge--${name}`;
      element.innerHTML = `<div class="gauge__body">${GAUGES[name].html(value)}</div>`;
      element.hidden = false;
      stop = GAUGES[name].start?.(element, value) ?? null;
    }
    place(meaning.box);
  }

  // Under the number, or over it where there is no room below.
  function place(box) {
    const { width, height } = element.getBoundingClientRect();
    const below = box.bottom + GAP + height <= innerHeight;
    const left = Math.min(Math.max(box.left + box.width / 2 - width / 2, 8), innerWidth - width - 8);
    element.style.left = `${Math.round(left)}px`;
    element.style.top = `${Math.round(below ? box.bottom + GAP : box.top - GAP - height)}px`;
  }

  hide();
  return { show };
}
