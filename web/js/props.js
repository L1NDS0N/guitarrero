// As peças vivas da HUD: lenha e galo da balança, ouro da botija, Seu Zé no trapézio e cortina. Só decide; quem desenha é hud.js. Igual a Props.java.
import { ROCK_MAX, SP_MAX, SP_MIN } from './game.js';

export const WOOD = 0, FIRE = 1, EMBER = 2, COAL = 3;                                // o que há no prato
export const CALM = 0, PROUD = 1, SING = 2, LOW = 3;                                  // galo
export const ANGRY = 0, SULKY = 1, WARY = 2, HAPPY = 3, LIVELY = 4, LAUGH = 5;        // caras de Seu Zé
export const REST = 0, PULL = 1, OFFER = 2, SULK = 3;                                 // braço dele
export const LOWER = 1 / 3, UPPER = 0.62, LIGHT = 0.9;                                // as mesmas marcas do ponteiro
const SING_MS = 1400, SING_GAP = 20000, POUR = 900, FACE = 500, FALL = 520;
const SWING = [0.7, 0.8, 1.6, 3, 4, 4];                                               // graus do balanço em cada cara
const STEPS = [0, 50, 70, 85, 95];                                                    // ouro: os degraus das estrelas, pelas notas acertadas

/** Altura da nota na barra, de 0 a 1: raiz, para 100 ms e 300 ms não ficarem iguais. */
export const tall = ms => (Math.min(1000, Math.max(60, ms)) / 1000) ** 0.6;

export class Props {
  constructor() { this.reset(); }
  reset() {
    Object.assign(this, { t: null, lit: false, coal: false, fire: WOOD, logs: 3, cock: CALM, sangAt: -1e9, crow: false, gold: 0, coins: [], hits: 0, misses: 0, anger: 0, sp: 0, level: 0, pourAt: -1e9, face: SULKY, faceAt: -1e9, arm: SULK, swing: 0, phase: 0, drape: 0, needle: 0.5, out: false });
  }

  /** p: a partida; now: o relógio dela. calm: menos movimento. */
  step(now, p, calm = false) {
    const dt = this.t === null ? 0 : Math.min(100, Math.max(0, now - this.t)), r = p.rock / ROCK_MAX, ease = ms => 1 - Math.exp(-dt / ms);
    this.t = now;
    this.crow = false;
    this.needle += (r - this.needle) * ease(130);
    this.#scale(now, p, r);
    this.#jar(now, p);
    this.#ze(now, p, r, dt);
    this.swing += ((calm ? 0 : SWING[this.face]) - this.swing) * ease(900);
    this.phase += dt / 2500 * 2 * Math.PI;
    this.drape += (Math.min(1, Math.max(0, (LOWER - r) / LOWER)) - this.drape) * ease(400);
  }

  #scale(now, p, r) {
    if (!this.lit && r >= LIGHT) {
      this.lit = true;
      if (now - this.sangAt >= SING_GAP) { this.sangAt = now; this.crow = true; }
    }
    if (this.lit && r < LOWER) this.coal = true;
    if (this.coal && r >= LOWER) this.lit = this.coal = false;                         // lenha nova
    this.out = p.failed;
    this.fire = !this.lit ? WOOD : this.coal ? COAL : r > UPPER ? FIRE : EMBER;
    this.logs = Math.max(1, Math.ceil(r * 6));
    this.cock = now - this.sangAt < SING_MS ? SING : this.fire === FIRE ? PROUD : r < LOWER ? LOW : CALM;
  }

  #jar(now, p) {
    const share = p.notes.length ? p.hits * 100 / p.notes.length : 0;
    this.gold = p.hits ? STEPS.filter(s => share >= s).length : 0;
    this.coins = this.coins.filter(c => now - c.t < FALL && now >= c.t);
    if (p.hits > this.hits && this.coins.length < 3) this.coins.push({ t: now, size: p.mult >= 32 ? 2 : p.mult >= 8 ? 1 : 0, side: p.hits % 3 });
    this.hits = p.hits;
  }

  #ze(now, p, r, dt) {
    if (p.sp > this.sp && !p.spOn) this.pourAt = now;
    this.sp = p.sp;
    this.level += (p.sp / SP_MAX - this.level) * (1 - Math.exp(-dt / 260));
    this.anger = Math.min(1, Math.max(0, this.anger - dt / 5000) + (p.misses - this.misses) * 0.34);
    this.misses = p.misses;
    const pour = now - this.pourAt < POUR;
    const want = p.spOn || (p.sp >= SP_MAX && !pour) ? LAUGH : pour ? LIVELY : this.anger > 0.6 ? ANGRY : p.sp >= SP_MIN || (p.combo >= 30 && r > 0.5) ? HAPPY : p.combo >= 10 ? WARY : SULKY;
    if (want !== this.face && (now - this.faceAt >= FACE || want === LIVELY)) { this.face = want; this.faceAt = now; }
    this.arm = this.face === LAUGH ? OFFER : pour ? PULL : this.face <= SULKY ? SULK : REST;
  }

  /** Quanto a cachaça brilha, 0 a 1: só depois que já dá para usar. */
  glow(p) { return p.spOn ? 0.35 + 0.65 * this.level : p.sp < SP_MIN ? 0 : 0.3 + 0.7 * Math.min(1, Math.max(0, this.level * 2 - 1)); }
}
/** Queda da moeda, de 0 a 1. */
export const drop = (c, now) => Math.min(1, Math.max(0, (now - c.t) / FALL)) ** 1.7;
