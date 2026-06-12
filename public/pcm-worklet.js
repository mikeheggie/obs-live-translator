// AudioWorklet: capture mono float32 audio, repackage as ~100ms chunks of
// little-endian PCM16, and post them (with a level reading) to the main thread.

const CHUNK_SAMPLES = 2400; // 100ms at 24kHz

class Pcm16Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(CHUNK_SAMPLES);
    this.offset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const samples = input[0];

    let i = 0;
    while (i < samples.length) {
      const take = Math.min(samples.length - i, CHUNK_SAMPLES - this.offset);
      this.buffer.set(samples.subarray(i, i + take), this.offset);
      this.offset += take;
      i += take;

      if (this.offset === CHUNK_SAMPLES) {
        const pcm = new Int16Array(CHUNK_SAMPLES);
        let sumSq = 0;
        for (let j = 0; j < CHUNK_SAMPLES; j++) {
          const s = Math.max(-1, Math.min(1, this.buffer[j]));
          pcm[j] = s < 0 ? s * 0x8000 : s * 0x7fff;
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / CHUNK_SAMPLES);
        this.port.postMessage({ pcm: pcm.buffer, rms }, [pcm.buffer]);
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor("pcm16-capture", Pcm16Capture);
