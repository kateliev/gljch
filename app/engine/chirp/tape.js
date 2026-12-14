// Datasette acoustic program storage: records and loads whole gljch programs
// over speakers, microphones, audio files (.wav), and real magnetic cassette
// tape — complete with pilot-tone tape-speed tracking (+/-7% wow/flutter/drift),
// per-block CRC-16, and XOR parity blocks that heal tape dropouts on the fly.

import { crc16 } from './protocol.js';

export const TAPE_SYM = 0.032; // 32 ms per symbol (~31.25 bytes/s per block)
export const TAPE_RAMP = 0.004; // 4 ms Hann taper on symbol edges
export const TAPE_HOP = 0.008; // 8 ms decoder hop

const TAPE_MAGIC = 0x47; // 'G' for gljch Datasette v1
const BLOCK_DATA_BYTES = 24;
const PARITY_STRIDE_TARGET = 3; // ~1 interleaved XOR parity block per 3 data blocks
const MAX_COMPRESSED_BYTES = 6120; // 255 blocks * 24 bytes (~20 KB of JS source)

// Audible cassette-friendly band: 1500 .. 4453 Hz (well inside Type I ferric tape response)
const BASE_HZ = 1500;
const FREQ_STEP = 93.75; // 3 / TAPE_SYM
const HALF_STEP = 46.875;
const TONE_GAIN = 0.22; // 2 tones sum to <= 0.44 (-7 dB headroom for analog tape saturation)

// Speed-reference pilot before every block: exact 1:2 octave chord placed well
// below BASE_HZ (1500 Hz) so data/sync tones can never pull the speed tracker.
const PILOT_LO_HZ = 1200;
const PILOT_HI_HZ = 2400;
const PILOT_SYMBOLS = 4; // 128 ms pilot per block (leader gets extra)
const LEADER_SYMBOLS = 8; // extra 256 ms leader at start of recording for tape AGC settle
const SYNC_BYTES = [0x0f, 0xf0, 0xa5];
const GAP_SYMBOLS = 1; // 32 ms quiet gap between blocks so echoes decay

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// --- Compression helpers (standard deflate-raw, matching link/index.js)

async function deflateBytes(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflateBytes(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function compressProgram({ name = 'program.js', code = '' }) {
  const raw = textEncoder.encode(`${name}\n${code}`);
  const compressed = await deflateBytes(raw);
  if (compressed.length === 0 || compressed.length > MAX_COMPRESSED_BYTES) {
    throw new Error('This program is too big for a tape recording.');
  }
  return compressed;
}

export async function decompressProgram(compressed) {
  const raw = await inflateBytes(compressed);
  const text = textDecoder.decode(raw);
  const nl = text.indexOf('\n');
  if (nl < 0) throw new Error('Damaged tape data');
  return {
    name: text.slice(0, nl) || 'program.js',
    code: text.slice(nl + 1),
  };
}

// --- Block framing + XOR parity

// Frame layout (32 bytes per block):
// [0]     TAPE_MAGIC (0x47)
// [1]     programId (high byte of whole-payload CRC-16)
// [2]     blockIndex (0 .. dataBlocks - 1 = data; dataBlocks .. totalBlocks - 1 = XOR parity)
// [3]     dataBlocks (1 .. 255)
// [4..5]  totalBytes (Uint16 BE)
// [6..29] 24 payload (or interleaved XOR parity) bytes
// [30..31] CRC-16-CCITT over bytes [0..29]
const FRAME_BYTES = 6 + BLOCK_DATA_BYTES + 2;

function parityGroupCount(dataBlocks) {
  if (dataBlocks <= 1) return 1;
  return Math.max(2, Math.ceil(dataBlocks / PARITY_STRIDE_TARGET));
}

export function makeTapeBlocks(compressed) {
  const totalBytes = compressed.length;
  const dataBlocks = Math.ceil(totalBytes / BLOCK_DATA_BYTES);
  const parityGroups = parityGroupCount(dataBlocks);
  const programId = (crc16(compressed) >>> 8) & 0xff;

  const payloads = [];
  for (let i = 0; i < dataBlocks; i++) {
    const chunk = new Uint8Array(BLOCK_DATA_BYTES);
    const slice = compressed.subarray(i * BLOCK_DATA_BYTES, (i + 1) * BLOCK_DATA_BYTES);
    chunk.set(slice, 0);
    payloads.push(chunk);
  }

  // Stride-interleaved XOR parity: block i belongs to group (i % parityGroups),
  // so even a long tape crease wiping two consecutive blocks heals cleanly.
  for (let g = 0; g < parityGroups; g++) {
    const xor = new Uint8Array(BLOCK_DATA_BYTES);
    for (let i = g; i < dataBlocks; i += parityGroups) {
      for (let b = 0; b < BLOCK_DATA_BYTES; b++) xor[b] ^= payloads[i][b];
    }
    payloads.push(xor);
  }

  return payloads.map((payload, blockIndex) => {
    const frame = new Uint8Array(FRAME_BYTES);
    frame[0] = TAPE_MAGIC;
    frame[1] = programId;
    frame[2] = blockIndex;
    frame[3] = dataBlocks;
    frame[4] = (totalBytes >>> 8) & 0xff;
    frame[5] = totalBytes & 0xff;
    frame.set(payload, 6);
    const crc = crc16(frame, 0, 6 + BLOCK_DATA_BYTES);
    frame[6 + BLOCK_DATA_BYTES] = (crc >>> 8) & 0xff;
    frame[7 + BLOCK_DATA_BYTES] = crc & 0xff;
    return frame;
  });
}

export function parseTapeBlock(frame) {
  if (!frame || frame.length !== FRAME_BYTES || frame[0] !== TAPE_MAGIC) return null;
  const crcAt = 6 + BLOCK_DATA_BYTES;
  const expected = (frame[crcAt] << 8) | frame[crcAt + 1];
  if (crc16(frame, 0, crcAt) !== expected) return null;
  const programId = frame[1];
  const blockIndex = frame[2];
  const dataBlocks = frame[3];
  const totalBytes = (frame[4] << 8) | frame[5];
  if (dataBlocks === 0 || totalBytes === 0 || totalBytes > dataBlocks * BLOCK_DATA_BYTES) return null;
  if (totalBytes <= (dataBlocks - 1) * BLOCK_DATA_BYTES) return null;
  const parityGroups = parityGroupCount(dataBlocks);
  if (blockIndex >= dataBlocks + parityGroups) return null;
  return {
    programId,
    blockIndex,
    dataBlocks,
    totalBlocks: dataBlocks + parityGroups,
    totalBytes,
    payload: frame.slice(6, crcAt),
  };
}

// --- Synthesis & 16-bit WAV container

function tonePair(byte, symIndex) {
  const offset = (symIndex & 1) ? HALF_STEP : 0;
  const lo = byte & 0x0f;
  const hi = (byte >>> 4) & 0x0f;
  return [
    BASE_HZ + offset + lo * FREQ_STEP,
    BASE_HZ + offset + (16 + hi) * FREQ_STEP,
  ];
}

function writeChord(pcm, startSample, endSample, f1, f2, sampleRate, continuous = false) {
  const len = endSample - startSample;
  const ramp = continuous ? 0 : Math.max(1, Math.round(TAPE_RAMP * sampleRate));
  const w1 = (2 * Math.PI * f1) / sampleRate;
  const w2 = (2 * Math.PI * f2) / sampleRate;
  for (let n = 0; n < len; n++) {
    let env = 1;
    if (ramp > 0) {
      if (n < ramp) env = 0.5 * (1 - Math.cos((Math.PI * n) / ramp));
      else if (n >= len - ramp) env = 0.5 * (1 - Math.cos((Math.PI * (len - 1 - n)) / ramp));
    }
    pcm[startSample + n] = env * TONE_GAIN * (Math.sin(w1 * n) + Math.sin(w2 * n));
  }
}

export function synthesizeTapeBlocks(blocks, sampleRate = 44100) {
  const symbolsPerBlock = PILOT_SYMBOLS + SYNC_BYTES.length + FRAME_BYTES + GAP_SYMBOLS;
  const totalSymbols = LEADER_SYMBOLS + blocks.length * symbolsPerBlock;
  const totalSamples = Math.round(totalSymbols * TAPE_SYM * sampleRate);
  const pcm = new Float32Array(totalSamples);
  const symPos = (s) => Math.round(s * TAPE_SYM * sampleRate);

  // Leader pilot so analog tape recorder AGC settles cleanly before block 0
  writeChord(pcm, 0, symPos(LEADER_SYMBOLS), PILOT_LO_HZ, PILOT_HI_HZ, sampleRate, false);

  let cursor = LEADER_SYMBOLS;
  for (const frame of blocks) {
    // Per-block speed-tracking pilot
    const pilotStart = symPos(cursor);
    const pilotEnd = symPos(cursor + PILOT_SYMBOLS);
    writeChord(pcm, pilotStart, pilotEnd, PILOT_LO_HZ, PILOT_HI_HZ, sampleRate, false);
    cursor += PILOT_SYMBOLS;

    // 3-symbol sync + 40-byte frame
    for (let i = 0; i < SYNC_BYTES.length; i++) {
      const [f1, f2] = tonePair(SYNC_BYTES[i], i);
      writeChord(pcm, symPos(cursor), symPos(cursor + 1), f1, f2, sampleRate, false);
      cursor++;
    }
    for (let i = 0; i < frame.length; i++) {
      const symIdx = SYNC_BYTES.length + i;
      const [f1, f2] = tonePair(frame[i], symIdx);
      writeChord(pcm, symPos(cursor), symPos(cursor + 1), f1, f2, sampleRate, false);
      cursor++;
    }
    // Quiet inter-block gap
    cursor += GAP_SYMBOLS;
  }

  return {
    pcm,
    sampleRate,
    duration: totalSamples / sampleRate,
    dataBlocks: blocks[0]?.[3] ?? 0,
    totalBlocks: blocks.length,
  };
}

export async function encodeProgramToTape(program, { sampleRate = 44100 } = {}) {
  const compressed = await compressProgram(program);
  const blocks = makeTapeBlocks(compressed);
  return { ...synthesizeTapeBlocks(blocks, sampleRate), compressedBytes: compressed.length };
}

// Wraps mono Float32Array PCM into a standard 16-bit PCM .wav Uint8Array.
export function encodeWav(pcm, sampleRate = 44100) {
  const dataBytes = pcm.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeAscii = (at, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(at + i, str.charCodeAt(i));
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, 1, true); // mono = 1 channel
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < pcm.length; i++) {
    const clamped = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

// Parses a 16-bit or 32-bit float PCM .wav Uint8Array into { pcm, sampleRate } without WebAudio.
export function decodeWav(bytes) {
  if (bytes.length < 44) throw new Error('Not a valid WAV file');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Not a WAV file');

  let format = 1;
  let channels = 1;
  let sampleRate = 44100;
  let bits = 16;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    if (id === 'fmt ') {
      format = view.getUint16(at + 8, true);
      channels = Math.max(1, view.getUint16(at + 10, true));
      sampleRate = view.getUint32(at + 12, true);
      bits = view.getUint16(at + 22, true);
    } else if (id === 'data') {
      const start = at + 8;
      const end = Math.min(bytes.length, start + size);
      const bytesPerSample = Math.max(1, bits >>> 3);
      const stride = bytesPerSample * channels;
      const frames = Math.floor((end - start) / stride);
      const pcm = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let ch = 0; ch < channels; ch++) {
          const p = start + i * stride + ch * bytesPerSample;
          if (format === 3 && bits === 32) sum += view.getFloat32(p, true);
          else if (bits === 16) sum += view.getInt16(p, true) / 32768;
          else if (bits === 8) sum += (view.getUint8(p) - 128) / 128;
        }
        pcm[i] = sum / channels;
      }
      return { pcm, sampleRate };
    }
    at += 8 + size + (size & 1);
  }
  throw new Error('WAV file has no audio data');
}

// --- Speed-tracking streaming Datasette decoder

function goertzelPower(ring, ringMask, start, len, hann, freqHz, sampleRate) {
  const c = 2 * Math.cos((2 * Math.PI * freqHz) / sampleRate);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < len; i++) {
    const s0 = ring[(start + i) & ringMask] * hann[i] + c * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - c * s1 * s2;
}

function makeHann(len) {
  const win = new Float32Array(len);
  const scale = (2 * Math.PI) / Math.max(1, len - 1);
  for (let i = 0; i < len; i++) win[i] = 0.5 * (1 - Math.cos(scale * i));
  return win;
}

// Estimates tape speed ratio alpha in [0.92 .. 1.08] from the 1200/2400 Hz pilot chord.
// Returns { alpha, ratio } if a strong 1:2 pilot chord is present, else null.
function detectPilot(ring, ringMask, endSample, baseSymLen, hann, sampleRate) {
  const start = endSample - baseSymLen;
  if (start < 0) return null;

  // Coarse scan across +/-8% speed in 0.8% steps (21 steps)
  let bestAlpha = 1;
  let bestScore = -1;
  let bestLo = 0;
  let bestHi = 0;
  const steps = 21;
  for (let i = 0; i < steps; i++) {
    const a = 0.92 + (i / (steps - 1)) * 0.16;
    const pLo = goertzelPower(ring, ringMask, start, baseSymLen, hann, PILOT_LO_HZ * a, sampleRate);
    const pHi = goertzelPower(ring, ringMask, start, baseSymLen, hann, PILOT_HI_HZ * a, sampleRate);
    const score = Math.sqrt(Math.max(0, pLo) * Math.max(0, pHi));
    if (score > bestScore) {
      bestScore = score;
      bestAlpha = a;
      bestLo = pLo;
      bestHi = pHi;
    }
  }

  // Both 1200*a and 2400*a must stand clearly above flanking guard frequencies
  const gLo1 = goertzelPower(ring, ringMask, start, baseSymLen, hann, 1020 * bestAlpha, sampleRate);
  const gLo2 = goertzelPower(ring, ringMask, start, baseSymLen, hann, 1380 * bestAlpha, sampleRate);
  const gHi1 = goertzelPower(ring, ringMask, start, baseSymLen, hann, 2150 * bestAlpha, sampleRate);
  const gHi2 = goertzelPower(ring, ringMask, start, baseSymLen, hann, 2650 * bestAlpha, sampleRate);
  const loRatio = bestLo / ((gLo1 + gLo2) * 0.5 + 1e-9);
  const hiRatio = bestHi / ((gHi1 + gHi2) * 0.5 + 1e-9);
  const ratio = Math.min(loRatio, hiRatio);
  if (bestScore < 1e-6 || ratio < 14) return null;

  // Fine scan (+/- 0.8% in 0.1% steps) for ~0.05% speed accuracy
  let fineAlpha = bestAlpha;
  let fineScore = bestScore;
  for (let d = -8; d <= 8; d++) {
    if (d === 0) continue;
    const a = bestAlpha + d * 0.001;
    const pLo = goertzelPower(ring, ringMask, start, baseSymLen, hann, PILOT_LO_HZ * a, sampleRate);
    const pHi = goertzelPower(ring, ringMask, start, baseSymLen, hann, PILOT_HI_HZ * a, sampleRate);
    const score = Math.sqrt(Math.max(0, pLo) * Math.max(0, pHi));
    if (score > fineScore) {
      fineScore = score;
      fineAlpha = a;
    }
  }

  return { alpha: fineAlpha, ratio };
}

function makeScaledBank(alpha, isOdd, sampleRate) {
  const coeffs = new Float64Array(32);
  const offset = isOdd ? HALF_STEP : 0;
  for (let k = 0; k < 32; k++) {
    const freq = (BASE_HZ + offset + k * FREQ_STEP) * alpha;
    coeffs[k] = 2 * Math.cos((2 * Math.PI * freq) / sampleRate);
  }
  return coeffs;
}

const SYNC_MIN_RATIO = 4.5;

export function createTapeDecoder({
  sampleRate = 48000,
  onBlock = () => {},
  onComplete = () => {},
  onPilot = () => {},
} = {}) {
  const baseSymLen = Math.round(TAPE_SYM * sampleRate);
  const hopLen = Math.max(1, Math.round(TAPE_HOP * sampleRate));
  const baseHann = makeHann(baseSymLen);

  let ringSize = 1;
  while (ringSize < baseSymLen * 8) ringSize <<= 1;
  const ringMask = ringSize - 1;
  const ring = new Float32Array(ringSize);

  let totalSamples = 0;
  let nextHopAt = baseSymLen * 3;

  // Tracked tape speed ratio (1.0 = exact nominal speed; 1.03 = 3% fast Walkman)
  let trackedAlpha = 1.0;
  let pilotStreak = 0;
  let pilotHoldHops = 0; // how many hops since pilot was last seen

  // Active block decode state
  let mode = 'scan'; // 'scan' | 'receive'
  let pendingSync = null;
  let symFloat = TAPE_SYM * sampleRate;
  let symLen = baseSymLen;
  let hann = baseHann;
  let evenCoeffs = makeScaledBank(1.0, false, sampleRate);
  let oddCoeffs = makeScaledBank(1.0, true, sampleRate);
  let rxNextEnd = 0;
  let rxSymIndex = 0;
  let rxBytes = [];

  // Reassembly state across blocks
  let session = null; // { programId, dataBlocks, totalBlocks, totalBytes, data: Map, parity: Map, done }

  function applyAlpha(alpha) {
    trackedAlpha = alpha;
    symFloat = (TAPE_SYM * sampleRate) / alpha;
    symLen = Math.max(64, Math.round(symFloat));
    hann = symLen === baseSymLen ? baseHann : makeHann(symLen);
    evenCoeffs = makeScaledBank(alpha, false, sampleRate);
    oddCoeffs = makeScaledBank(alpha, true, sampleRate);
  }

  const powers = new Float64Array(32);

  function decodeSymbolAt(endSample, isOdd) {
    const start = endSample - symLen;
    if (start < 0 || endSample > totalSamples) return null;
    const coeffs = isOdd ? oddCoeffs : evenCoeffs;
    for (let k = 0; k < 32; k++) {
      const c = coeffs[k];
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < symLen; i++) {
        const s0 = ring[(start + i) & ringMask] * hann[i] + c * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      powers[k] = s1 * s1 + s2 * s2 - c * s1 * s2;
    }

    let loIdx = 0;
    let loMax = -1;
    let loSum = 0;
    for (let i = 0; i < 16; i++) {
      const v = powers[i];
      loSum += v;
      if (v > loMax) { loMax = v; loIdx = i; }
    }
    let hiIdx = 0;
    let hiMax = -1;
    let hiSum = 0;
    for (let i = 0; i < 16; i++) {
      const v = powers[16 + i];
      hiSum += v;
      if (v > hiMax) { hiMax = v; hiIdx = i; }
    }
    const loRatio = (loSum - loMax) > 0 ? (loMax * 15) / (loSum - loMax) : 0;
    const hiRatio = (hiSum - hiMax) > 0 ? (hiMax * 15) / (hiSum - hiMax) : 0;
    return {
      byte: (hiIdx << 4) | loIdx,
      minRatio: Math.min(loRatio, hiRatio),
      minPower: Math.min(loMax, hiMax),
      score: Math.sqrt(Math.max(0, loMax)) + Math.sqrt(Math.max(0, hiMax)),
    };
  }

  function syncScoreAt(sym2End) {
    const s2 = decodeSymbolAt(sym2End, false);
    if (!s2 || s2.byte !== SYNC_BYTES[2] || s2.minRatio < SYNC_MIN_RATIO || s2.minPower < 1e-6) return 0;
    const s1 = decodeSymbolAt(Math.round(sym2End - symFloat), true);
    if (!s1 || s1.byte !== SYNC_BYTES[1] || s1.minRatio < SYNC_MIN_RATIO || s1.minPower < 1e-6) return 0;
    const s0 = decodeSymbolAt(Math.round(sym2End - 2 * symFloat), false);
    if (!s0 || s0.byte !== SYNC_BYTES[0] || s0.minRatio < SYNC_MIN_RATIO || s0.minPower < 1e-6) return 0;
    return s0.score + s1.score + s2.score;
  }

  function lockBlock(approxSym2End) {
    const step = Math.max(1, Math.round(0.001 * sampleRate));
    const span = Math.round(0.004 * sampleRate);
    let bestEnd = approxSym2End;
    let bestScore = syncScoreAt(approxSym2End);
    for (let d = -span; d <= span; d += step) {
      if (d === 0 || approxSym2End + d > totalSamples) continue;
      const sc = syncScoreAt(approxSym2End + d);
      if (sc > bestScore) {
        bestScore = sc;
        bestEnd = approxSym2End + d;
      }
    }
    mode = 'receive';
    pendingSync = null;
    rxSymIndex = 3; // symbols 0,1,2 were SYNC_BYTES
    rxNextEnd = bestEnd + symFloat;
    rxBytes = [];
  }

  function tryReassemble() {
    if (!session || session.done) return;
    const groups = parityGroupCount(session.dataBlocks);
    for (let g = 0; g < groups; g++) {
      const parity = session.parity.get(g);
      if (!parity) continue;
      let missing = -1;
      let missingCount = 0;
      for (let i = g; i < session.dataBlocks; i += groups) {
        if (!session.data.has(i)) {
          missing = i;
          missingCount++;
        }
      }
      if (missingCount === 1) {
        const healed = new Uint8Array(parity);
        for (let i = g; i < session.dataBlocks; i += groups) {
          if (i === missing) continue;
          const other = session.data.get(i);
          for (let b = 0; b < BLOCK_DATA_BYTES; b++) healed[b] ^= other[b];
        }
        session.data.set(missing, healed);
      }
    }

    if (session.data.size < session.dataBlocks) return;

    const full = new Uint8Array(session.dataBlocks * BLOCK_DATA_BYTES);
    for (let i = 0; i < session.dataBlocks; i++) {
      full.set(session.data.get(i), i * BLOCK_DATA_BYTES);
    }
    const compressed = full.subarray(0, session.totalBytes);
    if (((crc16(compressed) >>> 8) & 0xff) !== session.programId) return;

    session.done = true;
    onComplete(compressed.slice(), { speedRatio: trackedAlpha, dataBlocks: session.dataBlocks });
  }

  function acceptBlock(parsed) {
    if (!session || session.programId !== parsed.programId || session.totalBytes !== parsed.totalBytes || session.done) {
      session = {
        programId: parsed.programId,
        dataBlocks: parsed.dataBlocks,
        totalBlocks: parsed.totalBlocks,
        totalBytes: parsed.totalBytes,
        data: new Map(),
        parity: new Map(),
        done: false,
      };
    }
    if (parsed.blockIndex < parsed.dataBlocks) {
      session.data.set(parsed.blockIndex, parsed.payload);
    } else {
      session.parity.set(parsed.blockIndex - parsed.dataBlocks, parsed.payload);
    }
    onBlock({
      received: session.data.size,
      dataBlocks: session.dataBlocks,
      blockIndex: parsed.blockIndex,
      totalBlocks: session.totalBlocks,
      speedRatio: trackedAlpha,
    });
    tryReassemble();
  }

  function onHop() {
    if (mode === 'receive') {
      while (totalSamples >= Math.round(rxNextEnd)) {
        const endSample = Math.round(rxNextEnd);
        const res = decodeSymbolAt(endSample, (rxSymIndex & 1) === 1);
        if (!res) {
          mode = 'scan';
          return;
        }
        rxBytes.push(res.byte);
        // Fast fail on magic byte so a false sync never wastes 40 symbols
        if (rxBytes.length === 1 && res.byte !== TAPE_MAGIC) {
          mode = 'scan';
          return;
        }
        rxSymIndex++;
        rxNextEnd += symFloat;

        if (rxBytes.length === FRAME_BYTES) {
          const parsed = parseTapeBlock(new Uint8Array(rxBytes));
          mode = 'scan';
          pilotStreak = 0;
          if (parsed) acceptBlock(parsed);
          return;
        }
      }
      return;
    }

    // Track speed-reference pilot [1200*a, 2400*a] when not locking sync
    if (!pendingSync) {
      const pilot = detectPilot(ring, ringMask, totalSamples, baseSymLen, baseHann, sampleRate);
      if (pilot) {
        pilotStreak++;
        pilotHoldHops = 16;
        const smoothAlpha = (pilotStreak === 1 && !session) ? pilot.alpha : trackedAlpha * 0.7 + pilot.alpha * 0.3;
        applyAlpha(smoothAlpha);
        if (pilotStreak === 2) onPilot({ speedRatio: trackedAlpha });
      } else if (pilotHoldHops > 0) {
        pilotHoldHops--;
      } else {
        pilotStreak = 0;
      }
    }

    // Look for 3-symbol block sync [0x0F, 0xF0, 0xA5] at current trackedAlpha
    const score = syncScoreAt(totalSamples);
    if (score > 0) {
      if (!pendingSync || score > pendingSync.score) {
        pendingSync = { endSample: totalSamples, score };
      } else {
        lockBlock(pendingSync.endSample);
        onHop();
      }
    } else if (pendingSync) {
      lockBlock(pendingSync.endSample);
      onHop();
    }
  }

  function push(samples) {
    for (let i = 0; i < samples.length; i++) {
      ring[totalSamples & ringMask] = samples[i];
      totalSamples++;
      if (totalSamples === nextHopAt) {
        onHop();
        nextHopAt += hopLen;
      }
    }
  }

  function reset() {
    mode = 'scan';
    pendingSync = null;
    session = null;
    pilotStreak = 0;
    pilotHoldHops = 0;
    applyAlpha(1.0);
  }

  return { push, reset };
}

// Offline convenience helper for decoding an entire PCM recording (e.g. a .wav file).
export async function decodeProgramFromPcm(pcm, sampleRate) {
  let found = null;
  const decoder = createTapeDecoder({
    sampleRate,
    onComplete(compressed) { found = compressed; },
  });
  for (let i = 0; i < pcm.length && !found; i += 512) {
    decoder.push(pcm.subarray(i, i + 512));
  }
  // Flush trailing half-hop with zeros if needed
  if (!found) decoder.push(new Float32Array(Math.round(sampleRate * 0.05)));
  if (!found) throw new Error('No complete Datasette program was heard in this recording.');
  return decompressProgram(found);
}
