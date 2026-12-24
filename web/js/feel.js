// "Jogar sem ouvir": a batida e o erro viram luz na borda, palavra na tela e vibração. Igual a Feel.java.
import { W, H } from './art.js';
import { text } from './view.js';

const GAP = 334, LIFE = 320, WORD = 900;                    // no máximo 3 pulsos por segundo (fotossensibilidade)

export class Feel {
  on = false;
  constructor(buzz) { this.buzz = buzz; this.reset(); }
  reset() { this.beat = -1; this.at = this.missAt = -1e9; this.strong = false; this.quiet = -1e9; }

  /** i: batida atual; ms: quando ela cai; bar: começo de compasso. */
  step(i, ms, bar, now) {
    if (!this.on || i === this.beat) return;
    this.beat = i;
    if (now < ms || now - ms > 150 || ms - this.at < GAP) return;       // atrasada (volta da pausa) ou rápida demais
    this.at = ms; this.strong = bar;
    if (now >= this.quiet) this.buzz(bar ? 45 : 22, bar ? 0.8 : 0.4);
  }
  miss(now) {
    if (!this.on) return;
    this.missAt = now;
    if (now >= this.quiet) { this.quiet = now + 260; this.buzz(200, 1); }
  }

  /** 0 a 1: força da luz na borda. */
  light(now) { const k = 1 - (now - this.at) / LIFE; return !this.on || k < 0 || k > 1 ? 0 : k * (this.strong ? 1 : 0.55); }
  draw(c, now, star) {
    const k = this.light(now) * 0.7, rgb = star ? '90,190,255' : '255,170,60';
    if (k > 0) for (const [x0, y0, x1, y1] of [[0, 0, 46, 0], [W, 0, W - 46, 0], [0, 0, 0, 30], [0, H, 0, H - 30]]) {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, `rgba(${rgb},${k})`); g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || W, Math.abs(y1 - y0) || H);
    }
    const a = now - this.missAt;
    if (this.on && a >= 0 && a < WORD) { c.globalAlpha = Math.min(1, (WORD - a) / 250); text(c, 'IUUUH!', 118, 168, 30, '#ff8a6a', 'center', 'Sancreek'); c.globalAlpha = 1; }
  }
}
