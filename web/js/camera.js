// Câmera -> pontos das mãos, tudo no aparelho: a imagem vai só até o trabalhador (hand-worker.js) e se perde ali. Nada é gravado nem enviado.
// O Android abre este mesmo arquivo no WebView (android/mao/), que troca os endereços em from.
const HOME = new URL('../assets/mao/', import.meta.url);
export const from = { worker: new URL('./hand-worker.js', import.meta.url), bundle: new URL('vision.mjs', HOME).href, loader: new URL('motor.js', HOME).href, wasm: new URL('motor.wasm', HOME).href, model: new URL('modelo.task', HOME).href };
export const MB = 18;                                       // o que se baixa na primeira vez
const SIZE = { wasm: 9574032, model: 7819105 };
const SIMD = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11];
export const able = () => !!navigator.mediaDevices?.getUserMedia && typeof OffscreenCanvas === 'function' && 'requestVideoFrameCallback' in HTMLVideoElement.prototype
  && typeof WebAssembly === 'object' && WebAssembly.validate(new Uint8Array(SIMD));
const fail = code => Object.assign(new Error(code), { code });
const WHY = {
  NotAllowedError: 'negada', SecurityError: 'negada', NotFoundError: 'sem', OverconstrainedError: 'sem', NotReadableError: 'ocupada', AbortError: 'ocupada',
};
export const why = code => ({
  negada: 'A câmera não foi liberada. Libere a câmera para o jogo nas permissões e tente de novo.', sem: 'Não achei uma câmera neste aparelho.',
  ocupada: 'A câmera está ocupada. Feche o outro aplicativo que a usa e tente de novo.', rede: 'O leitor de mãos não chegou. Confira a internet e tente de novo.',
  velho: 'Este navegador é antigo demais para ler a mão. Atualize-o e tente de novo.', motor: 'O leitor de mãos não funcionou neste aparelho.',
}[code] ?? 'A câmera não funcionou. Tente de novo.');

async function get(url, size, step) {
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) throw fail('rede');
  const parts = [], pipe = r.body.getReader();
  try { for (let v; !(v = await pipe.read()).done; step(v.value.length / size)) parts.push(v.value); } catch { throw fail('rede'); }
  return new Blob(parts).arrayBuffer();
}

export class Camera {
  constructor(on) { this.on = on; this.ages = []; this.rate = 0; }        // on({ t, hands, wide }): t no relógio de performance.now()
  get live() { return this.stream?.getVideoTracks()[0]?.readyState === 'live' && !!this.ready; }

  /** Pede a câmera e prepara o leitor. step(0 a 1) enquanto baixa. Erro com .code (why). */
  async open(step = () => {}) {
    if (!able()) throw fail('velho');
    this.close();
    const mine = this.turn = {};
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } } }).catch(e => { throw fail(WHY[e.name]); });
      if (this.turn !== mine) { stream.getTracks().forEach(t => t.stop()); throw fail('cancelada'); }
      this.stream = stream;
      this.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream });
      await this.video.play().catch(() => { throw fail('ocupada'); });
      let got = 0;
      const more = v => { got += v; if (this.turn === mine) step(Math.min(1, got / 2)); };      // se um falhou, o outro não apaga o recado
      const [model] = await Promise.all([get(from.model, SIZE.model, more), get(from.wasm, SIZE.wasm, more)]);      // o motor fica na gaveta do navegador, de onde o trabalhador o tira
      if (this.turn !== mine) throw fail('cancelada');
      this.worker = new Worker(from.worker);
      const image = await createImageBitmap(this.video);
      await new Promise((ok, no) => {
        this.worker.onmessage = ({ data }) => { if (data.error) { console.warn(`mão: ${data.error}`); no(fail('motor')); } else { this.cost = data.ready; ok(); } };
        this.worker.onerror = e => { e.preventDefault(); console.warn(`mão: ${e.message}`); no(fail('motor')); };
        this.worker.postMessage({ files: { bundle: from.bundle, loader: from.loader, wasm: from.wasm, model }, image }, [model, image]);
      });
      if (this.turn !== mine) throw fail('cancelada');
    } catch (e) { if (this.turn === mine) this.close(); throw e.code ? e : fail('motor'); }
    this.ready = true;
    this.worker.onmessage = ({ data }) => this.#read(data);
    for (const t of this.stream.getVideoTracks()) t.onended = () => this.on({ lost: true });
    this.#next();
  }
  close() {
    this.turn = null; this.ready = this.busy = false; this.wait = 0;
    this.stream?.getTracks().forEach(t => t.stop());
    this.worker?.terminate();
    this.stream = this.worker = this.video = null;
    this.ages = []; this.last = 0; this.rate = 0;
  }

  #next() {
    const v = this.video;
    v?.requestVideoFrameCallback((now, m) => {
      if (v !== this.video) return;
      const shot = m.captureTime > now - 500 && m.captureTime <= now ? m.captureTime : now;      // sem a hora da câmera, vale a chegada
      if (this.busy) this.wait = shot; else this.#send(shot);
      this.#next();
    });
  }
  async #send(t) {                                           // uma imagem de cada vez: se o leitor não acompanha, pula para a mais nova
    this.busy = true; this.wait = 0;
    const v = this.video, image = await createImageBitmap(v).catch(() => null);
    if (v !== this.video) return image?.close();
    if (!image) { this.busy = false; return; }
    this.worker.postMessage({ image, t }, [image]);
  }
  #read({ t, hands, error }) {
    this.busy = false;
    if (error) return console.warn(`mão: ${error}`);
    const now = performance.now();
    this.ages.push(now - t); if (this.ages.length > 90) this.ages.shift();
    if (this.last) this.rate += (1000 / Math.max(5, t - this.last) - this.rate) * (this.rate ? 0.1 : 1);
    this.last = t;
    const wait = this.wait;
    this.on({ t, hands, wide: this.video.videoWidth / this.video.videoHeight });
    if (wait && !this.busy && this.video) this.#send(wait);
  }
}
