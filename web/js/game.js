// Regras da partida, iguais às do PS1 (src/play.c). Sem DOM: roda também no Node, nos testes.
import { AIM, thumbs, glides, ties, source, legs, sideOf, spin, HAMMER, PULL } from './thumbs.js';
import * as ev from './tape.js';
import { orbit, wayOf } from './moons.js';
import { pieces, hands } from './kit.js';
export const WINDOW = 110, ROCK_MAX = 1000, SP_MAX = 4096, SP_MIN = 2048;
const PLUCK = 1, LIMP = 2, SNAP = 3, BIG = 30;                // cordas (strings.js); sequência que arrebenta a corda ao acabar
/** Seguidas para cada dobra: 10, 30, 70, 150, 310... Cada uma pede o dobro da anterior, sem teto. */
export const need = level => 10 * (2 ** level - 1);
const DRAG = 400;                                            // tempo para arrastar depois de apertar os dois
export const LANES = [2, 3, 4, 5, 6], COLS = [2, 4, 5, 6];         // COLS: as que vêm escritas no arquivo das notas, a partir da 4ª coluna
/** Máscaras de uma dificuldade. A de 3 pistas não está no arquivo: sai da de 5, com o mesmo desenho da melodia. Igual em Rules.java e server/songs.js. */
export function masks(notes, lanes) {
  if (lanes !== 3) return notes.map(n => n[3 + COLS.indexOf(lanes)]);
  const five = notes.map(n => n[5]);
  if (five.every(m => m < 8)) return five;                    // o Fácil já cabe nas três primeiras
  let was = -1, now = -1;                                     // pista da nota simples anterior, em 5 e em 3; -1 se era acorde
  return five.map(m => {
    const a = 31 - Math.clz32(m & -m), b = 31 - Math.clz32(m), many = (m & m - 1 & (m & m - 1) - 1) !== 0;
    let x = a + 1 >> 1, y = b + 1 >> 1;
    if (a !== b) { was = now = -1; if (many) return 7; if (x === y) { if (y) x--; else y++; } return 1 << x | 1 << y; }
    if (was >= 0 && a !== was && x === now) { const up = a > was ? 1 : -1; x = x + up >= 0 && x + up < 3 ? x + up : x - up; }
    was = a; now = x;
    return 1 << x;
  });
}
export const APPROACH = [2100, 1800, 1500, 1250];
export const POWERS = ['breu', 'corda', 'susto'];
export const POWER_NAME = { breu: 'Breu no Quintal!', corda: 'Corda Arrebentada!', susto: 'Susto do Lobisomem!' };
const ROCK_MISS = [24, 30, 36, 40], SP_MS = 16000, HOPO = 1, SP = 2, SP_END = 4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const starsOf = p => (p >= 95 ? 5 : p >= 85 ? 4 : p >= 70 ? 3 : p >= 50 ? 2 : 1);

export class Play {
  constructor(chart, diff, lanes, { auto = false, mode = null, touch = null, late = WINDOW, kit = false, on = () => {} } = {}) {
    const m = kit ? pieces(chart.notes, diff) : masks(chart.notes[diff], lanes);      // kit: esteira de bateria (kit.js), com lanes 5
    this.notes = chart.notes[diff].map((n, i) => ({ i, ms: n[0], sus: n[1], flags: n[2], mask: m[i], st: 0 }));
    this.kit = kit;
    if (kit) { for (const n of this.notes) n.sus = 0; if (touch) hands(this.notes); touch = null; }      // bateria não tem nota longa, seta, lua, slide nem ligada
    const moves = chart.moves ?? null;                      // o que a mão do guitarrista faz, ou null nas notas de antes
    if (touch) thumbs(this.notes, lanes, diff, { ...touch, moves });        // touch: { split, easy, flat, pins, moons, slide, tie, air }, só para quem toca na tela ou, com air, com gestos na frente da câmera
    if (touch?.air) for (const n of this.notes) { delete n.pull; delete n.soft; }      // no ar não se arrasta: cada mão belisca um dedo e pronto
    if (touch?.moons && touch.split && diff > 1) orbit(this.notes, chart.beats, chart.bars, lanes, diff, chart.climax ?? null);
    this.stick = this.bare = false;                          // sala com setas: stick, aponta com o manche; bare, teclado e MIDI, em que a seta não pede nada
    if (touch?.split && !touch.air && !touch.fair && diff > 1) { if (touch.slide !== false) glides(this.notes, lanes, moves); if (touch.tie !== false) ties(this.notes, lanes, moves); }      // slide e tie: a pessoa pode desligar. fair: sala com ou sem setas, nada que só o toque tenha
    this.glide = null;                                       // chegada do slide, ou segunda nota da ligada, que está na mão
    this.armed = null; this.swiped = Array(16).fill(0); this.pulled = this.bigAt = -1e9;        // bigAt: último acerto de 3 notas ou mais
    this.gest = null;                                        // a nota do último gesto que valeu, para o som dele (gesto.js)
    Object.assign(this, { diff, lanes, auto, mode, late, on, swing: 0, powers: [], breu: 0, susto: 0, dead: -1, deadHits: 0, first: 0, combo: 0, chain: 0, level: 0, doubled: -1e9, best: 0, hits: 0, misses: 0, score: 0, frac: 0,
      rock: ROCK_MAX / 2, sp: 0, spOn: false, phraseOk: true, now: 0, missFlash: 0, slipFlash: 0, gone: [], spFlash: 0, held: 0, warned: false });
    this.tape = null; this.again = false;                   // tape: quem anota os eventos para a plateia (tape.js); again: esta é a partida refeita por eles
    this.fresh = Array(lanes).fill(-1);
    this.hold = Array(lanes).fill(null);
    this.flame = Array(lanes).fill(0);
    this.cord = Array.from({ length: lanes }, () => ({ kind: 0, t: 0 }));
  }

  get mult() {
    const m = 2 ** this.level;
    return this.spOn ? m * 2 : m;
  }
  /** Quantas das 10 luzes acender no caminho até a próxima dobra. */
  get leds() { const a = need(this.level); return Math.floor((this.chain - a) * 10 / (need(this.level + 1) - a)); }
  get failed() { return this.mode !== 'dupla' && this.rock <= 0; }
  get pct() { return this.notes.length ? Math.floor(this.hits * 100 / this.notes.length) : 0; }
  get stars() { return starsOf(this.pct); }

  // Na dupla o ponteiro é do servidor: aqui só se anota quanto cada um puxou
  #rock(d) { this.swing += d; if (this.mode !== 'dupla') this.rock = clamp(this.rock + d, 0, ROCK_MAX); }
  #drop(mask) {
    const kind = this.combo >= BIG ? SNAP : LIMP;
    let cut = false;
    this.cord.forEach((s, l) => { if (mask >> l & 1 && !(s.kind === SNAP && this.now - s.t < 620)) { Object.assign(s, { kind, t: this.now }); cut = kind === SNAP; } });
    this.combo = this.chain = this.level = 0; this.missFlash = 230;
    if (cut) this.on('snap');
    this.on('miss');
  }

  /** Solta a nota segurada na pista e guarda, em ms, até onde ela soou: a barra da música mostra. Não mexe em pontos. */
  #let(l) {
    const n = this.hold[l];
    if (n) (n.end ??= [])[l] = clamp(this.now, n.ms, n.ms + n.sus);
    this.hold[l] = null;
  }

  #hit(n) {
    this.tape?.add(this.now, ev.HIT, n.i);
    n.off = Math.round((n.st === 3 ? n.at : n.got ? n.tie ? n.got : Math.max(n.got, n.ms) : Math.max(...this.fresh.filter((_, l) => n.mask >> l & 1))) - n.ms);       // quanto o aperto saiu da hora; só para o resumo (life.js)
    if (this.late > WINDOW) n.off = 0;                      // um sinal de Libras não é cedo nem tarde
    n.st = 1;
    this.hits++;
    this.best = Math.max(this.best, ++this.combo);
    this.chain += this.spOn ? 2 : 1;                         // no Fogo Assombrado cada nota conta por duas
    const doubled = this.chain >= need(this.level + 1);
    if (doubled) { this.level++; this.doubled = this.now; }
    let chord = 0;
    for (let l = 0; l < this.lanes; l++) if (n.mask >> l & 1) {
      chord++;
      this.fresh[l] = -1;
      this.flame[l] = 300;
      Object.assign(this.cord[l], { kind: PLUCK, t: this.now });
      this.#let(l);
      this.hold[l] = n.sus && !(n.to?.tie === PULL && n.to.mask >> l & 1) ? n : null;      // no pull-off são dois botões, mas a nota longa é uma
    }
    if (n === this.glide) { if (n.tie) this.#let(source(n)); else for (const [l] of legs(n)) this.#let(l); this.glide = null; this.gest = n; }
    if (n.to && !n.to.st) this.glide = n.to;
    this.score += 50 * (n.worth ?? chord) * this.mult;
    if ((n.worth ?? chord) > 2) this.bigAt = this.now;
    if (n.pull && !n.soft && !this.bare) this.#fly(n, true);
    this.#rock(this.spOn ? 24 : 11);
    this.on('hit');
    if (n.flags & SP_END) {
      if (this.phraseOk && this.mode === 'duelo') { if (this.powers.length < 3 && !this.again) this.#got(Math.random() * 3 | 0); this.spFlash = 500; }
      else if (this.phraseOk) { this.sp = Math.min(SP_MAX, this.sp + SP_MAX / 4); this.spFlash = 500; }
      this.phraseOk = true;
    }
    if (doubled && this.level > 2) this.on('phrase', 'combo');
  }

  #got(k) { this.tape?.add(this.now, ev.GOT, k); this.powers.push(POWERS[k]); }

  // Apertou os dois: falta arrastar
  #arm(n) {
    if (n.soft) this.#hit(n);
    else { n.st = 3; for (let l = 0; l < this.lanes; l++) if (n.mask >> l & 1) this.fresh[l] = -1; }
    if (this.armed && !this.armed.soft) this.#slip(this.armed);
    this.armed = n; n.at = this.now;
  }
  #drag(now) {
    const n = this.armed;
    if (!n) return;
    let down = 0;
    for (let l = 0; l < this.lanes; l++) if (this.held >> l & 1) down |= 1 << sideOf(l, this.lanes);
    if (n.moon) {                                            // a volta em torno do botão, para o lado da lua: sem ela, ou soltando antes, a nota se perde. Nas duplas, cada polegar dá a sua
      const left = [0, 1].filter(s => n.turn[s] && !this.swiped[(wayOf(n.turn[s]) > 0 ? 8 : 12) + s * 2 + n.moon - 1]);
      if (!left.length) { this.armed = null; this.pulled = now; this.swiped.fill(0); this.#late(n); }
      else if (left.some(s => !(down >> s & 1)) || now > n.till) { this.armed = null; this.swiped.fill(0); this.#slip(n); }
      return;
    }
    const did = (d, s) => this.swiped[s * 4 + d - 1] > 0;       // para o lado certo, depois de apertar
    if (n.pull.every((d, s) => !d || did(d, s))) {
      this.armed = null; this.pulled = now; this.swiped.fill(0); this.gest = n;
      if (n.soft) this.#soft(n); else this.#late(n);
      return;
    }
    const bad = !this.stick && n.pull.some((d, s) => d && !did(d, s) && ([1, 2, 3, 4].some(o => did(o, s)) || !(down >> s & 1)));      // outro lado, ou soltou sem arrastar
    if (bad || now - n.at > (this.stick ? AIM : DRAG)) { this.armed = null; this.swiped.fill(0); if (!n.soft) this.#slip(n); }
  }
  #soft(n) { this.tape?.add(this.now, ev.SOFT, n.i); if (this.diff < 2) this.sp = Math.min(SP_MAX, this.sp + SP_MAX / 16); this.#fly(n, true); }      // no Difícil e no Expert é só enfeite, para o ranking não dar vantagem a quem toca na tela
  /** Manobra do manche na nota n (tricks.js): só enche um pouco a garrafa. O teto do placar no servidor já supõe a garrafa sempre acesa, por isso o ranking é o mesmo. */
  trick(n) { this.tape?.add(this.now, ev.SOFT, n.i); if (this.mode !== 'duelo') this.sp = Math.min(SP_MAX, this.sp + SP_MAX / 16); this.spFlash = 500; }
  /** Valeu só agora, no fim do gesto: a nota longa conta desde o aperto. */
  #late(n) { this.#hit(n); if (n.sus) this.frac += Math.max(0, Math.min(this.now, n.ms + n.sus) - n.at) * 50 * this.mult; }
  /** Na mão. Slide: chega quem arrasta até o vizinho com o mesmo dedo. Hammer-on: a primeira segurada até perto da segunda, que se bate. Pull-off: solta só a primeira, na hora da segunda. Quem solta antes perde a segunda, na hora dela. */
  #carry(now, held, down, swipes) {
    const g = this.glide;
    if (!g) return;
    const near = now >= g.ms - WINDOW, a = held >> source(g) & 1, b = held & g.mask;
    if (g.tie === HAMMER) { if (a || near) return; }
    else if (g.tie === PULL) { if (a && b) return; if (b && near) { g.got = now; return; } }
    else {                                                  // no teclado e no controle: apertar o destino antes de soltar a origem
      const way = legs(g);
      for (const [l, to] of way) if (swipes >> 12 + to & 1 || down >> to & 1 && held >> l & 1) g.there |= 1 << to;
      if (g.there === g.mask) g.got ??= now;
      if (way.every(([l, to]) => (held >> l | held >> to) & 1)) return;
    }
    this.glide = null; g.got = 0; g.cut = true; this.slipFlash = 420;
    Object.assign(this.cord[source(g)], { kind: LIMP, t: now });
  }
  #slip(n) { this.#miss(n, ev.SLIP); this.missFlash = 0; this.slipFlash = 420; if (n.pull) this.#fly(n, false); }
  // Pinos que saíram da esteira arrastados (ok) ou que escaparam da mão: só para desenhar
  #fly(n, ok) {
    for (let l = 0; l < this.lanes; l++) { const dir = n.mask >> l & 1 && n.pull[sideOf(l, this.lanes)]; if (dir) this.gone.push({ l, dir, ok, t: this.now }); }
    while (this.gone.length > 8) this.gone.shift();
  }
  /** Tem nota de arrastar na mão ou chegando: escorregar o dedo não é apertar outro botão. */
  get dragging() { return !!this.armed || this.now - this.pulled < 300 || this.notes.slice(this.first, this.first + 3).some(n => (n.pull || n.moon) && n.ms - this.now < 250); }

  #miss(n, kind = ev.MISS) {
    this.tape?.add(this.now, kind, n.i);
    if (n === this.glide) this.glide = null;
    n.st = 2;
    this.misses++;
    if (n.flags & SP) this.phraseOk = !!(n.flags & SP_END);
    this.#rock(-ROCK_MISS[this.diff]);
    this.#drop(n.mask);
  }

  // Aperto sem nota por perto
  #stray(l) { this.tape?.add(this.now, ev.STRAY, l); this.#rock(-ROCK_MISS[this.diff] / 2); this.#drop(1 << l); }

  // Feitiço que chegou da outra pessoa
  hurt(power, lane = Math.random() * this.lanes | 0) {
    this.tape?.add(this.now, ev.HURT, POWERS.indexOf(power) * 8 + lane);
    if (power === 'breu') this.breu = 6000;
    if (power === 'susto') this.susto = 5000;
    if (power === 'corda') { this.dead = lane; this.deadHits = 5; this.#let(this.dead); this.on('snap'); }
    this.on('msg', POWER_NAME[power]);
  }

  star() {
    if (this.mode === 'duelo') {
      if (!this.powers.length) return false;
      this.tape?.add(this.now, ev.CAST);
      this.on('cast', this.powers.shift());
      return true;
    }
    if (this.spOn || this.sp < SP_MIN) return false;
    this.#light();
    return true;
  }
  #light() {
    this.tape?.add(this.now, ev.STAR);
    this.spOn = true;
    this.on('star');
    this.on('phrase', 'star');
  }

  // now em ms; held e down são máscaras de pistas; swipes, os arrastos (thumbs.js)
  step(now, held, down, swipes = 0) {
    const dt = clamp(now - this.now, 0, 100), N = this.notes;
    this.now = now;
    if (this.auto) {
      down = held = 0;
      for (let i = this.first; i < N.length && N[i].ms <= now; i++) if (!N[i].st && (N[i] !== this.glide || N[i].tie === HAMMER)) down |= N[i].mask;
      this.hold.forEach((h, l) => { if (h) held |= 1 << l; });
      held |= down;
      if (this.armed) swipes = 4095 | spin(0, 15) | spin(1, 15);
      const g = this.glide, due = g && now >= g.ms;
      if (g) held |= g.from.mask;
      if (due && g.tie === PULL) held &= ~(1 << source(g)); else if (due && !g.tie) swipes |= g.mask << 12;
      if (this.sp >= SP_MIN || this.powers.length) this.star();
      if (this.dead >= 0) down |= 1 << this.dead;
    }
    if (this.dead >= 0) {                        // corda arrebentada: bater nela conserta
      const bit = 1 << this.dead;
      if (down & bit) { if (--this.deadHits <= 0) this.dead = -1; this.tape?.add(now, ev.TAP, this.deadHits); }
      down &= ~bit; held &= ~bit;
    }
    this.held = held;
    for (let l = 0; l < this.lanes; l++) if (down >> l & 1) { this.fresh[l] = now; const s = sideOf(l, this.lanes); this.swiped.fill(0, s * 4, s * 4 + 4).fill(0, 8 + s * 2, 10 + s * 2).fill(0, 12 + s * 2, 14 + s * 2); }      // o arrasto de antes não serve

    for (let k = 0; k < 16; k++) if (swipes >> (k < 12 ? k : k + 6) & 1) this.swiped[k] = 1;      // as voltas ao contrário vêm depois dos bits do slide (spin)
    this.#carry(now, held, down, swipes);

    let covered = 0;
    for (let i = this.first; i < N.length && N[i].ms <= now + WINDOW; i++) {
      const n = N[i];
      if (n.st) continue;
      if (n.ms < now - this.late) { if (n === this.glide) this.glide = null; if (n.cut) this.#slip(n); else this.#miss(n); continue; }
      if (n === this.glide && n.tie !== HAMMER || n.cut) { if (n.got && (n.tie || now >= n.ms)) this.#hit(n); else covered |= n.mask; continue; }      // soltar e apertar de novo não vale, e também não é aperto à toa
      let ok = true;
      for (let l = 0; l < this.lanes; l++) if ((n.mask >> l & 1) && this.fresh[l] < 0) ok = false;
      if (ok && (n.pull || n.moon) && !this.bare) this.#arm(n); else if (ok) this.#hit(n); else covered |= n.mask;
    }
    this.#drag(now);
    while (this.first < N.length && N[this.first].st) this.first++;

    for (let l = 0; l < this.lanes; l++) if (this.fresh[l] >= 0) {
      if (!(covered >> l & 1)) {                 // aperto sem nota por perto
        this.fresh[l] = -1;
        if (this.first < N.length || this.combo) this.#stray(l);
      } else if (now - this.fresh[l] > WINDOW) this.fresh[l] = -1;
    }
    for (let l = 0; l < this.lanes; l++) {
      const n = this.hold[l];
      if (!n) continue;
      if (now >= n.ms + n.sus || !(held >> l & 1 || this.glide?.from === n && !this.glide.tie && legs(this.glide).some(([a, to]) => a === l && held >> to & 1))) { if (now < n.ms + n.sus) this.tape?.add(now, ev.LET, l); this.#let(l); Object.assign(this.cord[l], { kind: PLUCK, t: now }); continue; }
      this.frac += dt * 50 * this.mult;
      this.flame[l] = Math.max(this.flame[l], 100);
    }
    this.score += Math.floor(this.frac / 1000);
    this.frac %= 1000;
    if (this.spOn && (this.sp -= dt * SP_MAX / SP_MS) <= 0) { this.sp = 0; this.spOn = false; this.tape?.add(now, ev.DARK); }
    this.#fade(dt);
  }
  #fade(dt) {
    for (let l = 0; l < this.lanes; l++) this.flame[l] = Math.max(0, this.flame[l] - dt);
    if (this.rock > 483) this.warned = false;     // só avisa de novo depois de se recuperar
    else if (this.rock < 333 && this.rock > 0 && !this.warned) { this.warned = true; this.on('phrase', 'danger'); }
    this.breu = Math.max(0, this.breu - dt);
    this.susto = Math.max(0, this.susto - dt);
    this.missFlash = Math.max(0, this.missFlash - dt);
    this.slipFlash = Math.max(0, this.slipFlash - dt);
    this.spFlash = Math.max(0, this.spFlash - dt);
  }

  /**
   * Refaz a partida de outra pessoa pelos eventos l (tape.js), do que está em from até o tempo now: as mesmas contas, sem julgar toque.
   * Não passa do último evento que chegou. Devolve o próximo a usar. O que vier fora do possível não faz nada.
   */
  replay(now, l, from) {
    this.again = true;
    for (; from < l.length && l[from] <= now; from += 3) { this.#run(l[from]); this.#redo(l[from + 1], l[from + 2]); }
    if (l.length) this.#run(Math.min(now, l[l.length - 3]));
    this.held = this.flame.reduce((m, v, k) => m | (v > 200 || !!this.hold[k]) << k, 0);
    return from;
  }
  #run(t) {
    const dt = Math.max(0, t - this.now);
    for (let l = 0; l < this.lanes; l++) {
      const n = this.hold[l], end = n && n.ms + n.sus;
      if (!n) continue;
      this.frac += Math.max(0, Math.min(t, end) - this.now) * 50 * this.mult;
      if (t < end) this.flame[l] = Math.max(this.flame[l], 100 + dt);
    }
    this.now = Math.max(this.now, t);
    for (let l = 0; l < this.lanes; l++) if (this.hold[l] && t >= this.hold[l].ms + this.hold[l].sus) { this.#let(l); Object.assign(this.cord[l], { kind: PLUCK, t }); }
    this.score += Math.floor(this.frac / 1000);
    this.frac %= 1000;
    if (this.spOn) this.sp = Math.max(0, this.sp - dt * SP_MAX / SP_MS);
    this.#fade(dt);
  }
  #redo(kind, v) {
    const n = this.notes[v], open = n && (n.st === 0 || n.st === 3), lane = v >= 0 && v < this.lanes;
    if (kind === ev.HIT && open) { if (n.moon || n.pull && !n.soft) { n.at = n.ms; this.#late(n); } else this.#hit(n); }      // o aperto não vem: a marca de placar acerta o que faltar
    else if (kind === ev.MISS && open) this.#miss(n);
    else if (kind === ev.SLIP && open && (n.pull || n.moon || n.from)) this.#slip(n);
    else if (kind === ev.SOFT && n) { if (n.pull) this.#soft(n); else this.trick(n); }
    else if (kind === ev.LET && lane && this.hold[v]) { this.#let(v); Object.assign(this.cord[v], { kind: PLUCK, t: this.now }); }
    else if (kind === ev.STRAY && lane) this.#stray(v);
    else if (kind === ev.STAR) this.#light();
    else if (kind === ev.DARK) { this.sp = 0; this.spOn = false; }
    else if (kind === ev.GOT && POWERS[v] && this.powers.length < 3) this.#got(v);
    else if (kind === ev.CAST) this.powers.shift();
    else if (kind === ev.HURT && POWERS[v >> 3] && (v & 7) < this.lanes) this.hurt(POWERS[v >> 3], v & 7);
    else if (kind === ev.TAP) { this.deadHits = v; if (v <= 0) this.dead = -1; }
    else if (kind === ev.SCORE) { this.score = v; this.frac = 0; }
    else if (kind === ev.ROCK) this.rock = clamp(v, 0, ROCK_MAX);
    while (this.first < this.notes.length && this.notes[this.first].st) this.first++;
  }
}
export { HOPO, SP, SP_MS };
