// Saves a program as a .js file on the computer, and loads .js files — or
// Datasette audio recordings (.wav / voice memos) — back into tabs. Pictures
// (JPG, PNG, WEBP) go to the screen instead: opened, dropped or pasted.

import { decodeProgramFromPcm, decodeWav } from '../../engine/chirp/tape.js';
import { download } from '../shared/scripts/download.js';

const MAX_BYTES = 1_000_000;
const MAX_AUDIO_BYTES = 25_000_000;
const AUDIO_EXT = /\.(?:wav|mp3|m4a|aac|ogg|webm|flac)$/i;
const MAX_PICTURE_BYTES = 40_000_000;
const MAX_PICTURE_SIDE = 4096; // bigger ones are made smaller, keeping their shape
const PICTURE_EXT = /\.(?:jpe?g|png|webp)$/i;
const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const OTHER_PICTURE_EXT = /\.(?:gif|svgz?|bmp|ico|avif|heic|heif|tiff?|jxl)$/i;

// By what is inside, not by the name: no SVG, GIF or anything else gets through.
function isPicture(bytes) {
  const starts = (...values) => values.every((value, i) => value === null || bytes[i] === value);
  return starts(0xFF, 0xD8, 0xFF) // JPG
    || starts(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A) // PNG
    || (starts(0x52, 0x49, 0x46, 0x46) && starts(...Array(8).fill(null), 0x57, 0x45, 0x42, 0x50)); // RIFF....WEBP
}

const looksLikePicture = (file) => PICTURE_TYPES.includes(file.type) || PICTURE_EXT.test(file.name);

async function decodePicture(bytes) {
  const bitmap = await createImageBitmap(new Blob([bytes]));
  const scale = Math.min(1, MAX_PICTURE_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1) return bitmap;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const smaller = await createImageBitmap(canvas);
  canvas.width = canvas.height = 0;
  return smaller;
}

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

// onPicture(name, bitmap, at): an ImageBitmap, which is the receiver's to close,
// and where it was dropped on the screen: { x, y }, or nothing
export function createFiles({ onLoad, onPicture, onSave, onProblem }) {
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
    input.onchange = () => readAll(input.files, { pictures: false });
    input.click();
  }

  function loadPicture() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
    input.onchange = () => readAll([...input.files].slice(-1), { programs: false });
    input.click();
  }

  // Dropped files can be either. The load button takes only programs, the
  // picture button only pictures.
  const readAll = (list, only) => [...list].reduce((before, file) => before.then(() => read(file, only)), Promise.resolve());

  async function read(file, { pictures = true, programs = true, at } = {}) {
    const isImage = looksLikePicture(file) || file.type.startsWith('image/') || OTHER_PICTURE_EXT.test(file.name);
    if (isImage && !pictures) return onProblem(`${file.name} is a picture: the picture button at the top is for it`);
    if (looksLikePicture(file)) return readPicture(file, at);
    if (isImage) return onProblem(`${file.name}: only JPG, PNG and WEBP pictures`);
    if (!programs) return onProblem(`${file.name}: only JPG, PNG and WEBP pictures`);
    const looksLikeAudio = file.type.startsWith('audio/') || AUDIO_EXT.test(file.name);
    const limit = looksLikeAudio ? MAX_AUDIO_BYTES : MAX_BYTES;
    if (file.size > limit) return onProblem(`${file.name} is too big to be a program`);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (isPicture(bytes)) return pictures ? readPicture(file, at) : onProblem(`${file.name} is a picture: the picture button at the top is for it`);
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

  async function readPicture(file, at) {
    if (file.size > MAX_PICTURE_BYTES) return onProblem(`${file.name} is too big a picture`);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!isPicture(bytes)) return onProblem(`${file.name}: only JPG, PNG and WEBP pictures`);
      onPicture(file.name, await decodePicture(bytes), at);
    } catch {
      onProblem(`could not open ${file.name} as a picture`);
    }
  }

  // Files dropped anywhere on the page. A picture dragged out of a web page
  // usually comes as a link, which is not opened: gljch fetches nothing.
  function takeDrops(target) {
    const isFiles = ({ dataTransfer }) => dataTransfer?.types.includes('Files');
    const isLink = ({ dataTransfer, target: on }) => dataTransfer?.types.includes('text/uri-list') && !on.closest?.('textarea, input, [contenteditable]');
    target.addEventListener('dragover', (event) => {
      if (!isFiles(event) && !isLink(event)) return;
      event.preventDefault(); // or the browser opens the file instead of the page
      event.dataTransfer.dropEffect = 'copy';
    });
    target.addEventListener('drop', (event) => {
      if (!isFiles(event) && !isLink(event)) return;
      event.preventDefault();
      const { files } = event.dataTransfer;
      if (files.length) readAll(files, { at: { x: event.clientX, y: event.clientY } });
      else onProblem('a picture from a web page: copy it there, and paste it here');
    });
    // A picture copied in another program or a browser. Text goes into the code, as always.
    target.addEventListener('paste', (event) => {
      const data = event.clipboardData;
      const pictures = [...(data?.files ?? [])].filter(looksLikePicture);
      if (!pictures.length || data.types.includes('text/plain')) return;
      event.preventDefault();
      readAll(pictures.slice(-1));
    });
  }

  return { save, load, loadPicture, takeDrops };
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
