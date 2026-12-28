// for (let i = 0; i < 5; i++): the rounds of a loop, one box for each i that it
// goes through, from 0 to 4, lit one after the other. value: [from, last, name],
// as the editor reads it (editor/roles.js): i < 5 ends at 4, i <= 5 at 5. More
// than a dozen is a bar from the first to the last.

const MOST = 12;
const ROUND_MS = 400;

const countOf = ([from, last]) => Math.max(0, last - from + 1);

export const rounds = {
  html(value, lit = null) {
    const [from, last, name = 'i'] = value;
    const count = countOf(value);
    const title = `<b class="gauge__title">${name}: ${count ? `${from} … ${last}` : '–'} · ${count}×</b>`;
    if (count > MOST) {
      return `${title}<div class="gauge__track"><span class="gauge__label" style="--at: 0">${from}</span><span class="gauge__label" style="--at: 100">${last}</span></div>`;
    }
    const boxes = Array.from({ length: count }, (_, k) => `<span class="range__box${from + k === lit ? ' is-lit' : ''}">${from + k}</span>`).join('');
    return `${title}<div class="range__boxes" data-count="${count}">${boxes}<span class="range__box is-never">${last + 1}</span></div>`;
  },
  start(element, value) {
    const count = countOf(value);
    if (!count || count > MOST) return null;
    let k = 0;
    const timer = setInterval(() => {
      element.querySelector('.gauge__body').innerHTML = rounds.html(value, value[0] + (k % count));
      k += 1;
    }, ROUND_MS);
    return () => clearInterval(timer);
  },
};
