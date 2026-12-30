// A pedaleira (#202): pedais em série no som do instrumento, na nota longa segurada. Um pedal é só dado (shared/pedais.json): uma lista de blocos daqui, com
// os números de cada um. Igual a Pedal.java, amostra por amostra, conferido por tests/pedal_test.mjs. O mesmo arquivo é o AudioWorklet da web,
// que antes dos pedais passa pelo som dos gestos (#207, gesto.js).
import { Sound } from './gesto.js';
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
  /** Botão de som do amplificador: hz sobe ou desce db. kind: low (daí para baixo), high (daí para cima) ou peak (em volta, na largura de q). Fixo: não segue o balanço. */
  eq(b, rate) {
    const kind = b.kind ?? 'peak', A = 10 ** ((b.db ?? 0) / 40), t = Math.tan(Math.PI * clamp(b.hz, 30, rate * 0.4) / rate), Q = b.q ?? 0.7;
    const g = kind === 'low' ? t / Math.sqrt(A) : kind === 'high' ? t * Math.sqrt(A) : t, r = kind === 'peak' ? 1 / (Q * A) : 1 / Q, h = 1 / (1 + g * (g + r));
    const m0 = kind === 'high' ? A * A : 1, m1 = kind === 'peak' ? r * (A * A - 1) : kind === 'low' ? r * (A - 1) : r * (1 - A) * A, m2 = kind === 'low' ? A * A - 1 : kind === 'high' ? 1 - A * A : 0;
    let s1 = 0, s2 = 0;
    return x => {
      const v1 = h * (s1 + g * (x - s2)), v2 = s2 + g * v1;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      return m0 * x + m1 * v1 + m2 * v2;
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

const QUICK = 0.03, SLACK = 1.4;                            // segundos da medida rápida, e quanto o amplificador pode passar dela
const TAMED = 1;                                            // segundos: a medida do volume do amplificador, mais lenta que a dos pedais, para não achatar o que se toca
/** Os pedais ligados, em série, na ordem, e o amplificador no fim. chains: a lista de blocos de cada pedal; amp: a do amplificador (amp), ou null.
 *  O pedal soa só na nota longa; o amplificador, sempre. Os dois só mexem no som da faixa: no erro ela é subtraída, e o amplificador some junto. */
export class Board {
  a = 0; b = 0;                                             // o que sai: a no lugar da faixa, no volume dela; b somado à gravação, para o som sem efeito sair de lá
  #rate; #all; #n = 0; #w = 0; #bend = 0; #in = 0; #out = 0; #gain = 1; #u = 0; #c = { bend: 0, wave: 0, turn: true };
  #amp; #vol; #still = { bend: 0, wave: 0, turn: true }; #ain = 0; #aout = 0; #again = 1; #au = 0; #fin = 0; #fout = 0; #top = 8; #live; #level; #qin = 0; #qout = 0; #lid = 8;
  /** live: os pedais ouvem sempre, mesmo fechados, e o eco é do que acabou de soar. É assim na bateria (#205), em que o efeito abre e fecha a cada acerto. */
  constructor(rate, chains, amp = null, live = false) {
    this.#rate = rate; this.#live = live; this.#level = live ? TAMED : LEVEL;
    this.#all = chains.flat().map(b => ({ run: OPS[b.op](b, rate), step: (b.lfo ?? 0) / rate, p: 0, wet: num(b.wet, 1), dry: num(b.dry, 0), own: b.op === 'octave' }));
    this.#amp = amp?.chain.map(b => OPS[b.op](b, rate)) ?? null; this.#vol = 10 ** ((amp?.vol ?? 0) / 20);
  }
  get idle() { return this.#w === 0 && !this.#amp && !(this.#live && this.#all.length); }
  /** Uma amostra da faixa. held: há nota longa na mão; bend: o balanço, de -1 a 1. */
  step(s, held, bend) {
    this.#stomp(s, held, bend);
    if (!this.#amp) return;
    const x = this.a;
    let y = x;
    for (const run of this.#amp) y = run(y, this.#still);
    this.#still.turn = false;                               // nada aqui se mexe: as contas caras, uma vez só
    if (x * x > 1e-9 || this.#au) {
      const k = Math.max(1 / (TAMED * this.#rate), 1 / (this.#au + 1)); this.#au++;
      this.#ain += (x * x - this.#ain) * k; this.#aout += (y * y - this.#aout) * k;
      if (this.#ain > 1e-6 && this.#aout > 1e-9) this.#again += (clamp(Math.sqrt(this.#ain / this.#aout), 0.05, 8) - this.#again) * Math.max(4 / (TAMED * this.#rate), 1 / (this.#au / 8 + 1));
    }
    // A medida lenta não vê a música sair do grave para o agudo, e a primeira nota sairia com o volume do trecho de antes: a rápida só segura o que passa
    const f = 1 / (QUICK * this.#rate); this.#fin += (x * x - this.#fin) * f; this.#fout += (y * y - this.#fout) * f;
    const cap = this.#fout > 1e-9 ? SLACK * Math.sqrt(this.#fin / this.#fout) : 8; this.#top = Math.min(cap, this.#top + (cap - this.#top) * f * 2);
    this.a = y * Math.min(this.#again, this.#top) * this.#vol; this.b = this.a - s;
  }
  #stomp(s, held, bend) {
    const goal = held && this.#all.length ? 1 : 0, r = this.#rate, c = this.#c;
    if (goal === 0 && this.#w === 0 && !(this.#live && this.#all.length)) { this.a = s; this.b = 0; this.#u = 0; return; }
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
    const u = this.#u++, k = Math.max(1 / (this.#level * r), 1 / (u + 1)), go = Math.max(8 / (this.#level * r), 1 / (u / 8 + 1));
    this.#in += (s * s - this.#in) * k; this.#out += (y * y - this.#out) * k;
    if (this.#in > 1e-6 && this.#out > 1e-9) this.#gain += (clamp(Math.sqrt(this.#in / this.#out), 0.05, 8) - this.#gain) * go;
    if (this.#live) {                                       // a caixa logo depois do bumbo: o mesmo limite do amplificador, em step, mas sem abaixar o eco
      const f = 1 / (QUICK * r); this.#qin += (s * s - this.#qin) * f; this.#qout += (y * y - this.#qout) * f;
      const cap = this.#qout > 1e-9 ? Math.max(1, SLACK * Math.sqrt(this.#qin / this.#qout)) : 8; this.#lid = Math.min(cap, this.#lid + (cap - this.#lid) * f * 2);
      y *= Math.min(this.#gain, this.#lid);
    } else y *= this.#gain;
    this.a = s + (y - s) * this.#w; this.b = (y - s) * this.#w;
  }
}

/* ------------------------------------------------ a pedaleira da pessoa: [[pedal, 1 ligado ou 0], ...], na ordem do som */

/** Já é da pessoa? got: as conquistas dela (prize.js). Pedal com bloco de um jogo mais novo, não. */
export const free = (p, got) => !!p && known(p) && (p.by === null || got.includes(p.by));
/** Os instrumentos com pedaleira: os de nota longa, e a bateria, que a abre a cada acerto (Strike, em kit.js); e se um pedal, ou uma combinação, serve ao instrumento: sem para, serve a todos. */
export const RIGS = ['guitarra', 'baixo', 'teclado', 'bateria'], fits = (p, part) => !p.para || p.para.includes(part);
/** O que aparece na coleção de um instrumento: primeiro o que é só dele. */
export const shelf = (list, part) => [...list.filter(p => p.para?.includes(part)), ...list.filter(p => !p.para)];
/** Quantas vagas a pessoa já tem. Em T.vagas, a conquista que abre cada uma; null: aberta desde o início. */
export const room = (T, got) => T.vagas.filter(v => v === null || got.includes(v)).length;
/** O que foi guardado, só com o que vale: pedal dela, uma vez cada, até encher. Nada guardado: a roda, que vem de início. */
export function rig(T, got, list, part = 'guitarra') {
  const out = [];
  for (const x of Array.isArray(list) ? list : T.pedais.filter(p => p.by === null).map(p => [p.id, 1])) {
    const [id, on] = Array.isArray(x) ? x : [];
    if (out.length < room(T, got) && !out.some(o => o[0] === id) && free(T.pedais.find(p => p.id === id && fits(p, part)), got)) out.push([id, on ? 1 : 0]);
  }
  return out;
}
/** Põe no fim, já ligado, ou tira. Cheia, não muda. */
export const put = (T, got, list, id) => (list.some(o => o[0] === id) ? list.filter(o => o[0] !== id) : list.length < room(T, got) ? [...list, [id, 1]] : list);
export const flip = (list, i) => list.map((o, k) => (k === i ? [o[0], 1 - o[1]] : o));
export function move(list, i, by) { const l = [...list], [o] = l.splice(i, 1); l.splice(clamp(i + by, 0, l.length), 0, o); return l; }
/** As listas de blocos dos ligados. */
export const chains = (T, list) => list.filter(o => o[1]).map(o => T.pedais.find(p => p.id === o[0]).chain);

/* ------------------------------------------------ o amplificador (#206): um por instrumento, com o filtro já regulado dele e três botões a partir dali */

export const KNOBS = ['grave', 'medio', 'agudo'], MIDDLE = 5, TOP = 10, NOTCH = 2.4;       // de 0 a 10; no meio, o som como veio; dB por risco
const TONE = [{ kind: 'low', hz: 130 }, { kind: 'peak', hz: 650, q: 0.7 }, { kind: 'high', hz: 2600 }];
/** O que foi guardado de um instrumento, { on, set: { amplificador: [grave, médio, agudo] } }, só com o que vale. on: '' sem amplificador, o som da gravação. */
export function amps(T, got, kept) {
  const set = {}, mine = id => T.amps.some(a => a.id === id && (a.by === null || got.includes(a.by)));
  for (const a of T.amps) { const k = kept?.set?.[a.id]; if (Array.isArray(k) && k.length === 3 && k.every(v => Number.isInteger(v) && v >= 0 && v <= TOP)) set[a.id] = [...k]; }
  return { on: mine(kept?.on) ? kept.on : '', set };
}
export const knobs = (mine, id) => mine.set[id] ?? KNOBS.map(() => MIDDLE);
/** Um risco para um lado ou para o outro, ou direto num número. */
export const twist = (mine, id, k, to) => ({ ...mine, set: { ...mine.set, [id]: knobs(mine, id).map((v, i) => (i === k ? clamp(to, 0, TOP) : v)) } });
/** Os blocos de um amplificador com os botões assim; os botões ficam entre a válvula e o alto-falante. null: nenhum. */
export function amp(T, id, set) {
  const a = T.amps.find(x => x.id === id);
  return a ? { vol: a.vol, chain: [...a.pre, ...TONE.map((t, i) => ({ op: 'eq', ...t, db: (set[i] - MIDDLE) * NOTCH })).filter(t => t.db !== 0), ...a.post] } : null;
}

/* ------------------------------------------------ a prévia: corda dedilhada, feita aqui, sem gravação de ninguém */

const TUNE = [[0, 1.4, 55], [1.5, 0.3, 58], [1.8, 0.3, 60], [2.1, 1.7, 62], [3.9, 0.3, 60], [4.2, 1.6, 57]];        // segundo, duração, nota
export const RIFF = 6;                                      // segundos, e recomeça
/** RIFF segundos do instrumento em som limpo: corda dedilhada na guitarra e no baixo, palheta de sanfona no teclado, pele e prato na bateria. */
export function riff(rate, part = 'guitarra') {
  if (part === 'teclado') return reeds(rate);
  if (part === 'bateria') return drums(rate);
  const low = part === 'baixo';
  const out = new Float32Array(RIFF * rate);
  for (const [at, long, note] of TUNE) for (const up of low ? [-24] : [0, 7]) {
    const size = rate / (440 * 2 ** ((note + up - 69) / 12)), n = Math.floor(size - 0.5), f = size - 0.5 - n, ring = new Float64Array(n + 1), from = Math.round(at * rate), end = Math.round((long + 0.15) * rate);
    let seed = 7 + note, soft = 0;
    for (let i = 0; i <= n; i++) { seed = (seed * 16807) % 2147483647; soft += (seed / 1073741823.5 - 1 - soft) * 0.5; ring[i] = soft; }
    for (let i = 0, k = 0, was = 0; i < end && from + i < out.length; i++) {
      const j = (k + 1) % (n + 1), v = ring[k] * f + ring[j] * (1 - f), y = (v + was) * 0.4994;
      was = v; ring[k] = y; k = j;
      out[from + i] += y * (up === 7 ? 0.4 : 0.6) * Math.min(1, (end - i) / (0.05 * rate));
    }
  }
  return out;
}
const BEAT = [[0, 0], [1, 2], [2, 1], [3, 2], [4, 0], [5, 0], [6, 1], [7, 2], [8, 0], [9, 2], [10, 1], [11, 2], [12, 0], [13, 1], [14, 0], [15, 2], [16, 3], [16.5, 3], [17, 1], [17.5, 3], [18, 3], [18.5, 1], [19, 3], [19.5, 3], [20, 4]];       // colcheia de 0,3 s, peça (as de kit.js); a virada no fim
const SKIN = [[52, 60, 9, 0, 0.9], [185, 60, 16, 0.5, 0.45], [0, 1, 40, 0.3, 0], [105, 30, 9, 0.05, 0.7], [0, 1, 3, 0.4, 0]];       // de cada peça: hz da pele, o quanto cai na pancada, o quanto some por segundo, chiado e pele
function drums(rate) {
  const out = new Float32Array(RIFF * rate);
  let seed = 11;
  for (const [at, k] of BEAT) {
    const [hz, drop, fade, hiss, skin] = SKIN[k], from = Math.round(at * 0.3 * rate);
    let p = 0, was = 0;
    for (let i = 0; i < rate && from + i < out.length; i++) {
      const t = i / rate;
      seed = (seed * 16807) % 2147483647; const w = seed / 1073741823.5 - 1, high = (w - was) * 0.5; was = w;       // o prato e o chimbal não têm grave
      p += (hz + drop * Math.exp(-t * 40)) / rate;
      out[from + i] += 0.8 * Math.min(1, t * 1000) * Math.exp(-fade * t) * (skin * Math.sin(TAU * p) + hiss * (skin ? w : high));
    }
  }
  return out;
}
function reeds(rate) {
  const out = new Float32Array(RIFF * rate);
  for (const [at, long, note] of TUNE) for (const up of [0, 7]) for (const off of [0.9985, 1.0015]) {       // duas palhetas quase iguais, como na sanfona
    const step = TAU * 440 * 2 ** ((note + up - 69) / 12) * off / rate, from = Math.round(at * rate), end = Math.round((long + 0.05) * rate);
    for (let i = 0; i < end && from + i < out.length; i++) {
      let y = 0;
      for (let h = 1; h < 8; h++) y += Math.sin(step * h * i) / h;
      out[from + i] += y * (up ? 0.05 : 0.08) * Math.min(1, i / (0.04 * rate), (end - i) / (0.06 * rate));
    }
  }
  return out;
}

if (typeof registerProcessor === 'function') registerProcessor('pedaleira', class extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.board = new Board(sampleRate, o.processorOptions?.chains ?? [], o.processorOptions?.amp, o.processorOptions?.live); this.sound = new Sound(sampleRate); this.held = false; this.bend = 0;
    this.port.onmessage = ({ data: d }) => {
      if (d.done) this.done = true;
      if (d.chains) this.board = new Board(sampleRate, d.chains, d.amp, d.live);
      if ('held' in d) { this.held = d.held; this.bend = d.bend; }
      if (d.gesture) this.sound.start(...d.gesture); if (d.turn) this.sound.turn(...d.turn); if (d.cut) this.sound.cut();
    };
  }
  /** Duas saídas: a no lugar da faixa, no volume dela, e b, a diferença, somada à gravação. Em estéreo, o gesto corre para os lados. */
  process([[x]], [[a, a2], [b, b2]]) {
    if (this.done) return false;
    if (!x) return true;
    const { board, sound } = this;
    for (let i = 0; i < x.length; i++) {
      const s = x[i]; sound.step(s);
      if (sound.idle) { board.step(s, this.held, this.bend); a[i] = board.a; b[i] = board.b; if (a2) { a2[i] = board.a; b2[i] = board.b; } continue; }
      const m = (sound.l + sound.r) / 2; board.step(m, this.held, this.bend);      // os pedais são de uma via só: o lado volta depois deles
      const l = board.a + sound.l - m, r = board.a + sound.r - m;
      a[i] = l; b[i] = l - s; if (a2) { a2[i] = r; b2[i] = r - s; }
    }
    return true;
  }
});
