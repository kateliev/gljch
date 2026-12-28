// A time in milliseconds, against a ruler of seconds: 1000 is one second. The bar
// fills up in exactly that long, again and again, so that 300 can be felt.

const AGAIN_MS = 700; // between one filling and the next

export const time = {
  html(ms) {
    const seconds = Math.min(10, Math.max(1, Math.ceil(ms / 1000)));
    const share = Math.max(0, Math.min(1, ms / (seconds * 1000)));
    const step = seconds <= 2 ? 100 : 1000;
    let ticks = '';
    for (let t = 0; t <= seconds * 1000; t += step) ticks += `<i class="gauge__tick${t % 1000 ? '' : ' is-big'}" style="--at: ${((t / (seconds * 1000)) * 100).toFixed(2)}"></i>`;
    let labels = '';
    for (let s = 0; s <= seconds; s++) {
      if (seconds > 5 && s > 0 && s < seconds) continue;
      labels += `<span class="gauge__label" style="--at: ${((s / seconds) * 100).toFixed(2)}">${s ? `${s} s` : '0'}</span>`;
    }
    return `<b class="gauge__title">${ms} ms = ${+(ms / 1000).toFixed(3)} s</b>
      <div class="gauge__track">${ticks}<i class="gauge__fill is-timed" style="--size: ${(share * 100).toFixed(2)}; --ms: ${Math.max(0, ms)}"></i>${labels}</div>`;
  },
  start(element, ms) {
    const fill = element.querySelector('.is-timed');
    const again = () => {
      fill.classList.remove('is-filling');
      void fill.offsetWidth; // or the animation does not start again
      fill.classList.add('is-filling');
    };
    again();
    const timer = setInterval(again, Math.max(0, ms) + AGAIN_MS);
    return () => clearInterval(timer);
  },
};
