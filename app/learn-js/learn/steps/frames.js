// A step with no code, for the basics (content/basics/): an animation, one frame
// at a time. A circle on a screen 800 wide; each press of "next frame" works out
// one round of the loop, shows the sum it did, and draws the new picture. It
// passes itself at the last frame, and can start again from there.
//
// What happens in one frame, in this order:
//   a     dx = dx + a                     (speeding up, like falling)
//   goal  x = x + (goal - x) * k          (easing: a part of the way that is left)
//         or else x = x + dx              (moving at speed dx, as the lessons call it)
//   bounce  past 0 or 800, dx = -dx       (turning round at the edges)
//
// Its lesson.json fields:
//   frames  x, v (dx at the start), count (the frames to step through), listing (the loop, as code
//           to read), and as needed: clear: false (no cls(): every picture stays),
//           strip: true (each frame so far, small, in a row), a, goal and k, bounce

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';

const W = 800;
const H = 160;
const R = 28;
const fmt = (n) => String(+n.toFixed(1));

// One round of the loop: the new x and v, and the sums it did, in code.
function round(step, { x, v }) {
  const said = [];
  if (step.a) {
    said.push(`dx = ${fmt(v)} + ${fmt(step.a)} → ${fmt(v + step.a)}`);
    v += step.a;
  }
  if (step.goal !== undefined) {
    const next = x + (step.goal - x) * step.k;
    said.push(`x = ${fmt(x)} + (${step.goal} - ${fmt(x)}) * ${step.k} → ${fmt(next)}`);
    x = next;
  } else {
    said.push(`x = ${fmt(x)} ${v < 0 ? '-' : '+'} ${fmt(Math.abs(v))} → ${fmt(x + v)}`);
    x += v;
  }
  if (step.bounce && (x > W || x < 0)) {
    said.push(`${fmt(x)} ${x > W ? `> ${W}` : '< 0'}: dx = -dx → ${fmt(-v)}`);
    v = -v;
  }
  return { x, v, said: said.join('  ·  ') };
}

const circle = (x, cls = 'board__shape') => `<circle class="${cls}" cx="${fmt(x)}" cy="${H / 2}" r="${R}"/>`;

function screen(step, xs, { small = false } = {}) {
  const shown = step.clear === false ? xs : xs.slice(-1);
  const goal = step.goal !== undefined && !small
    ? `<path class="board__miss" d="M${step.goal} 8V${H - 8}"/><text x="${step.goal + 6}" y="22">${step.goal}</text>` : '';
  return `<svg class="board${small ? ' board--thumb' : ' board--frames'}" viewBox="0 0 ${W} ${H}" role="img" translate="no">
    <rect class="board__screen" width="${W}" height="${H}"/>${goal}
    ${shown.map((x) => circle(x)).join('')}</svg>`; // an svg cuts off what is past its edges
}

export const frames = {
  selfCheck: true,
  render({ step, state, texts, isPassed }) {
    state.xs ??= [step.x];
    state.v ??= step.v ?? 0;
    state.said ??= '';
    const n = state.xs.length - 1;
    const isEnd = n >= step.count;
    const listing = step.listing ? `<div class="listing learn__listing" translate="no"><pre>${escapeHtml(step.listing)}</pre></div>` : '';
    const strip = step.strip ? `<div class="learn__strip">${state.xs.map((x, i) => `<figure>${screen(step, state.xs.slice(0, i + 1), { small: true })}<figcaption>${i}</figcaption></figure>`).join('')}</div>` : '';
    const label = isEnd ? texts.framesAgain : texts.framesButton;
    return `${listing}${screen(step, state.xs)}${strip}
      <p class="learn__ask" translate="no"><b>${escapeHtml(texts.framesAt.replace('{n}', n))}</b>${state.said ? `  ·  ${escapeHtml(state.said)}` : `  ·  x = ${fmt(step.x)}`}</p>
      <div class="button-row"><button class="button${isPassed && !isEnd ? '' : ' button--solid'}" data-frame>${escapeHtml(label)}</button></div>`;
  },
  status: ({ step, texts }) => texts.framesHelp.replace('{count}', step.count),
  click(button, s) {
    if (!('frame' in button.dataset)) return false;
    const { step, state } = s;
    if (state.xs.length - 1 >= step.count) { // from the start again
      state.xs = [step.x];
      state.v = step.v ?? 0;
      state.said = '';
      s.refresh();
      return true;
    }
    const next = round(step, { x: state.xs.at(-1), v: state.v });
    state.xs.push(next.x);
    state.v = next.v;
    state.said = next.said;
    if (state.xs.length - 1 >= step.count && !s.isPassed) s.pass();
    else s.refresh();
    return true;
  },
};
