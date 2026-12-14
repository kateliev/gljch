// Tiny AudioWorkletProcessor that batches 128-sample microphone blocks into
// ~8 ms chunks and transfers them to the chirp decoder with sample-accurate time.

const CHUNK_SAMPLES = 384; // 3 x 128 blocks (~8 ms at 48 kHz, ~8.7 ms at 44.1 kHz)
const POOL_SIZE = 4;
const MAX_POOL_SIZE = 8;
const SILENCE = new Float32Array(128);

class ChirpTapProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.alive = true;
    this.pool = Array.from({ length: POOL_SIZE }, () => new Float32Array(CHUNK_SAMPLES));
    this.buf = new Float32Array(CHUNK_SAMPLES);
    this.offset = 0;
    this.port.onmessage = ({ data }) => {
      if (data === 'stop') this.alive = false;
      else if (data instanceof Float32Array && data.length === CHUNK_SAMPLES && this.pool.length < MAX_POOL_SIZE) {
        this.pool.push(data);
      }
    };
  }

  process(inputs) {
    if (!this.alive) return false;
    // Firefox passes an empty channel list during MediaStream silence; keep
    // advancing the decoder with zeros so packet tails flush and timing holds.
    const channel = inputs[0]?.[0] ?? SILENCE;

    let read = 0;
    while (read < channel.length) {
      const take = Math.min(channel.length - read, CHUNK_SAMPLES - this.offset);
      this.buf.set(channel.subarray(read, read + take), this.offset);
      this.offset += take;
      read += take;
      if (this.offset === CHUNK_SAMPLES) {
        const samples = this.buf;
        this.buf = this.pool.pop() ?? new Float32Array(CHUNK_SAMPLES);
        this.offset = 0;
        // currentTime is the start of this 128-sample render quantum
        const endTime = currentTime + read / sampleRate;
        this.port.postMessage({ samples, time: endTime }, [samples.buffer]);
      }
    }
    return true;
  }
}

registerProcessor('chirp-tap', ChirpTapProcessor);
