// What the running program has set so far. One worker runs one program, so
// this is created fresh for every run.

export const RASTER_FONT = '"Press Start 2P", ui-monospace, Menlo, Consolas, monospace';

export const state = {
  W: 0,
  H: 0,
  canvas: null,
  ctx: null,
  colour: '#fff',
  fontSize: 32, // Press Start 2P is an 8x8 design: multiples of 8 stay crisp
  fontFamily: RASTER_FONT,
  back: null, // a band behind written text; null for none
  paper: '#000', // fills the new line when text scrolls; null leaves it clear
  x: 0,
  y: 0,
  source: '',
  scale: 1, // how many of its pixels make one of the screen's
  memory: null, // what the sensors say: sensors/layout.js
  pictures: {}, // ImageBitmaps from the page: given (dropped in), mess (the screen at the start)
  startedAt: 0,
};
