// One worker runs one program, top to bottom, and is then thrown away.
// Break is simply the page killing the worker.
//
// The machine has no commands of its own: api/worker.js starts it with ours.

import { openDisplay, present } from './display.js';
import { forgetEvents } from './events.js';
import { post } from './post.js';
import { state } from './state.js';
import { createBuffers, openMemory } from '../sensors/layout.js';

const WRAPPER_LINES = 2; // new Function() puts two lines above the code

let fontsReady = Promise.resolve();

// Every command becomes a global in the program. `values` is an object of
// getters: names whose value is worked out anew each time they are read.
// beforeEnd() is called when a program has ended by itself, well or with an
// error, just before the page hears of it.
let beforeEnd = () => {};

export function startMachine(commands, values = {}, { beforeEnd: last } = {}) {
  if (last) beforeEnd = last;
  Object.assign(self, commands);
  for (const [name, { get }] of Object.entries(Object.getOwnPropertyDescriptors(values))) addValue(name, get);
  self.onmessage = ({ data }) => {
    if (data.type === 'prepare') fontsReady = loadFonts(data.fonts);
    else if (data.type === 'run') run(data);
  };
  post({ type: 'ready' }); // the runner waits for this
}

// A program may still use the name for something of its own.
function addValue(name, get) {
  const common = { configurable: true, enumerable: true };
  const set = (value) => Object.defineProperty(self, name, { ...common, value, writable: true });
  Object.defineProperty(self, name, { ...common, get, set });
}

async function loadFonts(faces) {
  if (!self.fonts) return;
  await Promise.allSettled(faces.map(async ({ family, unicodeRange, data }) => {
    const face = new FontFace(family, data, unicodeRange ? { unicodeRange } : {});
    self.fonts.add(await face.load());
  }));
}

async function run({ code, width, height, buffers, pictures }) {
  await fontsReady;
  state.pictures = pictures ?? {};
  state.memory = openMemory(buffers ?? createBuffers());
  if (!state.memory.screen[0]) state.memory.screen.set([width, height]);
  forgetEvents('keyPresses', 'taps', 'shakes', 'beats', 'chirps');
  try {
    openDisplay(width, height);
  } catch (error) {
    post({ type: 'error', kind: 'machine', message: `this browser is too old for gljch (${error.message})` });
    return;
  }
  state.source = code;
  self.ctx = state.ctx;

  let program;
  try {
    program = new Function(code);
  } catch (error) {
    // Only Firefox knows the line; for the others the page finds it.
    const line = error.lineNumber ? error.lineNumber - WRAPPER_LINES : null;
    post({ type: 'error', kind: 'syntax', message: error.message, line });
    return;
  }

  state.startedAt = performance.now();
  try {
    program();
  } catch (error) {
    present();
    beforeEnd();
    post({ type: 'error', kind: 'runtime', message: String(error?.message ?? error), line: lineOf(error) });
    return;
  }
  present();
  beforeEnd();
  post({ type: 'done' });
}

// Chrome: "<anonymous>:4:1" in the stack
// Firefox: "worker.js line 45 > Function:4:1" in the stack
// Safari: error.line, which counts only if the program itself is top of the stack
function lineOf(error) {
  const stack = error?.stack ?? '';
  const match = /(?:<anonymous>|> Function):(\d+):\d+/.exec(stack);
  const line = match ? Number(match[1]) : stack.startsWith('anonymous@') && error.line;
  return line ? line - WRAPPER_LINES : null;
}
