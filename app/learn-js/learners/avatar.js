// A learner's picture: a small pattern drawn from a number, the same number
// always the same pattern. One colour, the page's own (currentColor), so that it
// turns over with a button under the mouse like an icon does.

const FAMILIES = [arcs, maze, mirror, rings, halftone, bars, waves];

// The same as random(), but always the same numbers after the same seed.
function numbers(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const round = (n) => Math.round(n * 100) / 100;

export const familyOf = (seed) => Math.floor(numbers(seed)() * FAMILIES.length);

export function avatar(seed) {
  const rnd = numbers(seed);
  const family = FAMILIES[Math.floor(rnd() * FAMILIES.length)];
  return `<svg class="avatar" viewBox="0 0 16 16" aria-hidden="true">${family(rnd)}</svg>`;
}

// A new seed whose pattern is not of a kind somebody here has already.
export function seedUnlike(seeds, newSeed) {
  const taken = new Set(seeds.map(familyOf));
  let seed = newSeed();
  for (let i = 0; i < 30 && taken.has(familyOf(seed)) && taken.size < FAMILIES.length; i++) seed = newSeed();
  return seed;
}

const lines = (d, width) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${round(width)}" stroke-linecap="square"/>`;
const shapes = (d) => `<path d="${d}" fill="currentColor"/>`;

// Quarter circles on tiles, each tile turned one of two ways: they join up into curves.
function arcs(rnd) {
  const n = pick(rnd, [2, 4, 4]);
  const s = 16 / n;
  const r = s / 2;
  let d = '';
  for (let y = 0; y < 16; y += s) {
    for (let x = 0; x < 16; x += s) {
      d += rnd() < 0.5
        ? `M${x + r} ${y}A${r} ${r} 0 0 1 ${x} ${y + r}M${x + r} ${y + s}A${r} ${r} 0 0 1 ${x + s} ${y + r}`
        : `M${x + s} ${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}M${x} ${y + r}A${r} ${r} 0 0 1 ${x + r} ${y + s}`;
    }
  }
  return lines(d, s / 4);
}

// A diagonal one way or the other on each tile: a maze.
function maze(rnd) {
  const n = pick(rnd, [4, 5, 6]);
  const s = 16 / n;
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [a, b] = [x * s, y * s].map(round);
      const e = round(s);
      d += rnd() < 0.5 ? `M${a} ${b}l${e} ${e}` : `M${round(a + s)} ${b}l${-e} ${e}`;
    }
  }
  return lines(d, s * 0.3);
}

// Squares, the left half at random and the right half its mirror.
function mirror(rnd) {
  const n = pick(rnd, [6, 8]);
  const s = 16 / n;
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n / 2; x++) {
      if (rnd() < 0.5) continue;
      for (const at of [x, n - 1 - x]) d += `M${round(at * s)} ${round(y * s)}h${round(s)}v${round(s)}h${round(-s)}z`;
    }
  }
  return shapes(d);
}

// Circles around the middle or a corner, some whole and some broken.
function rings(rnd) {
  const [cx, cy] = pick(rnd, [[8, 8], [0, 0], [16, 0], [16, 16], [0, 16]]);
  const far = cx === 8 ? 12 : 23;
  const step = pick(rnd, [2, 2.5, 3]);
  let out = '';
  for (let r = step / 2; r < far; r += step) {
    const dash = rnd() < 0.35 ? '' : ` stroke-dasharray="${round(1 + rnd() * r * 1.5)} ${round(0.8 + rnd() * r)}" stroke-dashoffset="${round(rnd() * r * 6)}"`;
    out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor" stroke-width="${round(step * 0.45)}"${dash}/>`;
  }
  return out;
}

// Dots on a grid, bigger towards one side, like a newspaper picture.
function halftone(rnd) {
  const n = pick(rnd, [4, 5, 6]);
  const s = 16 / n;
  const angle = rnd() * Math.PI * 2;
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const along = ((x + 0.5) / n - 0.5) * dx + ((y + 0.5) / n - 0.5) * dy + 0.5; // about 0 to 1
      const r = round(s * 0.5 * Math.min(1, Math.max(0.12, along + (rnd() - 0.5) * 0.3)));
      const [a, b] = [round((x + 0.5) * s), round((y + 0.5) * s)];
      d += `M${round(a - r)} ${b}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
    }
  }
  return shapes(d);
}

// Stripes of any width, like a bar code or a tape.
function bars(rnd) {
  const isAcross = rnd() < 0.5;
  let d = '';
  for (let at = rnd() * 1.5; at < 16;) {
    const w = round(0.6 + rnd() * 2.4);
    d += isAcross ? `M0 ${round(at)}h16v${w}h-16z` : `M${round(at)} 0v16h${w}v-16z`;
    at += w + 0.6 + rnd() * 1.8;
  }
  return shapes(d);
}

// Waves one above the other, each with its own beat.
function waves(rnd) {
  const n = pick(rnd, [3, 4, 5]);
  const gap = 16 / n;
  const height = gap * (0.2 + rnd() * 0.25);
  const length = pick(rnd, [4, 8, 16]);
  let d = '';
  for (let i = 0; i < n; i++) {
    const y = gap * (i + 0.5);
    const shift = rnd() * Math.PI * 2;
    for (let x = -1; x <= 17; x += 0.5) {
      d += `${x === -1 ? 'M' : 'L'}${x} ${round(y + height * Math.sin((x / length) * Math.PI * 2 + shift))}`;
    }
  }
  return lines(d, gap * 0.3);
}
