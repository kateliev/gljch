// A step with no code, for the basics (content/basics/): true and false. Two
// switches, a and b, each true or false, and a question made of them with &&
// (and), || (or) and ! (not), with its answer. It passes itself, when the answer
// is the step's goal, or with "every": true when every way to get it was found.
//
// Its lesson.json fields:
//   switches  test: "a && b" (a, b, true, false, !, &&, || and brackets), goal: true | false, every,
//             start: { a: true } (each is false, if not)

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';

// The answer of a test, with a and b as given: ! first, then &&, then ||.
function answer(test, values) {
  const parts = test.match(/&&|\|\||!|\(|\)|\w+/g);
  let at = 0;
  const one = () => {
    const part = parts[at++];
    if (part === '!') return !one();
    if (part === '(') {
      const inside = any();
      at++; // )
      return inside;
    }
    return part === 'true' || (part !== 'false' && Boolean(values[part]));
  };
  const all = () => {
    let value = one();
    while (parts[at] === '&&') { at++; const next = one(); value = value && next; }
    return value;
  };
  const any = () => {
    let value = all();
    while (parts[at] === '||') { at++; const next = all(); value = value || next; }
    return value;
  };
  return any();
}

const namesIn = (test) => ['a', 'b'].filter((name) => new RegExp(`\\b${name}\\b`).test(test));
const wayOf = (names, values) => names.map((name) => values[name]).join(' ');

// Every way to set the switches that gives the goal
function waysTo(test, names, goal) {
  const ways = [];
  for (let k = 0; k < 2 ** names.length; k++) {
    const values = Object.fromEntries(names.map((name, i) => [name, Boolean(k & (1 << (names.length - 1 - i)))]));
    if (answer(test, values) === goal) ways.push(wayOf(names, values));
  }
  return ways;
}

export const switches = {
  selfCheck: true,
  render({ step, state, texts }) {
    const names = namesIn(step.test);
    if (!state.values) {
      state.values = Object.fromEntries(names.map((name) => [name, Boolean(step.start?.[name])]));
      state.found = answer(step.test, state.values) === step.goal ? [wayOf(names, state.values)] : []; // as they start counts too
    }
    const now = answer(step.test, state.values);
    const buttons = names.map((name) => `<button class="button learn__switch${state.values[name] ? ' is-on' : ''}" data-switch="${name}" aria-pressed="${state.values[name]}">`
      + `<span translate="no">${name}</span><b translate="no">${state.values[name]}</b></button>`).join('');
    const ways = step.every
      ? `<p class="learn__note">${escapeHtml(texts.switchesWays.replace('{n}', state.found.length).replace('{all}', waysTo(step.test, names, step.goal).length))}`
        + `${state.found.length ? ` <span translate="no">${state.found.map((way) => `(${escapeHtml(way)})`).join(' ')}</span>` : ''}</p>`
      : '';
    return `<div class="learn__switches">${buttons}</div>
      <p class="learn__answer" translate="no"><span>${escapeHtml(step.test)}</span> <b class="learn__switch${now ? ' is-on' : ''}">${now}</b></p>${ways}`;
  },
  status: ({ step, texts }) => (step.every ? texts.switchesEvery : texts.switchesGoal).replace('{goal}', step.goal),
  click(button, s) {
    const { switch: name } = button.dataset;
    if (!name) return false;
    const { step, state } = s;
    state.values[name] = !state.values[name];
    const names = namesIn(step.test);
    if (answer(step.test, state.values) === step.goal) {
      const way = wayOf(names, state.values);
      if (!state.found.includes(way)) state.found.push(way);
    }
    const isDone = step.every ? state.found.length === waysTo(step.test, names, step.goal).length : answer(step.test, state.values) === step.goal;
    if (isDone && !s.isPassed) s.pass();
    else s.refresh();
    return true;
  },
};
