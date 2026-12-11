// Puts the modules together. Modules do not know about each other; whatever
// has to happen between two of them happens here.

import { $, isTouch } from './shared/scripts/dom.js';
import { drawIcons } from './shared/icons/icons.js';
import { createControls } from './modules/controls/index.js';
import { createEditor } from './modules/editor/index.js';
import { createFiles } from './modules/files/index.js';
import { createHelp } from './modules/help/index.js';
import { createRunner } from './modules/runner/index.js';
import { createScreen } from './modules/screen/index.js';
import { createSound } from './modules/sound/index.js';
import { createOverwrite } from './modules/overwrite/index.js';
import { goOffline } from './modules/offline/index.js';
import { loadContent } from './content/index.js';

const NARROW = 1100; // below this, help covers the code

let isRunning = false;
let isBooting = false;
let isTouched = false; // the user has started to do something

const screen = createScreen($('#screen'));
const sound = createSound();

const editor = createEditor($('#stage'), {
  onInput() {
    isTouched = true;
    if (!isRunning) overwrite.restore();
  },
});

const overwrite = createOverwrite({ editor: $('#editor'), crash: $('#crash'), onCrashTap: () => stop() });

const runner = createRunner({
  screen,
  onSound: sound.play,
  onEffect: overwrite.apply,
  onEnd({ reason, kind, message, line }) {
    const wasBooting = isBooting;
    isRunning = isBooting = false;
    if (reason === 'error') {
      editor.show(true);
      const what = kind === 'syntax' ? 'syntax error' : 'error';
      controls.setStatus(`${what}${line ? ` on line ${line}` : ''}: ${message}`, 'error');
    } else if (!wasBooting || reason === 'stopped') {
      controls.setStatus(reason === 'stopped' ? 'stopped' : 'ready');
    }
  },
});

function run() {
  isTouched = true;
  isBooting = false;
  sound.wake();
  overwrite.restore();
  overwrite.start();
  isRunning = true;
  controls.setStatus('running, esc to stop', 'running');
  runner.run(editor.code);
}

// Esc: always ends the program, all its effects, and shows the code.
function stop() {
  runner.stop();
  sound.silence();
  overwrite.restore();
  editor.show(true);
}

// Puts another program in the editor.
function open(code, fileName) {
  isTouched = true;
  stop();
  editor.load(code);
  controls.setTitle(fileName);
  controls.setStatus('loaded, ctrl+enter to run');
}

const files = createFiles({
  getCode: () => editor.code,
  onLoad: (name, code) => open(code, name),
  onSave(name) {
    controls.setTitle(name);
    controls.setStatus(`saved ${name}`);
  },
  onProblem: (message) => controls.setStatus(message, 'error'),
});

const controls = createControls({
  run,
  stop,
  save: files.save,
  load: files.load,
  rename(name) {
    isTouched = true;
    return files.rename(name);
  },
  focusCode: editor.focus,
  toggleOverwrite() {
    overwrite.set(!overwrite.isOn);
    controls.setOverwrite(overwrite.isOn);
  },
  toggleCode: () => editor.show(!editor.isVisible),
  toggleHelp: () => help?.toggle(),
});

drawIcons();
goOffline({ mayReload: () => !isTouched }).catch((error) => console.warn('offline mode:', error));

let help = null;
const content = await loadContent();

help = createHelp($('#help'), content, {
  onLoad({ file, code }) {
    open(code, files.rename(file));
    if (innerWidth < NARROW) help.toggle(false);
  },
});

if (!isTouched) {
  const [{ file, code }] = content.examples;
  editor.start(code);
  controls.setTitle(files.rename(file));
  if (!isTouch) editor.focus();
  isBooting = true;
  runner.run(content.boot);
}
