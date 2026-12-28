// The code block. It holds one page for each open program, and shows one at a
// time. Pages stay alive while hidden, so each keeps its own undo, cursor and
// scroll position.
//
// Everything else uses only the objects returned here, so the textarea can
// become CodeMirror later without other modules noticing.

import { $, escapeHtml } from '../shared/scripts/dom.js';
import { findPair, isBracket, tokenize } from '../../engine/javascript.js';
import { addBrackets } from './brackets.js';
import { addHistory } from './history.js';
import { addIndent } from './indent.js';
import { addLineKeys } from './lines.js';
import { addNumberKeys } from './numbers.js';
import { findPlaces } from './axes.js';
import { replace } from './edit.js';

// The keywords that make something, and those that are a value, have colours of their own.
const MAKERS = ['class', 'const', 'function', 'let', 'var'];
const CONSTANTS = ['false', 'null', 'true', 'undefined'];

// onPlace({ x, y }) says which place on the screen the number at the cursor is
// part of, x or y or both, and onPlace(null) when it is not one: axes.js.
export function createEditor(stage, { onInput, onNumberChange, onPlace = () => {} }) {
  const frame = $('.editor', stage);
  const pages = new Set();
  const axes = { table: {} }; // the commands that take an x or a y: setAxes()
  let current = null;

  function show(visible) { stage.classList.toggle('is-hidden', !visible); }

  function openPage(page) {
    current?.element.classList.remove('is-open');
    current = page;
    current.element.classList.add('is-open');
  }

  document.addEventListener('selectionchange', () => {
    if (current && document.activeElement?.closest('.editor__page') === current.element) current.showPair();
  });

  return {
    createPage(code) {
      const page = createPage(frame, code, { onInput, onNumberChange, onPlace, axes });
      const { attach, remove } = page; // a closed tab can come back
      page.attach = () => { attach(); pages.add(page); };
      page.remove = () => { remove(); pages.delete(page); };
      pages.add(page);
      return page;
    },
    openPage,
    // table: from axesOf(), see axes.js
    setAxes(table) {
      axes.table = table;
      for (const page of pages) page.repaint();
    },
    show,
    get isVisible() { return !stage.classList.contains('is-hidden'); },
    focus: () => current?.focus(),
  };
}

function createPage(frame, code, { onInput, onNumberChange, onPlace, axes }) {
  const element = document.createElement('div');
  element.className = 'editor__page';
  element.innerHTML = `
    <pre class="editor__numbers" aria-hidden="true"></pre>
    <pre class="editor__code" aria-hidden="true"></pre>
    <textarea class="editor__input" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" wrap="off" aria-label="Code"></textarea>`;
  const input = $('.editor__input', element);
  const mirror = $('.editor__code', element);
  const numbers = $('.editor__numbers', element);
  let painted = ''; // the code as it was last painted
  let tokens = [];
  let places = []; // the numbers that are an x or a y
  let place = null; // the one at the cursor, as last said
  let wrongLine = null; // where the last run failed

  function paint() {
    painted = input.value;
    tokens = tokenize(painted);
    places = findPlaces(tokens, axes.table);
    const lines = toHtml(tokens, new Map(places.map(({ at, axis }) => [at, axis]))).split('\n');
    const wrap = (className, html, i) => `<span class="${className}${i + 1 === wrongLine ? ' is-wrong' : ''}">${html}</span>`;
    mirror.innerHTML = lines.map((html, i) => {
      const shown = html || (i + 1 === wrongLine ? ' ' : '');
      return shown && wrap('editor__line', shown, i);
    }).join('\n') + '\n';
    numbers.innerHTML = lines.map((_, i) => wrap('editor__number', i + 1, i)).join('\n') + '\n';
    element.style.setProperty('--digits', Math.max(2, String(lines.length).length));
    followScroll();
    showPair();
  }

  // Lights up the bracket at the cursor and its other half.
  function showPair() {
    const { selectionStart: cursor, selectionEnd } = input;
    const pair = cursor === selectionEnd && input.value === painted ? findPair(tokens, cursor) : null;
    for (const element of mirror.querySelectorAll('.is-pair')) element.classList.remove('is-pair');
    for (const { at } of pair ?? []) $(`[data-at="${at}"]`, mirror).classList.add('is-pair');
    showPlace(cursor === selectionEnd && input.value === painted ? cursor : null);
  }

  // The place the number at the cursor is part of, said only when it changes.
  function showPlace(cursor) {
    const found = cursor === null ? null : places.find(({ at, length }) => at <= cursor && cursor <= at + length);
    const now = found && { [found.axis]: found.value };
    if (found?.partner) now[found.partner.axis] = found.partner.value;
    if (JSON.stringify(now) === JSON.stringify(place)) return;
    place = now;
    onPlace(now);
  }

  function followScroll() {
    mirror.scrollTop = numbers.scrollTop = input.scrollTop;
    mirror.scrollLeft = input.scrollLeft;
  }

  // Scrolls only if the line is out of sight.
  function reveal(line) {
    const style = getComputedStyle(input);
    const margin = parseFloat(style.paddingTop);
    const height = parseFloat(style.lineHeight);
    const top = (line - 1) * height;
    const bottom = top + height + 2 * margin;
    if (top < input.scrollTop) input.scrollTop = top;
    else if (bottom > input.scrollTop + input.clientHeight) input.scrollTop = bottom - input.clientHeight;
  }

  // Marks a line of the code that was run, which may have changed since. No line
  // takes the mark away.
  function markWrong(line, ranCode = input.value) {
    wrongLine = line ? followLine(line, ranCode, input.value) : null;
    paint();
    if (wrongLine) reveal(wrongLine);
  }

  input.addEventListener('input', () => {
    if (wrongLine) wrongLine = followLine(wrongLine, painted, input.value);
    paint();
    onInput();
  });
  input.addEventListener('scroll', followScroll);
  input.addEventListener('focus', showPair);
  input.addEventListener('blur', () => showPlace(null));
  new ResizeObserver(followScroll).observe(input);
  addIndent(input);
  addLineKeys(input, {
    onMove: () => reveal(input.value.slice(0, input.selectionStart).split('\n').length),
  });
  addNumberKeys(input, { onChange: onNumberChange });
  addBrackets(input, {
    onNewLine() {
      input.scrollLeft = 0;
      reveal(input.value.slice(0, input.selectionStart).split('\n').length);
    },
  });

  const page = {
    element,
    get code() { return input.value; },
    // Puts other code in, as one change that Ctrl+Z takes back. kind: see edit.js
    write(code, kind = null) {
      if (code === input.value) return;
      const cursor = Math.min(input.selectionStart, code.length);
      replace(input, 0, input.value.length, code, cursor, cursor, kind);
    },
    focus: () => input.focus({ preventScroll: true }),
    markWrong,
    showPair,
    repaint: paint,
    attach: () => frame.append(element),
    remove: () => element.remove(),
  };
  input.value = code;
  page.attach();
  paint();
  input.setSelectionRange(0, 0);
  addHistory(input);
  return page;
}

// No tag goes over the end of a line. axes: where each x and y is, { at: 'x' }
function toHtml(tokens, axes) {
  return tokens.map((token, i) => {
    const html = escapeHtml(token.text);
    if (isBracket(token)) return `<span data-at="${token.at}">${html}</span>`;
    const style = styleOf(token, tokens[i + 1]?.kind === 'space' ? tokens[i + 2] : tokens[i + 1]);
    const axis = axes.has(token.at) ? ` is-${axes.get(token.at)}` : '';
    return style ? html.replace(/.+/g, `<span class="is-${style}${axis}">$&</span>`) : html;
  }).join('');
}

// The colour of a piece of code: .is-function and so on, in editor.css.
function styleOf({ kind, text }, next) {
  if (kind === 'word') return next?.text === '(' ? 'function' : null;
  if (kind === 'regex') return 'string';
  if (kind === 'keyword' && MAKERS.includes(text)) return 'maker';
  if (kind === 'keyword' && CONSTANTS.includes(text)) return 'number';
  return ['comment', 'string', 'number', 'keyword'].includes(kind) ? kind : null;
}

// Where a line is after an edit above or below it, or null if the edit was to
// the line itself.
function followLine(line, before, after) {
  const old = before.split('\n');
  const now = after.split('\n');
  let above = 0;
  while (above < old.length && old[above] === now[above]) above++;
  if (line <= above) return line;
  let below = 0;
  while (below < Math.min(old.length, now.length) - above && old.at(-1 - below) === now.at(-1 - below)) below++;
  return line > old.length - below ? line + now.length - old.length : null;
}
