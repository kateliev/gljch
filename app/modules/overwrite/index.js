// Editor effects and Screen overwrite.
//
// A program may always wreck how the editor looks (editor.* and ui.* commands).
// It is all CSS, and the code text is never touched, so restore() always works.
// Screen overwrite decides only one thing: whether the program's picture covers
// the code (on) or stays under it (off).
//
// ui.* commands change only the lines and shadows of the whole interface: skin.js.

import { $ } from '../../shared/scripts/dom.js';
import { createSkin } from './skin.js';

export function createOverwrite({ editor, crash, onCrashTap }) {
  let isOn = false;
  let isLive = false; // from start() to restore(): the program's picture is up
  const timers = new Map();
  const skin = createSkin();

  function setClassFor(ms, name) {
    clearTimeout(timers.get(name));
    editor.classList.add(name);
    timers.set(name, setTimeout(() => editor.classList.remove(name), Number(ms) || 0));
  }

  const effects = {
    ui: (command) => skin.apply(command),
    shake: (ms) => setClassFor(ms, 'is-shaking'),
    glitch: (ms) => setClassFor(ms, 'is-glitching'),
    tilt: (degrees) => { editor.style.rotate = `${Number(degrees) || 0}deg`; },
    invert: () => { editor.style.filter = editor.style.filter ? '' : 'invert(1)'; },
    fade: (a) => { editor.style.opacity = Math.min(1, Math.max(0, Number(a) || 0)); },
    crash: (lines) => {
      $('.crash__text', crash).textContent = lines.join('\n');
      crash.hidden = false;
    },
  };

  function apply({ name, value }) {
    if (Object.hasOwn(effects, name)) effects[name](value);
  }

  function lift() {
    document.body.classList.toggle('is-overwriting', isOn && isLive);
  }

  function start() {
    isLive = true;
    lift();
  }

  function restore() {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    editor.classList.remove('is-shaking', 'is-glitching');
    editor.style.rotate = editor.style.filter = editor.style.opacity = '';
    crash.hidden = true;
    skin.reset();
    isLive = false;
    lift();
  }

  // Changes only what covers what; the effects stay.
  function set(on) {
    isOn = on;
    lift();
  }

  // A phone has no Esc key.
  crash.addEventListener('click', onCrashTap);

  return { get isOn() { return isOn; }, set, apply, start, restore };
}
