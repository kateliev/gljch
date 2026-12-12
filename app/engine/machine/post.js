// Messages to the page.

const WINDOW_MS = 50;
const BUDGET = 32;
let windowStart = 0;
let sent = 0;

export const post = (message, transfer = []) => self.postMessage(message, transfer);

// For anything a program can call in a tight loop. `while (true) beep()` is
// legal, and must not bury the page in messages, so the excess is dropped.
export function postLimited(message) {
  const now = performance.now();
  if (now - windowStart > WINDOW_MS) {
    windowStart = now;
    sent = 0;
  }
  if (sent++ < BUDGET) post(message);
}
