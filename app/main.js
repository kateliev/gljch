// Puts the layers together: the engine, its commands (api/) and the interface.
// Their parts do not know about each other; whatever has to happen between two
// of them happens here.

import { $, isTouch } from './interface/shared/scripts/dom.js';
import { drawIcons } from './interface/shared/icons/icons.js';
import { createControls } from './interface/controls/index.js';
import { capture } from './interface/capture/index.js';
import { createEditor } from './interface/editor/index.js';
import { createFiles } from './interface/files/index.js';
import { createHelp } from './interface/help/index.js';
import { createRunner } from './engine/runner/index.js';
import { createScreen } from './engine/screen/index.js';
import { createSensors } from './engine/sensors/index.js';
import { createSound } from './engine/sound/index.js';
import { needsOf } from './engine/sensors/needs.js';
import { createOverwrite } from './interface/overwrite/index.js';
import { makeLink, takeLink } from './interface/link/index.js';
import { createSimulator } from './interface/simulator/index.js';
import { createTabs } from './interface/tabs/index.js';
import { goOffline } from './interface/offline/index.js';
import { loadContent } from './interface/content/index.js';
import { download } from './interface/shared/scripts/download.js';
import * as api from './api/index.js';

const NARROW = 1100; // below this, help covers the code
const RERUN_PAUSE_MS = 100; // at least this long between runs while a number changes

let running = null; // the program that is running: one of the tabs
let live = null; // the program that was run last, until Esc: it runs again when a number in it changes
let isBooting = false;
let isTouched = false; // the user has started to do something

const sensors = createSensors({ onChange() {} });
const screen = createScreen($('#screen'), { onResize: sensors.setScreen });
const sound = createSound();

const editor = createEditor($('#stage'), {
  onInput() {
    isTouched = true;
    if (!running) overwrite.restore();
    tabs.changed();
  },
  onNumberChange: rerun,
});

const tabs = createTabs($('#tabs'), {
  editor,
  onClose(program) {
    isTouched = true;
    if (program === running) stop();
    controls.setStatus(`closed ${program.name}.`, '', { label: 'bring it back', onClick: bringBack });
  },
  onProblem: (message) => controls.setStatus(message, 'error'),
});

const overwrite = createOverwrite({ editor: $('#editor'), crash: $('#crash'), onCrashTap: () => stop() });

const runner = createRunner({
  workerUrl: new URL('./api/worker.js', import.meta.url),
  screen,
  buffers: sensors.buffers,
  onSound: sound.play,
  onEffect: overwrite.apply,
  onRequest: sensors.request,
  onEnd({ reason, kind, message, line, code }) {
    const wasBooting = isBooting;
    const program = running;
    setRunning(null);
    sensors.stop();
    isBooting = false;
    if (reason === 'error') {
      editor.show(true);
      program?.page.markWrong(line, code);
      const where = !program || program === tabs.current ? '' : `${program.name}: `;
      const what = kind === 'syntax' ? 'syntax error' : 'error';
      controls.setStatus(`${where}${what}${line ? ` on line ${line}` : ''}: ${message}`, 'error');
    } else if (!wasBooting || reason === 'stopped') {
      controls.setStatus(reason === 'stopped' ? 'stopped' : 'ready');
    }
  },
});

function setRunning(program) {
  running = program;
  tabs.setRunning(program);
}

// Runs the tab in front, instead of whatever is running.
function run({ keepFocus = false } = {}) {
  if (!tabs.current) return; // still starting up
  isTouched = true;
  isBooting = false;
  sound.wake();
  overwrite.restore();
  overwrite.start();
  setRunning(tabs.current);
  live = running;
  running.page.markWrong(null);
  controls.setStatus('running, esc to stop', 'running');
  const { code } = running;
  // Keys go to whatever was clicked last: the code, or the run button.
  const needs = needsOf(code);
  if (needs.keys && !keepFocus) document.activeElement?.blur();
  if (needs.motion) simulator?.offer();
  return runner.run(code, sensors.start(needs));
}

// Numbers can change faster than programs start. Each run gets to start before
// the next one, and the last number always gets its run.
let isRerunning = false;
let wantsRerun = false;

async function rerun() {
  wantsRerun = true;
  if (isRerunning) return;
  isRerunning = true;
  while (wantsRerun && live && live === tabs.current) {
    wantsRerun = false;
    await run({ keepFocus: true });
    await new Promise((resolve) => setTimeout(resolve, RERUN_PAUSE_MS));
  }
  isRerunning = false;
}

// Esc: always ends the program, all its effects, and shows the code.
function stop() {
  live = null;
  runner.stop();
  sound.silence();
  overwrite.restore();
  editor.show(true);
}

function bringBack() {
  tabs.reopen();
  setRunningStatus('ready');
}

// For news that should not hide that something is running.
function setRunningStatus(text) {
  if (running) controls.setStatus('running, esc to stop', 'running');
  else controls.setStatus(text);
}

// A phone needs no pretend phone.
const simulator = isTouch ? null : createSimulator($('#simulator'), { onPose: sensors.simulate, onShake: sensors.shake });
$('#open-simulator').hidden = !simulator;

const files = createFiles({
  onLoad(name, code) {
    isTouched = true;
    tabs.openNew({ name, code });
    setRunningStatus('loaded, ctrl+enter to run');
  },
  onSave(program, name, code) {
    tabs.setSaved(program, name, code);
    controls.setStatus(`saved ${name}`);
  },
  onProblem: (message) => controls.setStatus(message, 'error'),
});

async function captureAll() {
  const name = `${(running ?? tabs.current)?.name.replace(/\.\w+$/, '') ?? 'gljch'}.png`;
  try {
    download(name, await capture());
    controls.setStatus(`captured ${name}`);
  } catch (error) {
    controls.setStatus(`could not capture: ${error.message}`, 'error');
  }
}

async function copyLink() {
  if (!tabs.current) return; // still starting up
  tabs.commitName();
  const link = await makeLink(tabs.current);
  try {
    await navigator.clipboard.writeText(link);
    controls.setStatus('link copied, send it to somebody');
  } catch {
    history.replaceState(null, '', link);
    controls.setStatus('the link is in the address bar, copy it from there');
  }
}

// Opens the program in a link, and does not run it: it is somebody else's.
async function openLink() {
  try {
    const program = await takeLink();
    if (!program) return false;
    tabs.openNew({ ...program, saved: '' });
    setRunningStatus('this came in a link, ctrl+enter to run');
    return true;
  } catch {
    controls.setStatus('this link is damaged, ask for it again', 'error');
    return false;
  }
}

const controls = createControls({
  run: () => run(),
  stop,
  save() {
    if (!tabs.current) return; // still starting up
    tabs.commitName();
    files.save(tabs.current);
  },
  load: files.load,
  newTab: tabs.openBlank,
  closeTab: tabs.closeCurrent,
  openTab: tabs.open,
  toggleOverwrite() {
    overwrite.set(!overwrite.isOn);
    controls.setOverwrite(overwrite.isOn);
  },
  toggleCode: () => editor.show(!editor.isVisible),
  toggleSimulator: () => simulator?.toggle(),
  toggleHelp: () => help?.toggle(),
  capture: captureAll,
  copyLink,
});

drawIcons();
overwrite.set(true); // on from the start: the page shows it pressed
const wasRestored = tabs.restore();
const wasLinked = await openLink();
addEventListener('hashchange', openLink);
goOffline({ mayReload: () => !isTouched }).catch((error) => console.warn('offline mode:', error));

let help = null;
const content = await loadContent();

help = createHelp($('#help'), { ...content, api }, {
  onLoad(example) {
    isTouched = true;
    tabs.openSample(example);
    setRunningStatus('loaded, ctrl+enter to run');
    if (innerWidth < NARROW) help.toggle(false);
  },
});

if (!wasRestored && !wasLinked) tabs.openSample(content.examples[0]);
if (!isTouched) {
  isBooting = true;
  runner.run(content.boot);
}
