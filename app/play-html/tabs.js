// The files of the site, one tab each, like gljch's tabs (interface/tabs/):
// pages to write, and pictures. A tab's name is the file's name, and what
// links and <img src> use.
//
// A file is { name, code, saved, isSample, page }, and a picture also has
// { kind: 'picture', blob }. Only the pages are remembered here, in
// localStorage; site.js keeps the pictures.

import { $, isTouch } from '../interface/shared/scripts/dom.js';
import { drawIcons } from './icons.js';

const KEY = 'play-html.tabs';
const REMEMBER_DELAY_MS = 400;

export const pageTemplate = (title) => `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
    body { background: black; color: white; }
  </style>
</head>
<body>

</body>
</html>
`;

export function createTabs(strip, { editor, onOpen, onChange, onClose, onNew, onProblem }) {
  const row = $('.tabs__row', strip);
  const back = $('.tabs__more--back', strip.parentElement);
  const next = $('.tabs__more--next', strip.parentElement);
  const newButton = $('.tabs__new', strip);
  const files = [];
  let current = null;
  let lastClosed = null;

  // --- opening and closing

  function add({ name, code = '', saved = code, isSample = false, kind = 'page', blob = null }) {
    const clean = unusedName(cleanName(name, 'page.html', kind === 'picture' ? '.png' : '.html'));
    const file = kind === 'picture'
      ? { name: clean, kind, blob, saved: '', isSample: false, code: '', page: editor.createPicture(URL.createObjectURL(blob), clean) }
      : { name: clean, kind, saved, isSample, page: editor.createPage(code, clean), get code() { return this.page.code; } };
    file.tab = createTab(file);
    place(file, files.length);
    onChange(file);
    return file;
  }

  function place(file, index) {
    row.insertBefore(file.tab, files[index]?.tab ?? newButton);
    files.splice(index, 0, file);
  }

  function open(file, { showCode = true } = {}) {
    if (!file) return;
    commitName();
    current = file;
    editor.openPage(file.page);
    if (showCode) editor.show(true);
    for (const each of files) refresh(each);
    reveal(file.tab);
    if (showCode && !isTouch) editor.focus();
    remember();
    onOpen(file);
  }

  // Opens a file in a tab of its own. Unless asked for a new tab, the one in
  // front makes way if it is a sample nobody has changed.
  function openNew(details, { makeWay = true } = {}) {
    const inTheWay = makeWay && current?.isSample && !isChanged(current) ? current : null;
    if (inTheWay) take(inTheWay); // first, so that its name is free
    const file = add(details);
    open(file);
    return file;
  }

  // A new page, numbered: page2.html, page3.html. The first is index.html,
  // the page a website opens with. If a missing page was asked for, use its name.
  function openBlank(wanted = null, code = null) {
    const names = new Set(files.map(({ name }) => name));
    const chosen = typeof wanted === 'string' && wanted ? cleanName(wanted) : null;
    let name = chosen && !names.has(chosen) ? chosen : 'index.html';
    for (let n = 2; names.has(name); n++) name = `page${n}.html`;
    return openNew({ name, code: code ?? pageTemplate(name.replace(/\.html?$/i, '')), isSample: !chosen }, { makeWay: false });
  }

  // An example (or a shared link) is a few files: they all open, and the chosen
  // one is in front. Its links use its own names, so a name that is taken by a
  // changed file is said out loud.
  function openSample(sources, { isSample = true, active = 0 } = {}) {
    const clashes = [];
    const opened = sources.map(({ name, code }) => {
      const same = files.find((file) => file.name === name);
      if (same && same.code === code) return same;
      if (same && same.isSample && !isChanged(same)) take(same);
      else if (same) clashes.push(name);
      return add({ name, code, isSample });
    });
    open(opened[active] ?? opened[0]);
    return clashes;
  }

  function take(file) {
    const index = files.indexOf(file);
    files.splice(index, 1);
    file.tab.remove();
    file.page.remove();
    return index;
  }

  function close(file) {
    const index = take(file);
    lastClosed = { file, index };
    if (!files.length) openBlank();
    if (file === current) {
      current = null;
      open(files[Math.min(index, files.length - 1)]);
    }
    remember();
    onClose(file);
  }

  function reopen() {
    if (!lastClosed) return;
    const { file, index } = lastClosed;
    lastClosed = null;
    file.name = unusedName(file.name);
    place(file, Math.min(index, files.length));
    file.page.attach();
    onChange(file);
    open(file);
  }

  // --- names

  // The name itself if it is free, or with a number: about-2.html.
  function unusedName(name, except = null) {
    const names = new Set(files.filter((file) => file !== except).map((file) => file.name));
    if (!names.has(name)) return name;
    const [, base, extension] = /^(.*?)(\.\w+)?$/.exec(name);
    for (let n = 2; ; n++) {
      const each = `${base}-${n}${extension ?? ''}`;
      if (!names.has(each)) return each;
    }
  }

  function commitName() {
    if (document.activeElement?.matches('.tab__name')) document.activeElement.blur();
  }

  function rename(file, text) {
    const before = file.name;
    file.name = unusedName(cleanName(text, before, file.kind === 'picture' ? before.match(/\.\w+$/)?.[0] : '.html'), file);
    file.page.rename?.(file.name);
    refresh(file);
    remember();
    if (file.name !== before) onChange(file, before);
  }

  // --- what a tab shows

  function createTab(file) {
    const tab = document.createElement('div');
    tab.className = `ear tab${file.kind === 'picture' ? ' tab--picture' : ''}`;
    tab.innerHTML = `
      ${file.kind === 'picture' ? '<i data-icon="picture"></i>' : ''}
      <input class="tab__name" maxlength="60" spellcheck="false" autocomplete="off">
      <span class="tab__changed" title="Not saved to a file"></span>
      <button class="tab__close"><i data-icon="close"></i></button>`;
    drawIcons(tab);

    const name = $('.tab__name', tab);
    name.oninput = () => fit(name);
    name.onchange = () => rename(file, name.value);
    name.onkeydown = (event) => {
      if (event.key !== 'Enter' || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (file !== current) return open(file);
      name.blur();
      editor.focus();
    };
    $('.tab__close', tab).onclick = (event) => { event.stopPropagation(); close(file); };
    tab.onclick = () => { if (file !== current) open(file); };
    tab.onauxclick = (event) => { if (event.button === 1) close(file); };
    return tab;
  }

  function refresh(file) {
    const { tab } = file;
    const isOpen = file === current;
    tab.classList.toggle('is-open', isOpen);
    tab.classList.toggle('is-changed', isChanged(file));
    const name = $('.tab__name', tab);
    name.value = file.name;
    name.readOnly = !isOpen;
    name.setAttribute('translate', 'no');
    name.title = isOpen ? 'Click to rename: links use this name' : file.name;
    name.setAttribute('aria-label', isOpen ? 'File name' : `Open ${file.name}`);
    $('.tab__close', tab).setAttribute('aria-label', `Close ${file.name}`);
    fit(name);
  }

  function fit(name) { name.style.width = `${Math.max(name.value.length, 4) + 0.5}ch`; }

  function reveal(tab) {
    const margin = strip.scrollWidth > strip.clientWidth ? back.offsetWidth || 48 : 0;
    const left = tab.offsetLeft - margin;
    const isLast = tab === files.at(-1).tab;
    const right = isLast ? strip.scrollWidth : tab.offsetLeft + tab.offsetWidth + margin;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
  }

  function showArrows() {
    const end = strip.scrollWidth - strip.clientWidth;
    back.hidden = strip.scrollLeft < 1;
    next.hidden = strip.scrollLeft > end - 1;
  }

  const scroll = (direction) => strip.scrollBy({ left: direction * strip.clientWidth * 0.6, behavior: 'smooth' });
  back.onclick = () => scroll(-1);
  next.onclick = () => scroll(1);
  strip.addEventListener('scroll', showArrows, { passive: true });
  new ResizeObserver(showArrows).observe(row);
  new ResizeObserver(showArrows).observe(strip);

  // --- remembering

  let timer = null;

  function remember() {
    clearTimeout(timer);
    timer = setTimeout(rememberNow, REMEMBER_DELAY_MS);
  }

  function rememberNow() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    try {
      localStorage.setItem(KEY, JSON.stringify({
        active: files.indexOf(current),
        files: files.map(({ name, kind, code, saved, isSample }) => (kind === 'picture' ? { name, kind } : { name, code, saved, isSample })),
      }));
    } catch {
      onProblem('this browser cannot remember your pages, save the site as a file');
    }
  }

  addEventListener('pagehide', () => {
    commitName();
    rememberNow();
  });

  // pictureOf(name): its Blob, or null. Says whether there was anything to bring back.
  async function restore(pictureOf) {
    let state = null;
    try { state = JSON.parse(localStorage.getItem(KEY)); } catch { /* nothing that makes sense */ }
    if (!Array.isArray(state?.files)) return false;
    const active = state.files[state.active];
    let front = null;
    for (const each of state.files) {
      let file = null;
      if (each.kind === 'picture') {
        const blob = await pictureOf(each.name);
        if (blob) file = add({ name: each.name, kind: 'picture', blob });
      } else if (typeof each.name === 'string' && typeof each.code === 'string') file = add(each);
      if (each === active) front = file;
    }
    if (!files.length) return false;
    open(front ?? files[0]);
    return true;
  }

  newButton.onclick = () => (onNew ? onNew() : openBlank());
  strip.addEventListener('wheel', (event) => { strip.scrollLeft += event.deltaY; }, { passive: true });

  return {
    get current() { return current; },
    get files() { return files; },
    find: (name) => files.find((file) => file.name === name),
    add,
    open: (index, options) => open(typeof index === 'number' ? files[index] : index, options),
    openNew,
    openBlank,
    openSample,
    closeCurrent() { if (current) close(current); },
    reopen,
    restore,
    commitName,
    changed() {
      if (current) current.tab.classList.toggle('is-changed', isChanged(current));
      remember();
    },
    setSaved(file) {
      Object.assign(file, { saved: file.code, isSample: false });
      refresh(file);
      remember();
    },
  };
}

const isChanged = ({ code, saved }) => code !== saved;

// What can be a file name, and a web address: folders are fine, a way out of
// the site is not.
export function cleanName(text, fallback = 'page.html', extension = '.html') {
  const clean = text.replace(/[\\:*?"<>|#%]/g, '').split('/').filter((part) => part && part !== '.' && part !== '..').join('/').trim();
  if (!clean) return fallback;
  return /\.\w+$/.test(clean) ? clean : `${clean}${extension}`;
}
