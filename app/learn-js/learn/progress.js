// What a learner has done, remembered in this browser. No points and no scores:
// only which steps the machine saw done, which lessons were finished or opened
// early, where they were, and which commands their programs have used.
// key: each learner has their own, see learners/store.js.

import { keepStorage } from '../learners/store.js';

const empty = () => ({ passed: [], finished: [], opened: [], known: [], at: null });

export function createProgress(key, storage = globalThis.localStorage) {
  let state = empty();
  try {
    state = { ...state, ...JSON.parse(storage.getItem(key)) };
  } catch { /* nothing there yet, or nothing that makes sense */ }

  function save() {
    try { storage.setItem(key, JSON.stringify(state)); } catch { /* then it is forgotten */ }
  }

  const add = (list, item) => {
    if (state[list].includes(item)) return false;
    state[list].push(item);
    save();
    return true;
  };

  return {
    hasPassed: (lesson, step) => state.passed.includes(`${lesson}/${step}`),
    pass: (lesson, step) => add('passed', `${lesson}/${step}`),
    isFinished: (lesson) => state.finished.includes(lesson),
    finish(lesson) {
      keepStorage();
      return add('finished', lesson);
    },
    isOpened: (lesson) => state.opened.includes(lesson),
    open: (lesson) => add('opened', lesson),
    // Gives whether any of them was new.
    know: (names) => names.map((name) => add('known', name)).some(Boolean),
    knows: (name) => state.known.includes(name),
    get at() { return state.at; },
    set at(place) { state.at = place; save(); },
  };
}
