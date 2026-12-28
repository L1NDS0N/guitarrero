// Luas do manche (#22): quem joga com um controle de manche recebe meia-lua (meio giro) e lua cheia (a volta inteira).
// Só enfeitam: a nota vale o mesmo, o placar não muda, e errar o giro não custa nada. Contas puras; Moons.java é igual, conferido por tests/moons_test.mjs.
// No toque (#115), com os polegares, no Difícil e no Expert: o dedo dá a volta em torno do botão, e quem não dá perde a nota. orbit marca as notas; quem julga é Play, em game.js.
import { sideOf, told, TURNS } from './thumbs.js';
export const HALF = 1, FULL = 2;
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
/** room: que lua cabe em cada nota; every: quantas meias antes de cada cheia. */
function phrases(notes, room, beats, bars, every = 3) {
  const out = [];
  for (let b = 0, i = 0, halves = 0, last = -APART; b < bars.length; b += BARS) {
    const end = b + BARS < bars.length ? beats[bars[b + BARS]] : 1e9, want = halves < every ? HALF : FULL;
    let best = -1;
    for (; i < notes.length && notes[i].ms < end; i++) if (room[i] && notes[i].ms - last >= APART && (best < 0 || Math.min(room[i], want) >= Math.min(room[best], want))) best = i;
    if (best < 0) continue;
    const kind = Math.min(room[best], want);
    out.push({ n: notes[best], kind }); last = notes[best].ms; halves = kind === FULL ? 0 : halves + 1;
  }
  return out;
}

const FREE = [0, 800, 1000], MOST = [0, 1000, 1500];       // no toque: ms até o mesmo polegar tocar de novo; o máximo que se espera pela volta
/** Luas de quem toca na tela, depois de thumbs(): uma por frase, onde o polegar fica livre. Põe na nota moon (o tipo) e till (até quando a volta vale). */
export function orbit(notes, beats, bars, lanes, moves = null) {
  const thumb = n => sideOf(31 - Math.clz32(n.mask), lanes), rest = [-1e9, -1e9], same = notes.map((n, i) => {
    const s = thumb(n), one = !(n.mask & n.mask - 1), ready = n.ms - rest[s] >= 250;
    rest[s] = n.ms + n.sus; if (!one) rest[1 - s] = n.ms + n.sus;
    if (!rings(n, moves) || !one || !ready || n.worth > 1 || n.flags & ~1 || i + 1 < notes.length && notes[i + 1].ms - n.ms < 250) return 0;
    let k = i + 1;
    while (k < notes.length && notes[k].ms - n.ms < MOST[FULL] + 100 && !(notes[k].mask & notes[k].mask - 1) && thumb(notes[k]) !== s) k++;
    return k < notes.length ? notes[k].ms - n.ms : 1e9;
  });
  const room = same.map(g => g >= FREE[FULL] ? FULL : g >= FREE[HALF] ? HALF : 0);
  for (const { n, kind } of phrases(notes, room, beats, bars, 2)) {        // a música começa pelas meias
    n.moon = kind; n.till = n.ms + Math.min(MOST[kind], same[notes.indexOf(n)] - 80);
    for (const o of notes) if (o.soft && o.ms >= n.ms && o.ms < n.till + 110) { o.pull = undefined; o.soft = false; }       // um gesto de cada vez
  }
  return notes;
}

export class Moons {
  constructor(notes, beats, bars, lanes = 5, moves = null) {
    this.lanes = lanes;
    this.touch = notes.some(n => n.moon);                    // as do toque já vêm marcadas
    this.notes = notes; this.list = this.touch ? notes.filter(n => n.moon).map(n => ({ n, kind: n.moon })) : pick(notes, beats, bars, moves);
    this.i = 0; this.on = false;                             // on: o manche está em uso; sem ele, as notas são as de sempre
    this.at = [null, null]; this.went = [0, 0]; this.did = false;        // por manche: ângulo de agora e quanto já girou, em radianos; did: completou
    this.won = null; this.count = 0;                         // won: { m, t }, a última que valeu
  }
  get next() { return this.on ? this.list[this.i] ?? null : null; }
  /** A lua desta nota, para a esteira; 0: nota comum. */
  of(n) { return this.on ? this.list.find((m, k) => k >= this.i && m.n === n)?.kind ?? 0 : 0; }
  /** Lua na linha, ou o resto do giro que acabou de valer: o manche para cima é da lua, e não do Star Power. */
  busy(now) { const m = this.next; return this.on && !!this.won && now - this.won.t < REST || !!m && now > m.n.ms - OPEN - 300 && now < m.n.ms + SHUT[m.kind]; }
  /** A lua já está à vista na esteira: hora de dizer o que fazer. */
  near(now) { const m = this.next; return m && m.n.ms - now < SOON && now < m.n.ms ? m.kind : 0; }
  /** Nota já tocada, à espera do giro. */
  get hand() { const m = this.next; return m && m.n.st === (this.touch ? 3 : 1) ? m : null; }
  /** O que girou mais; negativo: para o outro lado. */
  get spun() { return Math.abs(this.went[1]) > Math.abs(this.went[0]) ? this.went[1] : this.went[0]; }
  /** De 0 a 1, quanto do giro já foi. */
  get part() { const m = this.next; return !m ? 0 : this.did ? 1 : Math.min(1, Math.abs(this.spun) / (this.touch ? TURNS : NEED)[m.kind]); }
  /** No toque: quanto o dedo já virou, de cada lado. */
  curl(sums) { const m = this.next; this.went = [m ? sums[sideOf(31 - Math.clz32(m.n.mask), this.lanes)] : 0, 0]; }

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
  /** Depois das regras: a lua vale quando a nota foi tocada e o giro, feito. true: acabou de valer. */
  step(now) {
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
