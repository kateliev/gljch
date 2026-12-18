// The landing page: puts the word and what hangs on it where they go, runs a
// plasma behind it all, and lets anyone write over the slogan. The numbers are
// in landing.css. ../../main.js starts it.

import { drawIcons } from '../shared/icons/icons.js';

const page = document.body;
const word = document.getElementById('word');
const kernLj = document.getElementById('kern-lj');
const kernJc = document.getElementById('kern-jc');
const sky = document.querySelector('.sky');
const menu = document.querySelector('.menu');
const frame = document.querySelector('.frame--white');
const field = document.querySelector('.frame--black');
const anchor = document.querySelector('.anchor');
const slogan = document.getElementById('slogan');
const copyright = document.querySelector('.copyright');
const ruler = document.createElement('canvas').getContext('2d');

const px = (value) => `${Math.round(value)}px`;

// The word's ink, not its em box: its margins go from wide to narrow with the
// window, it is as big as they and the hatching let it be, and its baseline
// stands on the split line. Around it the frame, under that the black field
// down past the slogan, and the anchor at the edge. The menu starts --menu-at
// along the word, or slides back over it until it fits.
function place() {
  const style = getComputedStyle(page);
  const number = (name) => parseFloat(style.getPropertyValue(name)) || 0;
  const width = document.documentElement.clientWidth;

  // 0 at --narrow and below, 1 at --wide and above
  const t = Math.min(1, Math.max(0, (width - number('--narrow')) / (number('--wide') - number('--narrow'))));
  const between = (name) => (number(`${name}-narrow`) + t * (number(`${name}-wide`) - number(`${name}-narrow`))) / 100 * width;
  const left = between('--word-left');
  const right = between('--word-right');

  ruler.font = `700 100px ${style.getPropertyValue('--font-code')}`;
  const m = ruler.measureText('gljch');
  // The kerns, in letter widths: each moves the letters after it.
  const kern = (name) => number(name) * ruler.measureText('l').width;
  const lj = kern('--word-kern-lj');
  const jc = kern('--word-kern-jc');
  const inkWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight + lj + jc;
  const inkHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const split = sky.getBoundingClientRect().bottom;
  const scale = Math.min(
    (width - left - right) / inkWidth,
    // the frame's top too stays below the top of the screen
    split * (1 - number('--word-room-above') / 100) / (m.actualBoundingBoxAscent + number('--frame-room') / 100 * inkHeight),
  );
  kernLj.setAttribute('dx', lj * scale);
  kernJc.setAttribute('dx', jc * scale);
  word.style.fontSize = `${100 * scale}px`;
  word.setAttribute('x', left + m.actualBoundingBoxLeft * scale);
  word.setAttribute('y', split);

  // The frame: --frame-room of the word's height above, below and to the right
  // of its ink, and on the left out past the screen's edge.
  const ascent = m.actualBoundingBoxAscent * scale;
  const descent = m.actualBoundingBoxDescent * scale;
  const room = number('--frame-room') / 100 * (ascent + descent);
  const top = Math.round(split - ascent - room);
  const frameWidth = Math.round(left + inkWidth * scale + room);
  Object.assign(frame.style, { top: px(top), height: px(ascent + descent + 2 * room), width: px(frameWidth) });
  page.style.setProperty('--word-x', px(left));
  page.style.setProperty('--frame-bottom', px(split + descent + room));

  // The black field, moved left and down, as far below the slogan as the slogan
  // is below the frame; the anchor, as high as the field is on the hatching.
  const shift = Math.round(number('--frame-shift') / 100 * (ascent + descent + 2 * room));
  const fieldBottom = slogan.getBoundingClientRect().bottom + number('--slogan-gap');
  Object.assign(field.style, { top: px(top + shift), height: px(fieldBottom - top - shift), width: px(frameWidth - shift) });
  Object.assign(anchor.style, { top: px(top + shift), height: px(Math.max(0, split - top - shift)) });
  copyright.classList.toggle('is-crowded', copyright.getBoundingClientRect().top < fieldBottom + number('--slogan-gap'));

  // The menu, with its labels if it fits beside the word's start
  const end = width - number('--word-right-narrow') / 100 * width - number('--shadow');
  menu.classList.remove('is-narrow');
  if (menu.offsetWidth > end - left) menu.classList.add('is-narrow');
  const at = left + number('--menu-at') / 100 * inkWidth * scale;
  menu.style.left = px(Math.max(left, Math.min(at, end - menu.offsetWidth)));
}

// Behind it all, gljch's own Plasma example (interface/content/examples/plasma.js),
// in blocks of 16px. Each block is one pixel of the canvas, which CSS blows up.
// Still when the system asks for less motion.
const stage = document.getElementById('stage');
const paint = stage.getContext('2d');
const BLOCK = 16;
const still = matchMedia('(prefers-reduced-motion: reduce)');
let picture = null;
let time = 0;

function fitStage() {
  const columns = Math.ceil(document.documentElement.clientWidth / BLOCK);
  const rows = Math.ceil(document.documentElement.clientHeight / BLOCK);
  stage.width = columns;
  stage.height = rows;
  stage.style.width = px(columns * BLOCK); // whole blocks; the screen's edge cuts the last
  stage.style.height = px(rows * BLOCK);
  picture = paint.createImageData(columns, rows);
}

function hsl(h, s, l) { // as gljch's hue(): degrees, % and %
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

function drawPlasma() {
  const { width, height, data } = picture;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const x = column * BLOCK;
      const y = row * BLOCK;
      const v = Math.sin(x / 90 + time) + Math.sin(y / 60 - time) + Math.sin((x + y) / 130 + time / 2);
      const [r, g, b] = hsl((((v * 60 + time * 30) % 360) + 360) % 360, 90, 50);
      const i = 4 * (row * width + column);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  paint.putImageData(picture, 0, 0);
}

function tick() {
  drawPlasma();
  time += 0.05;
  if (!still.matches) requestAnimationFrame(tick);
}

// The slogan, written over: one line of at most SLOGAN_MAX letters. Enter is
// done, Escape brings the slogan back. Nothing is kept.
const SLOGAN = slogan.textContent;
const SLOGAN_MAX = 120;
slogan.addEventListener('beforeinput', (event) => {
  if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') event.preventDefault();
  else if (event.inputType.startsWith('insert') && slogan.textContent.length >= SLOGAN_MAX && !getSelection().toString()) event.preventDefault();
});
slogan.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    slogan.blur();
  }
  if (event.key === 'Escape') {
    slogan.textContent = SLOGAN;
    slogan.blur();
    place();
  }
});
slogan.addEventListener('input', () => {
  if (slogan.textContent.includes('\n')) slogan.textContent = slogan.textContent.replace(/\s*\n\s*/g, ' ');
  place();
});

export function startLanding() {
  drawIcons();
  place();
  fitStage();
  tick();
  document.fonts.load('700 100px "IBM Plex Mono"').finally(place);
  document.fonts.ready.then(place); // the menu's labels and the slogan, once their fonts are in
  addEventListener('resize', () => {
    place();
    fitStage();
    drawPlasma();
  });
  still.addEventListener('change', () => { if (!still.matches) tick(); });
}
