// The colour wheel, for a hue: where that number is on the way round. 0 is red,
// at the right, and the numbers go round clockwise to 360, which is 0 again: a
// whole turn. Angles on the screen turn the same way (y goes down), so the wheel
// is a first look at them too.

const STOPS = 12; // colours around the ring, for the gradient

export const round = (hue) => ((hue % 360) + 360) % 360; // 400 is 40, and -60 is 300

export const wheel = {
  html(value) {
    const stops = Array.from({ length: STOPS + 1 }, (_, i) => `hsl(${(i * 360) / STOPS} 100% 55%)`).join(', ');
    const turned = round(value);
    return `<div class="gauge__wheel" style="--hue: ${turned}">
      <div class="wheel__ring" style="background: conic-gradient(from 90deg, ${stops})"></div>
      <div class="wheel__ticks"></div>
      <div class="wheel__needle"></div>
      ${[0, 90, 180, 270].map((at) => `<span class="wheel__mark" style="--at: ${at}">${at}</span>`).join('')}
      <div class="wheel__middle"><span class="wheel__swatch"></span><b>${value}</b>${turned === value ? '' : `<small>= ${turned}</small>`}</div>
    </div>`;
  },
};
