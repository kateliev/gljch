// Datasette window: transmits and receives whole programs over speakers,
// microphones, .wav files, and real magnetic cassette tape.

import { $ } from '../shared/scripts/dom.js';
import { download } from '../shared/scripts/download.js';
import { drawIcons, setIcon } from '../shared/icons/icons.js';
import { createWindow } from '../shared/scripts/window.js';
import {
  createTapeDecoder,
  decompressProgram,
  encodeProgramToTape,
  encodeWav,
} from '../../engine/chirp/tape.js';

const RAW_MIC = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
const WORKLET_URL = new URL('../../engine/chirp/worklet.js', import.meta.url);
const loadedWorklets = new WeakMap();

function ensureWorklet(audio) {
  let promise = loadedWorklets.get(audio);
  if (!promise) {
    promise = audio.audioWorklet.addModule(WORKLET_URL);
    loadedWorklets.set(audio, promise);
  }
  return promise;
}

function formatSpeed(alpha) {
  const pct = (alpha - 1) * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

// texts: content/tape.js
export function createTape(panel, { texts, getAudio, onReceive }) {
  panel.innerHTML = `
    <div class="window__head tape__head">
      <b id="tape-title"></b>
      <button class="button button--icon" data-close title="Close (Esc)" aria-label="Close"><i data-icon="close"></i></button>
    </div>
    <div class="tape__body">
      <canvas class="tape__stripes" width="320" height="20" hidden aria-hidden="true"></canvas>
      <p class="tape__status"></p>
      <div class="button-row tape__actions">
        <button class="button" data-tape-play><i data-icon="run"></i><span class="button__label">${texts.play}</span></button>
        <button class="button" data-tape-wav><i data-icon="save"></i><span class="button__label">${texts.wav}</span></button>
        <button class="button" data-tape-listen><i data-icon="mic"></i><span class="button__label">${texts.listen}</span></button>
      </div>
    </div>`;
  drawIcons(panel);

  const win = createWindow(panel, { maxWidth: 416 });
  const stripes = $('.tape__stripes', panel);
  const stripesCtx = stripes.getContext('2d');
  const status = $('.tape__status', panel);
  const playBtn = $('[data-tape-play]', panel);
  const wavBtn = $('[data-tape-wav]', panel);
  const listenBtn = $('[data-tape-listen]', panel);

  $('#tape-title', panel).textContent = texts.title;
  status.textContent = texts.hint;

  let currentProgram = null;
  let playing = null;
  let listening = null;
  let stripeSeed = 0;

  function paintStripes(progress = 0) {
    const { width, height } = stripes;
    stripesCtx.fillStyle = '#000';
    stripesCtx.fillRect(0, 0, width, height);
    stripesCtx.fillStyle = '#fff';
    let x = 0;
    let n = ++stripeSeed;
    while (x < width) {
      n = (n * 1664525 + 1013904223) >>> 0;
      const w = 2 + (n % 9);
      if ((n >>> 4) & 1) stripesCtx.fillRect(x, 0, w, height);
      x += w + 2;
    }
    if (progress > 0) {
      stripesCtx.fillStyle = '#000';
      stripesCtx.fillRect(0, height - 5, width, 5);
      stripesCtx.fillStyle = '#fff';
      stripesCtx.fillRect(0, height - 4, Math.round(width * Math.min(1, progress)), 4);
    }
  }

  function stopPlay() {
    if (!playing) return;
    cancelAnimationFrame(playing.raf);
    try { playing.source.stop(); } catch { /* ended */ }
    try { playing.source.disconnect(); } catch { /* ignore */ }
    playing = null;
    setIcon($('i', playBtn), 'run');
    $('.button__label', playBtn).textContent = texts.play;
    playBtn.classList.remove('button--solid');
    if (!listening) {
      stripes.hidden = true;
      status.textContent = texts.hint;
      win.layout();
    }
  }

  function stopListen() {
    if (!listening) return;
    listening.closed = true;
    clearInterval(listening.fallbackTimer);
    cancelAnimationFrame(listening.raf);
    try { listening.node?.port?.postMessage('stop'); } catch { /* ignore */ }
    try { listening.source?.disconnect(); } catch { /* ignore */ }
    try { listening.node?.disconnect(); } catch { /* ignore */ }
    try { listening.sink?.disconnect(); } catch { /* ignore */ }
    listening.track?.stop();
    listening = null;
    setIcon($('i', listenBtn), 'mic');
    $('.button__label', listenBtn).textContent = texts.listen;
    listenBtn.classList.remove('button--solid');
    if (!playing) {
      stripes.hidden = true;
      win.layout();
    }
  }

  async function togglePlay() {
    if (playing) {
      stopPlay();
      return;
    }
    stopListen();
    if (!currentProgram) return;
    const audio = getAudio?.() ?? new AudioContext();
    if (audio.state === 'suspended') await audio.resume();

    let encoded;
    try {
      encoded = await encodeProgramToTape(currentProgram, { sampleRate: audio.sampleRate });
    } catch (error) {
      status.textContent = error.message;
      win.layout();
      return;
    }

    const buffer = audio.createBuffer(1, encoded.pcm.length, audio.sampleRate);
    buffer.copyToChannel(encoded.pcm, 0);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);

    const startedAt = audio.currentTime;
    const total = encoded.duration;
    stripes.hidden = false;
    setIcon($('i', playBtn), 'stop');
    $('.button__label', playBtn).textContent = texts.stop;
    playBtn.classList.add('button--solid');
    win.layout();

    const state = { source, raf: 0 };
    playing = state;

    const tick = () => {
      if (playing !== state) return;
      const elapsed = Math.min(total, Math.max(0, audio.currentTime - startedAt));
      status.textContent = texts.playing(elapsed.toFixed(1), total.toFixed(1), encoded.totalBlocks);
      paintStripes(elapsed / total);
      state.raf = requestAnimationFrame(tick);
    };
    state.raf = requestAnimationFrame(tick);
    source.onended = () => { if (playing === state) stopPlay(); };
    source.start();
  }

  async function saveWav() {
    if (!currentProgram) return;
    try {
      const encoded = await encodeProgramToTape(currentProgram, { sampleRate: 44100 });
      const wav = encodeWav(encoded.pcm, encoded.sampleRate);
      const base = (currentProgram.name || 'program').replace(/\.\w+$/, '');
      download(`${base}.wav`, new Blob([wav], { type: 'audio/wav' }));
    } catch (error) {
      status.textContent = error.message;
      win.layout();
    }
  }

  async function toggleListen() {
    if (listening) {
      stopListen();
      status.textContent = texts.hint;
      win.layout();
      return;
    }
    stopPlay();

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: RAW_MIC });
    } catch {
      status.textContent = texts.noMic;
      win.layout();
      return;
    }

    const track = stream.getAudioTracks()[0];
    const audio = getAudio?.() ?? new AudioContext();
    if (audio.state === 'suspended') await audio.resume();

    const state = { track, source: null, node: null, sink: null, fallbackTimer: 0, raf: 0, closed: false, progress: 0, active: false };
    listening = state;

    setIcon($('i', listenBtn), 'stop');
    $('.button__label', listenBtn).textContent = texts.stop;
    listenBtn.classList.add('button--solid');
    stripes.hidden = false;
    status.textContent = texts.listening;
    paintStripes(0);
    win.layout();

    const animate = () => {
      if (listening !== state) return;
      if (state.active) paintStripes(state.progress);
      state.raf = requestAnimationFrame(animate);
    };
    state.raf = requestAnimationFrame(animate);

    const decoder = createTapeDecoder({
      sampleRate: audio.sampleRate,
      onPilot({ speedRatio }) {
        if (listening !== state) return;
        state.active = true;
        if (state.progress === 0) status.textContent = texts.pilot(formatSpeed(speedRatio));
      },
      onBlock({ received, dataBlocks, speedRatio }) {
        if (listening !== state) return;
        state.active = true;
        state.progress = received / dataBlocks;
        status.textContent = texts.hearing(received, dataBlocks, formatSpeed(speedRatio));
      },
      async onComplete(compressed) {
        if (listening !== state) return;
        try {
          const program = await decompressProgram(compressed);
          close();
          onReceive?.(program);
        } catch (error) {
          status.textContent = error.message;
          win.layout();
        }
      },
    });

    const source = audio.createMediaStreamSource(new MediaStream([track]));
    state.source = source;

    if (audio.audioWorklet) {
      try {
        await ensureWorklet(audio);
        if (state.closed || listening !== state) return;
        const node = new AudioWorkletNode(audio, 'chirp-tap');
        node.port.onmessage = ({ data }) => decoder.push(data.samples);
        const sink = audio.createGain();
        sink.gain.value = 0;
        source.connect(node);
        node.connect(sink);
        sink.connect(audio.destination);
        state.node = node;
        state.sink = sink;
        return;
      } catch {
        if (state.closed || listening !== state) return;
      }
    }

    const ear = new AnalyserNode(audio, { fftSize: 2048, smoothingTimeConstant: 0 });
    source.connect(ear);
    state.node = ear;
    const buf = new Float32Array(ear.fftSize);
    let lastTime = audio.currentTime;
    state.fallbackTimer = setInterval(() => {
      const now = audio.currentTime;
      const count = Math.min(buf.length, Math.round((now - lastTime) * audio.sampleRate));
      lastTime = now;
      if (count <= 0) return;
      ear.getFloatTimeDomainData(buf);
      decoder.push(buf.subarray(buf.length - count));
    }, 8);
  }

  function open(program) {
    if (win.isOpen) {
      close();
      return;
    }
    stopPlay();
    stopListen();
    currentProgram = program;
    status.textContent = texts.hint;
    stripes.hidden = true;
    win.open();
    $('[data-close]', panel).focus({ preventScroll: true });
  }

  function close() {
    stopPlay();
    stopListen();
    win.close();
  }

  playBtn.onclick = togglePlay;
  wavBtn.onclick = saveWav;
  listenBtn.onclick = toggleListen;
  $('[data-close]', panel).onclick = close;

  return { open, close };
}
