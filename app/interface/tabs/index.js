// The open programs, and the row of tabs that shows them. Each tab is a program
// of its own.
//
// A program is { name, code, saved, isSample, page }: `saved` is the code as it
// was last saved or loaded, and a sample is an example or a new tab, which makes
// way for the next one as long as nobody has changed it or is running it.

import { $, isTouch } from '../shared/scripts/dom.js';
import { drawIcons } from '../shared/icons/icons.js';
import * as storage from './storage.js';

const REMEMBER_DELAY_MS = 400;

// storageKey: where they are remembered, so that two gljch pages keep tabs of their own
export function createTabs(strip, { editor, onClose, onProblem, storageKey }) {
  const row = $('.tabs__row', strip);
  const back = $('.tabs__more--back', strip.parentElement);
  const next = $('.tabs__more--next', strip.parentElement);
  const newButton = $('.tabs__new', strip);
  const programs = [];
  let current = null;
  let running = null;
  let lastClosed = null;

  // --- opening and closing

  function add({ name, code = '', saved = code, isSample = false }) {
    const program = { name: cleanName(name), saved, isSample, page: editor.createPage(code), get code() { return this.page.code; } };
    program.tab = createTab(program);
    place(program, programs.length);
    return program;
  }

  function place(program, index) {
    row.insertBefore(program.tab, programs[index]?.tab ?? newButton);
    programs.splice(index, 0, program);
  }

  function open(program) {
    if (!program) return;
    commitName();
    current = program;
    editor.openPage(program.page);
    editor.show(true);
    for (const each of programs) refresh(each);
    reveal(program.tab);
    if (!isTouch) editor.focus();
    remember();
  }

  // Opens a program in a tab of its own. Unless asked for a new tab, the one in
  // front makes way if it is a sample nobody has changed or run.
  function openNew(details, { makeWay = true } = {}) {
    const inTheWay = makeWay && current?.isSample && current !== running && !isChanged(current) ? current : null;
    const program = add(details);
    if (inTheWay) take(inTheWay);
    open(program);
    return program;
  }

  function openBlank() { openNew({ name: unusedName('program'), isSample: true }, { makeWay: false }); }

  // An example that is still open as it was is not opened twice.
  function openSample({ file, code }, { makeWay = true } = {}) {
    const same = programs.find((program) => program.isSample && program.name === file && program.code === code);
    if (same) {
      open(same);
      return same;
    }
    return openNew({ name: unusedName(file.replace(/\.js$/, '')), code, isSample: true }, { makeWay });
  }

  function select(program) {
    if (program && programs.includes(program) && program !== current) open(program);
  }

  // Drops a sample tab that nobody has touched or run, such as a basics cursor step's.
  function dropSample(program) {
    if (!program || !programs.includes(program)) return;
    if (!program.isSample || program === running || isChanged(program) || programs.length <= 1) return;
    const index = take(program);
    if (program === current) {
      current = null;
      open(programs[Math.min(index, programs.length - 1)]);
    }
    remember();
  }

  function take(program) {
    const index = programs.indexOf(program);
    programs.splice(index, 1);
    program.tab.remove();
    program.page.remove();
    return index;
  }

  function close(program) {
    const index = take(program);
    lastClosed = { program, index };
    if (!programs.length) add({ name: unusedName('program'), isSample: true });
    if (program === current) {
      current = null;
      open(programs[Math.min(index, programs.length - 1)]);
    }
    remember();
    onClose(program);
  }

  function reopen() {
    if (!lastClosed) return;
    const { program, index } = lastClosed;
    lastClosed = null;
    place(program, Math.min(index, programs.length));
    program.page.attach();
    open(program);
  }

  // --- names

  function unusedName(base) {
    const names = new Set(programs.map(({ name }) => name));
    for (let n = 1; ; n++) {
      const name = n === 1 ? `${base}.js` : `${base}-${n}.js`;
      if (!names.has(name)) return name;
    }
  }

  // A name still being typed counts.
  function commitName() {
    if (document.activeElement?.matches('.tab__name')) document.activeElement.blur();
  }

  function rename(program, text) {
    program.name = cleanName(text, program.name);
    refresh(program);
    remember();
  }

  // --- what a tab shows

  function createTab(program) {
    const tab = document.createElement('div');
    tab.className = 'ear tab';
    tab.innerHTML = `
      <span class="tab__running" title="Running"><i data-icon="run"></i></span>
      <input class="tab__name" maxlength="60" spellcheck="false" autocomplete="off">
      <span class="tab__changed" title="Not saved to a file"></span>
      <button class="tab__close"><i data-icon="close"></i></button>`;
    drawIcons(tab);

    const name = $('.tab__name', tab);
    name.oninput = () => fit(name);
    name.onchange = () => rename(program, name.value);
    name.onkeydown = (event) => {
      if (event.key !== 'Enter' || event.ctrlKey || event.metaKey) return;
      event.preventDefault(); // or the code gets the new line
      if (program !== current) return open(program);
      name.blur();
      editor.focus();
    };
    $('.tab__close', tab).onclick = (event) => { event.stopPropagation(); close(program); };
    tab.onclick = () => { if (program !== current) open(program); };
    tab.onauxclick = (event) => { if (event.button === 1) close(program); };
    return tab;
  }

  function refresh(program) {
    const { tab } = program;
    const isOpen = program === current;
    tab.classList.toggle('is-open', isOpen);
    tab.classList.toggle('is-running', program === running);
    tab.classList.toggle('is-changed', isChanged(program));
    const name = $('.tab__name', tab);
    name.value = program.name;
    name.readOnly = !isOpen;
    if (isOpen) name.removeAttribute('translate');
    else name.setAttribute('translate', 'no');
    name.title = isOpen ? 'Click to rename' : program.name;
    name.setAttribute('aria-label', isOpen ? 'Program name' : `Open ${program.name}`);
    $('.tab__close', tab).setAttribute('aria-label', `Close ${program.name}`);
    fit(name);
  }

  // A name is as wide as its letters, which are all the same width.
  function fit(name) { name.style.width = `${Math.max(name.value.length, 4) + 0.5}ch`; }

  // Scrolls a tab into sight, clear of the arrows.
  function reveal(tab) {
    const margin = strip.scrollWidth > strip.clientWidth ? back.offsetWidth || 48 : 0;
    const left = tab.offsetLeft - margin;
    const isLast = tab === programs.at(-1).tab; // then the + after it, too
    const right = isLast ? strip.scrollWidth : tab.offsetLeft + tab.offsetWidth + margin;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
  }

  // An arrow at each end where there are more tabs than fit.
  function showArrows() {
    const end = strip.scrollWidth - strip.clientWidth;
    back.hidden = strip.scrollLeft < 1;
    next.hidden = strip.scrollLeft > end - 1;
  }

  const page = (direction) => strip.scrollBy({ left: direction * strip.clientWidth * 0.6, behavior: 'smooth' });
  back.onclick = () => page(-1);
  next.onclick = () => page(1);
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
      storage.write(storageKey, {
        active: programs.indexOf(current),
        programs: programs.map(({ name, code, saved, isSample }) => ({ name, code, saved, isSample })),
      });
    } catch {
      onProblem('this browser cannot remember your tabs, save them as files');
    }
  }

  addEventListener('pagehide', () => {
    commitName();
    rememberNow();
  });

  // Says whether there was anything to bring back.
  function restore() {
    const state = storage.read(storageKey);
    if (!state) return false;
    state.programs.forEach(add);
    open(programs[state.active]);
    return true;
  }

  newButton.onclick = openBlank;
  strip.addEventListener('wheel', (event) => { strip.scrollLeft += event.deltaY; }, { passive: true });

  return {
    get current() { return current; },
    open: (index) => open(programs[index]),
    openNew,
    openBlank,
    openSample,
    select,
    dropSample,
    closeCurrent() { if (current) close(current); },
    reopen,
    restore,
    commitName,
    changed() {
      if (current) current.tab.classList.toggle('is-changed', isChanged(current));
      remember();
    },
    setRunning(program) {
      running = program;
      for (const each of programs) refresh(each);
    },
    setSaved(program, name, code) {
      Object.assign(program, { name, saved: code, isSample: false });
      refresh(program);
      remember();
    },
  };
}

const isChanged = ({ code, saved }) => code !== saved;

// What can be a file name.
function cleanName(text, fallback = 'program.js') {
  const clean = text.replace(/[\\/:*?"<>|]/g, '').trim();
  if (!clean) return fallback;
  return /\.\w+$/.test(clean) ? clean : `${clean}.js`;
}
