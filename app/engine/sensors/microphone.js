// What the microphone hears, as numbers: how loud it is, which pitches are in
// it, and when something hits.

import { BANDS } from './layout.js';
import { askFor } from './media.js';

const LOWEST_HZ = 40;
const HIGHEST_HZ = 14000;
const QUIET_DB = -55;
const LOUD_DB = -5;
// These clean up a voice on the telephone, and destroy music.
const RAW = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

const BEAT_PAUSE_MS = 160;
const WARM_UP = 10; // looks: going from nothing to something is no beat

// Says whether something has just hit: a clap, a drum. That is when much more
// gets louder at once than lately.
export function createBeatFinder() {
  const before = new Float32Array(BANDS);
  let usual = 0;
  let last = -Infinity;
  let looks = 0;
  return (bands, time) => {
    let rise = 0;
    for (let i = 0; i < BANDS; i++) {
      rise += Math.max(0, bands[i] - before[i]) / BANDS;
      before[i] = bands[i];
    }
    const isHit = ++looks > WARM_UP && rise > usual * 2.5 + 0.04 && time - last > BEAT_PAUSE_MS;
    usual += (rise - usual) * 0.06;
    if (isHit) last = time;
    return isHit;
  };
}

// 0..1. Ears hear steps in loudness the way decibels count them.
export function loudnessOf(samples) {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  const db = 10 * Math.log10(sum / samples.length || 1e-12);
  return Math.min(1, Math.max(0, (db - QUIET_DB) / (LOUD_DB - QUIET_DB)));
}

// getAudio(): an AudioContext that is already running
export function createMicrophone(memory, { getAudio, onOpen, onClose }) {
  let track = null;
  let source = null;
  let currentAudio = null;
  let timer = 0;
  let lastOpening = 0;

  async function open(onLost) {
    const id = ++lastOpening;
    const next = await askFor('audio', RAW);
    if (id !== lastOpening) return next.stop(); // too late: closed
    track = next;
    track.onended = onLost; // unplugged, or no longer allowed
    const audio = getAudio();
    currentAudio = audio;
    const ear = new AnalyserNode(audio, { fftSize: 2048, smoothingTimeConstant: 0, minDecibels: -85, maxDecibels: -20 });
    source = audio.createMediaStreamSource(new MediaStream([track]));
    source.connect(ear); // and no further, or it would hear itself
    onOpen?.(source, audio);
    listen(ear, audio.sampleRate);
  }

  function listen(ear, sampleRate) {
    const samples = new Float32Array(ear.fftSize);
    const pitches = new Uint8Array(ear.frequencyBinCount);
    const bands = new Float32Array(BANDS);
    const isBeat = createBeatFinder();
    const edge = (i) => LOWEST_HZ * (HIGHEST_HZ / LOWEST_HZ) ** (i / BANDS);
    const edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.round(edge(i) / (sampleRate / ear.fftSize)));

    function look(time) {
      timer = requestAnimationFrame(look);
      ear.getFloatTimeDomainData(samples);
      ear.getByteFrequencyData(pitches);
      for (let i = 0; i < BANDS; i++) {
        let most = 0;
        for (let at = edges[i]; at < Math.max(edges[i] + 1, edges[i + 1]); at++) most = Math.max(most, pitches[at]);
        bands[i] = most / 255;
        follow(memory.bands, i, bands[i], 0.7, 0.2);
      }
      follow(memory.loudness, 0, loudnessOf(samples), 0.6, 0.12);
      if (isBeat(bands, time)) Atomics.add(memory.beats, 0, 1);
    }
    timer = requestAnimationFrame(look);
  }

  function close() {
    lastOpening++;
    cancelAnimationFrame(timer);
    onClose?.();
    source?.disconnect();
    if (track) track.onended = null;
    track?.stop();
    track = source = currentAudio = null;
    memory.loudness.fill(0);
    memory.bands.fill(0);
  }

  return {
    open,
    close,
    get track() { return track; },
    get source() { return source; },
    get audio() { return currentAudio; },
  };
}

// Up fast, down slowly: that looks like sound.
function follow(values, i, target, up, down) {
  values[i] += (target - values[i]) * (target > values[i] ? up : down);
}
