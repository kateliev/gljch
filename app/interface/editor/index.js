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
import { TURNS, findRoles, meaningAt } from './roles.js';
import { replace } from './edit.js';

// The keywords that make something, and those that are a value, have colours of their own.
const MAKERS = ['class', 'const', 'function', 'let', 'var'];
const CONSTANTS = ['false', 'null', 'true', 'undefined'];

// onPlace({ x, y, hue, ms, range, remainder, below, part, turn, box }) says what
// the number at the cursor is for (roles.js): the place on the screen it is part
// of, x or y or both, a hue, a time, and so on. box is where the number is on the
// page. onPlace(null) when it is for nothing that roles.js knows, or there is none.
export function createEditor(stage, { onInput, onNumberChange, onPlace = () => {} }) {
  const frame = $('.editor', stage);
  const pages = new Set();
  const roles = { table: {} }; // which commands take which: setRoles()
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
      const page = createPage(frame, code, { onInput, onNumberChange, onPlace, roles });
      const { attach, remove } = page; // a closed tab can come back
      page.attach = () => { attach(); pages.add(page); };
      page.remove = () => { remove(); pages.delete(page); };
      pages.add(page);
      return page;
    },
    openPage,
    // table: from rolesOf(), see roles.js
    setRoles(table) {
      roles.table = table;
      for (const page of pages) page.repaint();
    },
    show,
    get isVisible() { return !stage.classList.contains('is-hidden'); },
    focus: () => current?.focus(),
  };
}

function createPage(frame, code, { onInput, onNumberChange, onPlace, roles }) {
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
  let found = []; // the numbers that have a role
  let said = null; // what the one at the cursor is for, as last said
  let wrongLine = null; // where the last run failed

  function paint() {
    painted = input.value;
    tokens = tokenize(painted);
    found = findRoles(tokens, roles.table);
    const lines = toHtml(tokens, new Map(found.map((number) => [number.at, number]))).split('\n');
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

  // What the number at the cursor is for, said only when it changes.
  function showPlace(cursor) {
    const here = cursor === null ? null : meaningAt(tokens, found, cursor);
    const now = here?.meaning ?? null;
    if (JSON.stringify(now) === JSON.stringify(said)) return;
    said = now;
    onPlace(now && { ...now, box: $(`[data-at="${here.at}"]`, mirror)?.getBoundingClientRect() });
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

// No tag goes over the end of a line. roles: the numbers that have one, by where
// they are (roles.js). A hue carries its own colour, for editor.css to show.
function toHtml(tokens, roles) {
  return tokens.map((token, i) => {
    const html = escapeHtml(token.text);
    if (isBracket(token)) return `<span data-at="${token.at}">${html}</span>`;
    const style = styleOf(token, tokens[i + 1]?.kind === 'space' ? tokens[i + 2] : tokens[i + 1]);
    const number = roles.get(token.at);
    if (number) return `<span class="is-${style} is-${number.role}" data-at="${token.at}" style="--hue: ${number.value}">${html}</span>`;
    // Every number, and sin, cos and PI, can be found again: what is at the cursor is shown beside it.
    if (token.kind === 'number' || (token.kind === 'word' && TURNS.includes(token.text))) return `<span class="${style ? `is-${style}` : ''}" data-at="${token.at}">${html}</span>`;
    return style ? html.replace(/.+/g, `<span class="is-${style}">$&</span>`) : html;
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
