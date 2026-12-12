// orientationLock(): keeps the screen from turning while a program runs. It has no
// button: a phone has one of its own.
//
// Browsers allow it only in full screen, or when gljch was opened from the home
// screen, and iPhones never do. Nobody is put into full screen for it: if it is
// refused, it waits until they go there themselves.

const WAYS = ['any', 'portrait', 'landscape'];

// onAnswer('locked' | 'needs full screen' | 'impossible')
export function createOrientation({ onAnswer }) {
  const { orientation } = screen;
  let wanted = null;

  async function lock() {
    if (!wanted) return;
    if (!orientation?.lock) return onAnswer('impossible');
    const way = wanted;
    try {
      await orientation.lock(way);
      if (wanted === way) onAnswer('locked');
      else if (!wanted) orientation.unlock(); // the program has ended in the meantime
    } catch {
      if (wanted === way) onAnswer(document.fullscreenEnabled && !document.fullscreenElement ? 'needs full screen' : 'impossible');
    }
  }

  document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) lock(); });

  return {
    // Without a way: as the phone is held now. A program may ask in every round of its loop.
    ask(way) {
      const next = WAYS.includes(way) ? way : wanted ?? orientation?.type ?? 'portrait';
      if (next === wanted) return;
      wanted = next;
      lock();
    },
    letGo() {
      if (wanted) orientation?.unlock?.();
      wanted = null;
    },
  };
}
