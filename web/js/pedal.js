// A pedaleira (#202): pedais em série no som do instrumento, na nota longa segurada. Um pedal é só dado (shared/pedais.json): uma lista de blocos daqui, com
// os números de cada um. Igual a Pedal.java, amostra por amostra, conferido por tests/pedal_test.mjs. O mesmo arquivo é o AudioWorklet da web.
const TAU = 2 * Math.PI, EVERY = 16;                        // de quantas em quantas amostras se refazem as contas caras
const IN = 0.015, HAND = 0.025, LEVEL = 0.25, LONGEST = 0.5;       // segundos: entrar e sair; o balanço; a medida do volume; o maior atraso

/** Um número do pedal: fixo, ou [base, balanço, balanço para qualquer lado, oscilação]. Em hz, os três últimos são oitavas. */
const num = (v, or) => { const a = v === undefined ? [or] : Array.isArray(v) ? v : [v]; return [a[0], a[1] ?? 0, a[2] ?? 0, a[3] ?? 0]; };
const line = (v, c) => v[0] + v[1] * c.bend + v[2] * Math.abs(c.bend) + v[3] * c.wave;
const pitch = (v, c) => v[0] * 2 ** (v[1] * c.bend + v[2] * Math.abs(c.bend) + v[3] * c.wave);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

const OPS = {
  /** Distorção: gain, bias (o quanto um lado da onda sofre mais) e tone (hz em que o agudo some). */
  drive(b, rate) {
    const gain = num(b.gain, 10), bias = num(b.bias, 0), tone = num(b.tone, 6000), slow = 1 - Math.exp(-1 / (0.008 * rate));
    let g = 0, d = 0, k = 0, mean = 0, a = 0, z = 0;
    return (x, c) => {
      if (c.turn) { g = line(gain, c); d = line(bias, c); k = 1 - Math.exp(-TAU * clamp(pitch(tone, c), 40, rate * 0.4) / rate); }
      const m = Math.abs(x); mean += (m - mean) * slow;
      a += (Math.tanh((x + d * (m - mean)) * g) - a) * k; z += (a - z) * k;
      return z;
    };
  },
  /** Filtro: mode low, band ou high, hz e q. */
  filter(b, rate) {
    const hz = num(b.hz, 1000), q = num(b.q, 0.7), mode = b.mode ?? 'low';
    let g = 0, r = 0, h = 0, s1 = 0, s2 = 0;
    return (x, c) => {
      if (c.turn) { g = Math.tan(Math.PI * clamp(pitch(hz, c), 30, rate * 0.4) / rate); r = 1 / clamp(line(q, c), 0.3, 12); h = 1 / (1 + g * (g + r)); }
      const v1 = h * (s1 + g * (x - s2)), v2 = s2 + g * v1;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      return mode === 'low' ? v2 : mode === 'band' ? v1 * r : x - r * v1 - v2;
    };
  },
  /** Atraso: ms e back (quanto volta). Curto e balançando é roda; curto e oscilando, coro ou flanger; comprido, eco. */
  delay(b, rate) {
    const ms = num(b.ms, 10), back = num(b.back, 0), size = Math.ceil(LONGEST * rate) + 4, ring = new Float64Array(size);
    let at = 0;
    return (x, c) => {
      const d = clamp(line(ms, c) * rate / 1000, 1, size - 3), p = at - d + size, k = Math.floor(p), f = p - k;
      const A = ring[(k + size - 1) % size], B = ring[k % size], C = ring[(k + 1) % size], D = d < 2 ? C : ring[(k + 2) % size];
      const y = B + f * ((C - A) / 2 + f * (A - 2.5 * B + 2 * C - D / 2 + f * ((D - A) / 2 + 1.5 * (B - C))));
      ring[at] = x + y * clamp(line(back, c), 0, 0.85); at = (at + 1) % size;
      return y;
    };
  },
  /** Tremolo: o volume cai até depth, no passo de lfo. */
  tremolo(b) { const depth = num(b.depth, 0.5); return (x, c) => x * (1 - clamp(line(depth, c), 0, 1) * (0.5 + 0.5 * c.wave)); },
  /** Fase: quatro filtros que só atrasam, em volta de hz. */
  phase(b, rate) {
    const hz = num(b.hz, 800), back = num(b.back, 0), s = new Float64Array(4);
    let a = 0, last = 0;
    return (x, c) => {
      if (c.turn) { const t = Math.tan(Math.PI * clamp(pitch(hz, c), 30, rate * 0.4) / rate); a = (t - 1) / (t + 1); }
      let y = x + last * clamp(line(back, c), 0, 0.8);
      for (let i = 0; i < 4; i++) { const o = a * y + s[i]; s[i] = y - a * o; y = o; }
      return last = y;
    };
  },
  /** Anel: a nota vezes um tom em hz. */
  ring(b, rate) { const hz = num(b.hz, 400); let p = 0, step = 0; return (x, c) => { if (c.turn) step = clamp(pitch(hz, c), 1, rate * 0.4) / rate; p += step; if (p >= 1) p -= 1; return x * Math.sin(TAU * p) * 1.4; }; },
  /** Som de rádio velho: menos bits, e hz amostras por segundo. */
  crush(b, rate) {
    const bits = num(b.bits, 8), hz = num(b.hz, 11025);
    let n = 0, step = 0, p = 1, y = 0;
    return (x, c) => {
      if (c.turn) { n = 2 ** (clamp(line(bits, c), 2, 16) - 1); step = clamp(pitch(hz, c), 500, rate) / rate; }
      p += step;
      if (p >= 1) { p -= 1; y = Math.floor(x * n + 0.5) / n; }
      return y;
    };
  },
  /** Oitavas: up, dobrando a onda; down, virando o sinal dela uma volta sim, outra não. */
  octave(b, rate) {
    const up = num(b.up, 0), down = num(b.down, 0), dry = num(b.dry, 1), low = 1 - Math.exp(-TAU * 500 / rate), slow = 1 - Math.exp(-TAU * 40 / rate);
    let mean = 0, a = 0, z = 0, sign = 1, was = false, o = 0;
    return (x, c) => {
      const m = Math.abs(x); mean += (m - mean) * slow;
      a += (x - a) * low; z += (a - z) * low;               // só o grave da nota diz quando ela deu a volta
      const now = was ? z > -0.002 : z > 0.002;             // com folga: chiado perto do zero não conta
      if (now && !was) sign = -sign;
      was = now;
      o += (m * sign - o) * low;
      return x * line(dry, c) + (m - mean) * 1.8 * clamp(line(up, c), 0, 1) + o * 1.6 * clamp(line(down, c), 0, 1);
    };
  },
};
/** Os blocos que existem: pedal com outro, de um jogo mais novo, não entra na pedaleira. */
export const known = pedal => Array.isArray(pedal?.chain) && pedal.chain.length > 0 && pedal.chain.every(b => Object.hasOwn(OPS, b.op));

/** Os pedais ligados, em série, na ordem. chains: a lista de blocos de cada um. */
export class Board {
  a = 0; b = 0;                                             // o que sai: a no lugar da faixa, no volume dela; b somado à gravação, para o som sem efeito sair de lá
  #rate; #all; #n = 0; #w = 0; #bend = 0; #in = 0; #out = 0; #gain = 1; #u = 0; #c = { bend: 0, wave: 0, turn: true };
  constructor(rate, chains) {
    this.#rate = rate;
    this.#all = chains.flat().map(b => ({ run: OPS[b.op](b, rate), step: (b.lfo ?? 0) / rate, p: 0, wet: num(b.wet, 1), dry: num(b.dry, 0), own: b.op === 'octave' }));
  }
  get idle() { return this.#w === 0; }
  /** Uma amostra da faixa. held: há nota longa na mão; bend: o balanço, de -1 a 1. */
  step(s, held, bend) {
    const goal = held && this.#all.length ? 1 : 0, r = this.#rate, c = this.#c;
    if (goal === 0 && this.#w === 0) { this.a = s; this.b = 0; this.#u = 0; return; }
    this.#w += (goal - this.#w) / (IN * r); if (Math.abs(goal - this.#w) < 1e-3) this.#w = goal;
    this.#bend += (bend - this.#bend) / (HAND * r);
    c.bend = this.#bend; c.turn = this.#n === 0; this.#n = (this.#n + 1) % EVERY;
    let y = s;
    for (const o of this.#all) {
      if (o.step) { o.p += o.step; if (o.p >= 1) o.p -= 1; c.wave = Math.sin(TAU * o.p); } else c.wave = 0;
      const z = o.run(y, c);
      y = o.own ? z : z * line(o.wet, c) + y * line(o.dry, c);
    }
    // Pedal nenhum muda o volume: o que sai acompanha o que entrou. A nota começa com a medida depressa, enquanto o efeito ainda entra. No silêncio a medida para, e o eco não cresce
    const u = this.#u++, k = Math.max(1 / (LEVEL * r), 1 / (u + 1)), go = Math.max(8 / (LEVEL * r), 1 / (u / 8 + 1));
    this.#in += (s * s - this.#in) * k; this.#out += (y * y - this.#out) * k;
    if (this.#in > 1e-6 && this.#out > 1e-9) this.#gain += (clamp(Math.sqrt(this.#in / this.#out), 0.05, 4) - this.#gain) * go;
    y *= this.#gain;
    this.a = s + (y - s) * this.#w; this.b = (y - s) * this.#w;
  }
}

if (typeof registerProcessor === 'function') registerProcessor('pedaleira', class extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.board = new Board(sampleRate, o.processorOptions?.chains ?? []); this.held = false; this.bend = 0;
    this.port.onmessage = ({ data: d }) => { if (d.chains) this.board = new Board(sampleRate, d.chains); if ('held' in d) { this.held = d.held; this.bend = d.bend; } };
  }
  process([[x]], [[a], [b]]) {
    if (!x) return true;
    if (!this.held && this.board.idle) { a.set(x); return true; }
    for (let i = 0; i < x.length; i++) { this.board.step(x[i], this.held, this.bend); a[i] = this.board.a; b[i] = this.board.b; }
    return true;
  }
});
