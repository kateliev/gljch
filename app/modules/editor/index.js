// The code block. It holds one page for each open program, and shows one at a
// time. Pages stay alive while hidden, so each keeps its own undo, cursor and
// scroll position.
//
// Everything else uses only the objects returned here, so the textarea can
// become CodeMirror later without other modules noticing.

import { $, escapeHtml } from '../../shared/scripts/dom.js';
import { addHistory } from './history.js';

export function createEditor(stage, { onInput }) {
  const frame = $('.editor', stage);
  let current = null;

  function show(visible) { stage.classList.toggle('is-hidden', !visible); }

  function openPage(page) {
    current?.element.classList.remove('is-open');
    current = page;
    current.element.classList.add('is-open');
  }

  return {
    createPage: (code) => createPage(frame, code, onInput),
    openPage,
    show,
    get isVisible() { return !stage.classList.contains('is-hidden'); },
    focus: () => current?.focus(),
  };
}

function createPage(frame, code, onInput) {
  const element = document.createElement('div');
  element.className = 'editor__page';
  element.innerHTML = `
    <pre class="editor__code" aria-hidden="true"></pre>
    <textarea class="editor__input" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" wrap="off" aria-label="Code"></textarea>`;
  const input = $('.editor__input', element);
  const mirror = $('.editor__code', element);

  function paint() {
    mirror.innerHTML = input.value
      .split('\n')
      .map((line) => (line ? `<span>${escapeHtml(line)}</span>` : ''))
      .join('\n') + '\n';
    followScroll();
  }

  function followScroll() {
    mirror.scrollTop = input.scrollTop;
    mirror.scrollLeft = input.scrollLeft;
  }

  function insert(text) {
    input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
    input.dispatchEvent(new Event('input'));
  }

  input.addEventListener('input', () => { paint(); onInput(); });
  input.addEventListener('scroll', followScroll);
  new ResizeObserver(followScroll).observe(input);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.shiftKey) return;
    event.preventDefault();
    insert('  ');
  });

  const page = {
    element,
    get code() { return input.value; },
    focus: () => input.focus({ preventScroll: true }),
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
