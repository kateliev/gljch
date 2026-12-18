// Watches a program from inside its worker: which commands it calls, how often,
// and with what. The lessons check what a program did, not how it is written.
// It changes nothing a program sees: every command does what it always does.

const KEPT = 300; // calls kept with their arguments, the first ones
const EVERY_MS = 250; // a running program is reported this often, at most

// trace: { calls: { name: count }, seen: [[name, ...arguments]], ended }
export function watch(commands, report = (trace) => self.postMessage({ type: 'request', name: 'trace', value: trace })) {
  const calls = {};
  const seen = [];
  let reportedAt = 0;

  const send = (ended) => {
    reportedAt = performance.now();
    report({ calls: { ...calls }, seen: seen.slice(), ended });
  };

  function spied(name, command) {
    return function (...args) {
      calls[name] = (calls[name] ?? 0) + 1;
      if (seen.length < KEPT) seen.push([name, ...args.map(plain)]);
      if (performance.now() - reportedAt > EVERY_MS) send(false);
      return command.apply(this, args);
    };
  }

  // Groups like editor.* and ui.* keep their getters: only what is called is watched.
  function group(name, object) {
    const parts = Object.getOwnPropertyDescriptors(object);
    for (const [key, part] of Object.entries(parts)) {
      if (typeof part.value === 'function') part.value = spied(`${name}.${key}`, part.value);
    }
    return Object.create(Object.getPrototypeOf(object), parts);
  }

  const watched = Object.fromEntries(Object.entries(commands).map(([name, value]) => [name,
    typeof value === 'function' ? spied(name, value) : value && typeof value === 'object' ? group(name, value) : value]));
  return { commands: watched, end: () => send(true) };
}

// What can be sent to the page and compared: numbers, words and yes or no.
function plain(value) {
  return ['number', 'string', 'boolean'].includes(typeof value) ? value : typeof value;
}
