// gljch on a phone. The picture has the whole screen and the code stays out of
// sight, until somebody presses the brake.
//
// One of three things is on the screen: the start screen, the picture, or the
// code with everything that belongs to it.

import { $ } from '../shared/scripts/dom.js';
import { setIcon } from '../shared/icons/icons.js';
import { createWakeLock } from './wake-lock.js';
import { listenToTaps } from './taps.js';

const NOTE_MS = 4000;
const HINTED = 'gljch.home-screen-hint';

// texts: content/phone.js. onCode(isVisible) shows or hides the editor.
export function createPhone({ start, brake, note }, { texts, onStart, onBrake, onCode }) {
  const wakeLock = createWakeLock();
  let isRunning = false;
  let view = null;
  let timer = 0;
  let hint = null;

  $('.start__label', start).textContent = texts.wait;
  $('.start__code', start).textContent = texts.code;

  function show(next) {
    view = next;
    document.body.classList.toggle('is-playing', view !== 'code');
    start.hidden = view !== 'start';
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

  // The first thing on the screen. Browsers only answer to a tap: without one
  // there is no sound, no camera and no full screen.
  // wants: what the program is going to ask for, in words, or ''
  function showStart(name, wants) {
    $('.start__name', start).textContent = name;
    $('.start__wants', start).textContent = wants && texts.wants(wants);
    show('start');
  }

  // isReady: whether programs can run here at all
  function setReady(isReady) {
    $('.start__label', start).textContent = isReady ? texts.start : texts.tooOld;
    start.classList.toggle('is-ready', isReady);
    $('.start__button', start).disabled = !isReady;
    hint ??= isReady && shouldHint() ? texts.hint : '';
    $('.start__hint', start).textContent = hint;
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
    if (view !== 'start') show(view === 'code' ? 'picture' : 'code');
  }

  $('.start__button', start).onclick = onStart;
  $('.start__code', start).onclick = () => show('code');
  brake.onclick = onBrake;
  listenToTaps((fingers) => {
    if (fingers >= 3 && view !== 'start') onBrake();
    if (fingers === 2 && (view === 'picture' || isRunning)) toggleCode();
  });

  setRunning(false);
  return {
    setReady,
    setRunning,
    showStart,
    showPicture: () => show('picture'),
    showCode: () => show('code'),
    toggleCode,
    say,
    get isWaiting() { return view === 'start'; },
  };
}

// Safari has no full screen on an iPhone, except for a page on the home screen.
// Said once.
function shouldHint() {
  if (navigator.standalone !== false || document.fullscreenEnabled) return false;
  try {
    if (localStorage.getItem(HINTED)) return false;
    localStorage.setItem(HINTED, '1');
  } catch { /* then it is said again */ }
  return true;
}
