// Entrega o som do microfone em blocos, com a hora do relógio de áudio de quando o último pedacinho entrou (tuner.js). Não guarda nada, e a saída fica muda.
registerProcessor('escuta', class extends AudioWorkletProcessor {
  #box = new Float32Array(512); #n = 0;
  process([[x]]) {
    if (!x) return true;
    this.#box.set(x, this.#n); this.#n += x.length;
    if (this.#n === this.#box.length) { this.port.postMessage({ end: (currentFrame + x.length) / sampleRate, pcm: this.#box }); this.#n = 0; }
    return true;
  }
});
