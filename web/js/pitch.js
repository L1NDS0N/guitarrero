// O tom da voz (#76): microfone -> nota, no próprio aparelho, sem guardar som nenhum. Contas puras, no jeito do YIN (cada trecho comparado com ele mesmo um ciclo depois).
// Pitch.java é igual, conferido por tests/pitch_test.mjs.
const LOW = 65, HIGH = 1100;                                 // Hz: do baixo mais grave (dó 2) à soprano (dó 6)
const WIN = 0.025, HOPS = 100;                               // s comparados por vez; respostas por segundo
const QUIET = -50, ALIKE = 0.3, NEAR = 0.12;                 // dB: abaixo é silêncio; quanto um ciclo pode diferir do outro; folga para preferir o ciclo mais curto, senão a nota sai uma oitava abaixo
const RUN = 3, JUMP = 1;                                     // respostas seguidas que concordam para valer nota, e quantos semitons a voz pode andar entre elas
const NAMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];

/** Notas em semitons, como no MIDI: 69 é o lá de 440 Hz; NaN, nenhuma. */
export const noteOf = hz => 69 + 12 * Math.log(hz / 440) / Math.LN2;
export const hzOf = note => 440 * Math.pow(2, (note - 69) / 12);
export const name = note => NAMES[(Math.floor(note + 0.5) % 12 + 12) % 12];
/** Quantos semitons a voz está acima (ou abaixo) do alvo, em qualquer oitava: de -6 a 6. */
export const off = (note, target) => { const d = (note - target + 6) % 12; return (d < 0 ? d + 12 : d) - 6; };
/** O recado para quem canta. d: resposta de off. */
export function advice(d) {
  const n = Math.floor(Math.abs(d) + 0.5);
  return Math.abs(d) <= 0.5 ? 'Na nota!' : `${d < 0 ? 'Suba' : 'Desça'} ${n <= 1 ? 'um pouco' : `${n} semitons`}`;
}

/** Filtro de segunda ordem; high: corta os graves, senão os agudos. */
export class Cut {
  constructor(rate, hz, q, high) {
    const w = 2 * Math.PI * hz / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    this.b = (high ? 1 + c : 1 - c) / 2 / a0; this.m = high ? -2 : 2;
    this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  go(x) {
    const y = this.b * (x + this.m * this.x1 + this.x2) - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

export class Pitch {
  /** rate: amostras por segundo do microfone. */
  constructor(rate) {
    this.skip = Math.max(1, Math.floor(rate / 11000)); this.rate = rate / this.skip;      // a nota da voz cabe em 11 mil amostras por segundo: o resto só gastaria bateria
    this.soft = [new Cut(rate, 2200, 0.5412, false), new Cut(rate, 2200, 1.3066, false)]; this.firm = new Cut(this.rate, 60, 0.7071, true);
    this.win = Math.floor(this.rate * WIN + 0.5); this.hop = Math.floor(this.rate / HOPS + 0.5);
    this.short = Math.floor(this.rate / HIGH); this.long = Math.ceil(this.rate / LOW);
    this.size = this.win + this.long + 2;
    this.x = new Float64Array(this.size * 8); this.n = 0; this.from = 0;               // from: quantas já saíram do começo de x
    this.d = new Float64Array(this.long + 2);
    this.at = 0; this.last = NaN; this.run = 0;
  }
  /** buf: n amostras de -1 a 1. to(ms, nota, dB) a cada centésimo de segundo; ms conta do começo da escuta e é o meio do trecho medido. */
  feed(buf, n, to) {
    for (let i = 0; i < n; i++) {
      const v = this.soft[1].go(this.soft[0].go(buf[i]));
      if (++this.at < this.skip) continue;
      this.at = 0;
      if (this.n === this.x.length) { this.x.copyWithin(0, this.n - this.size, this.n); this.from += this.n - this.size; this.n = this.size; }
      this.x[this.n++] = this.firm.go(v);
      const all = this.from + this.n;
      if (all >= this.size && all % this.hop === 0) this.#look(all, to);
    }
  }
  #look(all, to) {
    const x = this.x, d = this.d, w = this.win, mid = this.n - (this.size >> 1), ms = (all - (this.size >> 1)) * 1000 / this.rate;
    let sum = 0;
    for (let i = mid - (w >> 1), e = i + w; i < e; i++) sum += x[i] * x[i];
    const db = 10 * Math.log10(sum / w + 1e-12);
    let note = NaN;
    if (db >= QUIET) {
      let all = 0, best = Infinity, t = 0;
      d[0] = 1;
      for (let lag = 1; lag <= this.long + 1; lag++) {
        let s = 0;
        for (let i = mid - (lag + w >> 1), e = i + w; i < e; i++) { const v = x[i] - x[i + lag]; s += v * v; }
        all += s;
        d[lag] = all > 0 ? s * lag / all : 1;                // 0: igual a si mesmo um ciclo depois; perto de 1: chiado
        if (lag >= this.short && lag <= this.long && d[lag] < best) best = d[lag];
      }
      if (best < ALIKE) for (let k = this.short; k <= this.long && !t; k++) if (d[k] <= best + NEAR && d[k] <= d[k - 1] && d[k] < d[k + 1]) t = k;
      if (t) {
        const a = d[t - 1], b = d[t], c = d[t + 1];
        note = noteOf(this.rate / (t + (a - c) / (2 * (a - 2 * b + c))));
      }
    }
    this.run = Number.isNaN(note) ? 0 : Math.abs(note - this.last) < JUMP ? this.run + 1 : 1;
    this.last = note;
    to(ms, this.run >= RUN ? note : NaN, db);
  }
}

/** O risco: os últimos SPAN ms cantados. */
export class Trail {
  static SPAN = 6000;
  constructor() { this.dots = []; }                          // [ms, nota]
  push(ms, note) {
    this.dots.push([ms, note]);
    while (this.dots[0][0] < ms - Trail.SPAN) this.dots.shift();
  }
  /** A nota de agora: a do meio entre as do último décimo de segundo, para o nome não piscar. NaN: ninguém cantando. */
  now() {
    const end = this.dots.length ? this.dots.at(-1)[0] : 0, l = [];
    for (let i = this.dots.length - 1; i >= 0 && this.dots[i][0] > end - 105; i--) if (!Number.isNaN(this.dots[i][1])) l.push(this.dots[i][1]);
    return l.length < 4 ? NaN : l.sort((a, b) => a - b)[l.length >> 1];
  }
}

/** Um segundo da nota, para a pessoa ouvir o alvo. */
export function tone(rate, note) {
  const out = new Float32Array(rate), w = 2 * Math.PI * hzOf(note) / rate;
  for (let i = 0; i < rate; i++) out[i] = 0.35 * Math.min(1, i / rate / 0.02, (rate - i) / rate / 0.25) * (Math.sin(w * i) + 0.35 * Math.sin(2 * w * i) + 0.15 * Math.sin(3 * w * i));
  return out;
}
