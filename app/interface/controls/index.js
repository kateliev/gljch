// Buttons, keys and the status line. Every key has a button, for phones.

import { $ } from '../shared/scripts/dom.js';
import { glyph } from '../shared/icons/icons.js';

export function createControls(actions) {
  const status = $('#status');
  const overwrite = $('#overwrite');

  $('#run').onclick = actions.run;
  $('#stop').onclick = actions.stop;
  $('#logo').onclick = actions.stop;
  $('#save').onclick = actions.save;
  $('#load').onclick = actions.load;
  overwrite.onclick = actions.toggleOverwrite;
  $('#show-code').onclick = actions.toggleCode;
  $('#open-help').onclick = actions.toggleHelp;
  $('#open-simulator').onclick = actions.toggleSimulator;
  $('#capture').onclick = actions.capture;
  for (const [id, action] of [['link', actions.copyLink], ['send', actions.sendToPhone], ['tape', actions.openTape]]) {
    const button = $(`#${id}`); // a page may leave these out
    if (button) button.onclick = action;
  }
  $('#picture').onclick = actions.openPicture;
  $('#hand').onclick = actions.toggleHand;
  const grid = $('#grid-button'); // only where the page has the rulers and grid
  if (grid) grid.onclick = actions.toggleGrid;
  $('#fullscreen').onclick = toggleFullscreen;

  // On a small screen some buttons are behind this one: options.css. A press
  // anywhere else puts them away again.
  const options = $('#options');
  const opener = $('#open-options');

  function toggleOptions(open) {
    opener.setAttribute('aria-expanded', options.classList.toggle('is-open', open));
  }

  opener.onclick = () => toggleOptions();
  addEventListener('pointerdown', ({ target }) => {
    if (!target.closest?.('#options, #open-options')) toggleOptions(false);
  }, { capture: true, passive: true });

  addEventListener('keydown', (event) => {
    const ctrl = event.ctrlKey || event.metaKey;
    let action = null;
    if (ctrl && event.key === 'Enter') action = actions.run;
    else if (event.key === 'Escape') action = actions.stop;
    else if (event.key === 'F1') action = actions.toggleHelp;
    else if (event.key === 'F2') action = actions.toggleOverwrite;
    // .code, not .key: with a Bulgarian layout the same key types Х.
    else if (ctrl && event.shiftKey && event.code === 'KeyH') action = actions.toggleCode;
    else if (ctrl && !event.shiftKey && event.code === 'KeyS') action = actions.save;
    else if (ctrl && !event.shiftKey && event.code === 'KeyO') action = actions.load;
    // Browsers keep Ctrl for their own tabs.
    else if (event.altKey && !ctrl && /^Digit[1-9]$/.test(event.code)) action = () => actions.openTab(event.code.at(-1) - 1);
    else if (event.altKey && !ctrl && event.code === 'KeyN') action = actions.newTab;
    else if (event.altKey && !ctrl && event.code === 'KeyW') action = actions.closeTab;
    else if (event.altKey && !ctrl && event.code === 'KeyC') action = actions.capture; // a fake crash covers the button
    else if (event.altKey && !ctrl && event.code === 'KeyG') action = actions.toggleGrid;
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) action();
  });

  // In full screen the browser takes Esc for itself. Ask for it where that is
  // possible; elsewhere, leaving full screen counts as Esc.
  let leaving = false;

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        leaving = true;
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
        await navigator.keyboard?.lock?.(['Escape']);
      }
    } catch {
      leaving = false;
      setStatus('full screen is not allowed here');
    }
  }

  $('#fullscreen').hidden = !document.fullscreenEnabled;

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) return;
    if (!leaving) actions.stop();
    leaving = false;
  });

  // button: { label, onClick }, for something the user may want to do about it
  // The text is inside a part of its own: that part can scroll, and the status
  // keeps its line (lines.css).
  function setStatus(text, kind = '', button = null) {
    const inside = document.createElement('span');
    inside.className = 'status__text';
    inside.textContent = status.title = text;
    status.replaceChildren(inside);
    status.dataset.kind = kind;
    if (kind === 'error') {
      const icon = document.createElement('i');
      icon.className = 'icon status__icon';
      icon.dataset.glyph = glyph('warning'); // drawn by CSS: the status text stays only the message
      icon.setAttribute('aria-hidden', 'true');
      status.prepend(icon);
    }
    if (!button) return;
    const element = document.createElement('button');
    element.className = 'status__button';
    element.textContent = button.label;
    element.onclick = button.onClick;
    inside.append(' ', element);
  }

  function setOverwrite(on) {
    overwrite.classList.toggle('is-on', on);
    overwrite.setAttribute('aria-pressed', on);
  }

  // The logo shows that it can stop something.
  function setHand(on) {
    const hand = $('#hand');
    hand.classList.toggle('is-on', on);
    hand.setAttribute('aria-pressed', on);
  }

  function setGrid(on) {
    grid.classList.toggle('is-on', on);
    grid.setAttribute('aria-pressed', on);
  }

  function setRunning(isRunning) {
    $('#logo').classList.toggle('is-running', isRunning);
  }

  return { setStatus, setRunning, setOverwrite, setHand, setGrid, toggleFullscreen };
}
