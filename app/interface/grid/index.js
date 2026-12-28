// Rulers and a grid over the screen, to see where things are in the numbers a
// program uses: x is how far across from the left edge, y how far down from the
// top, and 0, 0 is the top left corner. One pixel of a program is one of the page
// (unless the program asks for another resolution), so where the pointer is on
// the page is already the answer.
//
// While it is on, it also shows where the pointer is, and the place the number at
// the cursor in the code is part of: point({ x, y }), from the editor (editor/roles.js).
// The colours of x and y are the code's own (--code-x and --code-y in the editor
// theme), so that a number in the code and its line on the screen look alike.
//
// The canvas lies just over the paint of the program, wherever that is (overwrite.css):
// the code and the masthead stay above it.

const KEY = 'gljch.grid';
const RULER = 16; // CSS pixels: the room the masthead leaves at the top and left edges
const STEPS = [[100, RULER], [50, 8], [10, 4]]; // a tick every so many pixels, and how long it is
const LINES = [[100, 0.28], [50, 0.12]]; // a line across the screen, and how bright it is
const LABEL = 11; // the numbers on the rulers
const READOUT = 13; // where the pointer is
const GAP = 16; // between the pointer and what it says
const NOT_THE_SCREEN = '#help, .top, .options, .bar, .tabs, .logo, .window, .simulator, .ask, .offer, .crash';

// onChange(isOn): after a press of the button or a key
export function createGrid(canvas, { onChange = () => {} } = {}) {
  const ctx = canvas.getContext('2d');
  let isOn = false;
  let pointer = null; // { x, y }, while it is over the screen
  let place = null; // { x, y }, either may be missing: from the code
  let rafId = 0;

  try { isOn = localStorage.getItem(KEY) === 'on'; } catch { /* nothing remembered */ }

  function set(on) {
    if (on === isOn) return;
    isOn = on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* then it is forgotten */ }
    show();
    onChange(on);
  }

  function show() {
    document.body.classList.toggle('is-grid', isOn); // the code colours its x and y: editor.css
    canvas.hidden = !isOn;
    redraw();
  }

  function redraw() {
    if (isOn && !rafId) rafId = requestAnimationFrame(draw);
  }

  function draw() {
    rafId = 0;
    const scale = devicePixelRatio || 1;
    const width = innerWidth;
    const height = innerHeight;
    if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const look = lookOf();
    drawLines(look, width, height);
    drawRulers(look, width, height);
    if (place) drawPlace(look, place, width, height);
    if (pointer) drawPointer(look, pointer, width, height);
  }

  // What the page says about colours and type, read every time: a theme may change.
  function lookOf() {
    const style = getComputedStyle(document.documentElement);
    const value = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
    return {
      ink: value('--ink', '#fff'),
      paper: value('--paper', '#000'),
      x: value('--code-x', '#fd971f'),
      y: value('--code-y', '#66d9ef'),
      font: value('--font-code', 'monospace'),
      top: topRuler(),
    };
  }

  // Where the masthead leaves room at the top edge, the ruler is there. On a small
  // screen it is a bar from edge to edge, and the ruler goes under it: its
  // numbers are the same wherever it is.
  function topRuler() {
    const masthead = document.querySelector('.top')?.getBoundingClientRect();
    return masthead && masthead.top < RULER && masthead.height ? Math.ceil(masthead.bottom) + GAP : 0;
  }

  function drawLines({ ink, paper }, width, height) {
    for (const [every, alpha] of LINES) {
      ctx.beginPath();
      for (let x = every; x < width; x += every) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, height); }
      for (let y = every; y < height; y += every) { ctx.moveTo(0, y + 0.5); ctx.lineTo(width, y + 0.5); }
      ctx.lineWidth = 3; // a dark edge, so that the line shows on a light picture too
      ctx.strokeStyle = paper;
      ctx.globalAlpha = alpha / 2;
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = ink;
      ctx.globalAlpha = alpha;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawRulers(look, width, height) {
    const { ink, paper, top } = look;
    ctx.fillStyle = paper;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, top, width, RULER);
    ctx.fillRect(0, 0, RULER, height);
    ctx.globalAlpha = 1;

    ctx.beginPath();
    for (let x = 10; x < width; x += 10) {
      ctx.moveTo(x + 0.5, top);
      ctx.lineTo(x + 0.5, top + tickOf(x));
    }
    for (let y = 10; y < height; y += 10) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(tickOf(y), y + 0.5);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink;
    ctx.stroke();

    ctx.font = `${LABEL}px ${look.font}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ink;
    ctx.fillText('0', 4, top + 12);
    for (let x = 100; x < width; x += 100) ctx.fillText(x, x + 3, top + 12);
    for (let y = 100; y < height; y += 100) down(() => ctx.fillText(y, 0, 0), y + 3);

    // Their names, between 0 and 100: x goes across, y goes down.
    ctx.font = `600 ${LABEL}px ${look.font}`;
    ctx.fillStyle = look.x;
    ctx.fillText('x →', 22, top + 12);
    ctx.fillStyle = look.y;
    down(() => ctx.fillText('y →', 0, 0), Math.max(22, top + RULER + 6));
  }

  // Writes along the left ruler, from the top down, starting at y.
  function down(write, y) {
    ctx.save();
    ctx.translate(4, y);
    ctx.rotate(Math.PI / 2);
    write();
    ctx.restore();
  }

  // Where the pointer is: its two numbers, and how far they are from the edges.
  function drawPointer(look, { x, y }, width, height) {
    distances(look, x, y);
    marks(look, x, y);
    readout(look, x, y, width, height);
  }

  // Where the number at the cursor in the code puts something. With only an x,
  // every place with that x: a line down the screen. With only a y, one across.
  function drawPlace(look, { x, y }, width, height) {
    const hasX = Number.isFinite(x);
    const hasY = Number.isFinite(y);
    ctx.lineWidth = 2;
    if (hasX && hasY) {
      distances(look, x, y);
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.strokeStyle = look.paper;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = look.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      readout(look, x, y, width, height);
    } else if (hasX) {
      line(look.x, [x, look.top], [x, height]);
    } else if (hasY) {
      line(look.y, [0, y], [width, y]);
    }
    marks(look, hasX ? x : null, hasY ? y : null);
  }

  // From the left edge across to the place, in the colour of x, and from the top
  // down to it, in the colour of y.
  function distances(look, x, y) {
    ctx.setLineDash([6, 4]);
    line(look.x, [0, y], [x, y]);
    line(look.y, [x, look.top], [x, y]);
    ctx.setLineDash([]);
  }

  function line(colour, [x1, y1], [x2, y2]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }

  // The numbers on the rulers, each in a box of its colour.
  function marks(look, x, y) {
    ctx.font = `600 ${LABEL}px ${look.font}`;
    ctx.textBaseline = 'alphabetic';
    if (x !== null) {
      const text = String(Math.round(x));
      const w = ctx.measureText(text).width + 8;
      ctx.fillStyle = look.x;
      ctx.fillRect(x - w / 2, look.top, w, RULER);
      ctx.fillStyle = look.paper;
      ctx.fillText(text, x - w / 2 + 4, look.top + 12);
    }
    if (y !== null) {
      const text = String(Math.round(y));
      const h = ctx.measureText(text).width + 8;
      ctx.fillStyle = look.y;
      ctx.fillRect(0, y - h / 2, RULER, h);
      ctx.fillStyle = look.paper;
      down(() => ctx.fillText(text, 0, 0), y - h / 2 + 4);
    }
  }

  // "x 230  y 140" beside the place, on the side where there is room.
  function readout(look, x, y, width, height) {
    ctx.font = `600 ${READOUT}px ${look.font}`;
    ctx.textBaseline = 'middle';
    const parts = [[`x ${Math.round(x)}`, look.x], ['  ', look.ink], [`y ${Math.round(y)}`, look.y]];
    const w = parts.reduce((sum, [text]) => sum + ctx.measureText(text).width, 0) + 20;
    const h = READOUT + 14;
    const left = x + GAP + w > width ? x - GAP - w : x + GAP;
    const top = y + GAP + h > height ? y - GAP - h : y + GAP;
    ctx.fillStyle = look.paper;
    ctx.fillRect(left, top, w, h);
    ctx.lineWidth = 2;
    ctx.strokeStyle = look.ink;
    ctx.strokeRect(left + 1, top + 1, w - 2, h - 2);
    let at = left + 10;
    for (const [text, colour] of parts) {
      ctx.fillStyle = colour;
      ctx.fillText(text, at, top + h / 2 + 1);
      at += ctx.measureText(text).width;
    }
  }

  addEventListener('pointermove', (event) => {
    const isScreen = !event.target.closest?.(NOT_THE_SCREEN);
    const now = isScreen ? { x: Math.round(event.clientX), y: Math.round(event.clientY) } : null;
    if (!now && !pointer) return;
    pointer = now;
    redraw();
  }, { passive: true });
  document.addEventListener('pointerout', (event) => {
    if (event.relatedTarget || !pointer) return; // it left the page
    pointer = null;
    redraw();
  });
  addEventListener('resize', redraw);
  show();

  return {
    get isOn() { return isOn; },
    toggle: () => set(!isOn),
    set,
    // { x, y } from the code, or null: see editor/roles.js
    point(where) {
      place = where;
      redraw();
    },
  };
}

function tickOf(at) {
  return STEPS.find(([every]) => at % every === 0)[1];
}
