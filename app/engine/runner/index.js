// Runs programs, one worker each. A spare worker is always kept ready with the
// fonts loaded, so pressing Run starts at once.

import { loadRasterFonts } from '../fonts/raster.js';
import { findLooseBracket } from '../javascript.js';
import { openMemory } from '../sensors/layout.js';

const FONT_TIMEOUT_MS = 2500;
const WORKER_TIMEOUT_MS = 5000;
const SYNTAX_TIMEOUT_MS = 1000;
const START_PAUSES_MS = [0, 100, 300, 1000]; // before each try to start a worker

const messageOf = (event) => event.message || 'the machine did not start, try again';
const after = (ms, value) => new Promise((resolve) => setTimeout(resolve, ms, value));

// workerUrl: a script that calls startMachine() with the commands programs get.
// buffers: the memory it shares with the sensors, or null
// onRequest({ name, value }): for anything a program wants from the page
// onEnd({ reason: 'done' | 'stopped' | 'error', kind?, message?, line?, code? })
export function createRunner({ workerUrl, screen, buffers, onSound, onEffect, onRequest, onEnd }) {
  const fonts = Promise.race([loadRasterFonts(), after(FONT_TIMEOUT_MS, [])]);
  const memory = buffers ? openMemory(buffers) : null;
  let preparing = Promise.resolve();
  let spare = prepare();
  let current = null;
  let lastRun = 0;

  function prepare() {
    const job = preparing.then(makeWorker);
    preparing = job.catch(() => {});
    return job;
  }

  async function makeWorker() {
    const faces = await fonts;
    let worker;
    for (const pause of START_PAUSES_MS) {
      if (pause) await after(pause);
      worker = await startWorker();
      if (!worker.failure) {
        worker.postMessage({ type: 'prepare', fonts: faces });
        return worker;
      }
      worker.terminate();
    }
    return worker;
  }

  // Waits until the machine in it says that it is there, so that the next worker
  // is made after this one and not at the same time. Of two at once, Safari
  // fetches the imports of the second past the service worker, and then refuses
  // them because the headers are missing. If it still happens, prepare() tries again.
  function startWorker() {
    return new Promise((resolve) => {
      const worker = new Worker(workerUrl, { type: 'module' });
      const timer = setTimeout(() => {
        worker.failure = 'the machine did not start, try again';
        resolve(worker);
      }, WORKER_TIMEOUT_MS);
      worker.onmessage = () => {
        clearTimeout(timer);
        resolve(worker);
      };
      worker.onerror = (event) => { // while still spare: remember it for when it is needed
        clearTimeout(timer);
        event.preventDefault();
        worker.failure = messageOf(event);
        resolve(worker);
      };
    });
  }

  // ready: a promise to wait for before the program starts
  // pictures: a promise of { given, mess }, ImageBitmaps a program can ask for.
  // The mess is the program's own; the given one stays the page's too.
  async function run(code, ready, pictures) {
    stop();
    const id = ++lastRun;
    const given = await pictures?.catch(() => null);
    if (id !== lastRun) return given?.mess?.close();
    if (ready) {
      await ready;
      if (id !== lastRun) return given?.mess?.close();
    }
    const next = spare ?? prepare();
    spare = null;
    const worker = await next;
    const { width, height } = screen.size(); // now: getting ready can change it
    spare ??= prepare();
    if (id !== lastRun) { // stopped or run again in the meantime
      worker.terminate();
      given?.mess?.close();
      return;
    }

    current = worker;
    worker.onmessage = ({ data }) => {
      if (worker !== current) return data.image?.close();
      if (data.type === 'frame') {
        if (memory) Atomics.sub(memory.framesInFlight, 0, 1);
        screen.show(data.image);
      }
      else if (data.type === 'sound') onSound(data);
      else if (data.type === 'effect') onEffect(data);
      else if (data.type === 'request') onRequest(data);
      else if (data.type === 'done') finish({ reason: 'done' });
      else if (data.type === 'error') fail(data, code);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      if (worker === current) finish({ reason: 'error', message: messageOf(event) });
    };
    if (worker.failure) {
      given?.mess?.close();
      return finish({ reason: 'error', message: worker.failure });
    }
    if (memory) Atomics.store(memory.framesInFlight, 0, 0);
    const mess = given?.mess ? [given.mess] : [];
    worker.postMessage({ type: 'run', code, width, height, buffers, pictures: given ?? {} }, mess);
  }

  async function fail({ kind, message, line }, code) {
    if (kind === 'syntax' && !line) {
      const id = lastRun;
      kill();
      line = await findSyntaxError(code);
      if (id !== lastRun) return;
    }
    if (kind === 'syntax') line = pointAtBracket(line, message, code);
    finish({ reason: 'error', kind, message, line, code });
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
  return line > 0 ? line : null;
}

// A bracket without its other half is noticed late, often past the end of the
// code. Then the line to look at is the one with the bracket.
function pointAtBracket(line, message, code) {
  const last = code.split('\n').length;
  const loose = findLooseBracket(code);
  const isLate = !line || line > last || /^missing [)\]}]/i.test(message);
  const isAfterStray = /[)\]}]/.test(loose?.text) && loose.line < line; // one too many ends the program early
  if (loose && (isLate || isAfterStray)) return loose.line;
  return line && Math.min(line, last);
}
