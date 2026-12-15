// The hand: while it is on, a drag anywhere on the screen moves the screen over
// the wall, with the mouse or one finger, also over the code. Nothing runs while
// it is on.

const ON = 'is-moving-wall';
const GRABBED = 'is-grabbing';

// onMove(dx, dy): how far the drag went since the last time, in CSS pixels
export function createHand({ onMove }) {
  let isOn = false;
  let grip = null; // { id, x, y } of the pointer that holds the wall

  // Only the picture itself can be grabbed, not the bars or anything open over it.
  const isWall = (target) => target === document.body || target === document.documentElement || target.matches?.('canvas');

  document.addEventListener('pointerdown', (event) => {
    if (!isOn || grip || event.button !== 0 || !isWall(event.target)) return;
    event.preventDefault();
    grip = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.target.setPointerCapture?.(event.pointerId);
    document.body.classList.add(GRABBED);
  });

  document.addEventListener('pointermove', (event) => {
    if (event.pointerId !== grip?.id) return;
    const dx = Math.round(event.clientX - grip.x);
    const dy = Math.round(event.clientY - grip.y);
    if (!dx && !dy) return;
    grip.x += dx;
    grip.y += dy;
    onMove(dx, dy);
  });

  const letGo = (event) => {
    if (event.pointerId !== grip?.id) return;
    grip = null;
    document.body.classList.remove(GRABBED);
  };
  document.addEventListener('pointerup', letGo);
  document.addEventListener('pointercancel', letGo);

  function set(on) {
    isOn = on;
    grip = null;
    document.body.classList.toggle(ON, on);
    document.body.classList.remove(GRABBED);
  }

  return {
    set,
    get isOn() { return isOn; },
  };
}
