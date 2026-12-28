// Numbers on a line. below: a minus number, on a line with 0 in the middle, and
// an arrow from 0 to it: to the left is smaller. part: a number between 0 and 1,
// on a ruler from 0 to 1 cut in tenths, with how much of the one it is filled in.

const at = (share) => `--at: ${(share * 100).toFixed(2)}`;
const value = (number, share) => `<b class="gauge__value" style="${at(share)}">${number}</b>`;

export const below = {
  html(number) {
    const reach = [10, 100, 1000, 10000].find((r) => Math.abs(number) <= r) ?? Math.abs(number);
    const share = (v) => (Math.max(-reach, Math.min(reach, v)) + reach) / (2 * reach);
    let ticks = '';
    for (let k = -10; k <= 10; k++) ticks += `<i class="gauge__tick${k % 5 ? '' : ' is-big'}" style="${at(share((k * reach) / 10))}"></i>`;
    const [from, to] = [share(Math.min(0, number)), share(Math.max(0, number))];
    return `<div class="gauge__track">${ticks}
      <i class="gauge__arrow${number < 0 ? ' is-left' : ''}" style="--from: ${(from * 100).toFixed(2)}; --size: ${((to - from) * 100).toFixed(2)}"></i>
      ${value(number, share(number))}
      <span class="gauge__label" style="${at(0)}">${-reach}</span>
      <span class="gauge__label is-zero" style="${at(0.5)}">0</span>
      <span class="gauge__label" style="${at(1)}">${reach}</span>
    </div>`;
  },
};

export const part = {
  html(number) {
    const share = Math.max(0, Math.min(1, number));
    let ticks = '';
    for (let k = 0; k <= 10; k++) ticks += `<i class="gauge__tick${k % 5 ? '' : ' is-big'}" style="${at(k / 10)}"></i>`;
    return `<div class="gauge__track">${ticks}
      <i class="gauge__fill" style="--size: ${(share * 100).toFixed(2)}"></i>
      ${value(number, share)}
      <span class="gauge__label" style="${at(0)}">0</span>
      <span class="gauge__label" style="${at(0.5)}">0.5</span>
      <span class="gauge__label" style="${at(1)}">1</span>
    </div>`;
  },
};
