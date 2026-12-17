// The code block, as in gljch (interface/editor/): one page for each tab, and
// one shown at a time. The keys that do not care about the language are
// gljch's own; the colours, the suggestions and the numbers are for HTML.

import { $, escapeHtml } from '../interface/shared/scripts/dom.js';
import { INDENT, lineStart, replace } from '../interface/editor/edit.js';
import { addHistory } from '../interface/editor/history.js';
import { addIndent } from '../interface/editor/indent.js';
import { addLineKeys } from '../interface/editor/lines.js';
import { css, tokenize } from './syntax.js';

// Each kind of piece takes a colour of the theme: editor.css has .is-keyword and the others.
const COLOURS = {
  tag: 'keyword', selector: 'keyword', attribute: 'function', property: 'maker',
  string: 'string', number: 'number', entity: 'number', comment: 'comment', doctype: 'comment',
};

export function createEditor(stage, { onInput, complete }) {
  const frame = $('.editor', stage);
  let current = null;
  const swatch = createSwatch(frame);

  function show(visible) { stage.classList.toggle('is-hidden', !visible); }

  function openPage(page) {
    current?.element.classList.remove('is-open');
    complete.close();
    swatch.close();
    current = page;
    current.element.classList.add('is-open');
    page.followScroll?.();
    page.updateSwatch?.();
  }

  document.fonts?.ready?.then(() => current?.followScroll?.());

  return {
    createPage: (code, name = '') => createPage(frame, code, { onInput, complete, swatch, name }),
    createPicture: (url, name) => createPicture(frame, url, name),
    openPage,
    show,
    get isVisible() { return !stage.classList.contains('is-hidden'); },
    focus: () => current?.focus(),
  };
}

function createPage(frame, code, { onInput, complete, swatch, name = '' }) {
  let isCss = /\.css$/i.test(name);
  let tokens = [];
  const element = document.createElement('div');
  element.className = 'editor__page';
  element.innerHTML = `
    <pre class="editor__numbers" aria-hidden="true"></pre>
    <pre class="editor__code" aria-hidden="true"></pre>
    <textarea class="editor__input" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" wrap="off" aria-label="Code"></textarea>`;
  const input = $('.editor__input', element);
  const mirror = $('.editor__code', element);
  const numbers = $('.editor__numbers', element);

  function paint() {
    tokens = isCss ? css(input.value) : tokenize(input.value);
    const lines = toHtml(tokens).split('\n');
    mirror.innerHTML = lines.map((html) => html && `<span class="editor__line">${html}</span>`).join('\n') + '\n';
    numbers.innerHTML = lines.map((_, i) => `<span class="editor__number">${i + 1}</span>`).join('\n') + '\n';
    element.style.setProperty('--digits', Math.max(2, String(lines.length).length));
    followScroll();
  }

  function syncBars() {
    if (!input.offsetHeight) return;
    element.style.setProperty('--bar-w', `${Math.max(0, input.offsetWidth - input.clientWidth - input.clientLeft)}px`);
    element.style.setProperty('--bar-h', `${Math.max(0, input.offsetHeight - input.clientHeight - input.clientTop)}px`);
  }

  function followScroll() {
    syncBars();
    mirror.scrollTop = numbers.scrollTop = input.scrollTop;
    mirror.scrollLeft = input.scrollLeft;
    complete.place();
    swatch.place();
  }

  function updateSwatch() {
    if (!element.classList.contains('is-open')) return;
    swatch.update(input, tokens);
  }

  // Scrolls only if the line is out of sight.
  function reveal(line = input.value.slice(0, input.selectionStart).split('\n').length) {
    const style = getComputedStyle(input);
    const margin = parseFloat(style.paddingTop);
    const height = parseFloat(style.lineHeight);
    const top = (line - 1) * height;
    const bottom = top + height + 2 * margin;
    if (top < input.scrollTop) input.scrollTop = top;
    else if (bottom > input.scrollTop + input.clientHeight) input.scrollTop = bottom - input.clientHeight;
  }

  // Puts in a piece of code at the cursor: | in it is where the cursor goes,
  // and its lines take the indent of the line it lands on.
  function insert(snippet, from = input.selectionStart, to = input.selectionEnd) {
    const code = input.value;
    const indent = /^[ \t]*/.exec(code.slice(lineStart(code, from)))[0];
    const text = snippet.replaceAll('\n', `\n${indent}`);
    const cursor = text.indexOf('|');
    const clean = text.replace('|', '');
    input.focus({ preventScroll: true });
    const start = from + (cursor < 0 ? clean.length : cursor);
    replace(input, from, to, clean, start, start, 'insert');
    reveal();
  }

  input.addEventListener('input', (event) => {
    paint();
    onInput();
    if (!['history', 'number', 'insert', 'comment', 'colour'].includes(event.detail)) complete.update(event);
    updateSwatch();
  });
  input.addEventListener('complete', ({ detail: { from, to, snippet } }) => insert(snippet, from, to));
  input.addEventListener('scroll', followScroll);
  input.addEventListener('blur', () => complete.close());
  input.addEventListener('pointerdown', () => complete.close());
  input.addEventListener('keyup', updateSwatch);
  input.addEventListener('pointerup', updateSwatch);
  new ResizeObserver(followScroll).observe(input);
  complete.attach(input); // first: its keys go before the others
  addIndent(input);
  addLineKeys(input, { onMove: () => reveal() });
  addNumberKeys(input);
  addCommentKey(input, () => isCss);
  addNewLines(input, { onNewLine() { input.scrollLeft = 0; reveal(); } });

  const page = {
    element,
    input,
    get isCss() { return isCss; },
    get code() { return input.value; },
    focus: () => input.focus({ preventScroll: true }),
    insert,
    followScroll,
    updateSwatch,
    rename(next) {
      const nextCss = /\.css$/i.test(next);
      if (nextCss === isCss) return;
      isCss = nextCss;
      paint();
    },
    jumpToTag(tag, index = 0) {
      const found = findTag(input.value, tag, index);
      if (!found) return null;
      input.focus({ preventScroll: true });
      input.setSelectionRange(found.from, found.to);
      reveal(found.line);
      return found;
    },
    attach: () => frame.append(element),
    remove: () => element.remove(),
  };
  input.value = code;
  page.attach();
  paint();
  const cursor = code.search(/<body[^>]*>\n[ \t]*\n/i); // a new page waits in its body
  const at = cursor < 0 ? 0 : code.indexOf('\n', code.indexOf('\n', cursor) + 1);
  input.setSelectionRange(at, at);
  addHistory(input);
  return page;
}

// A picture of the site, in a tab of its own: what it looks like, and how to use it.
function createPicture(frame, url, name) {
  const element = document.createElement('div');
  element.className = 'editor__page editor__picture';
  element.innerHTML = `
    <figure>
      <img alt="">
      <figcaption>Put it on a page with <code translate="no"></code></figcaption>
    </figure>`;
  $('img', element).src = url;
  const page = {
    element,
    code: '',
    focus: () => {},
    insert: null,
    rename(next) { $('code', element).textContent = `<img src="${next}" alt="">`; },
    attach: () => frame.append(element),
    remove: () => element.remove(),
  };
  page.rename(name);
  page.attach();
  return page;
}

// No tag goes over the end of a line. Colours in CSS get an underline of their
// own colour, which adds no width so the textarea stays lined up.
function toHtml(tokens) {
  return tokens.map(({ kind, text }) => {
    const html = escapeHtml(text);
    const hex = colourInToken(kind, text);
    const colour = COLOURS[kind];
    if (hex) {
      const style = ` style="text-decoration: underline 2px solid ${escapeHtml(hex)}; text-underline-offset: 3px"`;
      const cls = colour ? ` class="is-${colour}"` : '';
      return html.replace(/.+/g, `<span${cls}${style}>$&</span>`);
    }
    return colour ? html.replace(/.+/g, `<span class="is-${colour}">$&</span>`) : html;
  }).join('');
}

// Enter keeps the indent. Between a tag and its end, like <div>|</div>, the
// end goes a line further down and the cursor in between, one step in.
function addNewLines(input, { onNewLine }) {
  input.addEventListener('beforeinput', (event) => {
    if (event.inputType !== 'insertLineBreak' || event.isComposing) return;
    const { value: code, selectionStart: from, selectionEnd: to } = input;
    const indent = /^[ \t]*/.exec(code.slice(lineStart(code, from)))[0];
    const isBetween = /<[a-z][^<>]*>$/i.test(code.slice(0, from)) && /^<\//.test(code.slice(to));
    if (!indent && !isBetween) return;
    event.preventDefault();
    const inside = `\n${indent}${isBetween ? INDENT : ''}`;
    replace(input, from, to, isBetween ? `${inside}\n${indent}` : inside, from + inside.length);
    onNewLine();
  });
}

// Alt+Up and Alt+Down change the number at the cursor, as in gljch: 48px goes
// to 49px, 0.5s to 0.6s. Shift for steps ten times bigger. Not the 1 of h1,
// nor the numbers in a colour like #ff0033.
const NUMBER = /(?<![\w#.-])-?(?:\d+\.?\d*|\.\d+)/g;
const BIG_STEP = 10;

function addNumberKeys(input) {
  input.addEventListener('keydown', (event) => {
    const direction = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!direction || !event.altKey || event.ctrlKey || event.metaKey) return;
    const { value: code, selectionStart: cursor } = input;
    const from = lineStart(code, cursor);
    const line = code.slice(from, code.indexOf('\n', cursor) < 0 ? code.length : code.indexOf('\n', cursor));
    const number = [...line.matchAll(NUMBER)].find(({ index, 0: text }) => from + index <= cursor && cursor <= from + index + text.length);
    if (!number) return;
    event.preventDefault();
    const places = number[0].split('.')[1]?.length ?? 0;
    const steps = Math.round(Number(number[0]) * 10 ** places) + direction * (event.shiftKey ? BIG_STEP : 1);
    const text = (steps / 10 ** places).toFixed(places);
    const at = from + number.index;
    replace(input, at, at + number[0].length, text, at + text.length, at + text.length, 'number');
  });
}

// Finds the index-th opening <tag> in the page's HTML (ignoring comments and <style>).
export function findTag(code, tag, index = 0) {
  const safe = tag.replace(/[^\w-]/g, '');
  if (!safe) return null;
  const plain = code
    .replace(/<!--[^]*?(?:-->|$)/g, (found) => found.replace(/[^\n]/g, ' '))
    .replace(/(<style[^>]*>)([^]*?)(<\/style|$)/gi, (_, open, inside, end) => open + inside.replace(/[^\n]/g, ' ') + end);
  const matches = [...plain.matchAll(new RegExp(`<${safe}(?=[\\s/>])[^>]*>?`, 'gi'))];
  if (!matches.length) return null;
  const chosen = matches[Math.min(index, matches.length - 1)];
  const from = chosen.index;
  return { from, to: from + chosen[0].length, line: plain.slice(0, from).split('\n').length };
}

// --- Ctrl+/ comments a line (or the selected lines) out and back in

export function toggleComment(code, selectionStart, selectionEnd, { isCss = false } = {}) {
  const from = lineStart(code, selectionStart);
  const endAt = selectionEnd > selectionStart && code[selectionEnd - 1] === '\n' ? selectionEnd - 1 : selectionEnd;
  const lineEnd = code.indexOf('\n', Math.max(from, endAt));
  const to = lineEnd < 0 ? code.length : lineEnd;
  const inCss = isCss || code.slice(0, from).search(/<style[^>]*>(?![^]*<\/style)[^]*$/i) >= 0;
  const [open, close] = inCss ? ['/* ', ' */'] : ['<!-- ', ' -->'];
  const unwrap = inCss ? /^(\s*)\/\*\s?([^]*?)\s?\*\/(\s*)$/ : /^(\s*)<!--\s?([^]*?)\s?-->(\s*)$/;
  const lines = code.slice(from, to).split('\n');
  const filled = lines.filter((line) => line.trim());
  if (!filled.length) return null;
  const shouldUnwrap = filled.every((line) => unwrap.test(line));
  const next = lines.map((line) => {
    if (!line.trim()) return line;
    return shouldUnwrap
      ? line.replace(unwrap, '$1$2$3')
      : line.replace(/^(\s*)([^]*?)(\s*)$/, (_, lead, body, tail) => `${lead}${open}${body}${close}${tail}`);
  }).join('\n');
  return { from, to, next };
}

function addCommentKey(input, isCss) {
  input.addEventListener('keydown', (event) => {
    const ctrl = event.ctrlKey || event.metaKey;
    if (!ctrl || event.shiftKey || event.altKey || (event.key !== '/' && event.code !== 'Slash')) return;
    event.preventDefault();
    const { value: code, selectionStart, selectionEnd } = input;
    const change = toggleComment(code, selectionStart, selectionEnd, { isCss: isCss() });
    if (!change) return;
    const { from, to, next } = change;
    if (selectionStart === selectionEnd) {
      const shift = next.length - (to - from);
      const cursor = Math.max(from, Math.min(from + next.length, selectionStart + shift));
      replace(input, from, to, next, cursor, cursor, 'comment');
    } else {
      replace(input, from, to, next, from, from + next.length, 'comment');
    }
  });
}

// --- CSS colours: an underline in the code, and a square to pick another colour

const NOT_COLOURS = new Set([
  'inherit', 'initial', 'unset', 'revert', 'revert-layer', 'currentcolor', 'transparent', 'none', 'auto', 'normal',
  'canvas', 'canvastext', 'buttontext', 'buttonface', 'buttonborder', 'field', 'fieldtext', 'highlight',
  'highlighttext', 'linktext', 'mark', 'marktext', 'graytext', 'activetext', 'visitedtext', 'selecteditem', 'selecteditemtext',
]);
const colourCache = new Map();
let colourProbe = null;
let colourCtx = null;

export function hexOfColour(word) {
  const key = word.toLowerCase();
  if (colourCache.has(key)) return colourCache.get(key);
  let hex = null;
  if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(key)) {
    hex = key.length === 4 ? `#${key[1]}${key[1]}${key[2]}${key[2]}${key[3]}${key[3]}` : key;
  } else if (/^[a-z]{3,20}$/.test(key) && !NOT_COLOURS.has(key)) {
    colourProbe ??= new Option().style;
    colourProbe.color = '';
    colourProbe.color = key;
    if (colourProbe.color) {
      colourCtx ??= document.createElement('canvas').getContext('2d');
      colourCtx.fillStyle = '#000';
      colourCtx.fillStyle = key;
      if (/^#[\da-f]{6}$/i.test(colourCtx.fillStyle)) hex = colourCtx.fillStyle;
    }
  }
  colourCache.set(key, hex);
  return hex;
}

function colourInToken(kind, text) {
  if (kind === 'value') return hexOfColour(text);
  if (kind === 'number' && text.startsWith('#')) return hexOfColour(text);
  if (kind === 'string' && /^["']#(?:[\da-f]{3}|[\da-f]{6})["']$/i.test(text)) return hexOfColour(text.slice(1, -1));
  return null;
}

let swatchChar = null;
function charWidthOf(style) {
  const font = `${style.fontSize} ${style.fontFamily}`;
  if (swatchChar?.font !== font) {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = font;
    swatchChar = { font, width: ctx.measureText('0'.repeat(10)).width / 10 };
  }
  return swatchChar.width;
}

function createSwatch(frame) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'editor__swatch';
  button.title = 'Click to pick a colour';
  button.setAttribute('aria-label', 'Pick a colour');
  button.hidden = true;

  const picker = document.createElement('input');
  picker.type = 'color';
  picker.className = 'editor__picker';
  picker.tabIndex = -1;
  picker.setAttribute('aria-hidden', 'true');
  frame.append(button, picker);

  let active = null; // { input, from, to, hex }

  function close() {
    active = null;
    button.hidden = true;
  }

  function update(input, tokens) {
    if (input.selectionStart !== input.selectionEnd) return close();
    const cursor = input.selectionStart;
    let at = 0;
    for (const { kind, text } of tokens) {
      const end = at + text.length;
      if (at <= cursor && cursor <= end) {
        const hex = colourInToken(kind, text);
        if (hex) {
          const quoted = kind === 'string';
          active = { input, from: quoted ? at + 1 : at, to: quoted ? end - 1 : end, hex };
          button.style.setProperty('--swatch', hex);
          button.hidden = false;
          place();
          return;
        }
      }
      at = end;
    }
    close();
  }

  function place() {
    if (!active) return;
    const { input, from } = active;
    const style = getComputedStyle(input);
    const before = input.value.slice(0, from);
    const line = before.split('\n').length - 1;
    const column = before.slice(before.lastIndexOf('\n') + 1).replaceAll('\t', '  ').length;
    const height = parseFloat(style.lineHeight);
    const left = parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft) + column * charWidthOf(style) - input.scrollLeft;
    const top = parseFloat(style.paddingTop) + line * height - input.scrollTop;
    const box = input.getBoundingClientRect();
    const host = frame.getBoundingClientRect();
    const x = Math.max(4, Math.min(box.left - host.left + left, host.width - 32));
    const above = box.top - host.top + top - 28;
    const y = above < 4 ? box.top - host.top + top + height + 4 : above;
    button.style.translate = `${Math.round(x)}px ${Math.round(Math.max(4, y))}px`;
    picker.style.translate = button.style.translate;
  }

  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (!active) return;
    picker.value = active.hex;
    picker.click();
  });

  picker.addEventListener('input', () => {
    if (!active) return;
    const next = picker.value;
    const { input, from, to } = active;
    active = { input, from, to: from + next.length, hex: next };
    button.style.setProperty('--swatch', next);
    replace(input, from, to, next, active.to, active.to, 'colour');
  });

  return { update, place, close };
}
