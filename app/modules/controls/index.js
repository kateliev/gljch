// Buttons, keys and the status line. Every key has a button, for phones.

import { $ } from '../../shared/scripts/dom.js';
import { setIcon } from '../../shared/icons/icons.js';

export function createControls(actions) {
  const status = $('#status');
  const mode = $('#mode');

  $('#run').onclick = actions.run;
  $('#stop').onclick = actions.stop;
  $('#mode').onclick = actions.toggleWild;
  $('#show-code').onclick = actions.toggleCode;
  $('#open-help').onclick = actions.toggleHelp;
  $('#fullscreen').onclick = toggleFullscreen;

  addEventListener('keydown', (event) => {
    const ctrl = event.ctrlKey || event.metaKey;
    let action = null;
    if (ctrl && event.key === 'Enter') action = actions.run;
    else if (event.key === 'Escape') action = actions.stop;
    else if (event.key === 'F1') action = actions.toggleHelp;
    else if (event.key === 'F2') action = actions.toggleWild;
    // .code, not .key: with a Bulgarian layout the same key types Х.
    else if (ctrl && event.shiftKey && event.code === 'KeyH') action = actions.toggleCode;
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

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) return;
    if (!leaving) actions.stop();
    leaving = false;
  });

  function setStatus(text, kind = '') {
    status.textContent = status.title = text;
    status.dataset.kind = kind;
  }

  function setWild(on) {
    mode.classList.toggle('is-wild', on);
    mode.setAttribute('aria-pressed', on);
    setIcon($('[data-icon]', mode), on ? 'wild' : 'safe');
    $('.button__label', mode).textContent = on ? 'wild' : 'safe';
  }

  return { setStatus, setWild };
}
