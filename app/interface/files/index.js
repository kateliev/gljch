// Saves a program as a .js file on the computer, and loads .js files — or
// Datasette audio recordings (.wav / voice memos) — back into tabs.

import { decodeProgramFromPcm, decodeWav } from '../../engine/chirp/tape.js';
import { download } from '../shared/scripts/download.js';

const MAX_BYTES = 1_000_000;
const MAX_AUDIO_BYTES = 25_000_000;
const AUDIO_EXT = /\.(?:wav|mp3|m4a|aac|ogg|webm|flac)$/i;

function isRiffWav(bytes) {
  return bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45;
}

async function decodeAudioBytes(bytes) {
  if (isRiffWav(bytes)) {
    try { return decodeWav(bytes); } catch { /* fall through to browser decoder */ }
  }
  const Context = window.OfflineAudioContext || window.AudioContext;
  if (!Context) throw new Error('this browser cannot decode audio files');
  const ctx = window.OfflineAudioContext ? new OfflineAudioContext(1, 1, 44100) : new AudioContext();
  try {
    const audioBuf = await ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const len = audioBuf.length;
    const channels = audioBuf.numberOfChannels;
    if (channels === 1) return { pcm: audioBuf.getChannelData(0), sampleRate: audioBuf.sampleRate };
    const mono = new Float32Array(len);
    for (let ch = 0; ch < channels; ch++) {
      const data = audioBuf.getChannelData(ch);
      for (let i = 0; i < len; i++) mono[i] += data[i] / channels;
    }
    return { pcm: mono, sampleRate: audioBuf.sampleRate };
  } finally {
    if (ctx.close) await ctx.close().catch(() => {});
  }
}

export function createFiles({ onLoad, onSave, onProblem }) {
  async function save(program) {
    const { code } = program; // what is saved now, whatever is typed meanwhile
    try {
      const name = window.showSaveFilePicker
        ? await saveWithDialog(program.name, code)
        : saveToDownloads(program.name, code);
      onSave(program, name, code);
    } catch (error) {
      if (error.name !== 'AbortError') onProblem(`could not save: ${error.message}`); // abort: changed their mind
    }
  }

  function load() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.js,.txt,.wav,audio/*';
    input.onchange = () => [...input.files].reduce((before, file) => before.then(() => read(file)), Promise.resolve());
    input.click();
  }

  async function read(file) {
    const looksLikeAudio = file.type.startsWith('audio/') || AUDIO_EXT.test(file.name);
    const limit = looksLikeAudio ? MAX_AUDIO_BYTES : MAX_BYTES;
    if (file.size > limit) return onProblem(`${file.name} is too big to be a program`);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (looksLikeAudio || isRiffWav(bytes)) {
        const { pcm, sampleRate } = await decodeAudioBytes(bytes);
        const program = await decodeProgramFromPcm(pcm, sampleRate);
        onLoad(program.name, program.code.replaceAll('\r\n', '\n'));
        return;
      }
      onLoad(file.name, new TextDecoder().decode(bytes).replaceAll('\r\n', '\n'));
    } catch (error) {
      onProblem(`could not load: ${error.message}`);
    }
  }

  return { save, load };
}

async function saveWithDialog(suggestedName, code) {
  const handle = await showSaveFilePicker({
    suggestedName,
    types: [{ description: 'gljch program', accept: { 'text/javascript': ['.js'] } }],
  });
  const file = await handle.createWritable();
  await file.write(code);
  await file.close();
  return handle.name;
}

// Firefox and Safari have no save dialog: the file goes to Downloads.
function saveToDownloads(name, code) {
  download(name, new Blob([code], { type: 'text/javascript' }));
  return name;
}
