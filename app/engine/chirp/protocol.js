// Acoustic modem protocol: compact binary packing, CRC-16-CCITT, dual-tone
// alternating-bank MFSK synthesis, and streaming Goertzel frame decoder.
// Pure JS with no DOM or WebAudio dependencies so it can be tested anywhere.

export const T_SYM = 0.032; // 32 ms per symbol (~31.25 symbols/s)
export const T_RAMP = 0.004; // 4 ms raised-cosine (Hann) taper on each edge
export const T_HOP = 0.008; // 8 ms decoder hop (4 hops per symbol)
export const MAX_PAYLOAD_BYTES = 24;

const TONE_GAIN = 0.15; // two tones sum to <= 0.30 to avoid speaker clipping
const FREQ_STEP = 93.75; // 3 / T_SYM Hz: orthogonal within a 32 ms window
const HALF_STEP = 46.875; // odd-symbol offset so consecutive symbols never share tones
const PREAMBLE = [0x0f, 0xf0, 0xa5];

export const BANDS = {
  audible: { baseHz: 1875 }, // 1875 .. 4828.125 Hz
  ghost: { baseHz: 16500 }, // 16500 .. 19453.125 Hz (below 22.05 kHz Nyquist)
};

// Packet header types (3 bits: 0..7)
const TYPE_SPECIAL = 0; // false (len 0), true (len 1: [1]), null (len 1: [2])
const TYPE_INT = 1; // Int8 (len 1) or Int16 big-endian (len 2)
const TYPE_FLOAT = 2; // Float32 big-endian (len 4)
const TYPE_F16_ARRAY = 3; // Float16 big-endian array (up to 12 numbers)
const TYPE_STRING = 4; // UTF-8 string (up to 24 bytes)
const TYPE_JSON = 5; // UTF-8 JSON for plain objects / mixed arrays (up to 24 bytes)
const TYPE_F32_ARRAY = 6; // Float32 big-endian array (up to 6 numbers)

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// --- CRC-16-CCITT (polynomial 0x1021, init 0xFFFF)

export function crc16(bytes, start = 0, end = bytes.length) {
  let crc = 0xffff;
  for (let i = start; i < end; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

// --- IEEE 754 binary16 (Float16) helpers

const f32View = new DataView(new ArrayBuffer(4));

export function floatToHalf(value) {
  f32View.setFloat32(0, value, false);
  const bits = f32View.getUint32(0, false);
  const sign = (bits >>> 16) & 0x8000;
  let exp = ((bits >>> 23) & 0xff) - 112;
  let mant = bits & 0x7fffff;

  if (exp <= 0) {
    if (exp < -10) return sign;
    mant = (mant | 0x800000) >>> (1 - exp);
    if (mant & 0x1000) mant += 0x2000;
    return sign | (mant >>> 13);
  }
  if (exp === 143) {
    if (mant === 0) return sign | 0x7c00;
    return sign | 0x7c00 | (mant >>> 13) | 1;
  }
  if (mant & 0x1000) {
    mant += 0x2000;
    if (mant & 0x800000) {
      mant = 0;
      exp += 1;
    }
  }
  if (exp > 30) return sign | 0x7c00;
  return sign | (exp << 10) | (mant >>> 13);
}

export function halfToFloat(half) {
  const sign = (half & 0x8000) ? -1 : 1;
  const exp = (half >>> 10) & 0x1f;
  const mant = half & 0x3ff;
  if (exp === 0) return sign * (mant / 1024) * 2 ** -14;
  if (exp === 31) return mant ? NaN : sign * Infinity;
  return sign * (1 + mant / 1024) * 2 ** (exp - 15);
}

// --- Binary packing / unpacking

function truncateUtf8(str, maxBytes) {
  const full = textEncoder.encode(str);
  if (full.length <= maxBytes) return full;
  // Walk back to a valid UTF-8 codepoint start so we never emit broken bytes.
  let end = maxBytes;
  while (end > 0 && (full[end] & 0xc0) === 0x80) end--;
  return full.subarray(0, end);
}

function makeFrame(type, payload) {
  const header = ((type & 0x07) << 5) | (payload.length & 0x1f);
  const frame = new Uint8Array(1 + payload.length + 2);
  frame[0] = header;
  frame.set(payload, 1);
  const crc = crc16(frame, 0, 1 + payload.length);
  frame[1 + payload.length] = (crc >>> 8) & 0xff;
  frame[2 + payload.length] = crc & 0xff;
  return frame;
}

// Packs a JS value into [header, ...payload, crcHi, crcLo], or returns null
// if the value cannot be represented in <= 24 payload bytes.
export function packValue(value) {
  if (value === false) return makeFrame(TYPE_SPECIAL, new Uint8Array(0));
  if (value === true) return makeFrame(TYPE_SPECIAL, new Uint8Array([1]));
  if (value === null) return makeFrame(TYPE_SPECIAL, new Uint8Array([2]));

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    if (Number.isInteger(value) && !Object.is(value, -0) && value >= -32768 && value <= 32767) {
      if (value >= -128 && value <= 127) {
        return makeFrame(TYPE_INT, new Uint8Array([value & 0xff]));
      }
      const buf = new Uint8Array(2);
      new DataView(buf.buffer).setInt16(0, value, false);
      return makeFrame(TYPE_INT, buf);
    }
    const buf = new Uint8Array(4);
    new DataView(buf.buffer).setFloat32(0, value, false);
    return makeFrame(TYPE_FLOAT, buf);
  }

  if (typeof value === 'string') {
    return makeFrame(TYPE_STRING, truncateUtf8(value, MAX_PAYLOAD_BYTES));
  }

  if (Array.isArray(value)) {
    const allFiniteNumbers = value.every((x) => typeof x === 'number' && Number.isFinite(x));
    if (allFiniteNumbers) {
      const fitsHalf = value.every((x) => Math.abs(x) <= 65504);
      if (fitsHalf) {
        const count = Math.min(value.length, MAX_PAYLOAD_BYTES / 2);
        const buf = new Uint8Array(count * 2);
        const view = new DataView(buf.buffer);
        for (let i = 0; i < count; i++) view.setUint16(i * 2, floatToHalf(value[i]), false);
        return makeFrame(TYPE_F16_ARRAY, buf);
      }
      const count = Math.min(value.length, MAX_PAYLOAD_BYTES / 4);
      const buf = new Uint8Array(count * 4);
      const view = new DataView(buf.buffer);
      for (let i = 0; i < count; i++) view.setFloat32(i * 4, value[i], false);
      return makeFrame(TYPE_F32_ARRAY, buf);
    }
  }

  if (typeof value === 'object') {
    try {
      const json = JSON.stringify(value);
      if (json === undefined) return null;
      const bytes = textEncoder.encode(json);
      if (bytes.length > MAX_PAYLOAD_BYTES) return null;
      return makeFrame(TYPE_JSON, bytes);
    } catch {
      return null;
    }
  }

  return null;
}

function isValidHeader(type, length) {
  if (length > MAX_PAYLOAD_BYTES) return false;
  if (type === TYPE_SPECIAL) return length <= 1;
  if (type === TYPE_INT) return length === 1 || length === 2;
  if (type === TYPE_FLOAT) return length === 4;
  if (type === TYPE_F16_ARRAY) return length % 2 === 0;
  if (type === TYPE_STRING) return true;
  if (type === TYPE_JSON) return length >= 2;
  if (type === TYPE_F32_ARRAY) return length % 4 === 0;
  return false;
}

// Verifies CRC-16 and unpacks [header, ...payload, crcHi, crcLo] back to a JS value.
// Returns { ok: true, value } or { ok: false }.
export function unpackFrame(frame) {
  if (!frame || frame.length < 3) return { ok: false };
  const header = frame[0];
  const type = (header >>> 5) & 0x07;
  const length = header & 0x1f;
  if (!isValidHeader(type, length) || frame.length !== 1 + length + 2) return { ok: false };

  const expected = (frame[1 + length] << 8) | frame[2 + length];
  if (crc16(frame, 0, 1 + length) !== expected) return { ok: false };

  const payload = frame.subarray(1, 1 + length);
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);

  if (type === TYPE_SPECIAL) {
    if (length === 0) return { ok: true, value: false };
    if (payload[0] === 1) return { ok: true, value: true };
    if (payload[0] === 2) return { ok: true, value: null };
    return { ok: false };
  }
  if (type === TYPE_INT) {
    return { ok: true, value: length === 1 ? view.getInt8(0) : view.getInt16(0, false) };
  }
  if (type === TYPE_FLOAT) {
    return { ok: true, value: view.getFloat32(0, false) };
  }
  if (type === TYPE_F16_ARRAY) {
    const out = [];
    for (let i = 0; i < length; i += 2) out.push(halfToFloat(view.getUint16(i, false)));
    return { ok: true, value: out };
  }
  if (type === TYPE_F32_ARRAY) {
    const out = [];
    for (let i = 0; i < length; i += 4) out.push(view.getFloat32(i, false));
    return { ok: true, value: out };
  }
  if (type === TYPE_STRING) {
    return { ok: true, value: textDecoder.decode(payload) };
  }
  if (type === TYPE_JSON) {
    try {
      return { ok: true, value: JSON.parse(textDecoder.decode(payload)) };
    } catch {
      return { ok: false };
    }
  }
  return { ok: false };
}

// --- Frequency grid

export function symbolFrequencies(byte, symIndex, mode = 'audible') {
  const { baseHz } = BANDS[mode] ?? BANDS.audible;
  const offset = (symIndex & 1) ? HALF_STEP : 0;
  const lo = byte & 0x0f;
  const hi = (byte >>> 4) & 0x0f;
  return [
    baseHz + offset + lo * FREQ_STEP,
    baseHz + offset + (16 + hi) * FREQ_STEP,
  ];
}

// --- PCM synthesis

// Synthesizes a complete packet (preamble + header + payload + CRC-16) as a
// mono Float32Array at `sampleRate` Hz, or returns null if `value` cannot be packed.
export function encodePacket(value, { mode = 'audible', sampleRate = 48000 } = {}) {
  const frame = packValue(value);
  if (!frame) return null;

  const symbols = new Uint8Array(PREAMBLE.length + frame.length);
  symbols.set(PREAMBLE, 0);
  symbols.set(frame, PREAMBLE.length);

  const totalSamples = Math.round(symbols.length * T_SYM * sampleRate);
  const pcm = new Float32Array(totalSamples);
  const rampSamples = Math.max(1, Math.round(T_RAMP * sampleRate));
  const twoPiOverSr = (2 * Math.PI) / sampleRate;

  for (let s = 0; s < symbols.length; s++) {
    const start = Math.round(s * T_SYM * sampleRate);
    const end = Math.round((s + 1) * T_SYM * sampleRate);
    const len = end - start;
    const [fLo, fHi] = symbolFrequencies(symbols[s], s, mode);
    const wLo = twoPiOverSr * fLo;
    const wHi = twoPiOverSr * fHi;

    for (let n = 0; n < len; n++) {
      let env = 1;
      if (n < rampSamples) env = 0.5 * (1 - Math.cos((Math.PI * n) / rampSamples));
      else if (n >= len - rampSamples) env = 0.5 * (1 - Math.cos((Math.PI * (len - 1 - n)) / rampSamples));
      pcm[start + n] = env * TONE_GAIN * (Math.sin(wLo * n) + Math.sin(wHi * n));
    }
  }

  return { pcm, duration: totalSamples / sampleRate, symbols: symbols.length };
}

// --- Streaming dual-band Goertzel decoder

function makeHannWindow(length) {
  const win = new Float32Array(length);
  const scale = (2 * Math.PI) / (length - 1);
  for (let i = 0; i < length; i++) win[i] = 0.5 * (1 - Math.cos(scale * i));
  return win;
}

function makeBankCoeffs(baseHz, isOdd, sampleRate) {
  const coeffs = new Float64Array(32);
  const offset = isOdd ? HALF_STEP : 0;
  for (let k = 0; k < 32; k++) {
    const freq = baseHz + offset + k * FREQ_STEP;
    coeffs[k] = 2 * Math.cos((2 * Math.PI * freq) / sampleRate);
  }
  return coeffs;
}

// Evaluates Goertzel power for all 32 tones in one bank on `windowed` samples.
function bankPowers(windowed, coeffs, out) {
  const len = windowed.length;
  for (let k = 0; k < 32; k++) {
    const c = coeffs[k];
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < len; i++) {
      const s0 = windowed[i] + c * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    out[k] = s1 * s1 + s2 * s2 - c * s1 * s2;
  }
}

function pickNibble(powers, offset) {
  let bestIdx = 0;
  let bestVal = -1;
  let sum = 0;
  for (let i = 0; i < 16; i++) {
    const v = powers[offset + i];
    sum += v;
    if (v > bestVal) {
      bestVal = v;
      bestIdx = i;
    }
  }
  const avgOther = (sum - bestVal) / 15;
  const ratio = avgOther > 0 ? bestVal / avgOther : 0;
  return { idx: bestIdx, val: bestVal, ratio };
}

// Minimum peak-to-average-other power ratio for preamble symbols.
// Pure white noise averages ~3.5; real tones even at 6 dB SNR + echo exceed 12+.
const PREAMBLE_MIN_RATIO = 5.0;
const PREAMBLE_MIN_POWER = 1e-6;

function createBandDecoder(name, { baseHz }, sampleRate, symLen, hann, onPacket) {
  const evenCoeffs = makeBankCoeffs(baseHz, false, sampleRate);
  const oddCoeffs = makeBankCoeffs(baseHz, true, sampleRate);
  const powers = new Float64Array(32);
  const windowed = new Float32Array(symLen);
  const symFloat = T_SYM * sampleRate;

  let mode = 'scan'; // 'scan' | 'receive'
  let pendingPeak = null; // { endSample, score, hopsWaited }
  let rxNextEnd = 0; // absolute sample index where next symbol ends
  let rxSymIndex = 0; // 3 = header, 4.. = payload + crc
  let rxExpectedBytes = 0;
  let rxBytes = null;

  function loadWindow(ring, ringMask, totalSamples, endSample) {
    const start = endSample - symLen;
    if (start < 0 || endSample > totalSamples) return false;
    for (let i = 0; i < symLen; i++) {
      windowed[i] = ring[(start + i) & ringMask] * hann[i];
    }
    return true;
  }

  function decodeAt(ring, ringMask, totalSamples, endSample, isOdd) {
    if (!loadWindow(ring, ringMask, totalSamples, endSample)) return null;
    bankPowers(windowed, isOdd ? oddCoeffs : evenCoeffs, powers);
    const lo = pickNibble(powers, 0);
    const hi = pickNibble(powers, 16);
    return {
      byte: (hi.idx << 4) | lo.idx,
      minRatio: Math.min(lo.ratio, hi.ratio),
      minPower: Math.min(lo.val, hi.val),
      score: Math.sqrt(Math.max(0, lo.val)) + Math.sqrt(Math.max(0, hi.val)),
    };
  }

  function preambleScoreAt(ring, ringMask, totalSamples, sym2End) {
    const s2 = decodeAt(ring, ringMask, totalSamples, sym2End, false);
    if (!s2 || s2.byte !== PREAMBLE[2] || s2.minRatio < PREAMBLE_MIN_RATIO || s2.minPower < PREAMBLE_MIN_POWER) return 0;

    const sym1End = Math.round(sym2End - symFloat);
    const s1 = decodeAt(ring, ringMask, totalSamples, sym1End, true);
    if (!s1 || s1.byte !== PREAMBLE[1] || s1.minRatio < PREAMBLE_MIN_RATIO || s1.minPower < PREAMBLE_MIN_POWER) return 0;

    const sym0End = Math.round(sym2End - 2 * symFloat);
    const s0 = decodeAt(ring, ringMask, totalSamples, sym0End, false);
    if (!s0 || s0.byte !== PREAMBLE[0] || s0.minRatio < PREAMBLE_MIN_RATIO || s0.minPower < PREAMBLE_MIN_POWER) return 0;

    return s0.score + s1.score + s2.score;
  }

  function lockFrom(ring, ringMask, totalSamples, approxSym2End) {
    // Refine symbol boundary within +/- 4 ms in 1 ms steps.
    const step = Math.max(1, Math.round(0.001 * sampleRate));
    const span = Math.round(0.004 * sampleRate);
    let bestEnd = approxSym2End;
    let bestScore = preambleScoreAt(ring, ringMask, totalSamples, approxSym2End);
    for (let delta = -span; delta <= span; delta += step) {
      if (delta === 0) continue;
      const cand = approxSym2End + delta;
      if (cand > totalSamples) continue;
      const sc = preambleScoreAt(ring, ringMask, totalSamples, cand);
      if (sc > bestScore) {
        bestScore = sc;
        bestEnd = cand;
      }
    }
    mode = 'receive';
    pendingPeak = null;
    rxSymIndex = 3;
    rxNextEnd = bestEnd + symFloat;
    rxExpectedBytes = 0;
    rxBytes = [];
  }

  function reset() {
    mode = 'scan';
    pendingPeak = null;
    rxBytes = null;
  }

  function onHop(ring, ringMask, totalSamples) {
    if (mode === 'receive') {
      while (totalSamples >= Math.round(rxNextEnd)) {
        const endSample = Math.round(rxNextEnd);
        const res = decodeAt(ring, ringMask, totalSamples, endSample, (rxSymIndex & 1) === 1);
        if (!res) {
          reset();
          return;
        }
        rxBytes.push(res.byte);
        if (rxSymIndex === 3) {
          const type = (res.byte >>> 5) & 0x07;
          const length = res.byte & 0x1f;
          if (!isValidHeader(type, length)) {
            reset();
            return;
          }
          rxExpectedBytes = 1 + length + 2;
        }
        rxSymIndex++;
        rxNextEnd += symFloat;

        if (rxBytes.length === rxExpectedBytes) {
          const unpacked = unpackFrame(new Uint8Array(rxBytes));
          reset();
          if (unpacked.ok) onPacket(unpacked.value, { band: name });
          return;
        }
      }
      return;
    }

    // Scanning: check current hop for preamble [0x0F, 0xF0, 0xA5] and track its local peak.
    const score = preambleScoreAt(ring, ringMask, totalSamples, totalSamples);
    if (score > 0) {
      if (!pendingPeak || score > pendingPeak.score) {
        pendingPeak = { endSample: totalSamples, score, hopsWaited: 0 };
      } else {
        pendingPeak.hopsWaited++;
        lockFrom(ring, ringMask, totalSamples, pendingPeak.endSample);
        // Immediately process any symbols that already arrived in the buffer.
        onHop(ring, ringMask, totalSamples);
      }
    } else if (pendingPeak) {
      lockFrom(ring, ringMask, totalSamples, pendingPeak.endSample);
      onHop(ring, ringMask, totalSamples);
    }
  }

  return { onHop, reset };
}

// Creates a streaming decoder that listens to both "audible" and "ghost" bands at once.
export function createDecoder({ sampleRate = 48000, onPacket = () => {} } = {}) {
  const symLen = Math.round(T_SYM * sampleRate);
  const hopLen = Math.max(1, Math.round(T_HOP * sampleRate));
  const hann = makeHannWindow(symLen);

  // Power-of-two ring buffer holding at least 5 symbols of PCM history (~160 ms)
  let ringSize = 1;
  while (ringSize < symLen * 6) ringSize <<= 1;
  const ringMask = ringSize - 1;
  const ring = new Float32Array(ringSize);

  let totalSamples = 0;
  let nextHopAt = symLen * 3; // need 3 full symbols before preamble can match

  const bands = Object.entries(BANDS).map(([name, cfg]) =>
    createBandDecoder(name, cfg, sampleRate, symLen, hann, onPacket),
  );

  function reset() {
    for (const band of bands) band.reset();
  }

  function push(samples) {
    for (let i = 0; i < samples.length; i++) {
      ring[totalSamples & ringMask] = samples[i];
      totalSamples++;
      if (totalSamples === nextHopAt) {
        for (const band of bands) band.onHop(ring, ringMask, totalSamples);
        nextHopAt += hopLen;
      }
    }
  }

  return { push, reset };
}
