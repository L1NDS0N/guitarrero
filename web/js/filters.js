// Filtros de voz: a turma do jogo falando por você. O mesmo arquivo serve à web e ao WebView do Android: rtc.js lê a lista daqui e o carrega
// como AudioWorklet, na thread do som. Nada sai do aparelho além da voz já mudada, e nenhum filtro imita pessoa real.
/** A posição na lista é o número que vai para a outra pessoa: filtro novo só entra no fim. tail: segundos de som depois que a pessoa se cala. */
export const FILTERS = [
  { id: 'normal', name: 'Normal', about: 'A sua voz, sem efeito', tail: 0 },
  { id: 'lobisomem', name: 'Lobisomem', about: 'Bem grave, com rosnado', tail: 0.12 },
  { id: 'saci', name: 'Saci', about: 'Fininha, num sopro de redemoinho', tail: 0.4 },
  { id: 'papagaio', name: 'Papagaio', about: 'Aguda e rachada', tail: 0.12 },
  { id: 'alma', name: 'Alma penada', about: 'Eco comprido e arrepio', tail: 1.8 },
  { id: 'et', name: 'ET de Quixadá', about: 'Metálica, de outro planeta', tail: 0.25 },
  { id: 'boitata', name: 'Boitatá', about: 'Grave, ondulando como fogo', tail: 0.12 },
  { id: 'radio', name: 'Rádio de pilha', about: 'Abafada e chiada', tail: 0.12 },
];
export const TRIAL = 3;                 // segundos de "ouvir como fico"
const TAU = 2 * Math.PI, FADE = 0.012;

/** Biquad de sempre (RBJ): low, high, band e peak. */
class Eq {
  constructor(rate, type, hz, q = 0.707, db = 0) { this.rate = rate; this.a = this.b = this.c = this.d = 0; this.tune(type, hz, q, db); }
  tune(type, hz, q = 0.707, db = 0) {
    const w = TAU * Math.min(hz, this.rate * 0.45) / this.rate, cos = Math.cos(w), al = Math.sin(w) / (2 * q), g = 10 ** (db / 40);
    const [b0, b1, b2, a0, a2] = type === 'low' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + al, 1 - al] : type === 'high' ? [(1 + cos) / 2, -1 - cos, (1 + cos) / 2, 1 + al, 1 - al]
      : type === 'band' ? [al, 0, -al, 1 + al, 1 - al] : [1 + al * g, -2 * cos, 1 - al * g, 1 + al / g, 1 - al / g];
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * cos / a0; this.a2 = a2 / a0;
  }
  step(x) {
    const y = this.b0 * x + this.b1 * this.a + this.b2 * this.b - this.a1 * this.c - this.a2 * this.d;
    this.b = this.a; this.a = x; this.d = this.c; this.c = y;
    return y;
  }
}

class Delay {
  constructor(rate, s) { let n = 1; while (n < rate * s + 4) n *= 2; this.buf = new Float32Array(n); this.m = n - 1; this.w = 0; }
  push(x) { this.w = this.w + 1 & this.m; this.buf[this.w] = x; }
  /** O som de d amostras atrás, com fração. */
  at(d) { const i = Math.floor(d), f = d - i, m = this.m, a = this.buf[this.w - i & m]; return a + (this.buf[this.w - i - 1 & m] - a) * f; }
}

/**
 * Muda o tom sem mudar a duração: lê o som guardado mais depressa ou mais devagar e, antes de a leitura chegar à borda, pula uma vibração da
 * própria voz, achada por semelhança, com uma emenda de 4 ms. Pula assim que dá, para o atraso ser o de uma vibração (7 ms numa voz de
 * 140 Hz); ele nunca passa de MAX ms, porque o navegador ainda soma uns 20 dele.
 */
const MAX = 14;
class Shift {
  constructor(rate) {
    this.line = new Delay(rate, 0.05); this.ms = rate / 1000;
    this.max = MAX * this.ms; this.len = Math.round(4 * this.ms); this.win = Math.round(6 * this.ms); this.least = Math.round(2.5 * this.ms);
    this.d = 2; this.old = 0; this.fade = 0; this.next = 0;
  }
  step(x, r) {
    const l = this.line;
    l.push(x);
    if (!this.fade) {
      if (r > 1) { if (this.d < this.len * (r - 1) + 2) this.#jump(1, this.max - this.d, 0); }
      else if (this.d > this.max) this.#jump(-1, this.d - 2, 0);
      else if (this.d > this.next) { this.next = this.d + this.ms; this.#jump(-1, this.d - 2, 0.93); }
    }
    let y = l.at(this.d);
    if (this.fade) { y += (l.at(this.old) - y) * this.fade / this.len; this.old = Math.max(0, this.old + 1 - r); this.fade--; }
    this.d = Math.max(0, this.d + 1 - r);
    return y;
  }
  /** Pula o trecho mais parecido com o de agora, se parecer ao menos good; entre dois iguais, o que deixa menos atraso. */
  #jump(way, room, good) {
    const { buf, m, w } = this.line, from = w - Math.floor(this.d);
    let best = -2, lag = this.least;
    const like = (k, hop) => {
      let ab = 0, aa = 1e-9, bb = 1e-9;
      for (let i = 0; i < this.win; i += hop) { const a = buf[from - i & m], b = buf[from - way * k - i & m]; ab += a * b; aa += a * a; bb += b * b; }
      return ab / Math.sqrt(aa * bb);
    };
    const n = room - this.least >> 1;
    for (let i = 0; i <= n; i++) { const k = this.least + 2 * (way > 0 ? i : n - i), s = like(k, 3); if (s > best + 0.01) { best = s; lag = k; } }
    if (best < good) return;
    const near = lag; best = -2;
    for (let k = Math.max(this.least, near - 2); k <= Math.min(room, near + 2); k++) { const s = like(k, 1); if (s > best) { best = s; lag = k; } }
    this.old = this.d; this.fade = this.len;
    this.d += way * lag;
    this.next = 0;
  }
}

/** Um filtro: uma amostra entra, uma sai. now é o volume da voz agora, para o sopro, o chiado e o rosnado acompanharem quem fala; env é o mesmo, sem chegar a zero. */
const VOICES = {
  normal: () => x => x,
  lobisomem(rate) {
    const s = new Shift(rate), low = new Eq(rate, 'peak', 160, 0.8, 5), clear = new Eq(rate, 'peak', 2200, 0.8, 4), top = new Eq(rate, 'low', 5000);
    let p = 0, hz = 34;
    return (x, env, rnd, now) => {
      p += hz / rate;
      if (p >= 1) { p -= 1; hz = 34 + 9 * rnd(); }                                   // a garganta nunca bate igual
      const y = s.step(x, 0.66) / env, growl = Math.max(0, 1 - 3 * p);
      return now * top.step(clear.step(low.step(Math.tanh(y * 1.1) * (1 - 0.6 * growl))));
    };
  },
  saci(rate) {
    const s = new Shift(rate), thin = new Eq(rate, 'high', 260), wind = new Eq(rate, 'band', 900, 2.2);
    let t = 0, blow = 0;
    return (x, env, rnd, now) => {
      if (t++ % 64 === 0) wind.tune('band', 1500 + 900 * Math.sin(TAU * 1.7 * t / rate), 2.2);
      blow += (now - blow) * (now > blow ? 30 : 6) / rate;                           // o vento chega e vai embora depois da fala
      const spin = 1 + 0.1 * Math.sin(TAU * 8.5 * t / rate);
      return thin.step(s.step(x, 1.5)) * spin + wind.step(rnd()) * (0.55 + 0.45 * Math.sin(TAU * 3.4 * t / rate)) * blow;
    };
  },
  papagaio(rate) {
    const s = new Shift(rate), beak = new Eq(rate, 'peak', 1900, 1.1, 8), thin = new Eq(rate, 'high', 350);
    let p = 0, hz = 62, hard = 1;
    return (x, env, rnd, now) => {
      p += hz / rate;
      if (p >= 1) { p -= 1; hz = 62 + 16 * rnd(); hard = 0.55 + 0.45 * rnd(); }      // a voz racha, cada vez de um jeito
      const y = beak.step(thin.step(s.step(x, 1.32))) / env * (1 - 0.65 * hard * (p < 0.4 ? 1 - p * 2.5 : 0));
      return now * Math.max(-1.1, Math.min(1.1, y * 1.4));
    };
  },
  alma(rate) {
    const near = new Delay(rate, 0.02), far = [0.0797, 0.1131, 0.1493, 0.1977].map(s => ({ s, l: new Delay(rate, s), z: 0 })), thin = new Eq(rate, 'high', 220);
    let t = 0;
    return x => {
      t++;
      near.push(x);
      const cold = 0.8 + 0.2 * Math.sin(TAU * 6.3 * t / rate), dry = near.at(rate * (0.0022 + 0.0007 * Math.sin(TAU * 5.1 * t / rate)));
      const send = thin.step(dry);
      let wet = 0;
      for (const f of far) { const e = f.l.at(f.s * rate); f.z += (e - f.z) * 0.45; f.l.push(send + f.z * 0.76); wet += e; }       // sempre abaixo de 1: some sozinho
      return dry * cold + wet * 0.3;
    };
  },
  et(rate) {
    const s = new Shift(rate), tube = new Delay(rate, 0.01), bright = new Eq(rate, 'peak', 2600, 0.9, 5);
    let t = 0;
    return x => {
      t++;
      const y = s.step(x, 1.12), ring = y * (0.45 + 0.75 * Math.sin(TAU * 86 * t / rate));
      const e = tube.at(rate * (0.0041 + 0.0011 * Math.sin(TAU * 0.6 * t / rate)));
      tube.push(ring + e * 0.62);
      return bright.step(ring + e * 0.8);
    };
  },
  boitata(rate) {
    const s = new Shift(rate), low = new Eq(rate, 'peak', 200, 0.8, 3), flame = new Eq(rate, 'peak', 1200, 1.4, 9);
    let t = 0, pop = 0;
    return (x, env, rnd, now) => {
      const w = Math.sin(TAU * 3.1 * t / rate) + 0.5 * Math.sin(TAU * 5.3 * t / rate);
      if (t++ % 64 === 0) flame.tune('peak', 1300 + 500 * w, 1.4, 9);
      pop = rnd() > 1 - 24 / rate ? 0.9 : pop * (1 - 900 / rate);                    // estalo de lenha
      return flame.step(low.step(s.step(x, 0.8 + 0.045 * w))) * (1 + 0.25 * w) + now * pop * rnd();
    };
  },
  radio(rate) {                                                                      // o rádio no fundo da água: abafado, com corpo de caixa e a sintonia ondulando devagar
    const cut = new Eq(rate, 'high', 180), box = new Eq(rate, 'peak', 420, 1.3, 6), water = new Delay(rate, 0.01), dial = new Eq(rate, 'band', 1900, 1.4);
    const deep = [new Eq(rate, 'low', 1300, 0.6), new Eq(rate, 'low', 1300, 1.2)];
    let t = 0, pop = 0;
    return (x, env, rnd, now) => {
      const w = 0.7 * Math.sin(TAU * 0.7 * t / rate) + 0.3 * Math.sin(TAU * 1.9 * t / rate);
      if (t++ % 64 === 0) { deep[1].tune('low', 1300 + 250 * w, 1.2); dial.tune('band', 1900 + 500 * w, 1.4); }
      pop = rnd() > 1 - 8 / rate ? 1 : pop * (1 - 2500 / rate);
      water.push(cut.step(Math.tanh(x / env * 1.3)));
      let y = box.step(water.at(rate * (0.0002 + 0.0008 * (1 + w))));
      for (const f of deep) y = f.step(y);
      const hiss = dial.step(rnd() + 3 * pop * rnd()) * 0.14 * (1.2 - 0.6 * w);      // o chiado só existe enquanto alguém fala, e cresce quando a voz afunda
      return now * (Math.tanh(y * 0.9) * (1 + 0.12 * w) + hiss);
    };
  },
};

/** Um filtro com a porta antes dele, o volume igual ao de quem fala e um teto macio. */
export class Mask {
  constructor(rate, f) {
    const { id } = FILTERS[f] ?? FILTERS[0];
    this.fx = VOICES[id](rate); this.plain = id === 'normal';
    this.gate = 0; this.sum = 0; this.gain = 1; this.ins = this.outs = 1e-7;
    this.up = 1 / (rate * 0.005); this.ke = 1 / (rate * 0.05); this.ks = 1 / (rate * 0.12); this.kg = 1 / (rate * 0.05);
    let seed = 7;
    this.rnd = () => (seed = seed * 1103515245 + 12345 | 0) / 2147483648;
  }
  step(x, open) {
    this.gate = Math.max(0, Math.min(1, this.gate + (open ? this.up : -this.up)));
    x *= this.gate;
    if (this.plain) return x;
    this.sum += (x * x - this.sum) * this.ke;
    const now = Math.sqrt(this.sum);
    let y = this.fx(x, Math.max(0.004, now), this.rnd, now);
    if (this.sum > 1.6e-5) {                                                         // só acerta com voz entrando: no silêncio, o eco vai sumindo no volume em que estava
      this.ins += (x * x - this.ins) * this.ks; this.outs += (y * y - this.outs) * this.ks;
      this.gain += (Math.min(4, Math.sqrt(this.ins / this.outs)) - this.gain) * this.kg;
    }
    y *= this.gain;
    const a = Math.abs(y);
    return a < 0.6 ? y : Math.sign(y) * (0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38));
  }
}

if (globalThis.registerProcessor) registerProcessor('voz', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.f = 0; this.mask = new Mask(sampleRate, 0); this.old = null; this.mix = 0; this.open = this.done = false;
    this.tape = null; this.at = -1; this.end = 0;
    this.port.onmessage = ({ data: d }) => {
      if (d.f !== undefined && d.f !== this.f) { this.f = d.f; this.old = this.mask; this.mask = new Mask(sampleRate, d.f); this.mix = 1; }
      if (d.open !== undefined) this.open = d.open;
      if (d.rec) { this.tape = new Float32Array(Math.round(sampleRate * d.rec)); this.at = 0; }        // "ouvir como fico": a fita nunca sai desta thread
      if (d.play) { this.at = 0; this.end = this.tape.length + Math.round(sampleRate * (FILTERS[this.f].tail + 0.05)); this.open = true; }
      if (d.done) this.done = true;
    };
  }
  process([[x]], [[y]]) {
    if (this.done) return false;
    if (this.tape && !this.end) {
      if (x && this.at < this.tape.length) { this.tape.set(x.subarray(0, this.tape.length - this.at), this.at); this.at += x.length; if (this.at >= this.tape.length) this.port.postMessage('cheia'); }
      return true;
    }
    for (let i = 0; i < y.length; i++) {
      const s = this.end ? this.tape[this.at++] ?? 0 : x ? x[i] : 0;
      y[i] = this.mask.step(s, this.open);
      if (this.old) { y[i] += (this.old.step(s, this.open) - y[i]) * this.mix; if ((this.mix -= 1 / (sampleRate * FADE)) <= 0) this.old = null; }
    }
    if (this.end && this.at >= this.end) { this.done = true; this.port.postMessage('fim'); }
    return true;
  }
});
