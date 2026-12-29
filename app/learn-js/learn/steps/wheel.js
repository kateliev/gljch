// Steps with no code, for the basics (content/basics/), on the colour wheel of
// the gauge beside the code (interface/gauges/wheel.js): 0 is red, at the right,
// and the numbers go round clockwise to 360, a whole turn, which is 0 again.
//
// Like the board's (board.js), they pass themselves:
//   spin    turn the needle until it is at the step's `to`
//   pick    pick an answer from the step's choices, about the hue `at`
//   aim     tap each of the step's `places` (hues) on the wheel, with no numbers on it
//   cursor  put the cursor on a number in the code that has the step's `role` (editor/roles.js)
//
// Their lesson.json fields:
//   spin    from, to
//   pick    at, show: "swatch" (its colour in the middle) | "none", choices, answer
//   aim     places: [hue, …], near (how many either way count), retry: false (a miss goes on)
//   cursor  code (put in the tab), role: "hue" | "x" | "y"

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { choiceButtons } from './choices.js';

const OUTER = 150; // the ring, in the wheel's own units
const INNER = 104;
const SNAP = 10;

const round = (hue) => ((hue % 360) + 360) % 360;
const colour = (hue) => `hsl(${round(hue)} 100% 55%)`;
const toXY = (hue, r) => [Math.cos((hue * Math.PI) / 180) * r, Math.sin((hue * Math.PI) / 180) * r].map((n) => n.toFixed(2));
const apart = (a, b) => Math.min(round(a - b), round(b - a)); // the short way round

// The wheel, as SVG. needle: the hue it points at, or null; middle: the hue in
// the middle, or null; labels: the numbers round the outside; marks: more SVG.
function wheel({ needle = null, middle = needle, labels = true, marks = '' }) {
  let ring = '';
  for (let hue = 0; hue < 360; hue += 5) {
    const [x1, y1] = toXY(hue, OUTER);
    const [x2, y2] = toXY(hue + 5.4, OUTER); // a little over, or hairlines show between them
    const [x3, y3] = toXY(hue + 5.4, INNER);
    const [x4, y4] = toXY(hue, INNER);
    ring += `<path fill="${colour(hue + 2.5)}" d="M${x1} ${y1}A${OUTER} ${OUTER} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${INNER} ${INNER} 0 0 0 ${x4} ${y4}Z"/>`;
  }
  let ticks = '';
  let numbers = '';
  if (labels) {
    for (let hue = 0; hue < 360; hue += 10) {
      const long = hue % 90 === 0 ? 18 : hue % 30 === 0 ? 11 : 5;
      const [x1, y1] = toXY(hue, OUTER + 3);
      const [x2, y2] = toXY(hue, OUTER + 3 + long);
      ticks += `M${x1} ${y1}L${x2} ${y2}`;
    }
    for (let hue = 0; hue < 360; hue += 30) {
      const [x, y] = toXY(hue, OUTER + 34);
      numbers += `<text class="${hue % 90 ? '' : 'is-quarter'}" x="${x}" y="${y}">${hue}</text>`;
    }
  }
  return `<svg class="board board--wheel" viewBox="-210 -210 420 420" role="img" translate="no">
    <g>${ring}</g>
    <path class="board__ruler-ticks" d="${ticks}"/>
    <g class="board__wheel-numbers">${numbers}</g>
    ${marks}
    <g data-part="needle">${needle === null ? '' : needleAt(needle)}</g>
    <g data-part="middle">${middle === null ? '' : middleOf(middle)}</g>
  </svg>`;
}

function needleAt(hue) {
  const [x, y] = toXY(hue, OUTER + 6);
  const [kx, ky] = toXY(hue, (OUTER + INNER) / 2);
  return `<path class="board__needle" d="M0 0L${x} ${y}"/><circle class="board__knob" cx="${kx}" cy="${ky}" r="13" fill="${colour(hue)}"/>`;
}

function middleOf(hue) {
  return `<circle class="board__swatch" r="46" fill="${colour(hue)}"/><text class="board__hue" y="80">${hue}</text>`;
}

// The hue a pointer points at, from the middle of the wheel.
function hueOf(svg, event) {
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return round((Math.atan2(point.y, point.x) * 180) / Math.PI);
}

// --- turn the needle round

export const spin = {
  selfCheck: true,
  render({ step, state }) {
    state.hue ??= step.from ?? 0;
    return wheel({ needle: state.hue });
  },
  status: ({ texts }) => texts.wheelSpin,
  pointer(event, s) {
    const svg = event.target.closest('svg.board--wheel');
    if (!svg || event.button > 0) return false;
    event.preventDefault();
    const { step, state } = s;
    const move = (moved) => {
      const hue = round(Math.round(hueOf(svg, moved) / SNAP) * SNAP);
      if (hue === state.hue) return;
      state.hue = hue;
      svg.querySelector('[data-part="needle"]').innerHTML = needleAt(hue);
      svg.querySelector('[data-part="middle"]').innerHTML = middleOf(hue);
    };
    const end = () => {
      svg.classList.remove('is-dragging');
      svg.removeEventListener('pointermove', move);
      svg.removeEventListener('lostpointercapture', end);
      if (state.hue === round(step.to) && !s.isPassed) s.pass();
    };
    svg.setPointerCapture(event.pointerId);
    svg.classList.add('is-dragging');
    svg.addEventListener('pointermove', move);
    svg.addEventListener('lostpointercapture', end);
    move(event);
    return true;
  },
};

// --- a question about one hue, with answers to pick from

export const pick = {
  selfCheck: true,
  render({ step, state, texts, isPassed, seed }) {
    const shown = isPassed
      ? wheel({ needle: step.at })
      : wheel({ needle: null, middle: step.show === 'swatch' ? step.at : null });
    const choices = choiceButtons({ step, state, seed });
    return `${shown}<p class="learn__note">${escapeHtml(texts.pickPlace)}</p><div class="learn__choices">${choices}</div>`;
  },
  status({ step, state, texts }) {
    if (state.choice === undefined || state.choice === step.answer) return '';
    return texts.wheelWrong;
  },
  click(button, s) {
    if (!button.dataset.choice) return false;
    s.state.choice = Number(button.dataset.choice);
    if (s.state.choice === s.step.answer) s.pass();
    else s.refresh();
    return true;
  },
};

// --- tap where each hue is, by eye

export const aim = {
  selfCheck: true,
  render({ step, state, texts, isPassed }) {
    state.round ??= 0;
    const { last } = state; // { place, tapped, d } of the last tap
    const marks = last ? `<g data-part="last">${needleAt(last.place)}<path class="board__tapped" d="M0 0L${toXY(last.tapped, OUTER + 6).join(' ')}"/></g>` : '';
    const prompt = isPassed ? '' : `<p class="learn__ask">${texts.aimTarget.replace('{hue}', `<b>${step.places[state.round]}</b>`)}
      <small>${escapeHtml(texts.rounds.replace('{n}', state.round + 1).replace('{all}', step.places.length))}</small></p>`;
    return `${prompt}${wheel({ labels: false, marks, middle: last ? last.place : null })}`;
  },
  status({ state, texts }) {
    const { last } = state;
    if (!last) return '';
    if (last.isNear) return last.d < 5 ? texts.tapExact : texts.tapNear.replace('{d}', last.d);
    return (last.isRetry ? texts.tapMiss : texts.wheelGuess).replace('{d}', last.d);
  },
  pointer(event, s) {
    const svg = event.target.closest('svg.board--wheel');
    const { step, state } = s;
    if (!svg || event.button > 0 || s.isPassed) return false;
    event.preventDefault();
    const place = step.places[state.round];
    const tapped = hueOf(svg, event);
    const d = Math.round(apart(place, tapped));
    const isNear = d <= (step.near ?? 20);
    const isRetry = step.retry !== false;
    state.last = { place, tapped, d, isNear, isRetry };
    if (isNear || !isRetry) state.round += 1;
    if (state.round === step.places.length) s.pass();
    else s.refresh();
    return true;
  },
};

// --- the same in real code: the cursor on a number with that role

const NARROW = 1100; // below this, the help panel overlaps or covers the code

export const cursor = {
  selfCheck: true,
  render({ texts, isPassed }) {
    if (isPassed || innerWidth >= NARROW) return '';
    return `<div class="button-row"><button class="button button--solid" data-peek-code>${escapeHtml(texts.showCode)}</button></div>`;
  },
  status: ({ texts }) => texts.cursorHelp,
  click(button, s) {
    if (!('peekCode' in button.dataset)) return false;
    s.state.peeked = true;
    s.actions.toggle(false);
    return true;
  },
  place(number, s) {
    if (number && s.step.role in number && !s.isPassed) {
      const reopen = s.state.peeked || document.querySelector('#help')?.hidden;
      s.state.peeked = false;
      s.pass();
      if (reopen) setTimeout(() => s.actions.toggle(true), 900);
    }
  },
};
