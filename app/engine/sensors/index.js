// The page's side of the sensors: it writes what they say into shared memory,
// where the running program finds it. Nothing of it ever leaves the page.

import { createBuffers, openMemory, SENSORS } from './layout.js';
import { createBody } from './body.js';
import { createSwitch } from './switch.js';
import { listenToInput } from './input.js';

// onChange(name, { state, isMuted }): a sensor went on or off, see switch.js
export function createSensors({ onChange }) {
  const buffers = createBuffers();
  const memory = openMemory(buffers);
  let isRunning = false;

  const setAvailable = (name, isAvailable) => { memory.available[SENSORS.indexOf(name)] = isAvailable ? 1 : 0; };

  const body = createBody(memory);
  const devices = { motion: body };
  const switches = Object.fromEntries(Object.entries(devices).map(([name, { open, close }]) => [name, createSwitch({
    open,
    close,
    onChange(now) {
      setAvailable(name, now.state === 'on' || (name === 'motion' && body.isSimulated));
      onChange(name, now);
    },
  })]));

  const hasTouch = navigator.maxTouchPoints > 0;
  setAvailable('touch', hasTouch);
  setAvailable('vibrate', hasTouch && 'vibrate' in navigator);

  listenToInput(memory, { isRunning: () => isRunning });

  // What programs can ask for while they run
  const requests = {
    vibrate: (pattern) => navigator.vibrate?.(pattern),
  };

  return {
    // Memory that is not shared would be copied for every program, for nothing.
    buffers: crossOriginIsolated ? buffers : null,

    setScreen(width, height) {
      memory.screen.set([width, height]);
      Atomics.add(memory.screenChanges, 0, 1);
    },

    // Call this inside the click or the key that runs the program, or browsers
    // will not ask. Resolves when everything needed is on, or is not going to be.
    async start(needs) {
      isRunning = true;
      const answers = Object.entries(switches).map(([name, device]) => (needs[name] ? device.start() : device.stop()));
      await Promise.all(answers);
    },

    stop() {
      isRunning = false;
      for (const device of Object.values(switches)) device.stop();
      if (hasTouch) navigator.vibrate?.(0);
    },

    request({ name, value }) {
      if (Object.hasOwn(requests, name)) requests[name](value);
    },

    simulate(pose) {
      body.simulate(pose);
      setAvailable('motion', true);
    },
    shake: body.shake,
  };
}
