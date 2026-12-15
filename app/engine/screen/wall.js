// The wall: a square of paint bigger than the screen, which the screen looks
// onto. It is kept in tiles, and a tile is only made when something is painted
// on it, so a wall nobody has painted on costs nothing. A missing tile is clear,
// which shows as the page's black.
//
// Places on the wall are whole pixels, the screen's CSS pixels. Whatever is
// painted lands on whole pixels too, or tile edges would show as thin lines.

export const TILE = 512;
const LARGEST = 4096; // the whole wall, each way: at most 8 × 8 tiles, 64 MB
const TIMES_SCREEN = 2;

const makeCanvas = (width, height) => (globalThis.OffscreenCanvas
  ? new OffscreenCanvas(width, height)
  : Object.assign(document.createElement('canvas'), { width, height }));

// Twice the longest side of the screen, or of the window if that is bigger:
// the same both ways, so that turning a phone changes nothing.
export function wallSide(...sides) {
  const longest = Math.max(...sides.filter((side) => side > 0), 1);
  return Math.min(LARGEST, Math.ceil(longest * TIMES_SCREEN));
}

export function createWall(side) {
  const tiles = new Map(); // "column,row": canvas
  const count = Math.ceil(side / TILE);

  function tileAt(column, row) {
    const key = `${column},${row}`;
    let tile = tiles.get(key);
    if (!tile) { // the last ones are cut off where the wall ends
      tile = makeCanvas(Math.min(TILE, side - column * TILE), Math.min(TILE, side - row * TILE));
      tiles.set(key, tile);
    }
    return tile;
  }

  // The tiles that a rectangle touches, inside the wall
  function* touched(x, y, width, height) {
    const first = (at) => Math.max(0, Math.floor(at / TILE));
    const last = (at, length) => Math.min(count - 1, Math.floor((at + length - 1) / TILE));
    for (let row = first(y); row <= last(y, height); row++) {
      for (let column = first(x); column <= last(x, width); column++) yield [column, row];
    }
  }

  // Over what is there, as paint does. Whatever falls off the wall is lost.
  function paint(image, x, y) {
    x = Math.round(x);
    y = Math.round(y);
    for (const [column, row] of touched(x, y, image.width, image.height)) {
      tileAt(column, row).getContext('2d').drawImage(image, x - column * TILE, y - row * TILE);
    }
  }

  // The part at (x, y), as big as the canvas it is drawn on
  function show(ctx, x, y) {
    const { width, height } = ctx.canvas;
    ctx.clearRect(0, 0, width, height);
    for (const [column, row] of touched(x, y, width, height)) {
      const tile = tiles.get(`${column},${row}`);
      if (tile) ctx.drawImage(tile, column * TILE - x, row * TILE - y);
    }
  }

  return { side, paint, show };
}
