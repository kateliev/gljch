// A step with no code, for the basics (content/basics/): a function as a machine.
// What is inside it is hidden. The learner puts values in and sees what comes
// out, then picks what is inside from the choices. A wrong pick says where it
// gives something else, if a value tried so far shows it; if not, to try more.
// With nothing put in yet, a wrong pick says to try some values first.
// It passes itself when the right one is picked, and the inside is then shown.
//
// Its lesson.json fields:
//   machine  name: "double", params: ["x"], ins: [1, 2, 5] (or [[2, 3], …] with
//            more params), choices: ["x * 2", "x + 2"]: what could be inside, as
//            code that gives a value; answer: the place of the one that is

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { choiceButtons } from './choices.js';

const argsOf = (value) => (Array.isArray(value) ? value : [value]);
const say = (value) => (typeof value === 'string' ? `"${value}"` : String(typeof value === 'number' ? +value.toFixed(9) : value));
const callOf = (name, value) => `${name}(${argsOf(value).map(say).join(', ')})`;

// The choices are worked out here, not run as code: the page may not turn text into
// code (its Content-Security-Policy). They can have numbers, the params' names,
// + - * / %, brackets, and the Math commands below.
const MATH = { 'Math.max': Math.max, 'Math.min': Math.min, 'Math.abs': Math.abs, 'Math.round': Math.round, 'Math.floor': Math.floor };
const DO = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b };

function workOut(inside, names) {
  const parts = inside.match(/\d+(?:\.\d+)?|[A-Za-z_][\w.]*|[-+*/%(),]/g);
  let at = 0;
  const next = () => parts[at++];
  const sum = () => {
    let value = product();
    while (parts[at] === '+' || parts[at] === '-') value = DO[next()](value, product());
    return value;
  };
  const product = () => {
    let value = single();
    while (parts[at] === '*' || parts[at] === '/' || parts[at] === '%') value = DO[next()](value, single());
    return value;
  };
  const single = () => {
    const part = next();
    if (part === '-') return -single();
    if (part === '(') { const value = sum(); next(); return value; }
    if (/^\d/.test(part)) return Number(part);
    if (part in MATH) {
      next(); // (
      const args = [sum()];
      while (next() === ',') args.push(sum());
      return MATH[part](...args);
    }
    if (part in names) return names[part];
    throw new Error(`machine: what is ${part}?`);
  };
  return sum();
}

const out = (step, inside, value) => {
  const args = argsOf(value);
  return workOut(inside, Object.fromEntries((step.params ?? ['x']).map((name, i) => [name, args[i]])));
};

export const machine = {
  selfCheck: true,
  render({ step, state, texts, seed, isPassed }) {
    state.tried ??= [];
    const { name, params = ['x'] } = step;
    const isShown = isPassed || state.choice === step.answer;
    const inside = isShown ? step.choices[step.answer] : '▢';
    const head = `function ${name}(${params.join(', ')}) {\n  return ${inside}\n}`;
    const feeds = step.ins.map((value, i) => `<button class="button learn__feed${state.tried.includes(i) ? ' is-tried' : ''}" data-feed="${i}" translate="no">${escapeHtml(callOf(name, value))}</button>`).join('');
    const tried = state.tried.map((i) => `<div><span>${escapeHtml(callOf(name, step.ins[i]))}</span><b>${escapeHtml(say(out(step, step.choices[step.answer], step.ins[i])))}</b></div>`).join('');
    return `<div class="listing learn__listing" translate="no"><pre>${escapeHtml(head)}</pre></div>
      <p class="learn__note">${escapeHtml(texts.machineFeed)}</p>
      <div class="learn__feeds">${feeds}</div>
      ${tried ? `<div class="learn__tried" translate="no">${tried}</div>` : ''}
      <p class="learn__note">${escapeHtml(texts.machinePick)}</p>
      <div class="learn__choices" translate="no">${choiceButtons({ step, state, seed })}</div>`;
  },
  status({ step, state, texts }) {
    if (state.choice === undefined || state.choice === step.answer) return '';
    const real = step.choices[step.answer];
    const picked = step.choices[state.choice];
    const shows = state.tried.find((i) => out(step, picked, step.ins[i]) !== out(step, real, step.ins[i]));
    if (!state.tried.length) return texts.machineFirst;
    if (shows === undefined) return texts.machineMore;
    return texts.machineOther
      .replace('{call}', callOf(step.name, step.ins[shows]))
      .replace('{picked}', say(out(step, picked, step.ins[shows])))
      .replace('{real}', say(out(step, real, step.ins[shows])));
  },
  click(button, s) {
    const { state } = s;
    if (button.dataset.feed !== undefined) {
      const i = Number(button.dataset.feed);
      if (!state.tried.includes(i)) state.tried.push(i);
      s.refresh();
      return true;
    }
    if (!button.dataset.choice) return false;
    state.choice = Number(button.dataset.choice);
    if (state.choice === s.step.answer && !s.isPassed) s.pass();
    else s.refresh();
    return true;
  },
};
