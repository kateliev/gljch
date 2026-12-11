// Runs programs, one worker each. A spare worker is always kept ready with the
// fonts loaded, so pressing Run starts at once.

import { loadRasterFonts } from '../../shared/fonts/raster.js';

const WORKER_URL = new URL('../../machine/worker.js', import.meta.url);
const FONT_TIMEOUT_MS = 2500;
const SYNTAX_TIMEOUT_MS = 1000;

const messageOf = (event) => event.message || 'the machine did not start, try again';
const after = (ms, value) => new Promise((resolve) => setTimeout(resolve, ms, value));

// onEnd({ reason: 'done' | 'stopped' | 'error', kind?, message?, line? })
export function createRunner({ screen, onSound, onEffect, onEnd }) {
  const fonts = Promise.race([loadRasterFonts(), after(FONT_TIMEOUT_MS, [])]);
  let spare = prepare();
  let current = null;
  let lastRun = 0;

  async function prepare() {
    const faces = await fonts;
    const worker = new Worker(WORKER_URL, { type: 'module' });
    worker.onerror = (event) => { // while still spare: remember it for when it is needed
      event.preventDefault();
      worker.failure = messageOf(event);
    };
    worker.postMessage({ type: 'prepare', fonts: faces });
    return worker;
  }

  async function run(code) {
    stop();
    const id = ++lastRun;
    const next = spare;
    spare = null;
    const [worker, { image, width, height }] = await Promise.all([next ?? prepare(), screen.snapshot()]);
    spare ??= prepare();
    if (id !== lastRun) { // stopped or run again in the meantime
      worker.terminate();
      image?.close();
      return;
    }

    current = worker;
    worker.onmessage = ({ data }) => {
      if (worker !== current) return data.image?.close();
      if (data.type === 'frame') screen.show(data.image);
      else if (data.type === 'sound') onSound(data);
      else if (data.type === 'effect') onEffect(data);
      else if (data.type === 'done') finish({ reason: 'done' });
      else if (data.type === 'error') fail(data, code);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      if (worker === current) finish({ reason: 'error', message: messageOf(event) });
    };
    if (worker.failure) return finish({ reason: 'error', message: worker.failure });
    worker.postMessage({ type: 'run', code, width, height, image }, image ? [image] : []);
  }

  async function fail({ kind, message, line }, code) {
    if (kind === 'syntax' && !line) {
      const id = lastRun;
      kill();
      line = await findSyntaxError(code);
      if (id !== lastRun) return;
    }
    finish({ reason: 'error', kind, message, line });
  }

  function finish(result) {
    kill();
    onEnd(result);
  }

  function kill() {
    current?.terminate();
    current = null;
  }

  function stop() {
    lastRun++;
    kill();
  }

  return {
    run,
    stop() { stop(); onEnd({ reason: 'stopped' }); },
  };
}

// new Function() does not say where a syntax error is, but a script file does:
// load the code as one, inside a function so that none of it runs.
async function findSyntaxError(code) {
  const url = URL.createObjectURL(new Blob([`function _() {\n${code}\n}`], { type: 'text/javascript' }));
  const worker = new Worker(url);
  const line = await Promise.race([
    new Promise((resolve) => {
      worker.onerror = (event) => {
        event.preventDefault();
        resolve(event.lineno - 1);
      };
    }),
    after(SYNTAX_TIMEOUT_MS, null),
  ]);
  worker.terminate();
  URL.revokeObjectURL(url);
  return line > 0 ? Math.min(line, code.split('\n').length) : null;
}
