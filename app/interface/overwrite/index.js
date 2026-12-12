// Editor effects and Screen overwrite.
//
// A program may always wreck how the editor looks (editor.* and ui.* commands).
// It is all CSS, and the code text is never touched, so restore() always works.
// Screen overwrite decides only one thing: whether what the program paints goes
// over the interface (on) or under it (off). Over is like the one screen of an old
// computer: the paint replaces whatever is there, and nothing is mixed. Only the
// masthead and what opens from it stay on top.
//
// ui.* commands change only the lines, shadows and filled buttons of the whole
// interface: skin.js.

import { $ } from '../shared/scripts/dom.js';
import { createSkin } from './skin.js';

export function createOverwrite({ editor, crash, onCrashTap, onSettle }) {
  let isOn = false;
  let isLive = false; // from start() to restore(): there is paint of a program
  let isUnder = false; // somebody wants to see the code for a while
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
    document.body.classList.toggle('is-overwriting', isOn && isLive && !isUnder);
  }

  function start() {
    isLive = true;
    isUnder = false;
    lift();
  }

  function restore() {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    editor.classList.remove('is-shaking', 'is-glitching');
    editor.style.rotate = editor.style.filter = editor.style.opacity = '';
    crash.hidden = true;
    skin.reset();
    onSettle();
    isLive = false;
    lift();
  }

  // Brings the interface back over the paint, or lets it be covered again. The
  // program does not notice.
  function setUnder(under) {
    isUnder = under;
    lift();
  }

  // Changes only what covers what; the effects stay.
  function set(on) {
    isOn = on;
    isUnder = false;
    lift();
  }

  // A phone has no Esc key.
  crash.addEventListener('click', onCrashTap);

  return {
    get isOn() { return isOn; },
    get canCover() { return isOn && isLive; },
    get isUnder() { return isUnder; },
    set,
    setUnder,
    apply,
    start,
    restore,
  };
}
