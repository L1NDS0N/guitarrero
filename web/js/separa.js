// Separa os instrumentos de uma gravação no próprio aparelho: voz, bateria, baixo e guitarra (o resto da banda), cada um por uma rede.
// O motor é shared/ouvido/ouvido.c em WebAssembly; os pesos vêm do Spleeter (Deezer, licença MIT), apertados em 3 a 8 bits.
// O som entra a 44100 Hz em estéreo e sai a 22050 Hz mono, que é o que o gerador de notas usa.
export const NETS = ['voz', 'bateria', 'baixo', 'guitarra'];
const N = 4096, HOP = 1024, T = 512, F = 1024, SEG = 2 * T * F;

/** Abre o arquivo de uma rede: devolve as 13 camadas, com os pesos de 8 bits ou menos já em bytes. */
export function unpack(buf) {
  const at = new DataView(buf), layers = [];
  if (at.byteLength < 8 || at.getUint32(0) !== 0x4f555631) throw new Error('rede');
  let p = 4;
  const floats = n => { const a = new Float32Array(buf.slice(p, p + n * 4)); p += n * 4; return a; };
  for (let i = 0; i < 13; i++) {
    const inn = at.getUint16(p, true), out = at.getUint16(p + 2, true), ks = at.getUint16(p + 4, true), bits = at.getUint16(p + 6, true), n = inn * out * ks;
    p += 8;
    const bias = floats(out), mul = floats(out), add = floats(out), scale = bits < 16 ? floats(out) : null, size = Math.ceil(n * bits / 8);
    let w = new Uint8Array(buf, p, size);
    if (bits < 16) {
      const src = w, mid = (1 << (bits - 1)) - 1, mask = (1 << bits) - 1;
      w = new Uint8Array(n);
      for (let k = 0, have = 0, acc = 0, q = 0; k < n; k++) {
        if (have < bits) { acc |= src[q++] << have; have += 8; }
        w[k] = (acc & mask) - mid;
        acc >>>= bits; have -= bits;
      }
    }
    p += size + (4 - size % 4) % 4;
    layers.push({ in: inn, out, w, bias, mul, add, scale });
  }
  return layers;
}

/** Um motor com memória própria. load() guarda redes; run() passa um trecho por uma delas. */
export class Engine {
  constructor(module) { this.x = new WebAssembly.Instance(module, {}).exports; this.nets = {}; }
  put(a, type = a.constructor) { const p = this.x.alloc(a.byteLength); if (!p) throw new Error('memoria'); new type(this.x.memory.buffer, p, a.length).set(a); return p; }
  floats(p, n) { return new Float32Array(this.x.memory.buffer, p, n); }
  load(name, buf) {
    const net = this.x.alloc(this.x.net_size());
    if (!this.input) { this.input = this.x.work(); this.output = this.x.alloc(SEG * 4); if (!this.output) throw new Error('memoria'); }
    unpack(buf).forEach((l, i) => this.x.net_layer(net, i, l.in, l.out, this.put(l.w), l.scale ? this.put(l.scale) : 0, this.put(l.bias), this.put(l.mul), this.put(l.add)));
    this.nets[name] = net;
  }
  run(name, mag) {
    this.floats(this.input, SEG).set(mag);
    if (!this.x.run(this.nets[name], this.input, this.output)) throw new Error('memoria');
    return this.floats(this.output, SEG).slice();
  }
}

const TAIL = N / 2, FINE = 16384;                           // o que o trecho seguinte ainda soma; degraus da faixa guardada, que cabe em 16 bits até o dobro do volume cheio
/** Faixas prontas depois do trecho s, para continuar dele se tudo parar: as amostras novas de cada uma e a ponta. from e upto como em Sound.until. */
export function pack(stems, from, upto) {
  const end = Math.min(stems[0].length, upto + TAIL), n = end - from, out = new Int16Array(n * stems.length);
  stems.forEach((d, i) => { for (let k = 0; k < n; k++) out[i * n + k] = Math.max(-32768, Math.min(32767, Math.round(d[from + k] * FINE))); });
  return out;
}
/** A volta de pack. A ponta do trecho anterior é trocada pela soma inteira, que já a contém. */
export function pour(part, stems, from) {
  const n = part.length / stems.length, by = part instanceof Int16Array ? FINE : 1;      // o motor nativo do Android os entrega em 32 bits
  stems.forEach((d, i) => { for (let k = 0; k < n; k++) d[from + k] = part[i * n + k] / by; });
}

/** Os trechos de uma música de n amostras (44100 Hz): quantos são, e até que amostra das faixas (22050 Hz) o som está completo depois do trecho s: o seguinte ainda soma da ponta em diante. */
export function spans(n) {
  const frames = Math.floor((n + N) / HOP) + 1, count = Math.ceil(frames / T);
  return { frames, count, until: s => (s + 1 < count ? ((s + 1) * T * HOP - N) / 2 : Infinity) };
}

/** O som em trechos de 512 quadros, e a volta: quem segura o espectro enquanto as redes trabalham. */
export class Sound {
  constructor(module, left, right) {
    this.x = new WebAssembly.Instance(module, {}).exports;
    this.left = left; this.right = right;
    Object.assign(this, spans(left.length));
    const x = this.x, tab = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { tab[i] = Math.cos(2 * Math.PI * i / N); tab[N + i] = Math.sin(2 * Math.PI * i / N); }
    this.tab = x.alloc(N * 8); this.l = x.alloc(N * 4); this.r = x.alloc(N * 4);
    this.re = x.alloc(F * 8); this.im = x.alloc(F * 8); this.mag = x.alloc(SEG * 4);
    this.f(this.tab, N * 2).set(tab);
    this.start = x.mark();
  }
  f(p, n) { return new Float32Array(this.x.memory.buffer, p, n); }
  frame(t) {                                                   // o quadro t começa uma janela antes do som
    for (const [p, a] of [[this.l, this.left], [this.r, this.right]]) {
      const to = this.f(p, N), at = t * HOP - N;
      if (at >= 0 && at + N <= a.length) to.set(a.subarray(at, at + N));
      else for (let i = 0; i < N; i++) to[i] = a[at + i] || 0;
    }
  }
  /** Magnitude do trecho s: o que as redes recebem. */
  piece(s) {
    this.f(this.mag, SEG).fill(0);
    for (let t = 0; t < T && s * T + t < this.frames; t++) {
      this.frame(s * T + t);
      this.x.ahead(this.l, this.r, this.tab, this.re, this.im, this.mag + t * F * 4, this.mag + (T + t) * F * 4);
    }
    return this.f(this.mag, SEG).slice();
  }
  /** Reparte o trecho s conforme as redes e soma em stems (um Float32Array por rede, 22050 Hz). */
  give(s, outs, stems) {
    const x = this.x, n = outs.length, list = x.alloc(n * 4), to = x.alloc(n * 4), log = outs.map(() => x.alloc(F * 8)), pcm = outs.map(() => x.alloc(N * 2));
    new Uint32Array(x.memory.buffer, list, n).set(log); new Uint32Array(x.memory.buffer, to, n).set(pcm);
    for (let t = 0; t < T && s * T + t < this.frames; t++) {
      this.frame(s * T + t);
      x.ahead(this.l, this.r, this.tab, this.re, this.im, this.mag, this.mag + F * 4);
      outs.forEach((o, i) => { const d = this.f(log[i], F * 2); d.set(o.subarray(t * F, (t + 1) * F)); d.set(o.subarray((T + t) * F, (T + t + 1) * F), F); this.f(pcm[i], N / 2).fill(0); });
      x.back(n, list, this.re, this.im, this.tab, to);
      const at = ((s * T + t) * HOP - N) / 2;
      stems.forEach((d, i) => { const a = this.f(pcm[i], N / 2); for (let k = Math.max(0, -at), e = Math.min(N / 2, d.length - at); k < e; k++) d[at + k] += a[k]; });
    }
    x.rewind(this.start);
  }
}
