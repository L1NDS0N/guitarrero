// Luas do manche (#22): quem joga com um controle de manche recebe meia-lua (meio giro) e lua cheia (a volta inteira).
// Só enfeitam: a nota vale o mesmo, o placar não muda, e errar o giro não custa nada. Contas puras; Moons.java é igual, conferido por tests/moons_test.mjs.
// No toque (#115), com os polegares, no Difícil e no Expert: o dedo dá a volta em torno do botão, e quem não dá perde a nota. orbit marca as notas, onde a música explode (#164); quem julga é Play, em game.js.
import { sack, sideOf, TURNS } from './thumbs.js';
export const HALF = 1, FULL = 2, TWIN = 4;
const OPEN = 400, SHUT = [0, 700, 1000], NEED = [0, Math.PI * 0.8, Math.PI * 1.7];     // ms antes e depois da nota em que o giro vale; quanto girar, com folga
const REST = 500, SOON = 1300, GAP = [0, 300, 500], BARS = 8, APART = 4000;           // SOON: quanto antes da nota sai o aviso; folga até a nota seguinte; compassos de uma frase; ms entre duas luas

/** Com as marcas da música (moves), a lua só vem em nota que fica soando, sem outro gesto nela nem logo depois. */
const rings = (n, moves) => !moves || n.sus > 0 && !moves.some(m => m[1] >= n.ms - 3 && m[0] <= n.ms + 1100);
/** Uma lua no fim de cada frase de 8 compassos, na última nota solta com folga em volta; depois de três meias, a cheia. -> [{ n, kind }] */
export function pick(notes, beats, bars, moves = null) {
  return phrases(notes, notes.map((n, i) => {
    if (!rings(n, moves) || n.mask & n.mask - 1 || n.pull || n.flags & ~1 || i && n.ms - notes[i - 1].ms < 180) return 0;
    const free = i + 1 < notes.length ? notes[i + 1].ms - n.ms : 1e9;
    return free >= GAP[FULL] ? FULL : free >= GAP[HALF] ? HALF : 0;
  }), beats, bars);
}
/** room: que lua cabe em cada nota; a cheia vem depois de três meias. */
function phrases(notes, room, beats, bars) {
  const out = [];
  for (let b = 0, i = 0, halves = 0, last = -APART; b < bars.length; b += BARS) {
    const end = b + BARS < bars.length ? beats[bars[b + BARS]] : 1e9, want = halves < 3 ? HALF : FULL;
    let best = -1;
    for (; i < notes.length && notes[i].ms < end; i++) if (room[i] && notes[i].ms - last >= APART && (best < 0 || Math.min(room[i], want) >= Math.min(room[best], want))) best = i;
    if (best < 0) continue;
    const kind = Math.min(room[best], want);
    out.push({ n: notes[best], kind }); last = notes[best].ms; halves = kind === FULL ? 0 : halves + 1;
  }
  return out;
}

/* ------------------------------------------------ as luas do toque */

/** O desenho de uma volta, num número: 1 + 2 * onde começa (0 em cima, 1 à direita, 2 embaixo, 3 à esquerda) + 1 se vai ao contrário do relógio. São as oito meias-luas de cada polegar. 0: este polegar não gira. */
export const startOf = turn => turn - 1 >> 1, wayOf = turn => turn - 1 & 1 ? -1 : 1;
const UP_LEFT = 5, UP_RIGHT = 6;                             // as que sobem de baixo, pela esquerda e pela direita: as duplas só usam estas, e a inteira é sempre UP_LEFT, um giro só de jeito
const PAIRS = [[UP_LEFT, UP_RIGHT], [UP_RIGHT, UP_LEFT], [UP_LEFT, UP_LEFT], [UP_RIGHT, UP_RIGHT]];      // giros opostos e iguais

const FULLNESS = 0.25, SPAN = 8, DIP = 4, NEAR = 4;         // o quanto o cheio passa do resto; em batidas: menor trecho, a queda que não o interrompe, e o tanto de cada lado que entra na média
/** Onde a música está mais cheia, para as notas sem climax (as da casa e as de antes do gerador 7): trechos [início, fim] em ms, pelo tanto de notas e de som seguro em volta de cada batida. */
export function peaks(notes, beats) {
  const n = beats.length - 1, full = new Float64Array(Math.max(0, n)), out = [];
  for (let b = 0, i = 0; b < n; b++) {
    while (i < notes.length && notes[i].ms < beats[b]) i++;
    for (let k = i; k < notes.length && notes[k].ms < beats[b + 1]; k++) full[b] += notes[k].worth;
  }
  const mean = full.map((_, b) => { const a = Math.max(0, b - NEAR), z = Math.min(n, b + NEAR + 1); let v = 0; for (let k = a; k < z; k++) v += full[k]; return v / (z - a); }), order = [...mean].sort((a, b) => a - b), low = order[Math.floor(n * 0.2)], top = order[Math.floor(n * 0.9)];
  if (!(top - low > FULLNESS * top)) return out;             // toda igual: não há onde explodir
  const line = (low + top) / 2;
  for (let a = 0, b; a < n; a = b) {
    for (b = a + 1; b < n && mean[b] > line === mean[a] > line; b++);
    if (!(mean[a] > line)) continue;
    const was = out[out.length - 1];
    if (was && a - was[1] <= DIP) was[1] = b; else out.push([a, b]);
  }
  return out.filter(([a, b]) => b - a >= SPAN).map(([a, b]) => [beats[a], beats[b]]);
}
/** As batidas em que cabe uma lua: a entrada de cada trecho cheio, depois de 8 em 8 compassos dentro dele, e o fim dos compridos. Sem trecho nenhum, de 12 em 12 compassos, a partir do oitavo. -> [batida, é o fim] */
function places(spans, beats, bars) {
  const out = [], at = ms => { let b = 0; while (b + 1 < beats.length && beats[b + 1] <= ms + 1) b++; return b; };
  for (const [a, z] of spans) {
    const from = at(a), to = at(z);
    for (let b = from; b === from || b <= to - 16; b += 32) out.push([b, false]);
    if (to - from >= 16) out.push([to, true]);
  }
  if (!spans.length) for (let k = 8; k < bars.length; k += 12) out.push([bars[k], false]);
  return out;
}

const WAIT = [[560, 700, 1050], [500, 620, 950]], MOST = [0, 1000, 1500], ONE = [170, 150], READY = 80;       // Difícil e Expert. WAIT: ms para dar a volta, dupla, meia e inteira; ONE: o mínimo entre duas notas do polegar que ficou sozinho; MOST: o máximo que se espera pela volta; READY: o polegar chega solto
/** Luas de quem toca na tela, depois de thumbs(): na entrada do refrão e nas explosões (climax, do arquivo das notas; sem ele, peaks). Põe na nota moon (o tipo), turn (a volta de cada polegar) e till (até quando ela vale).
 *  Enquanto um polegar gira, as notas dele passam para o outro botão, e a combinação vira uma nota só, que vale o mesmo (worth). Nem hora, nem duração, nem pontos mudam: se para caber fosse preciso, a lua vai para outra nota. */
export function orbit(notes, beats, bars, lanes, diff, climax = null) {
  const left = lanes + 1 >> 1, hard = diff > 2 ? 1 : 0, need = WAIT[hard], seed = notes.reduce((h, n) => Math.imul(Math.imul(h ^ n.ms - notes[0].ms, 16777619) ^ n.mask, 16777619), diff * 8 + lanes);
  const arcs = sack(seed + 5, [1, 2, 3, 4, 5, 6, 7, 8]), pairs = sack(seed + 6, [0, 1, 2, 3]), spans = climax?.length ? climax : peaks(notes, beats), bar = new Set(bars);
  const side = l => sideOf(l, lanes), uses = (m, s) => (s ? m >> left : m & (1 << left) - 1) !== 0, end = n => n.ms + n.sus, low = m => 31 - Math.clz32(m & -m);
  const across = (l, s) => { const k = l - (s ? 0 : left); return side(l) === s ? l : s ? left + Math.min(l, lanes - left - 1) : Math.min(k, left - 1); };      // o botão do outro polegar no mesmo degrau
  /** O que muda para a nota i virar lua do polegar s (2: dos dois), com o tempo da volta wait: { move: [[nota, máscara]], till }, ou null se não cabe. */
  const fits = (i, s, wait) => {
    const n = notes[i], own = [0, 1].filter(k => s === 2 || s === k), move = [];
    for (let k = i - 1, seen = 0; k >= 0 && seen < 3 && notes[k].ms > n.ms - 8000; k--) for (const t of [0, 1]) if (uses(notes[k].mask, t) && !(seen >> t & 1)) { seen |= 1 << t; if (end(notes[k]) > n.ms || own.includes(t) && n.ms - end(notes[k]) < READY && n.ms - notes[k].ms < 2 * READY) return null; }      // polegar ainda preso, ou que mal soltou
    let last = -1e9, k = i + 1;
    for (; k < notes.length && notes[k].ms < n.ms + wait; k++) {
      if (s === 2 || notes[k].moon || notes[k].ms - last < ONE[hard]) return null;
      const m = 1 << across(low(notes[k].mask), 1 - s);
      if (end(notes[k]) > (notes[k + 1]?.ms ?? 1e9)) return null;
      move.push([notes[k], m]); last = notes[k].ms;
    }
    if (k < notes.length && notes[k].ms - last < ONE[hard] && uses(notes[k].mask, 1 - s)) return null;
    while (k < notes.length && !own.some(t => uses(notes[k].mask, t))) k++;
    const next = k < notes.length ? notes[k].ms : 1e9;
    return end(n) > next ? null : { move, till: next - 60 };
  };
  let last = -1e9, singles = 0, twin = false;               // hora da última lua; quantas de um polegar só, para a inteira; se a última foi dupla
  for (const [b, close] of places(spans, beats, bars)) {
    const from = beats[Math.max(0, b - (close ? 4 : 1))], to = beats[Math.min(beats.length - 1, b + (close ? 1 : 7))] ?? 1e9, kinds = [];
    notes.forEach((n, i) => {
      if (n.ms < from || n.ms >= to || n.ms - last < APART || n.moon) return;
      let k = b; while (k > 0 && beats[k] > n.ms + 40) k--; while (k + 1 < beats.length && beats[k + 1] <= n.ms + 40) k++;      // a batida da nota
      const on = Math.abs(beats[k] - n.ms) <= 40, cost = Math.abs(k - b) * (close ? 0.3 : 0.5) + (on ? bar.has(k) ? 0 : 0.8 : 1.6) - (n.sus >= need[HALF] ? 1 : 0) + (n.flags & ~1 ? 0.5 : 0), s = side(low(n.mask)), both = !!(n.mask & n.mask - 1);
      const two = fits(i, 2, need[0]);
      if (two) kinds.push({ n, s: 2, kind: HALF, cost: cost + (both ? 0 : 0.6) - (twin ? -2 : 3), ...two });
      for (const t of [s, 1 - s]) for (const kind of singles % 3 === 2 ? [FULL, HALF] : [HALF]) {
        const go = fits(i, t, need[kind]);
        if (go) kinds.push({ n, s: t, kind, cost: cost + go.move.length * 0.3 + (t === s || both ? 0 : 0.4) - (kind === FULL ? 2 : 0), ...go });
      }
    });
    const best = kinds.reduce((a, x) => (!a || x.cost < a.cost ? x : a), null);
    if (!best) continue;
    const { n, s, kind } = best, l = low(n.mask), far = lanes - 1 - l;
    for (const [o, m] of best.move) { o.mask = m; o.pull = undefined; o.soft = false; }
    n.mask = s === 2 ? 1 << l | 1 << (n.mask & n.mask - 1 && side(31 - Math.clz32(n.mask)) !== side(l) ? 31 - Math.clz32(n.mask) : side(far) !== side(l) ? far : side(l) ? left - 1 : left) : 1 << across(uses(n.mask, s) ? low(s ? n.mask >> left << left : n.mask) : l, s);
    n.pull = undefined; n.soft = false;
    n.moon = kind; n.till = Math.min(n.ms + MOST[kind], best.till); twin = s === 2;
    n.turn = twin ? PAIRS[pairs()] : [0, 1].map(t => (t !== s ? 0 : kind === FULL ? UP_LEFT : arcs()));
    if (!twin) singles++;
    last = n.ms;
    for (const o of notes) if (o.soft && o.ms >= n.ms && o.ms < n.till + 110) { o.pull = undefined; o.soft = false; }       // um gesto de cada vez
  }
  return notes;
}

/** O fogo que as luas acendem, do mais fraco ao mais forte; quem o desenha é moonfire.js. O azul é o da garrafa; o roxo, os dois juntos. Só brilho: nenhum mexe em pontos. */
export const NONE = 0, ORANGE = 1, GREEN = 2, BLUE = 3, PURPLE = 4;
const BURN = [0, 5000, 9000];                                // ms que o laranja e o verde ficam acesos

export class Moons {
  constructor(notes, beats, bars, lanes = 5, moves = null) {
    this.lanes = lanes;
    this.touch = notes.some(n => n.moon);                    // as do toque já vêm marcadas
    this.notes = notes; this.list = this.touch ? notes.filter(n => n.moon).map(n => ({ n, kind: n.moon })) : pick(notes, beats, bars, moves);
    this.i = 0; this.on = false;                             // on: o manche está em uso; sem ele, as notas são as de sempre
    this.at = [null, null]; this.went = [0, 0]; this.did = false;        // por manche: ângulo de agora e quanto já girou, em radianos; did: completou
    this.won = null; this.count = 0;                         // won: { m, t }, a última que valeu
    this.till = [0, -1e9, -1e9]; this.both = this.blue = false; this.fire = NONE; this.since = 0;      // no toque: até quando o laranja e o verde queimam; o verde encontrou o azul; o fogo de agora
    this.lit = NONE; this.bar = 0; this.taken = null;        // só no quadro em que acontece: o fogo que acendeu; a alavanca, 1 desceu, 2 voltou, 3 escapou. taken: a lua que está na mão
  }
  get next() { return this.on ? this.list[this.i] ?? null : null; }
  /** A lua desta nota, para a esteira; 0: nota comum. */
  of(n) { return this.on ? this.list.find((m, k) => k >= this.i && m.n === n)?.kind ?? 0 : 0; }
  /** Lua na linha, ou o resto do giro que acabou de valer: o manche para cima é da lua, e não do Star Power. */
  busy(now) { const m = this.next; return this.on && !!this.won && now - this.won.t < REST || !!m && now > m.n.ms - OPEN - 300 && now < m.n.ms + SHUT[m.kind]; }
  /** A lua já está à vista na esteira: hora de dizer o que fazer. TWIN: as duplas. */
  near(now) { const m = this.next; return m && m.n.ms - now < SOON && now < m.n.ms ? (m.n.turn?.every(t => t) ? TWIN : m.kind) : 0; }
  /** Nota já tocada, à espera do giro. */
  get hand() { const m = this.next; return m && m.n.st === (this.touch ? 3 : 1) ? m : null; }
  /** O que girou mais; negativo: para o outro lado. */
  get spun() { return Math.abs(this.went[1]) > Math.abs(this.went[0]) ? this.went[1] : this.went[0]; }
  /** De 0 a 1, quanto do giro já foi. */
  get part() { const m = this.next; return !m ? 0 : this.did ? 1 : Math.min(1, this.touch ? Math.min(...[0, 1].filter(s => m.n.turn[s]).map(s => this.half(s))) : Math.abs(this.spun) / NEED[m.kind]); }
  /** No toque: quanto da volta daquele polegar já foi; para o lado errado não conta. */
  half(s) { const m = this.next, turn = m?.n.turn[s]; return turn ? Math.min(1, Math.max(0, this.went[s] * wayOf(turn) / TURNS[m.kind])) : 0; }
  /** No toque: quanto o dedo já virou, de cada lado. */
  curl(sums) { this.went = this.next ? [...sums] : [0, 0]; }

  /** Posição do manche k (0 esquerdo, 1 direito), de -1 a 1; gira para qualquer lado. No meio, a conta recomeça. */
  turn(k, x, y) {
    const r = Math.hypot(x, y);
    if (r < 0.3) { this.at[k] = null; this.went[k] = 0; return; }
    if (r < 0.5) return;
    const a = Math.atan2(y, x), gap = a - this.at[k];
    if (this.at[k] !== null) {
      const d = gap - (gap > Math.PI ? 2 * Math.PI : gap < -Math.PI ? -2 * Math.PI : 0);
      this.went[k] = Math.abs(d) < 2.4 ? this.went[k] + d : 0;     // pulo para o outro lado não é giro
    }
    this.at[k] = a;
    const m = this.next;
    if (m && Math.abs(this.went[k]) >= NEED[m.kind]) this.did = true;
  }
  /** Que fogo está aceso, e o que acabou de acontecer, para o som. blue: a garrafa está acesa. */
  #burn(now, blue) {
    const green = now < this.till[GREEN];
    this.both = blue && (this.both || green);                // o roxo dura enquanto a garrafa durar
    const fire = this.both ? PURPLE : blue ? BLUE : green ? GREEN : now < this.till[ORANGE] ? ORANGE : NONE;
    this.lit = fire > this.fire && fire !== BLUE && (!blue || this.blue) ? fire : NONE; this.blue = blue;      // com a garrafa quebrando, quem uiva é o lobisomem, depois de falar (star em sound.js)
    if (fire !== this.fire) { this.fire = fire; this.since = now; }
  }
  /** De 0 a 1, quanto o fogo está aceso: pega depressa e morre devagar. sp: quanto resta na garrafa, em ms. */
  heat(now, sp = 1e9) { return Math.max(0, Math.min(1, (now - this.since) / 260, (this.fire === PURPLE ? sp : (this.till[this.fire] ?? 0) - now) / 900)); }
  /** Depois das regras: a lua vale quando a nota foi tocada e o giro, feito. true: acabou de valer. blue: Play.spOn. */
  step(now, blue = false) {
    const won = this.#step(now);
    if (!this.touch) return won;
    const m = this.hand;
    this.bar = won ? 2 : this.taken && m !== this.taken ? 3 : m && !this.taken ? 1 : 0; this.taken = m;
    if (won) { const k = this.won.m.n.turn.every(t => t) ? GREEN : ORANGE; this.till[k] = now + BURN[k]; }
    this.#burn(now, blue);
    return won;
  }
  #step(now) {
    const m = this.list[this.i];
    if (!m) return false;
    if (this.touch) {                                        // a nota já diz se a volta valeu
      if (m.n.st % 3 === 0) return false;
      this.i++;
      if (m.n.st === 1) { this.won = { m, t: now }; this.count++; }
      return m.n.st === 1;
    }
    if (now < m.n.ms - OPEN) { this.went = [0, 0]; this.did = false; return false; }
    const ok = this.on && this.did && m.n.st === 1;
    if (!ok && m.n.st !== 2 && now <= m.n.ms + SHUT[m.kind]) return false;
    this.i++; this.went = [0, 0]; this.did = false;
    if (ok) { this.won = { m, t: now }; this.count++; }
    return ok;
  }
}
