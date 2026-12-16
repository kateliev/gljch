// The code block, as in gljch (interface/editor/): one page for each tab, and
// one shown at a time. The keys that do not care about the language are
// gljch's own; the colours, the suggestions and the numbers are for HTML.

import { $, escapeHtml } from '../interface/shared/scripts/dom.js';
import { INDENT, lineStart, replace } from '../interface/editor/edit.js';
import { addHistory } from '../interface/editor/history.js';
import { addIndent } from '../interface/editor/indent.js';
import { addLineKeys } from '../interface/editor/lines.js';
import { tokenize } from './syntax.js';

// Each kind of piece takes a colour of the theme: editor.css has .is-keyword and the others.
const COLOURS = {
  tag: 'keyword', selector: 'keyword', attribute: 'function', property: 'maker',
  string: 'string', number: 'number', entity: 'number', comment: 'comment', doctype: 'comment',
};

export function createEditor(stage, { onInput, complete }) {
  const frame = $('.editor', stage);
  let current = null;

  function show(visible) { stage.classList.toggle('is-hidden', !visible); }

  function openPage(page) {
    current?.element.classList.remove('is-open');
    complete.close();
    current = page;
    current.element.classList.add('is-open');
  }

  return {
    createPage: (code) => createPage(frame, code, { onInput, complete }),
    createPicture: (url, name) => createPicture(frame, url, name),
    openPage,
    show,
    get isVisible() { return !stage.classList.contains('is-hidden'); },
    focus: () => current?.focus(),
  };
}

function createPage(frame, code, { onInput, complete }) {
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
    const lines = toHtml(tokenize(input.value)).split('\n');
    mirror.innerHTML = lines.map((html) => html && `<span class="editor__line">${html}</span>`).join('\n') + '\n';
    numbers.innerHTML = lines.map((_, i) => `<span class="editor__number">${i + 1}</span>`).join('\n') + '\n';
    element.style.setProperty('--digits', Math.max(2, String(lines.length).length));
    followScroll();
  }

  function followScroll() {
    mirror.scrollTop = numbers.scrollTop = input.scrollTop;
    mirror.scrollLeft = input.scrollLeft;
    complete.place();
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
    if (!['history', 'number', 'insert'].includes(event.detail)) complete.update(event);
  });
  input.addEventListener('complete', ({ detail: { from, to, snippet } }) => insert(snippet, from, to));
  input.addEventListener('scroll', followScroll);
  input.addEventListener('blur', () => complete.close());
  input.addEventListener('pointerdown', () => complete.close());
  new ResizeObserver(followScroll).observe(input);
  complete.attach(input); // first: its keys go before the others
  addIndent(input);
  addLineKeys(input, { onMove: () => reveal() });
  addNumberKeys(input);
  addNewLines(input, { onNewLine() { input.scrollLeft = 0; reveal(); } });

  const page = {
    element,
    input,
    get code() { return input.value; },
    focus: () => input.focus({ preventScroll: true }),
    insert,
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

// No tag goes over the end of a line.
function toHtml(tokens) {
  return tokens.map(({ kind, text }) => {
    const html = escapeHtml(text);
    const colour = COLOURS[kind];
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
