// Floating prompt window for input([prompt]), built on the shared window module.
// Dynamically centers in the remaining screen space (moving live when the help
// sidebar opens or resizes) and grows taller when typed text wraps.

import { $ } from '../shared/scripts/dom.js';
import { createWindow } from '../shared/scripts/window.js';

const MIN_FIELD_HEIGHT = 44;

export function createAsk(form, { onAnswer }) {
  form.innerHTML = `
    <label class="window__head ask__prompt" for="ask-field" hidden></label>
    <div class="ask__row">
      <textarea class="ask__field" id="ask-field" rows="1" autocomplete="off" spellcheck="false" enterkeyhint="send"></textarea>
      <button class="button button--solid ask__send" type="submit">ok</button>
    </div>`;

  const label = $('.ask__prompt', form);
  const field = $('.ask__field', form);
  let maxWindowHeight = 320;

  function fitHeight(maxTotal = maxWindowHeight) {
    field.style.height = '0px';
    const headHeight = label.hidden ? 0 : label.offsetHeight;
    const limit = Math.max(MIN_FIELD_HEIGHT, maxTotal - headHeight - 4);
    const wanted = Math.max(MIN_FIELD_HEIGHT, field.scrollHeight);
    field.style.height = `${Math.min(wanted, limit)}px`;
    field.style.overflowY = wanted > limit ? 'auto' : 'hidden';
  }

  const win = createWindow(form, {
    maxWidth: 560,
    onLayout({ maxHeight }) {
      maxWindowHeight = maxHeight;
      fitHeight(maxHeight);
    },
  });

  field.addEventListener('input', () => {
    fitHeight();
    win.layout();
  });

  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  function open(prompt = '') {
    label.textContent = prompt;
    label.hidden = !prompt;
    field.value = '';
    win.open();
    field.focus({ preventScroll: true });
  }

  function close() {
    if (!win.isOpen) return;
    field.blur();
    win.close();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = field.value;
    close();
    onAnswer(value);
  });

  return { open, close };
}
