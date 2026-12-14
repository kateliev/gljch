// The page's side of the sensors: it writes what they say into shared memory,
// where the running program finds it. Nothing of it ever leaves the page.

import { createBuffers, INPUT_MAX_BYTES, openMemory, SENSORS, USUAL_CAMERA_WIDTH } from './layout.js';
import { createBody } from './body.js';
import { createCamera } from './camera.js';
import { createMicrophone } from './microphone.js';
import { createChirpModem } from '../chirp/modem.js';
import { createSwitch } from './switch.js';
import { listenToInput } from './input.js';

// getAudio(): the AudioContext
// onChange(name, { state, isMuted }): a sensor went on or off, see switch.js
export function createSensors({ getAudio, getOutput, onChange }) {
  const buffers = createBuffers();
  const memory = openMemory(buffers);
  let isRunning = false;
  let needed = {};

  const setAvailable = (name, isAvailable) => { memory.available[SENSORS.indexOf(name)] = isAvailable ? 1 : 0; };

  const body = createBody(memory);
  const camera = createCamera(memory);
  const chirp = createChirpModem({ memory, getAudio, getOutput });
  function syncChirp() {
    if (isRunning && needed.chirp && mic.source) chirp.attachMic(mic.source, mic.audio);
    else chirp.detachMic();
  }
  const mic = createMicrophone(memory, { getAudio, onOpen: syncChirp, onClose: chirp.detachMic });
  const devices = { camera, mic, motion: body };
  const switches = Object.fromEntries(Object.entries(devices).map(([name, { open, close }]) => [name, createSwitch({
    open,
    close,
    onChange(now) {
      setAvailable(name, now.state === 'on' || (name === 'motion' && body.isSimulated));
      if (name === 'camera') setAvailable('torch', now.state === 'on' && camera.hasTorch);
      onChange(name, now);
    },
  })]));

  const hasTouch = navigator.maxTouchPoints > 0;
  setAvailable('touch', hasTouch);
  setAvailable('vibrate', hasTouch && 'vibrate' in navigator);

  listenToInput(memory, { isRunning: () => isRunning });

  let helper = null; // finds movement in the camera's pictures

  function startMovement(isNeeded) {
    if (!isNeeded || !crossOriginIsolated) return stopMovement();
    if (helper) return;
    helper = new Worker(new URL('./movement-worker.js', import.meta.url), { type: 'module' });
    helper.postMessage(buffers);
  }

  function stopMovement() {
    helper?.terminate();
    helper = null;
    for (const name of ['movement', 'movementCenter', 'movementGrid']) memory[name].fill(0);
  }

  // What programs can ask for while they run
  const requests = {
    vibrate: (pattern) => navigator.vibrate?.(pattern),
    torch: (on) => camera.setTorch(on),
    chirp: (payload) => chirp.request(payload),
    async camera(options) {
      await camera.configure(options);
      setAvailable('torch', switches.camera.state === 'on' && camera.hasTorch);
      Atomics.add(memory.cameraAnswers, 0, 1);
      Atomics.notify(memory.cameraAnswers, 0);
    },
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
      needed = needs;
      syncChirp();
      startMovement(needs.movement);
      const configured = needs.camera && camera.configure({ facing: needs.facing, w: USUAL_CAMERA_WIDTH });
      const answers = Object.entries(switches).map(([name, device]) => (needs[name] ? device.start() : device.stop()));
      await Promise.all([configured, ...answers]);
      syncChirp();
    },

    // Somebody pressed its button.
    async toggle(name) {
      const device = switches[name];
      const isUseful = () => isRunning && needed[name];
      if (device.isMuted) {
        device.mute(false);
        if (isUseful()) await device.start({ askAgain: true });
      } else if (device.state === 'denied' || device.state === 'missing') {
        await device.start({ askAgain: true });
        if (!isUseful()) device.stop(); // it was only about the question
      } else {
        device.mute(true);
      }
      return { state: device.state, isMuted: device.isMuted };
    },

    stop() {
      isRunning = false;
      chirp.stop();
      for (const device of Object.values(switches)) device.stop();
      stopMovement();
      if (hasTouch) navigator.vibrate?.(0);
    },

    stopChirp: chirp.stop,

    answerInput(text) {
      const encoded = new TextEncoder().encode(String(text ?? ''));
      let end = Math.min(encoded.length, INPUT_MAX_BYTES);
      while (end > 0 && end < encoded.length && (encoded[end] & 0xc0) === 0x80) end--;
      memory.inputBytes.set(encoded.subarray(0, end), 0);
      Atomics.store(memory.inputLength, 0, end);
      Atomics.add(memory.inputAnswers, 0, 1);
      Atomics.notify(memory.inputAnswers, 0);
    },

    request({ name, value }) {
      if (Object.hasOwn(requests, name)) requests[name](value);
    },

    simulate(pose) {
      body.simulate(pose);
      setAvailable('motion', true);
    },
    shake: body.shake,

    get micTrack() { return mic.track; },
  };
}
