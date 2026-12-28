// Math.sin and Math.cos, as a point going round a circle and its shadow. Seen
// from the side, the point only goes down and up: that is sin, from -1 to 1
// (down is more, as y is). Seen from below, it only goes left and right: cos.
// Math.PI is half a turn: from 0 at the right, round through the bottom, to the
// left. All of it is CSS, turning by itself (gauges.css, --gauge-turn).

export const turn = {
  html(word) {
    if (word === 'PI') {
      return `<div class="gauge__turn is-pi"><div class="turn__circle"></div><div class="turn__half"></div>
        <span class="turn__label" style="--x: 128px; --y: 84px">0</span>
        <span class="turn__label" style="--x: 16px; --y: 84px">π</span>
        <b class="turn__name">Math.PI ≈ 3.14</b></div>`;
    }
    const side = word === 'cos' ? 'is-cos' : 'is-sin';
    return `<div class="gauge__turn ${side}">
      <div class="turn__circle"></div>
      <div class="turn__track"></div>
      <div class="turn__line"></div>
      <div class="turn__point"></div>
      <div class="turn__shadow"></div>
      <span class="turn__label is-low">-1</span><span class="turn__label is-high">1</span>
      <b class="turn__name">Math.${word}</b></div>`;
  },
};
