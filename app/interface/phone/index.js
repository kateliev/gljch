// What only phones do. The page is the same as everywhere else: running a program
// hides nothing, and Screen overwrite decides what covers what.

import { createWakeLock } from './wake-lock.js';
import { listenToTaps } from './taps.js';

// onBrake(): three fingers. onPeek(): two, to see the code or the picture.
export function createPhone({ onBrake, onPeek }) {
  const wakeLock = createWakeLock();

  listenToTaps((fingers) => {
    if (fingers >= 3) onBrake();
    if (fingers === 2) onPeek();
  });

  return {
    setRunning(isRunning) {
      document.body.classList.toggle('is-playing', isRunning); // phone.css
      wakeLock.hold(isRunning);
    },
  };
}
