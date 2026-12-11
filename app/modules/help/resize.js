// Dragging the help panel's left edge. The width is kept in --help-w on the
// page, in whole hatching steps, and remembered in this browser.

const KEY = 'gljch.help-width';
const USUAL = 560;
const SMALLEST = 360;
const STEP = 8;
const KEY_STEP = 32;

export function addResizing(grip) {
  let width = USUAL;

  function set(pixels) {
    const largest = Math.max(SMALLEST, innerWidth * 0.8);
    width = Math.round(Math.min(largest, Math.max(SMALLEST, pixels)) / STEP) * STEP;
    document.documentElement.style.setProperty('--help-w', `${width}px`);
    grip.setAttribute('aria-valuenow', width);
  }

  function keep() {
    try { localStorage.setItem(KEY, width); } catch { /* then it is forgotten */ }
  }

  grip.addEventListener('pointerdown', (event) => {
    grip.setPointerCapture(event.pointerId);
    grip.classList.add('is-dragging');
  });
  grip.addEventListener('pointermove', (event) => {
    if (grip.hasPointerCapture(event.pointerId)) set(innerWidth - event.clientX);
  });
  grip.addEventListener('lostpointercapture', () => {
    grip.classList.remove('is-dragging');
    keep();
  });
  grip.addEventListener('dblclick', () => { set(USUAL); keep(); });
  grip.addEventListener('keydown', (event) => {
    const change = { ArrowLeft: KEY_STEP, ArrowRight: -KEY_STEP }[event.key];
    if (!change) return;
    event.preventDefault();
    set(width + change);
    keep();
  });

  let remembered = NaN;
  try { remembered = Number(localStorage.getItem(KEY)); } catch { /* nothing remembered */ }
  set(remembered || USUAL);
}
