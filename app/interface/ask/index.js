// Floating input bar for input([prompt]). Sits above the bottom bar on phones
// and rises above the virtual keyboard using visualViewport.

import { $ } from '../shared/scripts/dom.js';

export function createAsk(form, { onAnswer }) {
  form.innerHTML = `
    <label class="ask__prompt" for="ask-field" hidden></label>
    <input class="ask__field" id="ask-field" type="text" autocomplete="off" spellcheck="false" enterkeyhint="send">
    <button class="button button--solid ask__send" type="submit">ok</button>`;

  const label = $('.ask__prompt', form);
  const field = $('.ask__field', form);

  function position() {
    if (form.hidden || !window.visualViewport) return;
    const { height, offsetTop } = window.visualViewport;
    const keyboard = Math.max(0, Math.round(window.innerHeight - height - offsetTop));
    form.style.setProperty('--ask-keyboard', `${keyboard}px`);
  }

  window.visualViewport?.addEventListener('resize', position);
  window.visualViewport?.addEventListener('scroll', position);

  function open(prompt = '') {
    label.textContent = prompt;
    label.hidden = !prompt;
    field.value = '';
    form.hidden = false;
    position();
    field.focus({ preventScroll: true });
  }

  function close() {
    if (form.hidden) return;
    form.hidden = true;
    field.blur();
    form.style.removeProperty('--ask-keyboard');
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = field.value;
    close();
    onAnswer(value);
  });

  return { open, close };
}
