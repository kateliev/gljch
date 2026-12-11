// What a program may do to the editor's looks in Wild mode. It is all CSS on
// one element, and the code text is never touched, so restore() always works.

import { $ } from '../../shared/scripts/dom.js';

export function createWild({ editor, crash, onCrashTap }) {
  let isOn = false;
  const timers = new Map();

  function setClassFor(ms, name) {
    clearTimeout(timers.get(name));
    editor.classList.add(name);
    timers.set(name, setTimeout(() => editor.classList.remove(name), Number(ms) || 0));
  }

  const effects = {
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
    if (isOn && Object.hasOwn(effects, name)) effects[name](value);
  }

  function start() {
    if (isOn) document.body.classList.add('is-wild-run');
  }

  function restore() {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    editor.classList.remove('is-shaking', 'is-glitching');
    editor.style.rotate = editor.style.filter = editor.style.opacity = '';
    crash.hidden = true;
    document.body.classList.remove('is-wild-run');
  }

  function set(on) {
    isOn = on;
    if (!on) restore();
  }

  // A phone has no Esc key.
  crash.addEventListener('click', onCrashTap);

  return { get isOn() { return isOn; }, set, apply, start, restore };
}
