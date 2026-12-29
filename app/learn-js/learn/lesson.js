// One lesson, one step at a time: the text, what the kind of step shows, the
// hints, and what the machine saw when it was run. Putting a step's code in the
// lesson's tab, and watching the runs, happen here for every kind.

import { escapeHtml } from '../../interface/shared/scripts/dom.js';
import { CODE_PARTS, missing, passes } from './checks.js';
import { explain } from './errors.js';
import { KINDS } from './steps/index.js';

// `print()` in a text is code.
export const say = (text) => escapeHtml(text).replace(/`([^`]+)`/g, '<code translate="no">$1</code>');

const isTabOf = (lesson, name = '') => new RegExp(`^${lesson.id}(?:-\\d+)?\\.js$`).test(name);

// help(): what the help panel gives its pages, { words, actions }. find(id): the
// lesson or page of the basics in the language the panel speaks now. update()
// draws what a run changes, refresh() everything. remember(place): where the
// learner is, to come back to. returning(): a page of the basics was opened from
// a lesson, and finishing it goes back there.
export function createLesson({ progress, help, find, refresh, update, remember = (place) => { progress.at = place; }, returning = () => false, onTab = () => {} }) {
  let id = null; // the lesson that is open
  const lesson = () => find(id);
  let index = 0;
  let state = {}; // what the kind of step keeps
  let hints = 0;
  let start = ''; // the code the step began with
  let seen = {}; // the last run: { code, trace, end, isRunning }

  const step = () => lesson().steps[index];
  const kind = () => KINDS[step().kind] ?? {};
  const texts = () => help().words.learn;
  const actions = () => help().actions;
  const code = () => actions().current?.code ?? '';
  const isPassed = () => progress.hasPassed(lesson().id, index);
  // Whether something says when the step is done: the runs, or the kind itself (steps/board.js)
  const isChecked = () => Boolean(step().check || kind().selfCheck);

  function context() {
    return {
      lesson: lesson(), step: step(), texts: texts(), state, code, isPassed: isPassed(), actions: actions(),
      seed: `${progress.seed}/${lesson().id}/${index}`, // the same for this learner and step, every time
      write: (text, how) => actions().write(text, how),
      rerun: () => actions().rerun(),
      refresh,
      pass() { progress.pass(lesson().id, index); refresh(); },
    };
  }

  // putIn: false when the learner comes back, and their own code is still in the tab
  function open(lessonId, at = 0, { putIn = true } = {}) {
    id = lessonId;
    if (lesson().grid) actions().grid(true); // it stays as the learner leaves it
    go(at, { putIn });
  }

  function go(at, { putIn = true } = {}) {
    index = Math.max(0, Math.min(at, lesson().steps.length - 1));
    state = {};
    hints = 0;
    seen = {};
    remember({ lesson: lesson().id, step: index });
    const first = kind().start ? kind().start(context()) : step().code;
    if (first != null && (putIn || (lesson().isBasic && !isTabOf(lesson(), actions().current?.name)))) putCode(first);
    start = first ?? code();
    refresh();
  }

  function putCode(text) {
    const { current } = actions();
    if (current && isTabOf(lesson(), current.name)) actions().write(text);
    else {
      const opened = actions().open({ file: `${lesson().id}.js`, code: text }, lesson().isBasic ? { makeWay: false } : undefined);
      if (lesson().isBasic && opened) onTab(opened);
    }
  }

  // --- watching the runs

  function onRun(program) {
    if (!id) return;
    seen = { code: program.code, isRunning: true };
    update();
  }

  function onTrace(trace) {
    if (!id || !seen.isRunning) return;
    const before = nudge();
    seen.trace = trace;
    if (judge(null) || nudge() !== before) update();
  }

  function onEnd(end) {
    if (!id || !seen.isRunning) return;
    seen = { ...seen, end, isRunning: false };
    judge(end);
    update();
  }

  // The step's check with what its kind adds, or null when nothing is checked.
  function checkNow() {
    const own = kind().check?.(context());
    return step().check || own ? { ...step().check, ...own } : null;
  }

  // Gives whether the step is newly done.
  function judge(end) {
    const check = checkNow();
    if (!check) return false;
    if (!end && check.error) return false; // only the end can say
    return passes(check, { code: seen.code, start, trace: seen.trace, end }) && progress.pass(lesson().id, index);
  }

  // What is still missing, in plain words, when a run did not pass: after it ends,
  // or while it runs once everything it does is right and only the code is not
  // (a program that runs forever would otherwise say nothing until Esc).
  const LONGER = new Set(['frame', 'held', 'key', 'tapped']); // counts that only need time

  function nudge() {
    const check = checkNow();
    if (!check || isPassed() || step().kind === 'predict' || !(seen.end || seen.isRunning)) return '';
    const t = texts().nudges;
    if (seen.end?.reason === 'error') return '';
    if (check.error) return seen.end ? say(t.error) : '';
    const run = { code: seen.code, start, trace: seen.trace, end: seen.end };
    let gap;
    if (seen.end) gap = missing(check, run);
    else {
      const ofCode = Object.fromEntries(Object.entries(check).filter(([part]) => CODE_PARTS.includes(part)));
      const rest = Object.fromEntries(Object.entries(check).filter(([part]) => !CODE_PARTS.includes(part)));
      gap = missing(rest, run) ? null : missing(ofCode, run);
    }
    if (!gap) return '';
    let text = t[gap.part];
    if (gap.part === 'calls') text = !gap.have ? t.callsNone : LONGER.has(gap.name) ? t.callsLonger : t.callsMore;
    if (!text) return '';
    return say(text.replace('{word}', gap.word).replace('{name}', gap.name).replace('{have}', gap.have).replace('{count}', gap.count).replace('{text}', gap.text));
  }

  // --- drawing

  function dots() {
    const t = texts();
    return lesson().steps.map((one, i) => {
      const name = `${t.step.replace('{n}', i + 1).replace('{all}', lesson().steps.length)}: ${t.kinds[one.kind] ?? one.kind}`;
      const classes = `learn__dot${i === index ? ' is-here' : ''}${progress.hasPassed(lesson().id, i) ? ' is-passed' : ''}`;
      return `<li><button class="${classes}" data-go="${i}" title="${escapeHtml(name)}" aria-label="${escapeHtml(name)}"${i === index ? ' aria-current="step"' : ''}>${i + 1}</button></li>`;
    }).join('');
  }

  function news() {
    const t = texts();
    const parts = [];
    if (isPassed() && isChecked()) parts.push(`<p class="learn__passed"><i data-icon="done"></i>${escapeHtml(t.passed)}</p>`);
    if (seen.end) {
      const after = kind().after?.(context());
      if (after) parts.push(`<p>${escapeHtml(after)}</p>`);
      if (seen.end.reason === 'error') parts.push(`<p class="learn__note">${escapeHtml(t.broken)}</p><p class="learn__explain">${escapeHtml(explain(seen.end.message, t.errors))}</p>`);
    }
    const hint = nudge();
    if (hint) parts.push(`<p class="learn__note">${hint}</p>`);
    if (!parts.length && seen.isRunning) parts.push(`<p class="learn__note">${escapeHtml(t.running)}</p>`);
    const waiting = kind().selfCheck ? kind().status?.(context()) : t.watching;
    if (!parts.length && isChecked() && waiting) parts.push(`<p class="learn__note">${say(waiting)}</p>`);
    return parts.join('');
  }

  function buttons() {
    const t = texts();
    const { hints: all = [], code: own } = step();
    const isLast = index === lesson().steps.length - 1;
    const button = (data, icon, label, { solid = false, title = '' } = {}) => `<button class="button${solid ? ' button--solid' : ''}" ${data}${title ? ` title="${escapeHtml(title)}"` : ''}>`
      + `${icon ? `<i data-icon="${icon}"></i>` : ''}<span class="button__label">${escapeHtml(label)}</span></button>`;
    return [
      hints < all.length ? button('data-hint', 'hint', hints ? t.moreHint : t.hint) : '',
      own ? button('data-put', 'load', t.putIn, { title: t.putInTip }) : '',
      '<span class="learn__space"></span>',
      index > 0 ? button('data-back', 'back', t.back) : '',
      isLast ? button('data-finish', 'done', returning() ? t.backToLesson : t.finish, { solid: true }) : button('data-next', 'next', t.next, { solid: isPassed() || !isChecked() }),
    ].join('');
  }

  function html() {
    const t = texts();
    const { kind: name, say: text, hints: all = [] } = step();
    const basics = [lesson().basics ?? []].flat().map(find).filter(Boolean); // one id, or a list of them
    const toBasics = basics.map((page) => ` · <button class="peek" data-basic="${page.id}" title="${escapeHtml(page.about ?? '')}"><i data-icon="basics"></i>${escapeHtml(t.basicsPeek.replace('{title}', page.title))}</button>`).join('');
    const top = lesson().isBasic
      ? `<button class="peek" data-map>${escapeHtml(t.allBasics)}</button>${returning() ? ` · <button class="peek" data-return>${escapeHtml(t.backToLesson)}</button>` : ''}`
      : `<button class="peek" data-map>${escapeHtml(t.map)}</button>${toBasics}`;
    return `<p class="learn__top">${top}</p>
      <h2>${escapeHtml(lesson().title)}</h2>
      <ol class="learn__dots">${dots()}</ol>
      <p class="learn__kind">${escapeHtml(t.step.replace('{n}', index + 1).replace('{all}', lesson().steps.length))} · ${escapeHtml(t.kinds[name] ?? name)}</p>
      <p class="learn__say">${say(text)}</p>
      <div class="learn__area">${kind().render?.(context()) ?? ''}</div>
      ${all.slice(0, hints).map((hint) => `<p class="learn__hint"><i data-icon="hint"></i>${say(hint)}</p>`).join('')}
      <div class="learn__news" role="status">${news()}</div>
      <div class="button-row learn__buttons">${buttons()}</div>`;
  }

  // The parts a run changes, and not the cards or numbers that may be held.
  const parts = () => ({ '.learn__dots': dots(), '.learn__news': news(), '.learn__buttons': buttons() });

  // --- what the learner does

  function click(button) {
    const data = button.dataset;
    if (kind().click?.(button, context())) return true;
    if (data.go !== undefined) go(Number(data.go));
    else if ('next' in data) go(index + 1);
    else if ('back' in data) go(index - 1);
    else if ('put' in data) go(index);
    else if ('hint' in data) { hints++; refresh(); }
    else return false;
    return true;
  }

  const pointer = (event) => kind().pointer?.(event, context());
  const onPlace = (number) => { if (id) kind().place?.(number, context()); };
  const key = (event) => kind().key?.(event, context());

  return {
    open, html, parts, click, pointer, key, onRun, onTrace, onEnd, onPlace,
    get lesson() { return id && lesson(); },
  };
}
