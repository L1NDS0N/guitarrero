// A segunda voz (#205): enquanto a pessoa canta afinado, a voz da gravação ganha outra, em terça, no acorde da hora. Sai da faixa separada da voz,
// nunca do microfone: não atrasa quem canta nem faz microfonia. Só som: pontos, relógio e recorde não mudam.
// Igual a Coro.java, amostra por amostra, conferido por tests/coro_test.mjs. Aqui não entra nada do navegador: Choir também roda dentro do AudioWorklet.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, TONES = { '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], '7M': [0, 4, 7, 11], dim: [0, 3, 6] };
const MAJOR = [0, 2, 4, 5, 7, 9, 11], HIGH = 71;            // melodia que passa daqui, no meio da música, ganha a segunda voz por baixo
/** As notas de um acorde, de 0 a 11; vazio se o nome não se entende. */
export function tones(name) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name), l = m && TONES[m[3]];
  return l ? l.map(v => (PC[m[1]] + (m[2] === '#' ? 1 : m[2] ? 11 : 0) + v) % 12) : [];
}
/** De quantos semitons é a segunda voz em cada trecho da melodia; 0: nenhuma. melody: [ms, duração, altura]; chords: [ms, nome]. */
export function second(melody, chords) {
  const sum = new Array(12).fill(0), tall = melody.filter(n => n[2]).map(n => n[2]).sort((a, b) => a - b);
  for (const [, d, t] of melody) if (t) sum[t % 12] += d;
  for (let i = 0; i < chords.length; i++) for (const p of tones(chords[i][1])) sum[p] += 0.25 * Math.min(4000, (chords[i + 1]?.[0] ?? chords[i][0] + 2000) - chords[i][0]);
  let key = 0, best = -1;
  for (let k = 0; k < 12; k++) { let s = 0; for (const v of MAJOR) s += sum[(k + v) % 12]; if (s > best) { best = s; key = k; } }       // a escala que mais cobre a música; a menor é a mesma da sua relativa
  const dir = tall.length && tall[tall.length >> 1] > HIGH ? -1 : 1;
  let at = -1;
  return melody.map(([ms, d, t]) => {
    if (!t) return 0;                                       // falado: ninguém faz terça
    while (at + 1 < chords.length && chords[at + 1][0] <= ms + d / 2) at++;
    const now = at < 0 ? [] : tones(chords[at][1]);
    let win = 0, top = -1e9;
    for (const by of [3, 4, 5]) {
      const p = (t + dir * by + 120) % 12, own = now.includes(p), rub = !own && (now.includes((p + 1) % 12) || now.includes((p + 11) % 12));
      const v = (own ? 3 : 0) + (MAJOR.includes((p - key + 12) % 12) ? 2 : 0) - (rub ? 1.5 : 0) - (by === 5 ? 0.75 : 0);
      if (v > top) { top = v; win = dir * by; }
    }
    return win;
  });
}

const GRAIN = 0.04, SEEK = 0.012, KEEP = 0.12, IN = 0.08, OUT = 0.3, SLOW = 5000;      // segundos: cada pedaço do som, onde se procura a emenda, o que fica guardado, entrar e sair; taxa em que se procura
/** Quanto a segunda voz soa perto da primeira. */
export const LOUD = 0.75;
/** Muda o tom de uma voz, uma amostra por vez, com pedaços emendados onde a onda é igual. O que sai é só a segunda voz. */
export class Choir {
  #rate; #ring; #at = 0; #by; #g; #half; #n = 0; #ratio = 1; #a = 0; #b = 0; #w = 0; #want = 0; #next = 0;
  constructor(rate) { this.#rate = rate; this.#ring = new Float64Array(Math.ceil(KEEP * rate) + 4); this.#by = Math.max(1, Math.round(rate / SLOW)); this.#half = Math.round(GRAIN * rate / 2); this.#g = 2 * this.#half; }
  /** semi: de quantos semitons; 0 cala, aos poucos. */
  set(semi) { this.#want = semi ? 1 : 0; if (semi) this.#next = semi; }
  #read(late) {
    const size = this.#ring.length, p = this.#at - late - 1 + size, k = Math.floor(p), f = p - k;
    return this.#ring[k % size] * (1 - f) + this.#ring[(k + 1) % size] * f;
  }
  /** Um pedaço novo: começa onde o som mais se parece com o que o pedaço de antes está tocando. */
  #cut() {
    const by = this.#by, seek = Math.floor(SEEK * this.#rate / by), m = Math.floor(this.#half / by);
    this.#ratio = 2 ** (this.#next / 12);
    const least = Math.max(0, (this.#ratio - 1) * this.#g) + 2;       // subindo o tom, o pedaço corre mais que o som e não pode passar dele
    let best = -2, win = 0;
    for (let s = 0; s <= seek; s++) {
      let ab = 0, aa = 1e-9, bb = 1e-9;
      for (let i = 0; i < m; i += 2) { const u = this.#read(this.#a + i * by), v = this.#read(least + (s + i) * by); ab += u * v; aa += u * u; bb += v * v; }
      const like = ab / Math.sqrt(aa * bb);
      if (like > best + 1e-6) { best = like; win = s; }
    }
    this.#b = this.#a; this.#a = least + win * by;
  }
  step(s) {
    const size = this.#ring.length;
    this.#ring[this.#at] = s; this.#at = (this.#at + 1) % size;
    if (!this.#want && this.#w <= 0) { this.#n = 0; return 0; }
    if (this.#n === 0) this.#cut();
    this.#w = Math.max(0, Math.min(1, this.#w + (this.#want ? 1 / IN : -1 / OUT) / this.#rate));
    const k = 0.5 - 0.5 * Math.cos(Math.PI * this.#n / this.#half), y = this.#read(this.#a) * k + this.#read(this.#b) * (1 - k);
    this.#a = Math.max(0, this.#a + 1 - this.#ratio); this.#b = Math.max(0, Math.min(size - 3, this.#b + 1 - this.#ratio));
    this.#n = (this.#n + 1) % this.#half;
    return y * this.#w * this.#w * (3 - 2 * this.#w) * LOUD;
  }
}

if (typeof registerProcessor === 'function') registerProcessor('coro', class extends AudioWorkletProcessor {
  constructor() { super(); this.choir = new Choir(sampleRate); this.port.onmessage = ({ data: d }) => { if (d.done) this.done = true; else this.choir.set(d.semi); }; }
  process([[x]], [[y]]) {
    if (this.done) return false;
    if (x) for (let i = 0; i < x.length; i++) y[i] = this.choir.step(x[i]);
    return true;
  }
});
