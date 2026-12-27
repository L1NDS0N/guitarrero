// Quanto a voz demora a chegar (#76): o aparelho toca estalos, ouve a si mesmo e acha cada um na gravação, que some em seguida. Contas puras; Lag.java é igual, conferido por tests/pitch_test.mjs.
// Os estalos são pios curtinhos que sobem de tom: a forma conhecida é achada mesmo baixinha, no meio de barulho.
import { Cut } from './pitch.js';
const AT = [800, 1530, 2190, 2960, 3640, 4350, 4990, 5730];  // ms; desiguais, para um atraso longo não ser confundido com o estalo seguinte
export const LENGTH = 6800, END = 6700;                      // END: aqui já dá para parar de ouvir
export const LEAST = -100, MOST = 900;                       // ms de atraso que se procura e que se pode ajustar
const LONG = 0.014, FROM = 900, TO = 3000, BASS = 700;       // s; Hz; ventilador, carro e conversa ficam quase todos abaixo do pio
const CLEAR = 0.25, TOGETHER = 6, ENOUGH = 5;                // quanto o som ouvido parece o pio; ms entre um e outro; quantos precisam concordar
const BIN = 4, ECHO = 40;                                    // ms: largura de cada voto; quanto antes do mais forte ainda se procura o que veio direto

function chirp(rate) {
  const n = Math.floor(LONG * rate), out = new Float64Array(n);
  for (let i = 0; i < n; i++) { const t = i / rate; out[i] = Math.sin(2 * Math.PI * (FROM * t + (TO - FROM) * t * t / (2 * LONG))) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / n)); }
  return out;
}
/** O som que se toca. */
export function clicks(rate) {
  const out = new Float32Array(Math.floor(LENGTH * rate / 1000)), c = chirp(rate);
  for (const ms of AT) { const at = Math.floor(ms * rate / 1000 + 0.5); for (let i = 0; i < c.length; i++) out[at + i] = 0.9 * c[i]; }
  return out;
}
const middle = l => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; };

export class Lag {
  constructor(rate) {
    this.skip = Math.max(1, Math.floor(rate / 11000)); this.full = rate; this.rate = rate / this.skip;
    const c = chirp(rate);
    this.want = new Float64Array(Math.floor(c.length / this.skip));
    const firm = new Cut(this.rate, BASS, 0.7071, true);
    for (let i = 0; i < this.want.length; i++) { let s = 0; for (let k = 0; k < this.skip; k++) s += c[i * this.skip + k]; this.want[i] = firm.go(s / this.skip); }
    this.firm = new Cut(this.rate, BASS, 0.7071, true);
    this.x = new Float64Array(Math.ceil((LENGTH + MOST) * this.rate / 1000)); this.n = 0;
    this.count = 0; this.sum = 0; this.base = [];
  }
  /** n amostras de -1 a 1; at: o que o relógio dos estalos marcava, em ms, quando a última chegou. */
  add(buf, n, at) {
    for (let i = 0; i < n; i++) {
      this.sum += buf[i];
      if (++this.count % this.skip === 0) { if (this.n < this.x.length) this.x[this.n++] = this.firm.go(this.sum / this.skip); this.sum = 0; }
    }
    this.base.push(at - this.count * 1000 / this.full);
  }
  /** Quanto o que se ouviu em i parece o pio, de 0 a 1, e em loud, com que força. */
  #like(i) {
    let c = 0, e = 0;
    for (let j = 0; j < this.want.length; j++) { const v = this.x[i + j]; c += v * this.want[j]; e += v * v; }
    this.loud = Math.abs(c);
    return e < 1e-9 ? 0 : this.loud / Math.sqrt(this.own * e);
  }
  /** O atraso em ms; null: não deu para ouvir estalos bastantes, ou eles não concordam. */
  result() {
    if (!this.base.length) return null;
    const k = this.rate / 1000, base = middle(this.base), last = this.n - this.want.length, vote = new Float64Array(Math.ceil((MOST - LEAST) / BIN) + 2), found = [];      // o microfone entrega aos punhados: vale a hora do meio
    const start = ms => Math.floor((ms - base) * k);
    this.own = 0;
    for (const v of this.want) this.own += v * v;
    for (const ms of AT) {                                  // cada estalo vota nos atrasos em que se ouviu um pio; só no certo os votos se juntam
      const top = new Float64Array(vote.length);
      for (let i = Math.max(0, start(ms + LEAST)), e = Math.min(last, start(ms + MOST)); i < e; i++) { const v = this.#like(i), b = 1 + Math.floor((i / k + base - ms - LEAST) / BIN); if (v >= CLEAR && v > top[b]) top[b] = v; }
      for (let b = 0; b < top.length; b++) vote[b] += top[b];
    }
    let win = 1;
    for (let b = 2; b < vote.length - 1; b++) if (vote[b - 1] + vote[b] + vote[b + 1] > vote[win - 1] + vote[win] + vote[win + 1]) win = b;
    const near = LEAST + (win - 0.5) * BIN;
    for (const ms of AT) {
      const from = Math.max(0, start(ms + near - ECHO)), got = [];
      let top = 0, i = 0;
      for (let j = from, e = Math.min(last, start(ms + near + 2 * BIN)); j < e; j++) { const v = this.#like(j) >= CLEAR ? this.loud : 0; got.push(v); top = Math.max(top, v); }
      if (!top) continue;
      while (got[i] < top * 0.7 || got[i + 1] > got[i]) i++;      // o que vem direto chega antes do que bateu na parede
      found.push((from + i) / k + base - ms);
    }
    if (found.length < ENOUGH) return null;
    const c = middle(found), good = found.filter(v => Math.abs(v - c) <= TOGETHER);
    return good.length < ENOUGH ? null : Math.floor(middle(good) + 0.5);
  }
}
