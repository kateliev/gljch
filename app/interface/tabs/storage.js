// Remembers the open programs in this browser. localStorage is the right place:
// a worker cannot reach it, so a running program can never touch them.

const KEY = 'gljch.tabs'; // play-js; another page names its own

// { active: 0, programs: [{ name, code, saved, isSample }] }, or null
export function read(key = KEY) {
  try {
    const { active, programs } = JSON.parse(localStorage.getItem(key));
    const whole = programs.filter(({ name, code }) => typeof name === 'string' && typeof code === 'string');
    return whole.length ? { active: whole[active] ? active : 0, programs: whole } : null;
  } catch {
    return null; // nothing there, or nothing that makes sense
  }
}

export function write(key = KEY, state) {
  localStorage.setItem(key, JSON.stringify(state));
}
