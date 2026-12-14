// Mouse, fingers and keys, from the page into the shared memory.

import { MAX_KEYS, MAX_TOUCHES } from './layout.js';
import { keyToNumber } from './keys.js';

const TAP_MS = 300; // longer is holding, not tapping
const TAP_PX = 14; // further is drawing
const REACTS = 'button, input, textarea, a, [role="separator"]'; // touching these is for them, not for the program

// isRunning(): whether a program is there to get the keys
export function listenToInput(memory, { isRunning }) {
  const fingers = new Map(); // pointer: { slot, x, y, at }
  const keys = new Map(); // physical key: slot

  // --- mouse and fingers

  function place(array, index, event) {
    array[index] = event.clientX / innerWidth;
    array[index + 1] = event.clientY / innerHeight;
  }

  function down(event) {
    if (event.isPrimary) {
      place(memory.mouse, 0, event);
      memory.mouse[2] = 1;
    }
    const slot = memory.touchIds.indexOf(0);
    if (slot < 0 || fingers.has(event.pointerId)) return;
    place(memory.touches, slot * 2, event);
    memory.touchIds[slot] = unusedId();
    fingers.set(event.pointerId, { slot, x: event.clientX, y: event.clientY, at: event.timeStamp });
  }

  function move(event) {
    if (event.isPrimary) place(memory.mouse, 0, event);
    const finger = fingers.get(event.pointerId);
    if (finger) place(memory.touches, finger.slot * 2, event);
  }

  function up(event) {
    if (event.isPrimary) memory.mouse[2] = 0;
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    fingers.delete(event.pointerId);
    memory.touchIds[finger.slot] = 0;
    const isTap = event.type === 'pointerup'
      && event.timeStamp - finger.at < TAP_MS
      && Math.hypot(event.clientX - finger.x, event.clientY - finger.y) < TAP_PX
      && !event.target.closest?.(REACTS);
    if (isTap) Atomics.add(memory.taps, 0, 1);
  }

  // The lowest number no other finger has, so that the first finger is always 1.
  function unusedId() {
    for (let id = 1; ; id++) if (!memory.touchIds.includes(id)) return id;
  }

  const options = { capture: true, passive: true };
  addEventListener('pointerdown', down, options);
  addEventListener('pointermove', move, options);
  addEventListener('pointerup', up, options);
  addEventListener('pointercancel', up, options);

  // --- keys

  addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.key === 'Escape') return; // Esc is never the program's
    if (event.target.closest?.('input, textarea')) return; // somebody is typing
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = keyToNumber(event.key);
    if (!key) return;
    hold(event);
    memory.lastKey[0] = key;
    Atomics.add(memory.keyPresses, 0, 1);
    // Or the page scrolls, and Firefox starts to search.
    if (isRunning() && event.key !== 'Tab' && !event.target.closest?.(REACTS)) event.preventDefault();
  });
  addEventListener('keyup', (event) => {
    const slot = keys.get(event.code);
    if (slot === undefined) return;
    memory.heldKeys.fill(0, slot * 2, slot * 2 + 2);
    keys.delete(event.code);
  });

  function hold({ key, code }) {
    if (keys.has(code)) return;
    const slot = [...Array(MAX_KEYS).keys()].find((i) => !memory.heldKeys[i * 2]);
    if (slot === undefined) return;
    memory.heldKeys[slot * 2] = keyToNumber(key.toLowerCase());
    // With a Bulgarian layout the A key types а, but it is still the A key.
    memory.heldKeys[slot * 2 + 1] = keyToNumber(/^(?:Key|Digit)(.)$/.exec(code)?.[1].toLowerCase() ?? '');
    keys.set(code, slot);
  }

  // What is let go of somewhere else never gets here.
  function letGo() {
    memory.heldKeys.fill(0);
    memory.touchIds.fill(0, 0, MAX_TOUCHES);
    memory.mouse[2] = 0;
    keys.clear();
    fingers.clear();
  }
  function syncVisibility() {
    const hidden = document.hidden ? 1 : 0;
    Atomics.store(memory.pageHidden, 0, hidden);
    if (!hidden && globalThis.crossOriginIsolated) Atomics.notify(memory.pageHidden, 0);
    if (hidden) letGo();
  }
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();
}
