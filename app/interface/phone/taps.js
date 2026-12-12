// Taps with several fingers at once. They are told apart from playing: all the
// fingers come down together, stay where they are, and leave together.

const TOGETHER_MS = 150;
const TAP_MS = 400;
const TAP_PX = 24;

export function listenToTaps(onTap) {
  const fingers = new Map(); // pointer: where it came down
  let count = 0;
  let began = 0;
  let isTap = false;

  function down(event) {
    if (event.pointerType === 'mouse') return;
    if (!fingers.size) {
      count = 0;
      began = event.timeStamp;
      isTap = true;
    }
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    count++;
    if (event.timeStamp - began > TOGETHER_MS) isTap = false;
  }

  function move(event) {
    const start = fingers.get(event.pointerId);
    if (start && Math.hypot(event.clientX - start[0], event.clientY - start[1]) > TAP_PX) isTap = false;
  }

  function up(event) {
    if (!fingers.delete(event.pointerId)) return;
    if (event.type === 'pointercancel' || event.timeStamp - began > TAP_MS) isTap = false;
    if (!fingers.size && isTap && count > 1) onTap(count);
  }

  const options = { capture: true, passive: true };
  addEventListener('pointerdown', down, options);
  addEventListener('pointermove', move, options);
  addEventListener('pointerup', up, options);
  addEventListener('pointercancel', up, options);
}
