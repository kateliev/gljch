// Text as a QR code (ISO/IEC 18004): bytes only, with error correction level L,
// which is enough for a clean picture on a screen.

// For each version, 1 to 40: error correction bytes in a block, and blocks
const CHECK_BYTES = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28,
  28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
const BLOCKS = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8,
  8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// Rows of true (dark) and false. Gives null if the text is too long.
export function makeQr(text, { mask = null } = {}) {
  const bytes = new TextEncoder().encode(text);
  const version = BLOCKS.findIndex((_, i) => bytes.length * 8 + 4 + lengthBits(i + 1) <= dataBytes(i + 1) * 8) + 1;
  if (!version) return null;
  const stream = interleave(pack(bytes, version), version);

  let best = null;
  let least = Infinity;
  for (const i of mask === null ? MASKS.keys() : [mask]) {
    const rows = draw(stream, version, i);
    const ugliness = mask === null ? rate(rows) : 0;
    if (ugliness < least) [best, least] = [rows, ugliness];
  }
  return best;
}

// --- bytes

const lengthBits = (version) => (version < 10 ? 8 : 16);
const sizeOf = (version) => version * 4 + 17;

// All the bytes that fit between the patterns
function allBytes(version) {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const marks = Math.floor(version / 7) + 2;
    bits -= (25 * marks - 10) * marks - 55;
    if (version >= 7) bits -= 36;
  }
  return Math.floor(bits / 8);
}

const dataBytes = (version) => allBytes(version) - CHECK_BYTES[version - 1] * BLOCKS[version - 1];

function pack(bytes, version) {
  const bits = [];
  const add = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  add(0b0100, 4); // what follows is bytes
  add(bytes.length, lengthBits(version));
  for (const byte of bytes) add(byte, 8);
  const room = dataBytes(version) * 8;
  add(0, Math.min(4, room - bits.length));
  add(0, (8 - (bits.length % 8)) % 8);
  for (let filler = 0xEC; bits.length < room; filler ^= 0xEC ^ 0x11) add(filler, 8);
  return Array.from({ length: room / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((byte, bit) => (byte << 1) | bit, 0));
}

// Splits the data into blocks, adds check bytes to each, and shuffles them, so
// that a stain damages a little of every block and not all of one.
function interleave(data, version) {
  const blocks = BLOCKS[version - 1];
  const check = CHECK_BYTES[version - 1];
  const divisor = checkDivisor(check);
  const short = Math.floor(data.length / blocks);
  const shortBlocks = blocks - (data.length % blocks);
  const parts = [];
  let at = 0;
  for (let i = 0; i < blocks; i++) {
    const length = short + (i < shortBlocks ? 0 : 1);
    parts.push(data.slice(at, at + length));
    at += length;
  }
  const checks = parts.map((part) => checkBytes(part, divisor));
  const column = (from, i) => from.filter((part) => i < part.length).map((part) => part[i]);
  return [
    ...Array.from({ length: short + 1 }, (_, i) => column(parts, i)),
    ...Array.from({ length: check }, (_, i) => column(checks, i)),
  ].flat();
}

// Reed-Solomon codes: division of polynomials over the field with 256 elements
function times(a, b) {
  let product = 0;
  for (let i = 7; i >= 0; i--) {
    product = (product << 1) ^ ((product >>> 7) * 0x11D);
    product ^= ((b >>> i) & 1) * a;
  }
  return product;
}

function checkDivisor(degree) {
  const result = Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) result[j] = times(result[j], root) ^ (result[j + 1] ?? 0);
    root = times(root, 2);
  }
  return result;
}

function checkBytes(data, divisor) {
  const rest = Array(divisor.length).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift();
    rest.push(0);
    divisor.forEach((coefficient, i) => { rest[i] ^= times(coefficient, factor); });
  }
  return rest;
}

// --- the picture

function draw(stream, version, mask) {
  const size = sizeOf(version);
  const rows = Array.from({ length: size }, () => Array(size).fill(false));
  const taken = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (x, y, isDark) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    rows[y][x] = Boolean(isDark);
    taken[y][x] = true;
  };
  // Squares in squares; the distance from the middle says which is dark.
  const square = (cx, cy, reach, isDark) => {
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) set(cx + dx, cy + dy, isDark(Math.max(Math.abs(dx), Math.abs(dy))));
    }
  };

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) square(x, y, 4, (distance) => distance !== 2 && distance !== 4);
  const marks = markPlaces(version);
  const last = marks.length - 1;
  marks.forEach((x, i) => marks.forEach((y, j) => {
    const isCorner = (i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0);
    if (!isCorner) square(x, y, 2, (distance) => distance !== 1);
  }));
  drawFormat(set, size, mask);
  drawVersion(set, size, version);

  // The data: up and down in columns two wide, from the right
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (taken[y][x]) continue;
        const bit = i < stream.length * 8 && (stream[i >>> 3] >>> (7 - (i & 7))) & 1;
        rows[y][x] = Boolean(bit) !== MASKS[mask](x, y);
        i++;
      }
    }
  }
  return rows;
}

function markPlaces(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const places = [6];
  for (let place = sizeOf(version) - 7; places.length < count; place -= step) places.splice(1, 0, place);
  return places;
}

function drawFormat(set, size, mask) {
  const data = (0b01 << 3) | mask; // 01 is level L
  let rest = data;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
  const bits = ((data << 10) | rest) ^ 0x5412;
  const bit = (i) => (bits >>> i) & 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, true);
}

function drawVersion(set, size, version) {
  if (version < 7) return;
  let rest = version;
  for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1F25);
  const bits = (version << 12) | rest;
  for (let i = 0; i < 18; i++) {
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    set(a, b, (bits >>> i) & 1);
    set(b, a, (bits >>> i) & 1);
  }
}

// How hard it is to read. The standard says what counts: long runs of one
// colour, solid squares, anything that looks like a corner, and too much of
// one colour.
function rate(rows) {
  const size = rows.length;
  const columns = rows.map((_, x) => rows.map((row) => row[x]));
  let points = 0;
  for (const line of [...rows, ...columns]) {
    const text = line.map((isDark) => (isDark ? '1' : '0')).join('');
    for (const [run] of text.matchAll(/0{5,}|1{5,}/g)) points += run.length - 2;
    for (const corner of ['10111010000', '00001011101']) {
      for (let at = text.indexOf(corner); at >= 0; at = text.indexOf(corner, at + 1)) points += 40;
    }
  }
  let dark = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const isDark = rows[y][x];
      dark += isDark;
      if (x && y && isDark === rows[y][x - 1] && isDark === rows[y - 1][x] && isDark === rows[y - 1][x - 1]) points += 3;
    }
  }
  return points + Math.floor(Math.abs((dark / size ** 2) * 20 - 10)) * 10;
}
