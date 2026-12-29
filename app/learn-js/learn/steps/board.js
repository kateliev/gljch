// Steps with no code, for the basics (content/basics/): a small screen in the
// panel, 600 across and 400 down, with the rulers and colours of the grid on the
// real screen (interface/grid/), so that the two look alike. x is how far across
// from the left edge, y how far down from the top. A shape's place is its middle,
// marked with a dot.
//
// The step passes itself (s.pass()) when the learner has done what it asks:
//   drag   move a shape until its x, y or both are the step's `to`
//   read   pick the x and y of the shape that is shown, from the step's choices
//   tap    tap each of the step's `places`; with "rulers": false it is a guess
//   point  point at the step's `place` on the real screen, with the grid on
//
// Their lesson.json fields:
//   drag   shape, from: [x, y], to: [x, y], axis: "x" | "y" | "both", rulers: "x" | "y" | "both"
//   read   shape, at: [x, y], choices: ["x 100, y 300", …], answer, swapped (the choice with x and y the other way round)
//   tap    places: [[x, y], …], near (how close counts), rulers: false, retry: false (a miss goes on)
//   point  place: [x, y], near

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { choiceButtons } from './choices.js';

const W = 600;
const H = 400;
const RULER = 24; // in the board's own units, outside it: x along the top, y down the left
const SNAP = 10; // a dragged shape lands on whole tens
const SIZE = 26; // half the width of a shape

// The board, as SVG. what: { rulers: 'x' | 'y' | 'both' | false, shape, at, lines: 'x' | 'y' | 'both', marks: '', shapeOpts }
function board({ rulers = 'both', shape = null, at = null, lines = rulers, readout = true, marks = '', overMarks = '', shapeOpts = {} }) {
  const hasX = rulers === 'both' || rulers === 'x';
  const hasY = rulers === 'both' || rulers === 'y';
  return `<svg class="board" viewBox="${-RULER} ${-RULER} ${W + RULER + 2} ${H + RULER + 2}" role="img" translate="no">
    <rect class="board__screen" x="0" y="0" width="${W}" height="${H}"/>
    ${rulers ? gridLines() : ''}
    ${hasX ? xRuler() : ''}
    ${hasY ? yRuler() : ''}
    <g data-part="lines">${at ? distanceLines(at, lines) : ''}</g>
    ${marks}
    <g data-part="shape">${shape && at ? shapeAt(shape, at, shapeOpts) : ''}</g>
    ${overMarks}
    <g data-part="readout">${shape && at && readout ? readoutAt(at, lines, shape, shapeOpts.size) : ''}</g>
  </svg>`;
}

function gridLines() {
  let path = '';
  for (let x = 50; x < W; x += 50) path += `M${x} 0V${H}`;
  for (let y = 50; y < H; y += 50) path += `M0 ${y}H${W}`;
  return `<path class="board__lines" d="${path}"/>`;
}

function xRuler() {
  let ticks = '';
  let labels = '';
  for (let x = 10; x < W; x += 10) ticks += `M${x} ${-RULER}v${x % 100 ? (x % 50 ? 5 : 10) : RULER}`;
  for (let x = 100; x < W; x += 100) labels += `<text x="${x + 4}" y="-8">${x}</text>`;
  return `<g class="board__ruler">
    <rect x="0" y="${-RULER}" width="${W}" height="${RULER}"/><path d="${ticks}"/>
    <text x="4" y="-8">0</text>${labels}
    <text class="board__name is-x" x="26" y="-8">x →</text></g>`;
}

function yRuler() {
  let ticks = '';
  let labels = '';
  for (let y = 10; y < H; y += 10) ticks += `M${-RULER} ${y}h${y % 100 ? (y % 50 ? 5 : 10) : RULER}`;
  for (let y = 100; y < H; y += 100) labels += `<text transform="translate(-16 ${y + 4}) rotate(90)">${y}</text>`;
  return `<g class="board__ruler">
    <rect x="${-RULER}" y="0" width="${RULER}" height="${H}"/><path d="${ticks}"/>
    <text transform="translate(-16 4) rotate(90)">0</text>${labels}
    <text class="board__name is-y" transform="translate(-16 26) rotate(90)">y →</text></g>`;
}

// From the left edge across to the place, and from the top down to it.
function distanceLines([x, y], which = 'both') {
  const across = which === 'both' || which === 'x' ? `<path class="board__distance is-x" d="M0 ${y}H${x}"/>` : '';
  const down = which === 'both' || which === 'y' ? `<path class="board__distance is-y" d="M${x} 0V${y}"/>` : '';
  return across + down;
}

function shapeAt(shape, [x, y], { size = [160, 100], anchor = [100, 100], showMeasures = true } = {}) {
  if (shape === 'box') {
    const [w, h] = size;
    const wy = y + h + 22 <= H ? y + h + 18 : y - 8;
    const [hx, align] = x + w + 64 <= W ? [x + w + 8, 'start'] : [x - 8, 'end'];
    const labels = showMeasures
      ? `<text class="board__measure" x="${x + w / 2}" y="${wy}" text-anchor="middle">w ${w}</text>`
        + `<text class="board__measure" x="${hx}" y="${y + h / 2 + 5}" text-anchor="${align}">h ${h}</text>`
      : '';
    return `<g class="board__shape"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></g>${labels}`
      + `<circle class="board__dot is-framed" cx="${x}" cy="${y}" r="5"/>`;
  }
  if (shape === 'line') {
    const [x1, y1] = anchor;
    return `<path class="board__segment" d="M${x1} ${y1}L${x} ${y}"/>`
      + `<circle class="board__dot is-framed" cx="${x1}" cy="${y1}" r="5"/>`
      + `<circle class="board__dot is-framed" cx="${x}" cy="${y}" r="5"/>`;
  }
  const s = SIZE;
  const body = {
    square: `<rect x="${x - s}" y="${y - s}" width="${2 * s}" height="${2 * s}"/>`,
    circle: `<circle cx="${x}" cy="${y}" r="${s}"/>`,
    triangle: `<path d="M${x} ${y - s * 1.15}L${x + s * 1.2} ${y + s * 0.85}H${x - s * 1.2}Z"/>`,
  }[shape] ?? '';
  return `<g class="board__shape">${body}</g><circle class="board__dot" cx="${x}" cy="${y}" r="4"/>`;
}

// "x 230  y 140" beside the place, on the side where there is room.
function readoutAt([x, y], which = 'both', shape = null, size = null) {
  const parts = [];
  if (which === 'both' || which === 'x') parts.push(`<tspan class="is-x">x ${x}</tspan>`);
  if (which === 'both' || which === 'y') parts.push(`<tspan class="is-y">y ${y}</tspan>`);
  const width = parts.length * 62 + 14;
  let left = x + SIZE + 12 + width > W ? x - SIZE - 12 - width : x + SIZE + 12;
  let top = Math.min(Math.max(y - 15, 4), H - 34);
  if (shape === 'box') {
    left = Math.min(Math.max(x, 4), W - width - 4);
    top = y >= 38 ? y - 36 : Math.min(y + (size?.[1] ?? 100) + 26, H - 34);
  }
  return `<g class="board__readout"><rect x="${left}" y="${top}" width="${width}" height="30"/>
    <text x="${left + 10}" y="${top + 20}">${parts.join('<tspan>  </tspan>')}</text></g>`;
}

// Where on the board a pointer is, in the board's own numbers.
function placeOf(svg, event) {
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return [point.x, point.y];
}

const clamp = (value, top) => Math.min(Math.max(value, 0), top);
const snap = (value) => Math.round(value / SNAP) * SNAP;
const distance = ([x1, y1], [x2, y2]) => Math.round(Math.hypot(x2 - x1, y2 - y1));
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

// "x 200, y 100", in the colours of the rulers
export const placeHtml = ([x, y]) => `<b class="is-x">x ${x}</b>, <b class="is-y">y ${y}</b>`;

// --- move a shape until its numbers are right

function optsOf(step, isPassed = false) {
  const showMeasures = step.measures === 'after' ? isPassed : step.measures !== false;
  return { size: step.size, anchor: step.anchor, showMeasures };
}

export const drag = {
  selfCheck: true,
  render({ step, state }) {
    state.at ??= [...step.from];
    const overMarks = step.mark ? `<path class="board__cross" d="M${step.mark[0] - 10} ${step.mark[1]}h20M${step.mark[0]} ${step.mark[1] - 10}v20"/>` : '';
    return board({
      rulers: step.rulers ?? step.axis ?? 'both',
      shape: step.shape,
      at: state.at,
      lines: step.axis ?? 'both',
      overMarks,
      shapeOpts: optsOf(step),
    });
  },
  status: ({ texts }) => texts.boardDrag,
  pointer(event, s) {
    const svg = event.target.closest('svg.board');
    if (!svg || event.button > 0) return false;
    event.preventDefault();
    const { step, state } = s;
    const axis = step.axis ?? 'both';
    const [maxX, maxY] = step.shape === 'box' ? [W - (step.size?.[0] ?? 160), H - (step.size?.[1] ?? 100)] : [W, H];
    const shapeOpts = optsOf(step);
    const move = (moved) => {
      const [x, y] = placeOf(svg, moved);
      const at = [axis === 'y' ? state.at[0] : clamp(snap(x), maxX), axis === 'x' ? state.at[1] : clamp(snap(y), maxY)];
      if (same(at, state.at)) return;
      state.at = at;
      svg.querySelector('[data-part="shape"]').innerHTML = shapeAt(step.shape, at, shapeOpts);
      svg.querySelector('[data-part="lines"]').innerHTML = distanceLines(at, axis);
      svg.querySelector('[data-part="readout"]').innerHTML = readoutAt(at, axis, step.shape, step.size);
    };
    const end = () => {
      svg.classList.remove('is-dragging');
      svg.removeEventListener('pointermove', move);
      svg.removeEventListener('lostpointercapture', end);
      if (same(state.at, step.to) && !s.isPassed) s.pass();
    };
    svg.setPointerCapture(event.pointerId);
    svg.classList.add('is-dragging');
    svg.addEventListener('pointermove', move);
    svg.addEventListener('lostpointercapture', end);
    move(event);
    return true;
  },
};

// --- where is it? Pick its numbers.

export const read = {
  selfCheck: true,
  render({ step, state, texts, isPassed, seed }) {
    const shown = board({ shape: step.shape, at: step.at, lines: isPassed ? 'both' : false, readout: isPassed, shapeOpts: optsOf(step, isPassed) });
    const choices = choiceButtons({ step, state, seed });
    return `${shown}<p class="learn__note">${escapeHtml(texts.pickPlace)}</p><div class="learn__choices">${choices}</div>`;
  },
  status({ step, state, texts }) {
    if (state.choice === undefined || state.choice === step.answer) return '';
    return state.choice === step.swapped ? texts.swapped : texts.readWrong;
  },
  click(button, s) {
    if (!button.dataset.choice) return false;
    s.state.choice = Number(button.dataset.choice);
    if (s.state.choice === s.step.answer) s.pass();
    else s.refresh();
    return true;
  },
};

// --- tap each place, one after the other

export const tap = {
  selfCheck: true,
  render({ step, state, texts, isPassed }) {
    state.round ??= 0;
    state.found ??= []; // [{ place, tapped }] for the places done
    const { places, rulers = 'both' } = step;
    const last = state.last; // { place, tapped, d } of the last tap
    let marks = state.found.map(({ place }) => `<circle class="board__found" cx="${place[0]}" cy="${place[1]}" r="6"/>`).join('');
    if (last) {
      marks += `<path class="board__miss" d="M${last.place[0]} ${last.place[1]}L${last.tapped[0]} ${last.tapped[1]}"/>`
        + `<circle class="board__target" cx="${last.place[0]}" cy="${last.place[1]}" r="9"/>`
        + `<path class="board__tapped" d="M${last.tapped[0] - 7} ${last.tapped[1] - 7}l14 14m0 -14l-14 14"/>`;
    }
    const prompt = isPassed ? '' : `<p class="learn__ask">${texts.tapTarget.replace('{place}', placeHtml(places[state.round]))}
      <small>${escapeHtml(texts.rounds.replace('{n}', state.round + 1).replace('{all}', places.length))}</small></p>`;
    return `${prompt}${board({ rulers, marks })}`;
  },
  status({ state, texts }) {
    const { last } = state;
    if (!last) return '';
    if (last.isNear) return last.d < 5 ? texts.tapExact : texts.tapNear.replace('{d}', last.d);
    return (last.isRetry ? texts.tapMiss : texts.tapGuess).replace('{d}', last.d);
  },
  pointer(event, s) {
    const svg = event.target.closest('svg.board');
    const { step, state } = s;
    if (!svg || event.button > 0 || s.isPassed) return false;
    event.preventDefault();
    const place = step.places[state.round];
    const tapped = placeOf(svg, event).map(Math.round);
    const d = distance(place, tapped);
    const isNear = d <= (step.near ?? 30);
    const isRetry = step.retry !== false;
    state.last = { place, tapped, d, isNear, isRetry };
    if (isNear || !isRetry) {
      state.found.push({ place, tapped });
      state.round += 1;
    }
    if (state.round === step.places.length) s.pass();
    else s.refresh();
    return true;
  },
};

// --- the same on the real screen, with the grid on (interface/grid/)

const NOT_THE_SCREEN = '#help, .top, .options, .bar, .tabs, .logo, .window, .simulator, .ask, .offer, .crash';
let pointing = null; // the step that is shown: { place, near, pass }

function targetOnScreen([x, y]) {
  const fit = (v, limit) => Math.max(50, Math.min(v, Math.floor((limit - 40) / 50) * 50));
  return [fit(x, innerWidth), fit(y, innerHeight)];
}

function isCoveredByHelp(x) {
  const help = document.querySelector('#help');
  const left = help && !help.hidden ? help.getBoundingClientRect().left : innerWidth;
  return left <= x + 40;
}

function onPoint(event) {
  const shown = document.querySelector('.learn__point');
  if (!pointing || !shown || shown.closest('section')?.hidden || event.target.closest?.(NOT_THE_SCREEN)) return;
  const here = [Math.round(event.clientX), Math.round(event.clientY)];
  const now = shown.querySelector('.learn__point-now');
  if (now) now.innerHTML = placeHtml(here);
  const near = event.pointerType === 'touch' ? Math.max(pointing.near, 28) : pointing.near;
  if (distance(here, pointing.place) <= near) {
    const { pass } = pointing;
    pointing = null;
    pass();
  }
}

addEventListener('pointermove', onPoint, { passive: true });
addEventListener('pointerdown', onPoint, { passive: true });

export const point = {
  selfCheck: true,
  start({ actions }) {
    actions.grid?.(true);
    return null; // no code
  },
  render(s) {
    const { step, texts, isPassed } = s;
    const place = targetOnScreen(step.place);
    pointing = isPassed ? null : {
      place,
      near: step.near ?? 15,
      pass: () => {
        const reopen = document.querySelector('#help')?.hidden;
        s.pass();
        if (reopen) setTimeout(() => s.actions.toggle(true), 450);
      },
    };
    const peek = !isPassed && isCoveredByHelp(place[0])
      ? `<div class="button-row"><button class="button button--solid" data-peek-screen>${escapeHtml(texts.showScreen)}</button></div>` : '';
    return `<div class="learn__point"><p class="learn__ask">${texts.pointAt.replace('{place}', placeHtml(place))}</p>
      <p class="learn__note">${escapeHtml(texts.pointNow)} <span class="learn__point-now"></span></p>${peek}</div>`;
  },
  status: ({ texts }) => texts.pointHelp,
  click(button, s) {
    if (!('peekScreen' in button.dataset)) return false;
    s.actions.toggle(false);
    return true;
  },
};
