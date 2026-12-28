// A step with no code, for the basics (content/basics/): which sign goes first.
// Code works out 2 + 3 * 4 the way maths does: what is in brackets first, then *
// and /, then + and -, and of the same kind the one on the left. The learner taps
// the sign that goes first, and it is worked out, until one number is left.
// It passes itself.
// A sum may have text in it, in double quotes: + with text on either side glues,
// so 1 + 2 + "3" is 3 + "3", which is "33".
//
// Its lesson.json fields:
//   first  sum: "2 + 3 * 4", with spaces between everything but brackets and text

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';

const SIGNS = ['+', '-', '*', '/'];
const DO = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b };

// A part is a sign, a bracket, a number, or text, which keeps its quotes: '"3"'.
const isText = (part) => typeof part === 'string' && part.startsWith('"');
const valueOf = (part) => (isText(part) ? part.slice(1, -1) : part);
const partsOf = (sum) => sum.match(/"[^"]*"|[()]|[^\s()]+/g)
  .map((part) => (SIGNS.includes(part) || '()'.includes(part) || isText(part) ? part : Number(part)));
const say = (parts) => parts.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')');

// The place of the sign that goes first, and the part it is in: [from, to).
function firstOf(parts) {
  const open = parts.lastIndexOf('(');
  const from = open + 1;
  const to = open < 0 ? parts.length : parts.indexOf(')', open);
  const inside = parts.slice(from, to);
  let at = inside.findIndex((part) => part === '*' || part === '/');
  if (at < 0) at = inside.findIndex((part) => part === '+' || part === '-');
  return { at: from + at, from, to };
}

// Why the sign that was tapped does not go first yet.
function whyNot(parts, tapped) {
  const { at, from, to } = firstOf(parts);
  if (tapped < from || tapped >= to) return 'firstBrackets';
  const strong = (sign) => sign === '*' || sign === '/';
  if (strong(parts[at]) && !strong(parts[tapped])) return 'firstTimes';
  return 'firstLeft';
}

function workOut(parts, at) {
  const next = [...parts];
  const [a, sign, b] = parts.slice(at - 1, at + 2);
  const glues = sign === '+' && (isText(a) || isText(b));
  next.splice(at - 1, 3, glues ? `"${valueOf(a)}${valueOf(b)}"` : +DO[sign](a, b).toFixed(9));
  const k = at - 1;
  if (next[k - 1] === '(' && next[k + 1] === ')') next.splice(k - 1, 3, next[k]); // (5) is 5
  return next;
}

export const first = {
  selfCheck: true,
  render({ step, state }) {
    state.parts ??= partsOf(step.sum);
    state.done ??= [];
    const isLast = state.parts.length === 1;
    const now = state.parts.map((part, i) => (SIGNS.includes(part) && !isLast
      ? `<button class="button learn__sign" data-sign="${i}">${escapeHtml(part)}</button>`
      : `<span${part === '(' ? ' class="is-open"' : part === ')' ? ' class="is-close"' : ''}>${escapeHtml(String(part))}</span>`)).join(' ');
    const before = state.done.map((line) => `<div class="learn__worked">${escapeHtml(line)}</div>`).join('');
    return `<div class="learn__sum" translate="no">${before}<div class="learn__worked is-now">${state.done.length ? '= ' : ''}${now}</div></div>`;
  },
  status({ state, texts }) {
    if (state.wrong) return texts[state.wrong];
    return texts.firstHelp;
  },
  click(button, s) {
    if (button.dataset.sign === undefined) return false;
    const { state } = s;
    const tapped = Number(button.dataset.sign);
    if (tapped !== firstOf(state.parts).at) {
      state.wrong = whyNot(state.parts, tapped);
      s.refresh();
      return true;
    }
    state.wrong = null;
    state.done.push(`${state.done.length ? '= ' : ''}${say(state.parts)}`);
    state.parts = workOut(state.parts, tapped);
    if (state.parts.length === 1 && !s.isPassed) s.pass();
    else s.refresh();
    return true;
  },
};
