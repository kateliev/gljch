// What is left over: i % n is one of n places on a dial, 0 to n - 1, and as i
// counts up it goes round them, 0, 1, 2, 0, 1, 2… like the hours on a clock. The
// dial counts by itself (start()), or shows one i (html(n, i)).

const RADIUS = 52; // CSS pixels, from the middle to a place
const MOST = 24; // places drawn; past that, only their ring
const COUNT_MS = 700;

export const dial = {
  html(n, i = null) {
    const places = Math.max(1, Math.round(n));
    const drawn = places <= MOST;
    const left = i === null ? null : i % places;
    let spots = '';
    if (drawn) {
      for (let k = 0; k < places; k++) {
        const angle = -90 + (k * 360) / places; // 0 at the top, like a clock
        const [x, y] = [Math.cos((angle * Math.PI) / 180) * RADIUS, Math.sin((angle * Math.PI) / 180) * RADIUS];
        spots += `<span class="dial__spot${k === left ? ' is-here' : ''}" data-place="${k}" style="--x: ${x.toFixed(1)}px; --y: ${y.toFixed(1)}px">${places <= 12 ? k : ''}</span>`;
      }
    }
    const turned = left === null ? '' : `; --turn: ${(left * 360) / places}deg`;
    return `<div class="gauge__dial" style="--places: ${places}${turned}">
      <div class="dial__ring"></div>${spots}<div class="dial__needle"></div>
      <div class="dial__middle"><b class="dial__sum">${i === null ? '' : i} % ${places}</b><small class="dial__is">${left === null ? '' : `= ${left}`}</small></div>
    </div>`;
  },
  // Shows i, and where i % n is.
  set(element, n, i) {
    const places = Math.max(1, Math.round(n));
    const left = i % places;
    element.querySelector('.gauge__dial').style.setProperty('--turn', `${(left * 360) / places}deg`);
    for (const spot of element.querySelectorAll('.dial__spot')) spot.classList.toggle('is-here', Number(spot.dataset.place) === left);
    element.querySelector('.dial__sum').textContent = `${i} % ${places}`;
    element.querySelector('.dial__is').textContent = `= ${left}`;
  },
  start(element, n) {
    let i = 0;
    dial.set(element, n, i);
    const timer = setInterval(() => dial.set(element, n, ++i), COUNT_MS);
    return () => clearInterval(timer);
  },
};
