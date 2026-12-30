// O comando que quebra a garrafa, embaixo do DALE, para o que está na mão: SACODE no celular, ESPAÇO no teclado, o botão no controle. Igual a Cue.java.
import { W, H, side, tall } from './art.js';
import { text, raised } from './view.js';
import { DALE_Y } from './hud.js';
import { SP_MIN } from './game.js';

/** Dá para quebrar a garrafa agora (no duelo, soltar o feitiço). */
export const ready = p => p.mode === 'duelo' ? p.powers.length > 0 : p.sp >= SP_MIN && !p.spOn;
/** A garrafa pronta treme um pouco, descansa e treme de novo: de -1 a 1. */
export const quiver = now => { const k = Math.abs(now) % 1800 / 540; return k < 1 ? Math.sin(Math.PI * k) * Math.sin(now / 26) : 0; };

function box(c, x, y, w, h, r, color) {                      // cantos cortados
  c.fillStyle = color; c.beginPath();
  for (const [u, v] of [[r, 0], [w - r, 0], [w, r], [w, h - r], [w - r, h], [r, h], [0, h - r], [0, r]]) c.lineTo(x + u, y + v);
  c.fill();
}
function phone(c, x, y, now, still) {                       // o celular balançando, com os riscos do vaivém
  c.save(); c.translate(x, y);
  if (!still) c.rotate(Math.sin(now / 75) * 0.3);
  box(c, -13, -8, 26, 16, 2, '#140806'); box(c, -12, -7, 24, 14, 1.6, '#ffe6b0'); c.fillStyle = '#3a6ea8'; c.fillRect(-8.5, -5.2, 17, 10.4);
  c.fillStyle = '#140806'; c.beginPath(); c.arc(10.2, 0, 1, 0, Math.PI * 2); c.fill();
  c.restore();
  c.lineWidth = 1.8; c.strokeStyle = '#aee8ff'; c.lineCap = 'round';
  for (const s of [0, Math.PI]) { c.beginPath(); c.arc(x, y, 17, s - 0.5, s + 0.5); c.stroke(); }
  c.lineCap = 'butt';
}
/** by: 'sacode', 'toque', 'tecla' ou 'botao'. now: relógio da partida; still: menos movimento. */
export function drawCue(c, p, by, now, still) {
  if (!ready(p)) return;
  const up = tall(), few = raised(), x = W + side() - (up ? 44 : few ? 124 : p.mode === 'duelo' ? 56 : 80), y = up ? H - DALE_Y + 24 : few ? 162 : p.mode === 'duelo' ? 180 : 211;      // embaixo da plaquinha, fora da esteira
  if (by === 'sacode') { phone(c, x - 33, y, now, still); text(c, 'SACODE!', x - 12, y, 15, '#ffe6b0'); }
  else if (by === 'toque') text(c, 'TOQUE!', x, y, 15, '#ffe6b0', 'center');
  else {
    const key = by === 'tecla', w = key ? 66 : 60, r = key ? 3 : 6;
    box(c, x - w / 2 - 1.2, y - 10.2, w + 2.4, 22.4, r, '#140806'); box(c, x - w / 2, y - 9, w, 20, r, '#8a6a4c'); box(c, x - w / 2, y - 9, w, 17, r, '#ffe6b0');
    c.font = '13px "Germania One"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2a1510'; c.fillText(key ? 'ESPAÇO' : 'SELECT', x, y);
  }
}
