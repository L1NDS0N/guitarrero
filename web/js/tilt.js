// Mexer o celular, o manche ou as setas: inclinar devagar ondula a nota segurada; um tranco quebra a garrafa. Não muda pontos.
// Contas puras; Tilt.java é igual, conferido por tests/tilt_test.mjs.
export const OFF = 0, LIGHT = 1, NORMAL = 2, STRONG = 3;     // quanto é preciso balançar
const PUSH = [Infinity, 6, 9, 14];                           // m/s² do tranco, já sem a gravidade e sem o estalo do dedo na tela
const G = 9.81;
export const FIRM = 0, EASY = 1, LOOSE = 2;                 // quanto é preciso inclinar
const DEAD = [0.07, 0.04, 0.03], FULL = [0.44, 0.23, 0.115]; // radianos: até onde é só a mão (4, 2,3 e 1,7 graus) e onde a corda chega ao máximo (25, 13 e 6,6)
const BACK = 350, REST = 400, ROUGH = 250;                   // ms: para o tranco voltar, para valer outro, e sem inclinação depois dele
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (dt, ms) => 1 - Math.exp(-dt / ms);

/** Eixos do aparelho -> eixos da tela. rot: 0, 90, 180 ou 270, como em screen.orientation.angle e em Display.getRotation. */
export const upright = (x, y, rot) => rot === 90 ? [-y, x] : rot === 180 ? [-x, -y] : rot === 270 ? [y, -x] : [x, y];

export class Tilt {
  constructor() { this.sense = NORMAL; this.lithe = LOOSE; this.keys = 0; this.sticks = [[0, 0], [0, 0]]; this.reset(); }
  /** seen: o sensor está falando. */
  reset() {
    Object.assign(this, { seen: false, t: 0, g: [0, 0, 0], q: [0, 0, 0], first: null, firstAt: 0, armed: true, quietAt: 0, roughAt: -1e9, rough: false, shaken: false });
    this.base = null; this.bend = 0; this.now = null;
  }

  /** Acelerômetro com a gravidade, em m/s², nos eixos da tela (x para a direita, y para cima, z para quem olha); t em ms. */
  move(x, y, z, t) {
    const dt = t - this.t, a = [x, y, z], g = this.g, q = this.q;
    this.t = t;
    if (!this.seen || dt < 0 || dt > 300) { this.g = a; this.q = [0, 0, 0]; this.first = null; this.seen = true; this.quietAt = t; return; }
    const trust = Math.max(0.05, 1 - Math.abs(Math.hypot(x, y, z) - G) / 2), slow = ease(dt, 90) * trust, quick = ease(dt, 35);      // no meio do tranco o sensor não diz onde é embaixo
    for (let i = 0; i < 3; i++) { g[i] += (a[i] - g[i]) * slow; q[i] += (a[i] - g[i] - q[i]) * quick; }
    const f = Math.hypot(...q), push = PUSH[this.sense];
    if (f >= push * 0.6) this.roughAt = t;
    this.rough = t - this.roughAt < ROUGH;
    if (f >= push / 2) this.quietAt = t;
    if (t - this.quietAt >= REST) this.armed = true;
    if (f < push) return;
    const p = this.first, turn = p && t - this.firstAt <= BACK ? (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (Math.hypot(...p) * f) : 1;
    if (turn < -0.5) { if (this.armed) this.shaken = true; this.armed = false; this.first = null; }      // foi e voltou: é tranco. Girar o aparelho vai e fica
    else if (turn > 0.5 || !p) { this.first = [...q]; this.firstAt = t; }
  }
  /** Houve um tranco desde a última pergunta? */
  take() { const s = this.shaken; this.shaken = false; return s; }

  /** Manche k (0 esquerdo, 1 direito), de -1 a 1. */
  stick(k, x, y) { this.sticks[k] = [x, y]; }
  /** Seta: dir -1 esquerda, 1 direita. */
  arrow(dir, down) { const b = dir < 0 ? 1 : 2; this.keys = down ? this.keys | b : this.keys & ~b; }

  /** Quanto o lado direito da tela desceu, em radianos; vale com o aparelho em pé ou deitado no colo. */
  get lean() { const g = this.g, n = Math.hypot(...g); return n < 1 ? 0 : Math.asin(clamp(-g[0] / n, -1, 1)); }

  /** A cada quadro. holding: há nota longa na mão; taken: a meia-lua ou a lua cheia está pedindo o manche (#22). -> de -1 a 1, quanto a corda ondula. */
  step(now, holding, taken = false) {
    const dt = this.now === null ? 0 : clamp(now - this.now, 0, 100);
    this.now = now;
    let to = 0;
    if (!holding) this.base = null;
    else {
      if (this.base === null && this.seen) this.base = this.lean;      // cada pessoa segura de um jeito: conta de como estava quando a nota começou
      if (this.seen && this.sense && !this.rough) { const d = this.lean - this.base, dead = DEAD[this.lithe]; to = Math.sign(d) * clamp((Math.abs(d) - dead) / (FULL[this.lithe] - dead), 0, 1); }
      const key = (this.keys >> 1) - (this.keys & 1);
      if (key) to = key;
      if (!taken) for (const [x, y] of this.sticks) { const r = clamp((Math.hypot(x, y) - 0.25) / 0.65, 0, 1); if (r > Math.abs(to)) to = x < 0 ? -r : r; }
    }
    this.bend += (to - this.bend) * ease(dt, 50);
    if (Math.abs(this.bend) < 0.01 && !to) this.bend = 0;
    return this.bend;
  }
}
/** O desenho da ondulação: para o lado, em pontos da esteira. t em ms; q: 0 nos alvos, 1 no fundo. */
export const sway = (bend, t, q) => bend * Math.sin(Math.PI * q) * (10 + 8 * Math.sin(4 * Math.PI * q + t / 80));
