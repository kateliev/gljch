// Steps with no code, for the basics (content/basics/): the way programmers work.
// They pass themselves:
//   bug    a listing with one wrong line: tap it. A tap on a good line says so.
//          Once found, the line is shown put right, with why (found).
//   trace  follow code by hand: a table, one row for each round. The learner works
//          out one column, row by row, picking each value; the next row shows
//          when this one is right.
//
// Their lesson.json fields:
//   bug    listing (the code, one line a line), wrong (its number, from 0), fix
//          (the line put right) and found (why it was wrong): a language translates both
//   trace  listing, head: ["i", "total"] (the columns, which a language may translate), rows: [[1, 1], [2, 3], …],
//          ask (the column to work out), options: [[1, 0, 2], …] (for each row)

import { escapeHtml } from '../../../interface/shared/scripts/dom.js';
import { orderOf } from './choices.js';

// `code` in a text, as in the lesson's own texts
const say = (text) => escapeHtml(text).replace(/`([^`]+)`/g, '<code translate="no">$1</code>');

// --- find the wrong line

export const bug = {
  selfCheck: true,
  render({ step, state, isPassed }) {
    const isFound = isPassed || state.found;
    const lines = step.listing.split('\n').map((line, i) => {
      if (isFound && i === step.wrong) return `<div class="learn__line is-fixed"><s>${escapeHtml(line)}</s><span>${escapeHtml(step.fix)}</span></div>`;
      const mark = state.tapped?.includes(i) ? ' is-fine' : '';
      return isFound
        ? `<div class="learn__line">${escapeHtml(line) || ' '}</div>`
        : `<button class="learn__line${mark}" data-line="${i}">${escapeHtml(line) || ' '}</button>`;
    }).join('');
    return `<div class="listing learn__listing learn__lines" translate="no">${lines}</div>
      ${isFound && step.found ? `<p class="learn__found">${say(step.found)}</p>` : ''}`;
  },
  status({ step, state, texts, isPassed }) {
    if (isPassed || state.found) return '';
    return state.tapped?.length ? texts.bugFine : texts.bugTap;
  },
  click(button, s) {
    if (button.dataset.line === undefined) return false;
    const { step, state } = s;
    const i = Number(button.dataset.line);
    if (i === step.wrong) {
      state.found = true;
      if (!s.isPassed) { s.pass(); return true; }
    } else state.tapped = [...(state.tapped ?? []), i];
    s.refresh();
    return true;
  },
};

// --- follow it by hand

export const trace = {
  selfCheck: true,
  render({ step, state, seed, isPassed }) {
    state.done ??= isPassed ? step.rows.length : 0;
    const head = `<tr>${step.head.map((name) => `<th>${escapeHtml(name)}</th>`).join('')}</tr>`;
    const rows = step.rows.slice(0, state.done + 1).map((row, r) => `<tr>${row.map((value, c) => {
      if (c !== step.ask || r < state.done) return `<td>${escapeHtml(String(value))}</td>`;
      const options = step.options[r];
      const buttons = orderOf(options.length, `${seed}/${r}`).map((o) => {
        const isWrong = state.wrong?.[r]?.includes(o);
        return `<button class="button learn__group${isWrong ? ' is-wrong' : ''}" data-row="${r}" data-option="${o}">${escapeHtml(String(options[o]))}</button>`;
      }).join('');
      return `<td><span class="learn__groups">${buttons}</span></td>`;
    }).join('')}</tr>`).join('');
    return `<div class="listing learn__listing" translate="no"><pre>${escapeHtml(step.listing)}</pre></div>
      <table class="learn__trace" translate="no">${head}${rows}</table>`;
  },
  status({ step, state, texts }) {
    if (state.done >= step.rows.length) return '';
    return state.wrong?.[state.done]?.length ? texts.traceWrong : texts.traceTap;
  },
  click(button, s) {
    if (button.dataset.option === undefined) return false;
    const { step, state } = s;
    const r = Number(button.dataset.row);
    const value = step.options[r][Number(button.dataset.option)];
    if (value === step.rows[r][step.ask]) {
      state.done = r + 1;
      if (state.done >= step.rows.length && !s.isPassed) { s.pass(); return true; }
    } else {
      state.wrong ??= {};
      state.wrong[r] = [...(state.wrong[r] ?? []), Number(button.dataset.option)];
    }
    s.refresh();
    return true;
  },
};
