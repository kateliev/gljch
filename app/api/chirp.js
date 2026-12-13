// Acoustic phone-to-phone communication: talk through the air with sound.

import { packValue } from '../engine/chirp/protocol.js';
import { CHIRP_MAX_JSON_BYTES, CHIRP_SLOTS } from '../engine/sensors/layout.js';
import { advanceSeen, seenCount } from '../engine/machine/events.js';
import { postLimited } from '../engine/machine/post.js';
import { state } from '../engine/machine/state.js';

const decoder = new TextDecoder();
let currentMode = 'audible';

export const chirp = {
  send(value) {
    if (!packValue(value)) return false;
    postLimited({ type: 'request', name: 'chirp', value: { action: 'send', value } });
    return true;
  },

  hear() {
    const total = Atomics.load(state.memory.chirps, 0);
    let seen = seenCount('chirps');
    if (seen >= total) return null;
    if (total - seen > CHIRP_SLOTS) seen = total - CHIRP_SLOTS;
    const slot = seen % CHIRP_SLOTS;
    const length = state.memory.chirpLengths[slot];
    const start = slot * CHIRP_MAX_JSON_BYTES;
    const bytes = state.memory.chirpBytes.slice(start, start + length);
    advanceSeen('chirps', seen + 1);
    try { return JSON.parse(decoder.decode(bytes)); } catch { return null; }
  },

  mode(kind) {
    if (kind === 'audible' || kind === 'ghost') {
      currentMode = kind;
      postLimited({ type: 'request', name: 'chirp', value: { action: 'mode', mode: kind } });
    }
    return currentMode;
  },

  busy() {
    return Atomics.load(state.memory.chirpBusy, 0) === 1;
  },
};
