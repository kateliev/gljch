// Suggestions while you type: tags after <, the tag to close after </,
// attributes inside a tag, CSS in style="" and <style>, and the files of the
// site in href="" and src="". Up and Down pick one, Enter or Tab puts it in,
// Esc or anything else that is typed goes on without it.

import { escapeHtml } from '../interface/shared/scripts/dom.js';
import { BARE, CSS, EVERY_TAG, TAGS, VALUES, VOID } from './words.js';

const MAX_SHOWN = 8;

// files(): the names of the site's files. hintOf(kind, name): a few words about it.
export function createComplete(list, { files, hintOf, isCss = () => false }) {
  let input = null;
  let found = null; // { from, to, items: [{ label, snippet, kind }] }
  let chosen = 0;

  function attach(textarea) {
    textarea.addEventListener('keydown', (event) => {
      if (!found || textarea !== input) return;
      const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (move && !event.altKey && !event.ctrlKey) {
        chosen = (chosen + move + found.items.length) % found.items.length;
        show();
      } else if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey && !event.ctrlKey && !event.altKey) {
        accept(chosen);
      } else if (event.key === 'Escape') {
        close();
      } else if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
        close();
        return;
      } else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    });
  }

  // After every change that was typed. Only typing opens the list; deleting
  // keeps it up to date while it is open.
  function update(event) {
    input = event.target;
    const isTyping = event.inputType === 'insertText' || (event.inputType === 'insertCompositionText' && event.data);
    if (!isTyping && !(found && event.inputType?.startsWith('delete'))) return close();
    const { value: code, selectionStart: cursor, selectionEnd } = input;
    found = cursor === selectionEnd ? suggest(code, cursor, files(), { isCss: isCss() }) : null;
    chosen = 0;
    show();
  }

  function accept(index) {
    const { from, to, items } = found;
    const page = input.closest('.editor__page');
    close();
    page && input.dispatchEvent(new CustomEvent('complete', { detail: { from, to, snippet: items[index].snippet } }));
  }

  function close() {
    found = null;
    list.hidden = true;
    list.replaceChildren();
  }

  function show() {
    if (!found?.items.length) return close();
    const items = found.items.slice(0, MAX_SHOWN);
    chosen = Math.min(chosen, items.length - 1);
    list.innerHTML = items.map(({ label, kind, name }, i) => {
      const hint = hintOf(kind, name);
      return `<li role="option" class="complete__item" data-i="${i}" aria-selected="${i === chosen}">`
        + `<code translate="no">${escapeHtml(label)}</code>${hint ? `<span>${escapeHtml(hint)}</span>` : ''}</li>`;
    }).join('');
    list.hidden = false;
    place();
  }

  // Under the cursor, or over it where there is no room below.
  function place() {
    if (!found || !input) return;
    const style = getComputedStyle(input);
    const before = input.value.slice(0, input.selectionStart);
    const line = before.split('\n').length - 1;
    const column = before.slice(before.lastIndexOf('\n') + 1).replaceAll('\t', '  ').length;
    const height = parseFloat(style.lineHeight);
    const left = parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft) + column * charWidth(style) - input.scrollLeft;
    const top = parseFloat(style.paddingTop) + (line + 1) * height - input.scrollTop;
    const box = input.getBoundingClientRect();
    const frame = list.offsetParent?.getBoundingClientRect() ?? box;
    const x = Math.max(0, Math.min(box.left - frame.left + left - 8, frame.width - list.offsetWidth));
    const below = box.top - frame.top + top + 4;
    const y = below + list.offsetHeight > frame.height ? below - height - 8 - list.offsetHeight : below;
    list.style.translate = `${Math.round(x)}px ${Math.round(Math.max(0, y))}px`;
  }

  list.addEventListener('pointerdown', (event) => {
    event.preventDefault(); // the code keeps the cursor
    const item = event.target.closest('[data-i]');
    if (item) accept(Number(item.dataset.i));
  });

  return { attach, update, close, place };
}

let measured = null;
function charWidth(style) {
  const font = `${style.fontSize} ${style.fontFamily}`;
  if (measured?.font !== font) {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = font;
    measured = { font, width: ctx.measureText('0'.repeat(10)).width / 10 };
  }
  return measured.width;
}

// --- what fits where the cursor is

const starts = (prefix) => (word) => word.toLowerCase().startsWith(prefix.toLowerCase());

// { from, to, items } or null. Exported for the tests.
export function suggest(code, cursor, files = [], { isCss = false } = {}) {
  const before = code.slice(0, cursor);
  if (isCss) {
    if (before.lastIndexOf('/*') > before.lastIndexOf('*/')) return null;
    return before.lastIndexOf('{') > before.lastIndexOf('}') ? inCss(before.slice(before.lastIndexOf('{') + 1), cursor) : null;
  }
  if (before.lastIndexOf('<!--') > before.lastIndexOf('-->')) return null; // in a comment
  let m;

  if ((m = /<!-{0,2}$/.exec(before))) {
    return result(m.index, cursor, [{ label: '<!-- -->', snippet: '<!-- | -->', kind: 'other', name: 'comment' }]);
  }
  if ((m = /<\/([a-z][\w-]*)?$/i.exec(before))) {
    const open = unclosed(before.slice(0, m.index)).filter(starts(m[1] ?? ''));
    return result(m.index, cursor, open.map((name) => ({ label: `</${name}>`, snippet: `</${name}>`, kind: 'tag', name })));
  }
  if ((m = /<([a-z][\w]*)?$/i.exec(before))) {
    const names = Object.keys(TAGS).filter(starts(m[1] ?? ''));
    return result(m.index, cursor, names.map((name) => ({ label: `<${name}>`, snippet: snippetOf(name), kind: 'tag', name })));
  }

  const tagAt = before.lastIndexOf('<');
  const tag = tagAt > before.lastIndexOf('>') && /^<([a-z][\w-]*)\s/i.exec(before.slice(tagAt));
  if (tag) return inTag(before.slice(tagAt), tag[1].toLowerCase(), cursor, files);

  const styleAt = before.search(/<style[^>]*>(?![^]*<\/style)[^]*$/i);
  if (styleAt >= 0) {
    const inside = before.slice(before.indexOf('>', styleAt) + 1);
    return inside.lastIndexOf('{') > inside.lastIndexOf('}') ? inCss(inside.slice(inside.lastIndexOf('{') + 1), cursor) : null;
  }
  return null;
}

function result(from, to, items) {
  return items.length ? { from, to, items } : null;
}

function snippetOf(name) {
  const { snippet, block } = TAGS[name];
  if (snippet) return snippet;
  return block ? `<${name}>\n  |\n</${name}>` : `<${name}>|</${name}>`;
}

// Inside <tag ...: its attributes, or what goes in one of them.
function inTag(text, name, cursor, files) {
  const quotes = text.match(/"/g)?.length ?? 0;
  if (quotes % 2) {
    const [, attribute, value] = /([\w-]+)\s*=\s*"([^"]*)$/.exec(text) ?? [];
    if (!attribute) return null;
    const key = attribute.toLowerCase();
    if (key === 'style') return inCss(value, cursor);
    const matches = name === 'link' && key === 'href' ? files.filter((file) => /\.css$/i.test(file)) : files;
    const options = ['href', 'src'].includes(key) ? (matches.length ? matches : files).filter((file) => file !== value) : VALUES[key] ?? [];
    const kind = ['href', 'src'].includes(key) ? 'file' : 'value';
    return result(cursor - value.length, cursor, options.filter(starts(value)).map((option) => ({ label: option, snippet: option, kind, name: option })));
  }
  const m = /\s([\w-]*)$/.exec(text);
  if (!m) return null;
  const there = new Set([...text.matchAll(/\s([\w-]+)(?==|\s|$)/g)].map(([, each]) => each.toLowerCase()));
  const names = [...(TAGS[name]?.attributes ?? []), ...EVERY_TAG].filter((each) => !there.has(each) || each === m[1]);
  return result(cursor - m[1].length, cursor, names.filter(starts(m[1])).map((each) => ({
    label: each, snippet: BARE.has(each) ? each : `${each}="|"`, kind: 'attribute', name: each,
  })));
}

// In a list of CSS declarations: a property, or a value for the one before the colon.
function inCss(text, cursor) {
  const declaration = text.slice(Math.max(text.lastIndexOf(';'), text.lastIndexOf('{')) + 1);
  const value = /([a-z-]+)\s*:\s*([^:]*)$/i.exec(declaration);
  if (value) {
    const options = (CSS[value[1].toLowerCase()] ?? []).filter((option) => starts(value[2])(option) && option !== value[2]);
    return result(cursor - value[2].length, cursor, options.map((option) => ({ label: option, snippet: option, kind: 'value', name: option })));
  }
  const m = /([a-z-]*)$/i.exec(declaration);
  if (declaration.trim() !== m[1]) return null;
  const names = Object.keys(CSS).filter((name) => starts(m[1])(name) && name !== m[1]);
  return result(cursor - m[1].length, cursor, names.map((name) => ({ label: name, snippet: `${name}: |;`, kind: 'css', name })));
}

// The tags opened before this point and not closed yet, the last first.
export function unclosed(code) {
  const open = [];
  const plain = code
    .replace(/<!--[^]*?(?:-->|$)/g, '')
    .replace(/<style[^>]*>[^]*?(<\/style\s*>|$)/gi, (_, end) => (end ? '' : '<style>'));
  for (const [, slash, tag] of plain.matchAll(/<(\/?)([a-z][\w-]*)/gi)) {
    const name = tag.toLowerCase();
    if (VOID.has(name)) continue;
    if (!slash) open.push(name);
    else if (open.includes(name)) open.length = open.lastIndexOf(name);
  }
  return [...new Set(open.reverse())];
}
