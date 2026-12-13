// Tiny AudioWorkletProcessor that batches 128-sample microphone blocks into
// ~8 ms chunks and transfers them to the chirp decoder with sample-accurate time.

const CHUNK_SAMPLES = 384; // 3 x 128 blocks (~8 ms at 48 kHz, ~8.7 ms at 44.1 kHz)
const SILENCE = new Float32Array(128);

class ChirpTapProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.alive = true;
    this.buf = new Float32Array(CHUNK_SAMPLES);
    this.offset = 0;
    this.port.onmessage = ({ data }) => {
      if (data === 'stop') this.alive = false;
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
        this.buf = new Float32Array(CHUNK_SAMPLES);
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
