// gljch on a phone. The picture has the whole screen and the code stays out of
// sight, until somebody presses the brake.
//
// It opens with the code, like everywhere else: nothing runs until somebody
// presses Run.

import { setIcon } from '../shared/icons/icons.js';
import { createWakeLock } from './wake-lock.js';
import { listenToTaps } from './taps.js';

const NOTE_MS = 4000;

// texts: content/phone.js. onCode(isVisible) shows or hides the editor.
export function createPhone({ brake, note }, { texts, onBrake, onCode }) {
  const wakeLock = createWakeLock();
  let isRunning = false;
  let view = 'code'; // or 'picture'
  let timer = 0;

  function show(next) {
    view = next;
    document.body.classList.toggle('is-playing', view !== 'code');
    brake.hidden = view !== 'picture';
    if (view === 'code') note.hidden = true;
    onCode(view === 'code');
  }

  function setRunning(running) {
    isRunning = running;
    wakeLock.hold(running);
    setIcon(brake.firstElementChild, running ? 'stop' : 'code');
    brake.title = running ? texts.brake : texts.over;
    brake.setAttribute('aria-label', brake.title);
  }

  // For a few seconds, over the picture: the status line is out of sight.
  function say(text) {
    if (view !== 'picture') return;
    note.textContent = text;
    note.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { note.hidden = true; }, NOTE_MS);
  }

  function toggleCode() {
    show(view === 'code' ? 'picture' : 'code');
  }

  brake.onclick = onBrake;
  listenToTaps((fingers) => {
    if (fingers >= 3) onBrake();
    if (fingers === 2 && (view === 'picture' || isRunning)) toggleCode();
  });

  setRunning(false);
  return {
    setRunning,
    showPicture: () => show('picture'),
    showCode: () => show('code'),
    toggleCode,
    say,
  };
}
