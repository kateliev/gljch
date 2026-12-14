// WebAudio chirp transmitter & receiver with half-duplex self-blanking.
// Shares the microphone's MediaStreamSource and writes decoded packets into
// the SharedArrayBuffer ring buffer so a running worker can read them via chirp.hear().

import { createDecoder, encodePacket } from './protocol.js';
import { CHIRP_MAX_JSON_BYTES, CHIRP_SLOTS } from '../sensors/layout.js';

const ECHO_GUARD_SEC = 0.055; // 55 ms room-echo tail guard after transmit
const PRE_GUARD_SEC = 0.01;
const WORKLET_URL = new URL('./worklet.js', import.meta.url);

const textEncoder = new TextEncoder();
const loadedWorklets = new WeakMap(); // AudioContext -> Promise

function ensureWorklet(audio) {
  let promise = loadedWorklets.get(audio);
  if (!promise) {
    promise = audio.audioWorklet.addModule(WORKLET_URL);
    loadedWorklets.set(audio, promise);
  }
  return promise;
}

export function createChirpModem({ memory, getAudio, getOutput }) {
  let mode = 'audible';
  let activeSource = null;
  let guardTimer = 0;
  let pending = null; // at most 1 queued packet (newest wins)
  let deafFrom = -Infinity;
  let deafUntil = -Infinity;

  let attachId = 0;
  let decoder = null;
  let micSource = null;
  let micNode = null;
  let micSink = null;
  let fallbackTimer = 0;

  function writePacket(value) {
    let json;
    try {
      json = JSON.stringify(value);
    } catch {
      return;
    }
    const bytes = textEncoder.encode(json);
    if (bytes.length > CHIRP_MAX_JSON_BYTES) return;
    const count = Atomics.load(memory.chirps, 0);
    const slot = count % CHIRP_SLOTS;
    memory.chirpBytes.set(bytes, slot * CHIRP_MAX_JSON_BYTES);
    memory.chirpLengths[slot] = bytes.length;
    Atomics.add(memory.chirps, 0, 1);
  }

  function onChunk(samples, endTime, sampleRate) {
    if (!decoder || !samples.length) return;
    if (globalThis.document?.hidden) {
      decoder.reset();
      return;
    }
    const startTime = endTime - samples.length / sampleRate;
    if (endTime >= deafFrom && startTime <= deafUntil) {
      decoder.reset();
      return;
    }
    decoder.push(samples);
  }

  function transmit(value, sendMode) {
    const audio = getAudio?.();
    if (!audio) return;
    const encoded = encodePacket(value, { mode: sendMode, sampleRate: audio.sampleRate });
    if (!encoded) return;

    const buffer = audio.createBuffer(1, encoded.pcm.length, audio.sampleRate);
    buffer.copyToChannel(encoded.pcm, 0);

    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(getOutput?.() ?? audio.destination);

    const t0 = audio.currentTime;
    const totalSec = encoded.duration + ECHO_GUARD_SEC;
    deafFrom = t0 - PRE_GUARD_SEC;
    deafUntil = t0 + totalSec;
    decoder?.reset();
    Atomics.store(memory.chirpBusy, 0, 1);

    activeSource = source;
    source.start(t0);
    guardTimer = setTimeout(() => {
      activeSource = null;
      guardTimer = 0;
      if (pending) {
        const next = pending;
        pending = null;
        transmit(next.value, next.mode);
      } else {
        Atomics.store(memory.chirpBusy, 0, 0);
      }
    }, Math.ceil(totalSec * 1000));
  }

  function send(value) {
    if (activeSource || guardTimer) {
      pending = { value, mode };
      return;
    }
    transmit(value, mode);
  }

  function setMode(next) {
    if (next === 'audible' || next === 'ghost') mode = next;
  }

  function stop() {
    pending = null;
    if (guardTimer) {
      clearTimeout(guardTimer);
      guardTimer = 0;
    }
    if (activeSource) {
      try { activeSource.stop(); } catch { /* already ended */ }
      try { activeSource.disconnect(); } catch { /* ignore */ }
      activeSource = null;
    }
    deafFrom = -Infinity;
    deafUntil = -Infinity;
    Atomics.store(memory.chirpBusy, 0, 0);
    mode = 'audible';
  }

  async function attachMic(source, audio) {
    if (source === micSource && decoder) return;
    detachMic();
    const id = ++attachId;
    const sampleRate = audio.sampleRate;
    decoder = createDecoder({ sampleRate, onPacket: writePacket });
    micSource = source;

    if (audio.audioWorklet) {
      try {
        await ensureWorklet(audio);
        if (id !== attachId) return;
        const node = new AudioWorkletNode(audio, 'chirp-tap');
        node.port.onmessage = ({ data }) => {
          onChunk(data.samples, data.time, sampleRate);
          if (micNode === node) node.port.postMessage(data.samples, [data.samples.buffer]);
        };
        // Silent sink guarantees the audio graph pulls the worklet in every browser.
        const sink = audio.createGain();
        sink.gain.value = 0;
        source.connect(node);
        node.connect(sink);
        sink.connect(audio.destination);
        micNode = node;
        micSink = sink;
        return;
      } catch {
        if (id !== attachId) return;
        // Fall through to AnalyserNode fallback
      }
    }

    const ear = new AnalyserNode(audio, { fftSize: 2048, smoothingTimeConstant: 0 });
    source.connect(ear);
    micNode = ear;
    const buf = new Float32Array(ear.fftSize);
    let lastTime = audio.currentTime;
    fallbackTimer = setInterval(() => {
      const now = audio.currentTime;
      const count = Math.min(buf.length, Math.round((now - lastTime) * sampleRate));
      lastTime = now;
      if (count <= 0) return;
      ear.getFloatTimeDomainData(buf);
      onChunk(buf.subarray(buf.length - count), now, sampleRate);
    }, 8);
  }

  function detachMic() {
    attachId++;
    if (fallbackTimer) {
      clearInterval(fallbackTimer);
      fallbackTimer = 0;
    }
    if (micNode) {
      try { micNode.port?.postMessage('stop'); } catch { /* ignore */ }
      try { micSource?.disconnect(micNode); } catch { /* ignore */ }
      try { micNode.disconnect(); } catch { /* ignore */ }
    }
    if (micSink) {
      try { micSink.disconnect(); } catch { /* ignore */ }
    }
    micNode = null;
    micSink = null;
    micSource = null;
    decoder = null;
  }

  function request({ action, value, mode: nextMode } = {}) {
    if (action === 'send') send(value);
    else if (action === 'mode') setMode(nextMode);
  }

  return { send, setMode, stop, attachMic, detachMic, request };
}
