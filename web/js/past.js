// A barra do topo: a música inteira, da esquerda para a direita, só com o que já passou. Só conta; quem desenha é hud.js. Igual a Past.java.
import { tall } from './props.js';

export const COLS = 169;                                    // três pontos da tela cada: menos que isso não se lê no celular
const SHORT = 60, LATE = 120, MOST = 3, STEP = 0.02;        // ms de uma nota sem duração; folga ao soltar; cores por coluna; quanto cresce antes de pintar de novo

/** Notas vizinhas caem na mesma coluna: a altura é a soma das durações, e as cores dividem a coluna do meio para as pontas, com os erros por fora. */
export class Past {
  constructor(p, len) {
    this.p = p; this.len = len; this.i = 0; this.live = [];
    this.from = new Int32Array(COLS + 1).fill(p.notes.length);        // primeira nota de cada coluna
    for (let i = p.notes.length - 1; i >= 0; i--) this.from[this.col(p.notes[i].ms)] = i;
    for (let c = COLS - 1; c >= 0; c--) this.from[c] = Math.min(this.from[c], this.from[c + 1]);
    this.full = Math.max(1000, len / COLS);                 // soma que enche a coluna: em música longa cabem mais notas em cada uma
    this.seen = new Float64Array(COLS);                     // altura já pintada
  }
  col(ms) { return Math.min(COLS - 1, Math.max(0, Math.floor(ms / this.len * COLS))); }

  /** Colunas a pintar agora: as das notas que se resolveram e as das que ainda soam, quando crescem. */
  step() {
    const p = this.p, out = new Set(), was = this.live;
    for (; this.i < p.notes.length && (p.notes[this.i].st === 1 || p.notes[this.i].st === 2); this.i++) out.add(this.col(p.notes[this.i].ms));
    this.live = [];
    for (const n of p.hold) if (n && !this.live.includes(n)) this.live.push(n);
    for (const n of was) if (!this.live.includes(n)) out.add(this.col(n.ms));
    for (const n of this.live) { const c = this.col(n.ms); if (this.sum(c).tall - this.seen[c] >= STEP) out.add(c); }
    for (const c of out) this.seen[c] = this.sum(c).tall;
    return out;
  }

  /** tall: meia altura, de 0 a 1. parts: [pista, até onde vai], do meio para a ponta; a pista -1 é o erro. */
  sum(c) {
    const p = this.p, ms = Array(p.lanes).fill(0);
    let lost = 0, hit = 0;
    for (let i = this.from[c]; i < this.from[c + 1]; i++) {
      const n = p.notes[i];
      if (n.st !== 1 && n.st !== 2) continue;
      for (let l = 0; l < p.lanes; l++) if (n.mask >> l & 1) {
        const on = p.hold[l] === n, got = (on ? p.now : n.end?.[l] ?? n.ms) - n.ms;
        if (n.st === 2) lost += Math.max(SHORT, n.sus);
        else if (on) ms[l] += Math.max(SHORT, got);
        else if (got >= n.sus - LATE) ms[l] += Math.max(SHORT, n.sus);
        else { ms[l] += Math.max(SHORT, got); lost += n.sus - Math.max(SHORT, got); }      // soltou no meio: o resto se perde
      }
    }
    const top = ms.map((v, l) => l).filter(l => ms[l]).sort((a, b) => ms[b] - ms[a] || a - b).slice(0, MOST);
    for (const v of ms) hit += v;
    if (!hit && !lost) return { tall: 0, parts: [] };
    const grey = !lost ? 0 : !hit ? 1 : Math.min(0.7, Math.max(0.3, lost / (hit + lost)));       // um erro no meio de muitos acertos também se vê
    const kept = top.reduce((a, l) => a + ms[l], 0), parts = [];
    let at = 0;
    for (const l of top) parts.push([l, at += ms[l] / kept * (1 - grey)]);
    if (grey) parts.push([-1, 1]);
    return { tall: tall((hit + lost) * 1000 / this.full), parts };
  }
}
