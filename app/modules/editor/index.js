// The code block. Everything else uses only the object returned here, so the
// textarea can become CodeMirror later without other modules noticing.

import { $, escapeHtml, isTouch } from '../../shared/scripts/dom.js';

export function createEditor(stage, { onInput }) {
  const input = $('.editor__input', stage);
  const mirror = $('.editor__code', stage);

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

  // insertText instead of setting .value keeps Ctrl+Z working.
  function insert(text) {
    if (!document.execCommand('insertText', false, text)) {
      input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
      input.dispatchEvent(new Event('input'));
    }
  }

  function load(code) {
    show(true);
    input.focus({ preventScroll: true });
    input.select();
    insert(code);
    input.setSelectionRange(0, 0);
    input.scrollTo(0, 0);
    if (isTouch) input.blur(); // keep the on-screen keyboard down
  }

  function show(visible) { stage.classList.toggle('is-hidden', !visible); }

  input.addEventListener('input', () => { paint(); onInput(); });
  input.addEventListener('scroll', followScroll);
  new ResizeObserver(followScroll).observe(input);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.shiftKey) return;
    event.preventDefault();
    insert('  ');
  });

  return {
    get code() { return input.value; },
    get isVisible() { return !stage.classList.contains('is-hidden'); },
    load,
    show,
    focus: () => input.focus({ preventScroll: true }),
    // First fill: nothing to undo back to.
    start(code) { input.value = code; paint(); },
  };
}
