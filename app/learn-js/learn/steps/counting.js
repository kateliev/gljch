// Steps with no code, for the basics (content/basics/): counting the way code
// counts, from 0. They pass themselves:
//   loop   press "next round" until the loop's test is false, and watch each i
//   list   tap the thing in a list at the step's number, which counts from 0
//
// Their lesson.json fields:
//   loop   from, test: "<" | "<=", to, name (i): for (let i = from; i < to; i++)
//   list   name, items: ["circle", …], at

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { gaugeHtml } from '../../../interface/gauges/index.js';

const TESTS = { '<': (a, b) => a < b, '<=': (a, b) => a <= b };

// --- go round a loop, one round at a time

export const loop = {
  selfCheck: true,
  render({ step, state, texts, isPassed }) {
    const { from = 0, test = '<', to, name = 'i' } = step;
    state.i ??= from;
    state.rounds ??= 0;
    const holds = TESTS[test](state.i, to);
    const last = test === '<' ? to - 1 : to;
    const head = `for (let ${name} = ${from}; ${name} ${test} ${to}; ${name}++)`;
    const said = state.isDone
      ? texts.loopStopped.replace('{test}', `${state.i} ${test} ${to}`).replace('{n}', state.rounds)
      : texts[holds ? 'loopGoesOn' : 'loopEnds'].replace('{test}', `${state.i} ${test} ${to}`);
    return `<div class="listing learn__listing" translate="no"><pre>${escapeHtml(head)}</pre></div>
      ${gaugeHtml('rounds', [from, last, name], state.isDone ? null : state.lastLit ?? null)}
      <p class="learn__ask"><b translate="no">${escapeHtml(name)} = ${state.i}</b>  ·  ${escapeHtml(said)}</p>
      <div class="button-row"><button class="button${isPassed || state.isDone ? '' : ' button--solid'}" data-round${state.isDone ? ' disabled' : ''}>${escapeHtml(texts.loopButton)}</button></div>`;
  },
  status: ({ texts }) => texts.loopHelp,
  click(button, s) {
    if (!('round' in button.dataset)) return false;
    const { step, state } = s;
    if (TESTS[step.test ?? '<'](state.i, step.to)) {
      state.lastLit = state.i;
      state.rounds += 1;
      state.i += 1;
      s.refresh();
    } else {
      state.isDone = true;
      if (!s.isPassed) s.pass();
      else s.refresh();
    }
    return true;
  },
};

// --- tap a thing in a list by its number

export const list = {
  selfCheck: true,
  render({ step, state, texts }) {
    const { name, items, at } = step;
    const isShown = state.tapped !== undefined; // the numbers show after the first tap
    const boxes = items.map((item, i) => `<button class="button learn__item${state.tapped === i ? ' is-tapped' : ''}" data-item="${i}">`
      + `<span translate="no">${escapeHtml(item)}</span><small translate="no">${isShown ? `[${i}]` : ''}</small></button>`).join('');
    return `<p class="learn__ask">${escapeHtml(texts.listTap.replace('{name}', `${name}[${at}]`))}</p>
      <div class="learn__items">${boxes}</div>`;
  },
  status({ step, state, texts }) {
    if (state.tapped === undefined || state.tapped === step.at) return '';
    return texts.listWrong.replace('{name}', `${step.name}[${state.tapped}]`);
  },
  click(button, s) {
    if (button.dataset.item === undefined) return false;
    s.state.tapped = Number(button.dataset.item);
    if (s.state.tapped === s.step.at && !s.isPassed) s.pass();
    else s.refresh();
    return true;
  },
};
