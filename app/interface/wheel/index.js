// The colour wheel: while the cursor is on a hue in the code (a colour as a
// number, editor/roles.js), a small wheel under it shows where that number is
// on the way round. 0 is red, at the right, and the numbers go round clockwise
// to 360, which is 0 again: a whole turn. Angles on the screen turn the same way
// (y goes down), so the wheel is a first look at them too.
//
// Only a page that has it (#wheel) shows it: learn-js. While it is there, the code
// shows every hue in its own colour (editor.css, .is-wheel).

const SIZE = 168; // CSS pixels, with the frame
const GAP = 10; // between the number and the wheel
const STOPS = 12; // colours around the ring, for the gradient

export function createWheel(element) {
  const stops = Array.from({ length: STOPS + 1 }, (_, i) => `hsl(${(i * 360) / STOPS} 100% 55%)`).join(', ');
  element.innerHTML = `
    <div class="wheel__ring" style="background: conic-gradient(from 90deg, ${stops})"></div>
    <div class="wheel__ticks"></div>
    <div class="wheel__needle"></div>
    <span class="wheel__mark" style="--at: 0">0</span>
    <span class="wheel__mark" style="--at: 90">90</span>
    <span class="wheel__mark" style="--at: 180">180</span>
    <span class="wheel__mark" style="--at: 270">270</span>
    <div class="wheel__middle"><span class="wheel__swatch"></span><b class="wheel__number"></b><small class="wheel__round"></small></div>`;
  element.hidden = true;
  document.body.classList.add('is-wheel');

  // value: the hue, any number; box: where it is in the code (a DOMRect). null hides it.
  function show(value, box) {
    if (!Number.isFinite(value) || !box) {
      element.hidden = true;
      return;
    }
    const round = ((value % 360) + 360) % 360; // 400 is 40, and -60 is 300: past a whole turn, it starts again
    element.style.setProperty('--hue', round);
    element.querySelector('.wheel__number').textContent = value;
    element.querySelector('.wheel__round').textContent = round === value ? '' : `= ${round}`;
    const below = box.bottom + GAP + SIZE <= innerHeight;
    const left = Math.min(Math.max(box.left + box.width / 2 - SIZE / 2, 8), innerWidth - SIZE - 8);
    element.style.left = `${Math.round(left)}px`;
    element.style.top = `${Math.round(below ? box.bottom + GAP : box.top - GAP - SIZE)}px`;
    element.hidden = false;
  }

  return { show };
}
