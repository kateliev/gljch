// Puts the layers together: the engine, its commands (api/) and the interface.
// Their parts do not know about each other; whatever has to happen between two
// of them happens here.

import { $, device, isPhone, isTouch } from './interface/shared/scripts/dom.js';
import { drawIcons } from './interface/shared/icons/icons.js';
import { createControls } from './interface/controls/index.js';
import { capture } from './interface/capture/index.js';
import { createEditor } from './interface/editor/index.js';
import { createFiles } from './interface/files/index.js';
import { createHelp } from './interface/help/index.js';
import { createRecorder } from './engine/recorder/index.js';
import { createRunner } from './engine/runner/index.js';
import { createScreen } from './engine/screen/index.js';
import { createSensors } from './engine/sensors/index.js';
import { createSound } from './engine/sound/index.js';
import { needsOf } from './engine/sensors/needs.js';
import { createOverwrite } from './interface/overwrite/index.js';
import { makeLink, makeShortLink, takeLink } from './interface/link/index.js';
import { createOffer } from './interface/offer/index.js';
import { createPhone } from './interface/phone/index.js';
import { createSend } from './interface/send/index.js';
import { createSenses } from './interface/senses/index.js';
import { createSimulator } from './interface/simulator/index.js';
import { createTabs } from './interface/tabs/index.js';
import { goOffline } from './interface/offline/index.js';
import { loadContent } from './interface/content/index.js';
import { offer as offerTexts } from './interface/content/offer.js';
import { phone as phoneTexts } from './interface/content/phone.js';
import { send as sendTexts } from './interface/content/send.js';
import { permissions } from './interface/content/permissions.js';
import { download } from './interface/shared/scripts/download.js';
import * as api from './api/index.js';

const NARROW = 1100; // below this, help covers the code
const RUN_HINT = isTouch ? 'press run' : 'ctrl+enter to run';
const ASKING_MS = 300; // an answer faster than this was not a question
const RERUN_PAUSE_MS = 100; // at least this long between runs while a number changes

let running = null; // the program that is running: one of the tabs
let live = null; // the program that was run last, until Esc: it runs again when a number in it changes
let isBooting = false;
let askingTimer = 0;
let isTouched = false; // the user has started to do something

const sound = createSound();
const sensors = createSensors({ getAudio: () => sound.wake(), onChange: onSense });
const screen = createScreen($('#screen'), { onResize: sensors.setScreen });

const offer = createOffer($('#offer'), { texts: offerTexts });

const recorder = createRecorder({
  canvas: $('#screen'),
  screen,
  sound,
  getMic: () => sensors.micTrack,
  onFile: ({ blob, kind, extension }) => offer.show({ blob, kind, name: `${nameOfPicture()}.${extension}` }),
  onRecording: offer.showRecording,
  onProblem: () => setStatus(offerTexts.problem, 'error'),
});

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
    setStatus(`closed ${program.name}.`, '', { label: 'bring it back', onClick: bringBack });
  },
  onProblem: (message) => setStatus(message, 'error'),
});

const overwrite = createOverwrite({ editor: $('#editor'), crash: $('#crash'), onCrashTap: () => stop() });

const runner = createRunner({
  workerUrl: new URL('./api/worker.js', import.meta.url),
  screen,
  buffers: sensors.buffers,
  onSound: sound.play,
  onEffect: overwrite.apply,
  onRequest({ name, value }) {
    if (name === 'snap') recorder.snap();
    else if (name === 'record') recorder.record(value);
    else sensors.request({ name, value });
  },
  onEnd({ reason, kind, message, line, code }) {
    const wasBooting = isBooting;
    const program = running;
    setRunning(null);
    clearTimeout(askingTimer);
    sensors.stop();
    if (reason !== 'done') recorder.stop(); // a still picture can be recorded, too
    isBooting = false;
    if (reason === 'error') {
      if (!wasBooting) showCode();
      program?.page.markWrong(line, code);
      const where = !program || program === tabs.current ? '' : `${program.name}: `;
      const what = kind === 'syntax' ? 'syntax error' : 'error';
      setStatus(`${where}${what}${line ? ` on line ${line}` : ''}: ${message}`, 'error');
    } else if (!wasBooting || reason === 'stopped') {
      setStatus(reason === 'stopped' ? 'stopped' : 'ready');
    }
  },
});

function setRunning(program) {
  running = program;
  tabs.setRunning(program);
  phone?.setRunning(Boolean(program));
}

function setStatus(text, kind, button) {
  controls.setStatus(text, kind, button);
  if (text !== permissions.running && text !== 'ready') phone?.say(text);
}

function showCode() {
  if (phone) phone.showCode();
  else editor.show(true);
}

// Runs the tab in front, instead of whatever is running.
function run({ keepFocus = false } = {}) {
  if (!tabs.current) return; // still starting up
  // Without shared memory there are no sensors, and wait() would drain the battery.
  if (phone && !crossOriginIsolated) return showStart();
  isTouched = true;
  isBooting = false;
  sound.wake();
  recorder.stop();
  overwrite.restore();
  overwrite.start();
  setRunning(tabs.current);
  live = running;
  running.page.markWrong(null);
  showRunning();
  const { code } = running;
  // Keys go to whatever was clicked last: the code, or the run button.
  const needs = needsOf(code);
  if (needs.keys && !keepFocus) document.activeElement?.blur();
  if (needs.motion) simulator?.offer();
  senses.offer({ ...needs, motion: needs.motion && !simulator });
  phone?.showPicture();
  return runner.run(code, sensors.start(needs).then(() => phone && controls.enterFullscreen()));
}

// --- camera, microphone and motion

const sensing = {}; // name: { state, isMuted }

function onSense(name, now) {
  sensing[name] = now;
  senses.show(name, now);
  if (running && !isBooting) showRunning();
}

// Presses the camera's button, or another's.
async function toggleSense(name) {
  const { state, isMuted } = await sensors.toggle(name);
  if (isMuted) return;
  if (state === 'denied') setStatus(permissions[name].allow[device], 'error');
  if (state === 'missing') setStatus(permissions[name].missing);
}

function showRunning() {
  const named = (wanted) => Object.keys(sensing)
    .filter((name) => sensing[name].state === wanted && !sensing[name].isMuted && !(name === 'motion' && simulator))
    .map((name) => permissions[name].name).join(' and ');
  const without = [named('denied'), named('missing')].filter(Boolean).join(' and ');
  if (without) setStatus(permissions.runningWithout(without), 'running');
  else setStatus(permissions.running, 'running');
  clearTimeout(askingTimer);
  if (named('asking')) askingTimer = setTimeout(() => setStatus(permissions.asking(named('asking')), 'running'), ASKING_MS);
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
  send.close();
  runner.stop();
  sound.silence();
  overwrite.restore();
  showCode();
}

function bringBack() {
  tabs.reopen();
  setRunningStatus('ready');
}

// For news that should not hide that something is running.
function setRunningStatus(text) {
  if (running) showRunning();
  else setStatus(text);
}

const senses = createSenses($('#senses'), { texts: permissions, onToggle: toggleSense });

const phone = isPhone ? createPhone({ start: $('#start'), brake: $('#brake'), note: $('#note') }, {
  texts: phoneTexts,
  onStart: () => run(),
  onBrake: () => stop(),
  onCode: (isVisible) => editor.show(isVisible),
}) : null;

function showStart() {
  if (!phone) return;
  const { name, code } = tabs.current ?? { name: '', code: '' }; // still loading
  const needs = needsOf(code);
  const wants = ['camera', 'mic', 'motion'].filter((sense) => needs[sense]).map((sense) => permissions[sense].name);
  phone.showStart(name.replace(/\.js$/, ''), wants.join(' and '));
}

const send = createSend($('#send-panel'), { texts: sendTexts, onCopy: copy });
$('#send').hidden = isPhone;

// A phone needs no pretend phone.
const simulator = isTouch ? null : createSimulator($('#simulator'), { onPose: sensors.simulate, onShake: sensors.shake });
$('#open-simulator').hidden = !simulator;

const files = createFiles({
  onLoad(name, code) {
    isTouched = true;
    tabs.openNew({ name, code });
    setRunningStatus(`loaded, ${RUN_HINT}`);
  },
  onSave(program, name, code) {
    tabs.setSaved(program, name, code);
    setStatus(`saved ${name}`);
  },
  onProblem: (message) => setStatus(message, 'error'),
});

// Named after the program that made it
const nameOfPicture = () => (running ?? tabs.current)?.name.replace(/\.\w+$/, '') ?? 'gljch';

async function captureAll() {
  const name = `${nameOfPicture()}.png`;
  try {
    download(name, await capture());
    setStatus(`captured ${name}`);
  } catch (error) {
    setStatus(`could not capture: ${error.message}`, 'error');
  }
}

async function copyLink() {
  if (!tabs.current) return; // still starting up
  tabs.commitName();
  copy(await makeLink(tabs.current));
}

async function copy(link) {
  try {
    await navigator.clipboard.writeText(link);
    setStatus('link copied, send it to somebody');
  } catch {
    history.replaceState(null, '', link);
    setStatus('the link is in the address bar, copy it from there');
  }
}

async function sendToPhone() {
  if (!tabs.current) return; // still starting up
  tabs.commitName();
  send.open(await makeShortLink(tabs.current));
}

// Opens the program in a link, and does not run it: it is somebody else's.
async function openLink() {
  try {
    const program = await takeLink();
    if (!program) return false;
    tabs.openNew({ ...program, saved: '' });
    setRunningStatus(`this came in a link, ${RUN_HINT}`);
    showStart();
    return true;
  } catch {
    setStatus('this link is damaged, ask for it again', 'error');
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
  toggleCode: () => (phone ? phone.toggleCode() : editor.show(!editor.isVisible)),
  toggleSimulator: () => simulator?.toggle(),
  toggleHelp: () => help?.toggle(),
  capture: captureAll,
  copyLink,
  sendToPhone,
});

drawIcons();
overwrite.set(true); // on from the start: the page shows it pressed
const wasRestored = tabs.restore();
const wasLinked = await openLink();
addEventListener('hashchange', openLink);
showStart();
const offline = goOffline({ mayReload: () => !isTouched, alsoKeep: sensors.files }).catch((error) => console.warn('offline mode:', error));

// The first visit to a phone may have to load twice before anything can run.
async function getReady() {
  if (crossOriginIsolated || !(await offline)) phone?.setReady(crossOriginIsolated);
}
if (wasRestored || wasLinked) getReady();

let help = null;
const content = await loadContent();

help = createHelp($('#help'), { ...content, api }, {
  onLoad(example) {
    isTouched = true;
    tabs.openSample(example);
    setRunningStatus(`loaded, ${RUN_HINT}`);
    if (innerWidth < NARROW) help.toggle(false);
  },
});

if (!wasRestored && !wasLinked) tabs.openSample(content.examples[0]);
if (phone?.isWaiting) showStart(); // now with a name
getReady();
if (!isTouched) {
  isBooting = true;
  runner.run(content.boot);
}
