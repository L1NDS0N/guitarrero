// O que se sente e se vê na batida: vibração (de fábrica) e luzes (opção), com a palavra do erro escrita. Igual a Feel.java.
import { W, H, tall } from './art.js';
import { text } from './view.js';
import { SP_MAX } from './game.js';
import { SNAP } from './strings.js';

const GAP = 334, LIFE = 320, WORD = 900;                    // no máximo 3 pulsos por segundo (fotossensibilidade)
export const HUM = 0.2;                                     // força do zumbido; abaixo de 0,3 o aparelho sem controle de força vibra picotado

export class Feel {
  on = true; hum = true; lights = false;                    // vibração, zumbido no modo azul, luzes
  constructor(buzz) { this.buzz = buzz; this.reset(); }
  reset() {
    this.beat = -1; this.at = this.missAt = -1e9; this.strong = false;
    this.quiet = this.until = -1e9; this.rank = 0; this.second = 0;
    this.star = false; this.mult = 1; this.sp = 0; this.snap = this.pull = this.big = -1e9; this.humming = 0;
  }

  /** rank: vibração fraca não corta uma mais forte que ainda não acabou. */
  tap(ms, force, rank, now) {
    if (!this.on || now < this.until && rank < this.rank) return;
    this.until = now + ms; this.rank = rank; this.humming = 0;       // corta o zumbido, que volta em seguida
    this.buzz(ms, force);
  }
  /** Acabou, pausou ou saiu: nada de zumbido esquecido. */
  stop() { this.second = 0; if (this.humming) { this.humming = 0; this.buzz(0, 0); } }

  /** i: batida atual; ms: quando ela cai; bar: começo de compasso; p: a partida. */
  step(i, ms, bar, now, p) {
    if (p) this.#watch(now, p);
    if (i !== this.beat) {
      this.beat = i;
      if (now >= ms && now - ms <= 150 && ms - this.at >= GAP) {      // senão, atrasada (volta da pausa) ou rápida demais
        this.at = ms; this.strong = bar;
        if (now >= this.quiet) this.tap(bar ? 45 : 22, bar ? 0.8 : 0.4, 1, now);
      }
    }
    if (this.second && now >= this.second) { this.second = 0; this.tap(30, 0.8, 3, now); }
    if (this.on && this.hum && this.star && now >= this.until && now >= this.humming - 100) { this.humming = now + 600; this.buzz(600, HUM); }
  }
  // Do mais forte ao mais fraco: corda arrebentada, garrafa, cachaça ganha ou multiplicador, combinação grande, arrastar, batida
  #watch(now, p) {
    const mult = p.spOn ? p.mult / 2 : p.mult, snap = p.cord.reduce((a, c) => c.kind === SNAP ? Math.max(a, c.t) : a, -1e9);
    if (snap > this.snap) this.tap(320, 1, 6, now);
    if (p.spOn && !this.star) this.tap(260, 1, 5, now);
    if (!p.spOn && this.star) this.stop();
    this.star = p.spOn;
    if (mult > this.mult || p.sp - this.sp >= SP_MAX / 8) { this.tap(30, 0.8, 3, now); this.second = now + 110; }
    if (p.bigAt > this.big) this.tap(60, 1, 3, now); else if (p.pulled > this.pull) this.tap(18, 0.7, 2, now);
    this.snap = snap; this.mult = mult; this.sp = p.sp; this.big = p.bigAt; this.pull = p.pulled;
  }
  miss(now) {
    this.missAt = now;
    if (now >= this.quiet) { this.quiet = now + 260; this.tap(200, 1, 4, now); }
  }
  /** Perdeu o jogo. */
  fail(now) { this.stop(); this.tap(600, 1, 7, now); }

  /** 0 a 1: força da luz. */
  light(now) { const k = 1 - (now - this.at) / LIFE; return !this.lights || k < 0 || k > 1 ? 0 : k * (this.strong ? 1 : 0.55); }
  /** Clarão no horizonte do cenário (scene.c), 0xRRGGBB. rgb: [r, g, b] do acorde. */
  lamp(now, rgb) { const k = this.light(now); return rgb.reduce((a, v) => a << 8 | Math.round(v * k), 0); }
  draw(c, now, rgb) {
    const k = this.light(now) * 0.13;
    if (k > 0) for (const [x0, y0, x1, y1] of [[0, 0, 40, 0], [W, 0, W - 40, 0], [0, 0, 0, 24], [0, H, 0, H - 24]]) {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, `rgba(${rgb},${k})`); g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || W, Math.abs(y1 - y0) || H);
    }
    const a = now - this.missAt;
    if (this.lights && a >= 0 && a < WORD) { c.globalAlpha = Math.min(1, (WORD - a) / 250); text(c, 'IUUUH!', tall() ? W / 2 : 160, tall() ? H * 0.42 : 168, 30, '#ff8a6a', 'center', 'Sancreek'); c.globalAlpha = 1; }
  }
}
