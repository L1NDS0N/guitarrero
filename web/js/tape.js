// Eventos da partida, para outro aparelho refazê-la: quem toca anota e manda em lotes numerados; quem assiste junta e repete em Play.replay.
// Igual a Tape.java, conferido por roteiro (tests/tape_test.mjs). Cada evento são três inteiros: hora na música (ms), tipo e valor.
export const HIT = 0, MISS = 1, SLIP = 2, SOFT = 3, LET = 4, STRAY = 5, STAR = 6, DARK = 7, GOT = 8, CAST = 9, HURT = 10, TAP = 11, SCORE = 12, ROCK = 13;
export const LOT = 70, WAIT = 2000;                         // eventos por lote (cabe em 2 KB); atraso de quem assiste
export const NEAR = 100;                                    // ms entre lotes para a outra pessoa da sala, cada um com a sua marca (rival.js)
const MARK = 500, GAP = 250, RUSH = 100, LAST = 6;          // ms entre marcas de placar, entre lotes e entre lotes atrasados; lotes no fim da música

/** O que k, nos lotes, diz da tela de quem toca: as opções touch de Play. slide e tie valem ligados se nada for dito, por isso o bit é o do desligado. Igual em Thumbs.java. */
const BITS = ['split', 'easy', 'moons', 'pins', 'flat', 'slide', 'tie', 'fair', 'air'], OFF = ['slide', 'tie'];
export const touchOf = k => (k & 1 ? Object.fromEntries(BITS.map((b, i) => [b, !!(k >> i + 1 & 1) !== OFF.includes(b)])) : null);
const bitsOf = touch => (touch ? BITS.reduce((k, b, i) => k | (OFF.includes(b) ? touch[b] === false : !!touch[b]) << i + 1, 1) : 0);

/** O lado de quem toca. Só anota, sempre; manda só com plateia (on) e a partir do evento que a sala pediu (back). */
export class Tape {
  /** off: com outra gravação, quanto a daqui está deslocada; touch: o de Play, com as opções de thumbs.js e moons.js, que mudam as notas. */
  constructor(off = 0, touch = null) { this.off = off; this.k = bitsOf(touch); this.l = []; this.sent = 0; this.on = this.near = false; this.at = this.mark = -1e9; this.rock = -1; }
  get count() { return this.l.length / 3; }

  add(now, kind, v = 0) {
    const n = this.l.length, t = Math.floor(now - this.off);
    this.l.push(n ? Math.max(t, this.l[n - 3]) : t, kind, v);
  }
  /** Meio em meio segundo, o placar de verdade: acerta o que quem assiste calculou e diz até onde a partida já foi. */
  #note(p) {
    this.mark = p.now;
    this.add(p.now, SCORE, p.score);
    if (Math.round(p.rock) !== this.rock) this.add(p.now, ROCK, this.rock = Math.round(p.rock));
  }
  #lot() { const n = this.sent; this.sent = Math.min(this.count, n + LOT); return { t: 'ev', n, k: this.k, e: this.l.slice(n * 3, this.sent * 3) }; }

  /** A cada quadro, no tempo t da tela: o lote para mandar agora, ou null. */
  step(t, p) {
    if (p.now - this.mark >= MARK || this.near && t - this.at >= NEAR) this.#note(p);
    const left = this.count - this.sent;
    if (!this.on || !left || t - this.at < (left > LOT ? RUSH : this.near ? NEAR : GAP)) return null;
    this.at = t;
    return this.#lot();
  }
  /** Fim da música: o que ainda não foi. */
  end(p) {
    const out = [];
    this.#note(p);
    while (this.on && this.sent < this.count && out.length < LAST) out.push(this.#lot());
    return out;
  }
  /** A sala diz se há alguém assistindo, qual é o próximo evento que ela espera e se a outra pessoa da sala vê esta esteira (near). */
  back(on, next, near = false) { this.on = on || near; this.near = near; this.sent = Math.min(next, this.count); }
}

/** O lado de quem assiste: os eventos de uma pessoa, na ordem. */
export class Feed {
  constructor() { this.l = []; this.i = this.j = this.score = this.combo = 0; }
  /** false: falta um pedaço antes deste; é preciso pedir de novo. */
  push(n, e) {
    const have = this.l.length;
    if (n * 3 > have) return false;
    for (let i = have - n * 3; i < e.length; i++) this.l.push(e[i]);
    return true;
  }
  /** Só o placar no tempo now, para quem não tem a música: anda à parte do resto. */
  sum(now) {
    for (const l = this.l; this.j < l.length && l[this.j] <= now; this.j += 3) {
      const kind = l[this.j + 1];
      if (kind === HIT) this.combo++; else if (kind === MISS || kind === SLIP || kind === STRAY) this.combo = 0; else if (kind === SCORE) this.score = l[this.j + 2];
    }
    return this;
  }
  /** Leva p até o tempo now, sem passar do que já chegou. */
  step(p, now) { this.i = p.replay(now, this.l, this.i); }
}
