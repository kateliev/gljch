// rnd(n): one of n numbers, from 0 to n - 1, and never n itself. A box for each
// (up to a dozen), lit one after the other at random, each with a bar of how
// often it came: start() rolls by itself, add() adds one roll. More than a dozen
// is a bar with a mark for each roll.

const MOST = 12;
const ROLL_MS = 350;
const MARKS = 60; // the last so many rolls, on a long bar

export const range = {
  html(n, rolls = [], lit = null) {
    const count = Math.max(1, Math.round(n));
    const title = `<b class="gauge__title">rnd(${count}): 0 … ${count - 1}</b>`;
    if (count > MOST) {
      const marks = rolls.slice(-MARKS).map((r) => `<i class="range__mark" style="--at: ${((r / count) * 100).toFixed(2)}"></i>`).join('');
      return `${title}<div class="gauge__track range__bar" data-count="${count}">${marks}
        <span class="gauge__label" style="--at: 0">0</span><span class="gauge__label" style="--at: 100">${count - 1}</span></div>`;
    }
    const often = Array.from({ length: count }, (_, k) => rolls.filter((r) => r === k).length);
    const most = Math.max(1, ...often);
    const boxes = often.map((times, k) => `<span class="range__box${k === lit ? ' is-lit' : ''}" data-box="${k}"><i style="--often: ${(times / most).toFixed(3)}"></i>${k}</span>`).join('');
    return `${title}<div class="range__boxes" data-count="${count}">${boxes}<span class="range__box is-never">${count}</span></div>`;
  },
  // One more roll: lights its box, or puts its mark on the bar.
  add(element, n, rolls, roll) {
    rolls.push(roll);
    if (rolls.length > 500) rolls.shift(); // enough to show how often each comes
    element.querySelector('.gauge__body').innerHTML = range.html(n, rolls, roll);
  },
  start(element, n) {
    const count = Math.max(1, Math.round(n));
    const rolls = [];
    const timer = setInterval(() => range.add(element, count, rolls, Math.floor(Math.random() * count)), ROLL_MS);
    return () => clearInterval(timer);
  },
};
