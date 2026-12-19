// Who learns on this machine, taking turns. Each learner has their own progress
// and their own tabs, under the keys learn-js always used with their id after
// them. No passwords: it is for taking turns, not for keeping secrets.

const KEY = 'gljch.learn-js.learners';
const CHOSEN = 'gljch.learn-js.chosen'; // in sessionStorage: somebody was picked in this tab
const PROGRESS = 'gljch.learn-js.progress';
const TABS = 'gljch.learn-js.tabs';

// Asks the browser to keep what is stored here, so that it is not cleared to make
// room, or after a week away (Safari). Only once a lesson is finished: Firefox
// asks the user first, and that should be when there is something to keep.
export function keepStorage() {
  navigator.storage?.persisted?.().then((isKept) => isKept || navigator.storage.persist()).catch(() => {});
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 32);
const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 36 ** 3).toString(36);
const keysOf = ({ id }) => ({ progress: `${PROGRESS}.${id}`, tabs: `${TABS}.${id}` });

export function createLearners(storage = globalThis.localStorage, session = globalThis.sessionStorage) {
  const get = (where, key) => { try { return where.getItem(key); } catch { return null; } };
  const set = (where, key, value) => { try { where.setItem(key, value); } catch { /* then it is forgotten */ } };
  const remove = (key) => { try { storage.removeItem(key); } catch { /* nothing to remove */ } };

  let state = null;
  try {
    const read = JSON.parse(get(storage, KEY));
    if (Array.isArray(read?.learners) && read.learners.length) state = read;
  } catch { /* nothing there yet, or nothing that makes sense */ }
  if (!state) state = { learners: [], current: null };
  if (!state.learners.length) {
    // A first visit, or one from before there were learners: what is here is the first one's.
    const first = fresh('');
    for (const [base, key] of [[PROGRESS, keysOf(first).progress], [TABS, keysOf(first).tabs]]) {
      const old = get(storage, base);
      if (old !== null) { set(storage, key, old); remove(base); }
    }
    state.learners.push(first);
    state.current = first.id;
    save();
  }
  if (!find(state.current)) state.current = state.learners[0].id;

  function fresh(name, seed = newSeed()) { return { id: newId(), name, seed }; }
  function find(id) { return state.learners.find((learner) => learner.id === id); }
  function save() { set(storage, KEY, JSON.stringify(state)); }

  return {
    get all() { return state.learners; },
    get current() { return find(state.current); },
    // Somebody has to say who they are: there is more than one, and nobody said so in this tab.
    get needsAsking() { return state.learners.length > 1 && get(session, CHOSEN) === null; },
    keys: (learner = find(state.current)) => keysOf(learner),
    choose(id) {
      state.current = id;
      save();
      set(session, CHOSEN, id);
    },
    add(name, seed) {
      const learner = fresh(name, seed);
      state.learners.push(learner);
      save();
      return learner;
    },
    change(id, { name, seed }) {
      Object.assign(find(id), { name, seed });
      save();
    },
    // Their progress and their tabs go too. The last one gives way to a new one.
    remove(id) {
      const { progress, tabs } = keysOf(find(id));
      remove(progress);
      remove(tabs);
      state.learners = state.learners.filter((learner) => learner.id !== id);
      if (!state.learners.length) state.learners.push(fresh(''));
      if (!find(state.current)) state.current = state.learners[0].id;
      save();
    },
  };
}
