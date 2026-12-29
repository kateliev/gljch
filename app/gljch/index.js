// Puts the layers together: the engine, its commands (api/) and the interface.
// Their parts do not know about each other; whatever has to happen between two
// of them happens here. Every gljch page starts it, each with its own options:
// play-js/ with none, others with their own help pages, worker or storage.

import { $, device, isPhone, isTouch } from '../interface/shared/scripts/dom.js';
import { drawIcons } from '../interface/shared/icons/icons.js';
import { createControls } from '../interface/controls/index.js';
import { capture } from '../interface/capture/index.js';
import { createEditor } from '../interface/editor/index.js';
import { rolesOf } from '../interface/editor/roles.js';
import { createGrid } from '../interface/grid/index.js';
import { createGauges } from '../interface/gauges/index.js';
import { createFiles } from '../interface/files/index.js';
import { createHelp } from '../interface/help/index.js';
import { createRecorder } from '../engine/recorder/index.js';
import { createRunner } from '../engine/runner/index.js';
import { createScreen } from '../engine/screen/index.js';
import { createSensors } from '../engine/sensors/index.js';
import { createSound } from '../engine/sound/index.js';
import { needsOf } from '../engine/sensors/needs.js';
import { createOverwrite } from '../interface/overwrite/index.js';
import { createHand } from '../interface/hand/index.js';
import { makeLink, makeShortLink, takeLink } from '../interface/link/index.js';
import { createAsk } from '../interface/ask/index.js';
import { createOffer } from '../interface/offer/index.js';
import { createOrientation } from '../interface/phone/orientation.js';
import { createPhone } from '../interface/phone/index.js';
import { createSend } from '../interface/send/index.js';
import { createTape } from '../interface/tape/index.js';
import { createSenses } from '../interface/senses/index.js';
import { createSimulator } from '../interface/simulator/index.js';
import { createTabs } from '../interface/tabs/index.js';
import { countVisit } from '../interface/visits/index.js';
import { onNewer } from '../interface/offline/index.js';
import { loadContent, translate } from '../interface/content/index.js';
import { languages } from '../interface/content/languages/index.js';
import { chooseLanguage, rememberLanguage, translateTips } from '../interface/language/index.js';
import { offer as offerTexts } from '../interface/content/offer.js';
import { phone as phoneTexts } from '../interface/content/phone.js';
import { send as sendTexts } from '../interface/content/send.js';
import { tape as tapeTexts } from '../interface/content/tape.js';
import { permissions } from '../interface/content/permissions.js';
import { download } from '../interface/shared/scripts/download.js';
import * as api from '../api/index.js';

const NARROW = 1100; // below this, help covers the code
const RUN_HINT = isTouch ? 'press run' : 'ctrl+enter to run';
const ASKING_MS = 300; // an answer faster than this was not a question
const RERUN_PAUSE_MS = 100; // at least this long between runs while a number changes

const PROGRAMS = new URL('../api/worker.js', import.meta.url);

// worker: the script that runs programs, see api/worker.js
// tabsKey: where the open tabs are remembered, see interface/tabs/storage.js
// share: false leaves out links, the phone and tape (their buttons may then be missing)
// pages: the help's tabs, see interface/help/index.js. Their actions are below, at createHelp().
// words: more words for the help, over its own: an object, or async (language) => object
// first: { file, code }, the program in the first tab of a first visit
// openHelp: the help is open from the start
export async function startGljch({ worker = PROGRAMS, tabsKey, share = true, pages, words, first, openHelp = false } = {}) {
  // What a help page can follow: 'run' (the program), 'end' ({ reason, kind,
  // message, line, program }), 'trace' (what a worker reports, see learn-js/spy.js)
  // and 'place' (what the number at the cursor is for, see showNumber()).
  const listeners = {};
  const on = (name, listener) => { (listeners[name] ??= []).push(listener); };
  const emit = (name, value) => listeners[name]?.forEach((listener) => listener(value));

  let running = null; // the program that is running: one of the tabs
  let live = null; // the program that was run last, until Esc: it runs again when a number in it changes
  let isBooting = false;
  let askingTimer = 0;
  let isTouched = false; // the user has started to do something
  let picture = null; // the last one dropped in, opened or pasted: pic() in a program

  const sound = createSound();
  const sensors = createSensors({ getAudio: () => sound.wake(), getOutput: () => sound.output, onChange: onSense });
  const screen = createScreen({ lower: $('#screen'), upper: $('#paint') }, { onResize: sensors.setScreen });

  const offer = createOffer($('#offer'), { texts: offerTexts });
  const ask = createAsk($('#ask'), { onAnswer: sensors.answerInput });

  const recorder = createRecorder({
    screen,
    sound,
    getMic: () => sensors.micTrack,
    onFile: ({ blob, kind, extension }) => offer.show({ blob, kind, name: `${nameOfPicture()}.${extension}` }),
    onRecording: offer.showRecording,
    onProblem: () => setStatus(offerTexts.problem, 'error'),
  });

  // Only a page that has it: learn-js. play-js is for playing, not for measuring.
  const grid = $('#grid') ? createGrid($('#grid'), { onChange: (on) => controls.setGrid(on) }) : null;
  const gauges = $('#gauge') ? createGauges($('#gauge')) : null;

  // What the number at the cursor in the code is for (editor/roles.js): its place
  // on the screen, on the grid, or anything else, on a gauge. Help pages hear it
  // too, as 'place'.
  function showNumber(number) {
    const isPlace = number && ('x' in number || 'y' in number);
    grid?.point(isPlace ? number : null);
    gauges?.show(isPlace ? null : number);
    emit('place', number);
  }

  const editor = createEditor($('#stage'), {
    onInput() {
      isTouched = true;
      if (!running) overwrite.restore();
      tabs.changed();
    },
    onNumberChange: rerun,
    onPlace: showNumber,
  });

  const tabs = createTabs($('#tabs'), {
    editor,
    storageKey: tabsKey,
    onClose(program) {
      isTouched = true;
      if (program === running) stop();
      setStatus(`closed ${program.name}.`, '', { label: 'bring it back', onClick: bringBack });
    },
    onProblem: (message) => setStatus(message, 'error'),
  });

  const hand = createHand({ onMove: screen.move });

  const overwrite = createOverwrite({ editor: $('#editor'), crash: $('#crash'), onCrashTap: () => stop(), onSettle: screen.settle });

  const runner = createRunner({
    workerUrl: worker,
    screen,
    buffers: sensors.buffers,
    onSound: sound.play,
    onEffect: overwrite.apply,
    onRequest({ name, value }) {
      if (name === 'snap') recorder.snap();
      else if (name === 'record') recorder.record(value);
      else if (name === 'orientation') orientation.ask(value);
      else if (name === 'input') ask.open(value);
      else if (name === 'trace') { if (!isBooting) emit('trace', value); }
      else sensors.request({ name, value });
    },
    onEnd({ reason, kind, message, line, code }) {
      const wasBooting = isBooting;
      const program = running;
      setRunning(null);
      clearTimeout(askingTimer);
      ask.close();
      sensors.stop();
      orientation.letGo();
      if (reason !== 'done') {
        sound.silence();
        recorder.stop(); // a still picture can be recorded, too
      }
      sound.hold(false);
      isBooting = false;
      if (reason === 'error') {
        overwrite.setUnder(true); // or nobody could read it
        if (!wasBooting) editor.show(true);
        const where = !program || program === tabs.current ? '' : `${program.name}: `;
        const what = kind === 'syntax' ? 'syntax error' : 'error';
        setStatus(`${where}${what}${line ? ` on line ${line}` : ''}: ${message}`, 'error');
        program?.page.markWrong(line, code); // after setStatus, which may grow the bar above it
      } else if (!wasBooting || reason === 'stopped') {
        setStatus(reason === 'stopped' ? 'stopped' : 'ready');
      }
      if (!wasBooting) emit('end', { reason, kind, message, line, program });
    },
  });

  function setRunning(program) {
    running = program;
    tabs.setRunning(program);
    controls.setRunning(Boolean(program));
    phone?.setRunning(Boolean(program));
  }

  function setStatus(text, kind, button) {
    controls.setStatus(text, kind, button);
  }

  // Runs the tab in front, instead of whatever is running.
  function run({ keepFocus = false } = {}) {
    if (!tabs.current) return; // still starting up
    // Without shared memory there are no sensors, and wait() would drain the battery.
    if (phone && !crossOriginIsolated) return setStatus(phoneTexts.cannotRun, 'error');
    isTouched = true;
    isBooting = false;
    setHand(false);
    sound.wake();
    sound.hold(true);
    ask.close();
    recorder.stop();
    orientation.letGo();
    overwrite.restore();
    overwrite.start();
    setRunning(tabs.current);
    live = running;
    emit('run', running);
    running.page.markWrong(null);
    showRunning();
    const { code } = running;
    // Keys go to whatever was clicked last: the code, or the run button.
    const needs = needsOf(code);
    if ((needs.keys || phone) && !keepFocus) document.activeElement?.blur(); // on a phone, the keyboard goes away
    if (needs.motion) simulator?.offer();
    if (phone) help?.toggle(false); // it would hide the picture
    if (needs.picture && !picture) setStatus('running. drop a picture here for pic(), or paste one', 'running');
    return runner.run(code, sensors.start(needs), picturesFor(needs));
  }

  // Only for a program that asks for them. The screen is taken now, before
  // anything else is painted on it.
  function picturesFor(needs) {
    if (!needs.picture && !needs.mess) return null;
    const given = needs.picture ? picture : null;
    const mess = needs.mess ? screen.mess() : null;
    return Promise.resolve(mess).then((taken) => ({ given, mess: taken }));
  }

  // It joins the mess, and a program that uses it starts again with it.
  function takePicture(name, bitmap, at) {
    isTouched = true;
    stopBoot();
    picture?.close();
    picture = bitmap;
    if (!running) screen.settle(); // what the last program painted stays above until then, and would hide it
    screen.paste(bitmap, at);
    const needs = running ? needsOf(running.code) : {};
    if (running && running === live && live === tabs.current && (needs.picture || needs.mess)) rerun();
    else setRunningStatus(`${name} is on the screen: pic() has it, grab() all of the screen`);
  }

  // The start picture runs by itself. Anything the user does with the screen ends it.
  function stopBoot() {
    if (isBooting) runner.stop();
  }

  // --- the wall

  const WALL_HINT = 'drag the screen';

  // Only between runs: the paint of a program stays where the screen is.
  function toggleHand() {
    if (hand.isOn) return setHand(false);
    if (running) return setStatus('stop the program first, then move the wall');
    stopBoot();
    setHand(true);
  }

  function setHand(on) {
    if (on === hand.isOn) return;
    hand.set(on);
    controls.setHand(on);
    if (!on) return setStatus('ready');
    setStatus(WALL_HINT, '', { label: 'back to the middle', onClick: screen.home });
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
    setHand(false);
    send?.close();
    tape?.close();
    ask.close();
    runner.stop();
    sound.silence();
    sensors.stopChirp();
    overwrite.restore();
    editor.show(true);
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

  const phone = isPhone ? createPhone({
    onBrake: () => stop(),
    onPeek() { if (running || overwrite.canCover) toggleCode(); },
  }) : null;

  // Computers are not turned, so there is nothing to say about it.
  const orientation = createOrientation({
    onAnswer(answer) {
      if (!running || !isTouch) return;
      const { needsFullscreen, goFullscreen, impossible } = phoneTexts.turning;
      if (answer === 'locked') showRunning();
      else if (answer === 'impossible') setStatus(impossible, 'running');
      else setStatus(needsFullscreen, 'running', { label: goFullscreen, onClick: () => controls.toggleFullscreen() });
    },
  });

  const send = share ? createSend($('#send-panel'), { texts: sendTexts, onCopy: copy }) : null;

  const tape = share ? createTape($('#tape-panel'), {
    texts: tapeTexts,
    getAudio: () => sound.wake(),
    onReceive(program) {
      isTouched = true;
      tabs.openNew({ ...program, saved: '' });
      setRunningStatus(`loaded from tape, ${RUN_HINT}`);
    },
  }) : null;

  // A phone needs no pretend phone.
  const simulator = isTouch ? null : createSimulator($('#simulator'), { onPose: sensors.simulate, onShake: sensors.shake });
  $('#open-simulator').hidden = !simulator;

  const files = createFiles({
    onLoad(name, code) {
      isTouched = true;
      tabs.openNew({ name, code });
      setRunningStatus(`loaded, ${RUN_HINT}`);
    },
    onPicture: takePicture,
    onSave(program, name, code) {
      tabs.setSaved(program, name, code);
      setStatus(`saved ${name}`);
    },
    onProblem: (message) => setStatus(message, 'error'),
  });
  files.takeDrops(document);

  function save() {
    if (!tabs.current) return; // still starting up
    tabs.commitName();
    files.save(tabs.current);
  }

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
    tape.close();
    send.open(await makeShortLink(tabs.current));
  }

  function openTape() {
    if (!tabs.current) return;
    tabs.commitName();
    send.close();
    tape.open(tabs.current);
  }

  // Opens the program in a link, and does not run it: it is somebody else's.
  async function openLink() {
    try {
      const program = await takeLink();
      if (!program) return false;
      tabs.openNew({ ...program, saved: '' });
      setRunningStatus(`this came in a link, ${RUN_HINT}`);
      return true;
    } catch {
      setStatus('this link is damaged, ask for it again', 'error');
      return false;
    }
  }

  // Where a program can cover the code, this lifts the code out of the paint and
  // lets it sink again. Elsewhere it hides the code and shows it.
  function toggleCode() {
    if (!overwrite.canCover) return editor.show(!editor.isVisible);
    const isSeen = editor.isVisible && overwrite.isUnder;
    editor.show(true);
    overwrite.setUnder(!isSeen);
  }

  const controls = createControls({
    run: () => run(),
    stop,
    save,
    load: files.load,
    newTab: tabs.openBlank,
    closeTab: tabs.closeCurrent,
    openTab: tabs.open,
    toggleOverwrite() {
      overwrite.set(!overwrite.isOn);
      controls.setOverwrite(overwrite.isOn);
    },
    toggleCode,
    toggleSimulator: () => simulator?.toggle(),
    toggleHelp: () => help?.toggle(),
    capture: captureAll,
    copyLink,
    sendToPhone,
    openTape,
    openPicture: files.loadPicture,
    toggleHand,
    toggleGrid: () => grid?.toggle(),
  });

  drawIcons();
  if (grid) controls.setGrid(grid.isOn);
  setStatus('ready');
  overwrite.set(true); // on from the start: the page shows it pressed
  const wasRestored = tabs.restore();
  const wasLinked = share && await openLink();
  if (share) addEventListener('hashchange', openLink);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && running && !crossOriginIsolated) stop();
  });
  onNewer(() => {
    if (!running) setStatus('there is a newer gljch.', '', { label: 'load it', onClick: () => location.reload() });
  });

  let help = null;
  const content = await loadContent();
  editor.setRoles(rolesOf(content.reference.map(({ signature }) => signature))); // which numbers are an x, a y or a hue
  const codes = languages.map(({ code }) => code);
  let language = chooseLanguage(codes);
  // The help's words, with the page's own over them.
  const dressed = async (next, code) => {
    const more = typeof words === 'function' ? await words(code) : words;
    return more ? { ...next, help: over(next.help, more) } : next;
  };
  const translated = await dressed(await translate(content, language), language); // what a language lacks is English, so it never fails
  translateTips(translated.tips);

  // What a help page may do (pages get them as help.actions).
  const actions = {
    on,
    get current() { return tabs.current; }, // the program in front: { name, code, page }
    open({ file, code }, how) { // a program into a tab, as an example is
      isTouched = true;
      stopBoot();
      return tabs.openSample({ file, code }, how);
    },
    select: (program) => tabs.select(program),
    dropSample: (program) => tabs.dropSample(program),
    write(code, kind) { tabs.current?.page.write(code, kind); }, // into the tab in front; kind: see editor/edit.js
    run: () => run(),
    rerun,
    save, // the program in front, as a file
    stop,
    setStatus,
    toggle: (isOpen) => help.toggle(isOpen),
    grid: (on) => grid?.set(on), // the rulers and grid on or off, where the page has them
  };

  // The same object, so that `current` stays a getter.
  help = createHelp($('#help'), translated, { api, languages, pages }, Object.assign(actions, {
    onLoad(example) {
      isTouched = true;
      tabs.openSample(example);
      setRunningStatus(`loaded, ${RUN_HINT}`);
      if (innerWidth < NARROW) help.toggle(false);
    },
    // Only the help and the tooltips change. A slow answer for a language that was
    // left again since is not shown.
    async onLanguage(code) {
      language = code;
      rememberLanguage(code);
      const next = await dressed(await translate(content, code), code);
      if (code !== language) return;
      translateTips(next.tips);
      help.show(next);
    },
  }));

  if (!wasRestored && !wasLinked) tabs.openSample(first ?? content.examples[0]);
  if (openHelp) help.toggle(true);
  if (!isTouched && !phone) { // on a phone nothing runs by itself
    isBooting = true;
    runner.run(content.boot);
  }
  countVisit();
  return actions;
}

// One level deeper than a spread: { tabs: { a }, close } over { tabs: { b } } keeps both tabs.
function over(base, more) {
  const isGroup = (value) => value && typeof value === 'object';
  const both = { ...base };
  for (const [key, value] of Object.entries(more)) both[key] = isGroup(value) && isGroup(base[key]) ? { ...base[key], ...value } : value;
  return both;
}
