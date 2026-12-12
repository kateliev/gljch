// Keeps the screen from going dark while a program runs.

export function createWakeLock() {
  let isHeld = false;
  let lock = null;

  async function get() {
    try {
      lock ??= await navigator.wakeLock?.request('screen');
      if (!isHeld) letGo();
    } catch { /* a low battery says no */ }
  }

  function letGo() {
    lock?.release().catch(() => {});
    lock = null;
  }

  function hold(held) {
    if (held === isHeld) return;
    isHeld = held;
    if (held) get();
    else letGo();
  }

  // The browser lets go of it when the page is out of sight.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) lock = null;
    else if (isHeld) get();
  });

  return { hold };
}
