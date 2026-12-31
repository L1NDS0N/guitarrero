// Câmera -> pontos das mãos, tudo no aparelho: a imagem vai só até o trabalhador (hand-worker.js) e se perde ali. Nada é gravado nem enviado.
import { count, tally } from './laudo.js';
import { FPS, SIZES, Gate, rest } from './eye.js';
// O Android abre este mesmo arquivo no WebView (android/mao/), que troca os endereços em from.
const HOME = new URL('../assets/mao/', import.meta.url), at = f => new URL(f, HOME).href;
export const from = { worker: new URL('./hand-worker.js', import.meta.url).href, eye: new URL('./olho.js', import.meta.url).href, fast: at('olho-rapido.wasm'), plain: at('olho.wasm'), net: at('mao.net'), fine: at('fina.net') };
const SIZE = { net: 3989280, fine: 5472844 };               // o que se baixa na primeira vez: as contas do motor e, só em Libras, as mais finas
export const mb = fine => Math.round((SIZE.net + (fine ? SIZE.fine : 0)) / 1e6);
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
  try { for (let v; !(v = await pipe.read()).done; step(v.value.length / size, r.headers.get('X-Guardado') === '0')) parts.push(v.value); } catch { throw fail('rede'); }
  return new Blob(parts).arrayBuffer();
}

const plain = b => { const u = new Uint8Array(b); return WebAssembly.validate(u) ? WebAssembly.compile(u) : null; };
const middle = p => [(p[0][0] + p[5][0] + p[17][0]) / 3, (p[0][1] + p[5][1] + p[17][1]) / 3], long = (a, b, wide) => Math.hypot((a[0] - b[0]) * wide, a[1] - b[1]);

/** whole: as duas mãos podem estar em qualquer lugar da imagem (arm.js), e não uma de cada lado. */
/** Cada lado da imagem tem o seu trabalhador, num núcleo seu: as duas mãos são lidas ao mesmo tempo, e cada uma pega sempre a imagem mais nova. */
export class Camera {
  constructor(on) { this.on = on; this.eyes = []; this.ages = []; this.eye = [0, 0]; this.most = 60; this.whole = false; }      // on({ t, hands, wide }): t no relógio de performance.now(); hands[lado]: pontos, null (sem mão) ou nada (sem notícia)
  get live() { return this.stream?.getVideoTracks()[0]?.readyState === 'live' && !!this.ready; }
  /** Leituras por segundo de cada mão, ms de cada uma e imagens por segundo que a câmera manda. */
  get rate() { const r = this.eyes.filter(e => e.hand).map(e => e.rate); return r.length ? Math.min(...r) : 0; }
  get cost() { return Math.round(Math.max(0, ...this.eyes.map(e => e.cost))); }

  #want() { const n = FPS[this.eye[0]], [w, h] = SIZES[this.eye[1]]; return { facingMode: 'user', width: { ideal: w }, height: { ideal: h }, frameRate: n ? { ideal: n, max: Math.max(n, 15) } : { ideal: this.most } }; }
  /** Os perfis escolhidos (eye.js): fps e resolução. Com a câmera ligada, ela muda na hora. */
  look(eye) {
    if (eye[0] === this.eye[0] && eye[1] === this.eye[1]) return;
    this.eye = eye.slice(0, 2); this.gate = new Gate(FPS[eye[0]]); this.shot = this.fps = 0;
    this.stream?.getVideoTracks()[0]?.applyConstraints?.(this.#want()).catch(e => console.warn(`câmera: ${e.message}`));
  }

  /** Pede a câmera e prepara o leitor; fine: com as contas de Libras. step(0 a 1, se vem da internet; na web não se sabe) enquanto chega. Erro com .code (why). */
  async open(step = () => {}, fine = false) {
    if (!able()) throw fail('velho');
    this.close();
    const mine = this.turn = {};
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: this.#want() }).catch(e => { throw fail(WHY[e.name]); });
      if (this.turn !== mine) { stream.getTracks().forEach(t => t.stop()); throw fail('cancelada'); }
      this.stream = stream;
      this.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream });
      await this.video.play().catch(() => { throw fail('ocupada'); });
      let got = 0;
      const all = SIZE.net + (fine ? SIZE.fine : 0), more = size => (v, far) => { got += v * size / all; if (this.turn === mine) step(Math.min(1, got), far); };      // se um falhou, o outro não apaga o recado
      const [net, extra, module] = await Promise.all([get(from.net, SIZE.net, more(SIZE.net)), fine ? get(from.fine, SIZE.fine, more(SIZE.fine)) : null, get(from.fast, 1, () => {}).then(plain).then(async m => m ?? plain(await get(from.plain, 1, () => {})))]);
      if (this.turn !== mine) throw fail('cancelada');
      this.eyes = await Promise.all([0, 1].map(side => this.#eye(side, { eye: from.eye, module, net, fine: extra })));
      if (this.turn !== mine) throw fail('cancelada');
    } catch (e) { if (this.turn === mine) this.close(); throw e.code ? e : fail('motor'); }
    this.ready = true; this.fine = fine; this.gate = new Gate(FPS[this.eye[0]]);
    for (const t of this.stream.getVideoTracks()) t.onended = () => this.on({ lost: true });
    this.#next();
  }
  #eye(side, files) {
    const worker = new Worker(from.worker), eye = { side, worker, tally: tally(), busy: false, wait: 0, from: 0, free: 0, timer: 0, rate: 0, last: 0, hand: null, since: 0 };
    (this.crew ??= []).push(worker);
    return new Promise((ok, no) => {
      const bad = m => { console.warn(`mão: ${m}`); no(fail('motor')); };
      worker.onmessage = ({ data }) => { if (data.error) return bad(data.error); eye.cost = data.ready; worker.onmessage = ({ data }) => this.#read(eye, data); ok(eye); };
      worker.onerror = e => { e.preventDefault(); bad(e.message); };
      worker.postMessage({ side, ...files });
    });
  }
  /** Libras lê a mão com contas mais finas: na primeira vez, chegam enquanto as outras seguem lendo. */
  async tune(fine) {
    const mine = this.turn;
    if (!this.live || this.fine === fine) return;
    this.fine = fine;
    const extra = fine ? await get(from.fine, SIZE.fine, () => {}).catch(() => null) : null;
    if (this.turn !== mine || this.fine !== fine) return;
    if (fine && !extra) this.fine = false; else for (const e of this.eyes) e.worker.postMessage({ tune: fine, fine: extra });
  }
  close() {
    this.turn = null; this.ready = this.fine = false;
    this.stream?.getTracks().forEach(t => t.stop());
    this.crew?.forEach(w => w.terminate());
    this.stream = this.video = this.crew = null;
    this.eyes = []; this.ages = []; this.last = this.shot = this.fps = 0;
  }

  #next() {
    const v = this.video;
    v?.requestVideoFrameCallback((now, m) => {
      if (v !== this.video) return;
      const shot = m.captureTime > now - 500 && m.captureTime <= now ? m.captureTime : now;      // sem a hora da câmera, vale a chegada
      if (this.shot) this.fps += (1000 / Math.max(5, shot - this.shot) - this.fps) * (this.fps ? 0.05 : 1);
      this.shot = shot;
      if (this.gate.take(shot)) for (const e of this.eyes) { e.wait = shot; this.#more(e); }
      this.#next();
    });
  }
  /** A imagem mais nova, se o leitor está livre e, no automático, já descansou. */
  #more(eye) {
    if (eye.busy || !eye.wait || eye.timer || !this.video) return;
    const left = eye.free - performance.now();
    if (left > 1) eye.timer = setTimeout(() => { eye.timer = 0; if (this.eyes.includes(eye)) this.#more(eye); }, left); else this.#send(eye, eye.wait);
  }
  async #send(eye, t) {                                      // uma imagem de cada vez: se o leitor não acompanha, pula para a mais nova
    eye.busy = true; eye.wait = 0; eye.from = performance.now();
    const v = this.video, image = typeof VideoFrame === 'function' ? new VideoFrame(v) : await createImageBitmap(v).catch(() => null);
    if (v !== this.video) return image?.close();
    if (!image) { eye.busy = false; return; }
    eye.worker.postMessage({ image, t, other: this.eyes[1 - eye.side].hand, lose: eye.lose, whole: this.whole }, [image]);
    eye.lose = false;
  }
  #read(eye, { t, hand, ms, error, pix, hunt, form }) {
    count(eye.tally, { hand, ms, pix, hunt }, performance.now() - eye.from); this.format = form ?? this.format;
    if (!this.eyes.includes(eye)) return;                   // de uma câmera que já fechou
    eye.busy = false; eye.free = rest(FPS[this.eye[0]], eye.from, performance.now() - eye.from);
    if (error) return console.warn(`mão: ${error}`);
    const now = this.last = performance.now(), wide = this.video.videoWidth / this.video.videoHeight, other = this.eyes[1 - eye.side];
    if (hand && !eye.hand) eye.since = now;
    eye.hand = hand;
    if (hand && other.hand && long(middle(hand), middle(other.hand), wide) < long(hand[0], hand[9], wide) * 0.4) {      // os dois leram a mesma mão: fica com ela quem a achou primeiro
      const late = eye.since > other.since ? eye : other;
      late.lose = true; late.hand = null;
      if (late === eye) hand = null;
    }
    if (hand) {                                             // procurar a mão demora mais que segui-la, e não diz nada do atraso de quem está tocando
      eye.cost += (ms - eye.cost) * 0.1;
      this.ages.push(now - t); if (this.ages.length > 180) this.ages.shift();
      if (eye.last) eye.rate += (1000 / Math.max(5, t - eye.last) - eye.rate) * (eye.rate ? 0.1 : 1);
    }
    eye.last = hand ? t : 0;
    this.on({ t, hands: eye.side ? [undefined, hand] : [hand], wide });
    this.#more(eye);
  }
}
