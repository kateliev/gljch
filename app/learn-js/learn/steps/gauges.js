// Steps with no code, for the basics (content/basics/), with the gauges that
// stand beside the code (interface/gauges/): what a minus number, a part of one,
// a time, what is left over and a random number are. They pass themselves:
//   slide  drag along a line of numbers until it is at the step's `to`
//   ask    pick the right answer; a gauge or a little code may be shown with it
//   count  press +1 until i is the step's `to`, and watch i % n go round
//   roll   roll rnd(n) as many times as the step's `to`
//
// Their lesson.json fields:
//   slide  min, max, step, from, to, every (a number under the line every so much), unit: "ms",
//          test: ["<", 10] with name (i): the line is marked where i < 10 is true, and says so
//   ask    choices, answer, show: { gauge, value, more } (see interface/gauges/), and/or
//          listing: "x = x + 150", code to read (not `code`, which is a file to put in the tab)
//   count  n, to
//   roll   n, to

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { choiceButtons } from './choices.js';
import { gaugeHtml } from '../../../interface/gauges/index.js';

const LEFT = 40; // the line, in the board's own units
const RIGHT = 600;
const Y = 84;

const placesOf = (step) => String(step).split('.')[1]?.length ?? 0;
const TESTS = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, '===': (a, b) => a === b, '!==': (a, b) => a !== b };
const sameNumber = (a, b) => Math.abs(a - b) < 1e-9;

// --- a line of numbers to slide along

function lineOf(step, value) {
  const { min, max, every = (max - min) / 10, unit } = step;
  const xOf = (v) => LEFT + ((v - min) / (max - min)) * (RIGHT - LEFT);
  const places = placesOf(step.step);
  const say = (v) => (unit === 'ms' ? `${+(v / 1000).toFixed(3)} s` : String(+v.toFixed(places)));
  const tick = (max - min) / step.step <= 40 ? step.step : every / 5;
  let ticks = '';
  for (let v = min; v <= max + 1e-9; v += tick) {
    const isBig = sameNumber(((v - min) / every) % 1, 0) || sameNumber(((v - min) / every) % 1, 1);
    ticks += `M${xOf(v).toFixed(2)} ${Y - (isBig ? 10 : 5)}v${isBig ? 20 : 10}`;
  }
  let labels = '';
  for (let v = min; v <= max + 1e-9; v += every) labels += `<text class="${sameNumber(v, 0) && min < 0 ? 'is-zero' : ''}" x="${xOf(v).toFixed(2)}" y="${Y + 34}">${say(v)}</text>`;
  const x = xOf(value);
  const zero = xOf(Math.max(min, Math.min(max, 0)));
  const reach = min < 0
    ? `<path class="board__reach" d="M${zero} ${Y - 18}H${x}"/><path class="board__head" d="M${x} ${Y - 18}l${value < 0 ? 9 : -9} -7v14z"/>`
    : `<rect class="board__part${unit === 'ms' ? ' is-timed' : ''}" x="${LEFT}" y="${Y - 22}" width="${Math.max(0, x - LEFT).toFixed(2)}" height="12" style="--ms: ${value}"/>`;
  const shown = unit === 'ms' ? `${value} ms` : String(+value.toFixed(places));
  const test = step.test ? testOf(step, value, xOf) : null;
  return `<svg class="board board--line" viewBox="0 0 640 ${test ? 176 : 140}" role="img" translate="no">
    ${test?.marks ?? ''}
    <path class="board__axis" d="M${LEFT} ${Y}H${RIGHT}"/><path class="board__ruler-ticks" d="${ticks}"/>
    <g class="board__line-labels">${labels}</g>
    ${test ? test.said : reach}
    <circle class="board__handle" cx="${x.toFixed(2)}" cy="${Y}" r="12"/>
    <text class="board__line-value" x="${x.toFixed(2)}" y="${Y - 36}">${escapeHtml(shown)}</text>
  </svg>`;
}

// Where on the line i < 10 is true, marked under it, and what it is where the handle is.
function testOf(step, value, xOf) {
  const [sign, against] = step.test;
  const name = step.name ?? 'i';
  const holds = (v) => TESTS[sign](+v.toFixed(placesOf(step.step)), against);
  let marks = '';
  let start = null; // where a stretch that holds began
  for (let v = step.min; v <= step.max + 1e-9; v += step.step) {
    if (holds(v) && start === null) start = v;
    const isEnd = !holds(v + step.step) || v + step.step > step.max + 1e-9;
    if (start !== null && isEnd) {
      marks += `<path class="board__holds" d="M${xOf(start).toFixed(2)} ${Y}H${xOf(v).toFixed(2)}"/>`;
      start = null;
    }
  }
  const isTrue = holds(value);
  const said = `<text class="board__test${isTrue ? ' is-true' : ''}" x="320" y="164">${escapeHtml(`${name} ${sign} ${against}  ·  ${value} ${sign} ${against} → ${isTrue}`)}</text>`;
  return { marks, said };
}

export const slide = {
  selfCheck: true,
  render({ step, state }) {
    state.value ??= step.from ?? step.min;
    return lineOf(step, state.value);
  },
  status: ({ texts }) => texts.slideHelp,
  pointer(event, s) {
    const svg = event.target.closest('svg.board--line');
    if (!svg || event.button > 0) return false;
    event.preventDefault();
    const { step, state } = s;
    const places = placesOf(step.step);
    const area = svg.parentElement; // it catches the pointer: the line itself is drawn again on every move
    const move = (moved) => {
      const line = area.querySelector('svg.board--line');
      const point = new DOMPoint(moved.clientX, moved.clientY).matrixTransform(line.getScreenCTM().inverse());
      const share = Math.max(0, Math.min(1, (point.x - LEFT) / (RIGHT - LEFT)));
      const value = +(Math.round((share * (step.max - step.min)) / step.step) * step.step + step.min).toFixed(places);
      if (value === state.value) return;
      state.value = value;
      line.outerHTML = lineOf(step, value);
    };
    const end = () => {
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerup', end);
      area.removeEventListener('pointercancel', end);
      area.querySelector('.board__part.is-timed')?.classList.add('is-filling'); // and feel how long it is
      if (sameNumber(state.value, step.to) && !s.isPassed) s.pass();
    };
    area.setPointerCapture(event.pointerId);
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerup', end);
    area.addEventListener('pointercancel', end);
    move(event);
    return true;
  },
};

// --- a question, with something to look at

export const ask = {
  selfCheck: true,
  render({ step, state, texts, seed }) {
    const { show } = step;
    const picture = show ? gaugeHtml(show.gauge, show.value, ...(show.more ?? [])) : '';
    const listing = step.listing ? `<div class="listing learn__listing" translate="no"><pre>${escapeHtml(step.listing)}</pre></div>` : '';
    const choices = choiceButtons({ step, state, seed });
    return `${picture}${listing}<p class="learn__note">${escapeHtml(texts.pickPlace)}</p><div class="learn__choices">${choices}</div>`;
  },
  status({ step, state, texts }) {
    if (state.choice === undefined || state.choice === step.answer) return '';
    return texts.askWrong;
  },
  click(button, s) {
    if (!button.dataset.choice) return false;
    s.state.choice = Number(button.dataset.choice);
    if (s.state.choice === s.step.answer) s.pass();
    else s.refresh();
    return true;
  },
};

// --- count up, and watch what is left over go round

export const count = {
  selfCheck: true,
  render({ step, state, texts, isPassed }) {
    state.i ??= 0;
    return `<p class="learn__ask"><b>i = ${state.i}</b>  ·  <b>i % ${step.n} = ${state.i % step.n}</b></p>
      ${gaugeHtml('remainder', step.n, state.i)}
      <div class="button-row"><button class="button${isPassed ? '' : ' button--solid'}" data-count>${escapeHtml(texts.countButton)}</button></div>`;
  },
  status: ({ step, texts }) => texts.countHelp.replace('{to}', step.to),
  click(button, s) {
    if (!('count' in button.dataset)) return false;
    s.state.i += 1;
    if (s.state.i >= s.step.to && !s.isPassed) s.pass();
    else s.refresh();
    return true;
  },
};

// --- roll a random number, again and again

export const roll = {
  selfCheck: true,
  render({ step, state, texts, isPassed }) {
    state.rolls ??= [];
    const { rolls } = state;
    const list = rolls.length ? `<p class="learn__note" translate="no">${rolls.join(', ')}</p>` : '';
    return `${gaugeHtml('range', step.n, rolls, rolls.at(-1) ?? null)}${list}
      <div class="button-row"><button class="button${isPassed ? '' : ' button--solid'}" data-roll>${escapeHtml(texts.rollButton)}</button></div>`;
  },
  status: ({ step, state, texts }) => texts.rollHelp.replace('{n}', state.rolls?.length ?? 0).replace('{to}', step.to),
  click(button, s) {
    if (!('roll' in button.dataset)) return false;
    s.state.rolls.push(Math.floor(Math.random() * s.step.n));
    if (s.state.rolls.length >= s.step.to && !s.isPassed) s.pass();
    else s.refresh();
    return true;
  },
};
