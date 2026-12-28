// Desenho da esteira de bateria (kit.js): as peças que vêm vindo e a faixa do bumbo. Igual a KitView.java; folha de tools/drums.py.
import { H, glow, side, spr, tall, W } from './art.js';
import { fire } from './ember.js';
import { SP } from './game.js';
import { PIECES } from './kit.js';

export const COLS = 4;                                       // pistas das peças; o bumbo atravessa todas
const NOTE = 0, BLUE = 192, BAR = 640, BAR_BLUE = 768, TROUGH = 896, BIG = 1.2;      // linhas da folha; largura do desenho da peça, com a sombra, em pistas
let img = null;
/** Chamado ao começar uma partida de bateria: quem não toca bateria não baixa a folha. */
export const load = () => { if (!img) { img = new Image(); img.src = 'assets/bateria.webp'; } };
const bit = (c, x, y, w, h, dx, dy, dw, dh) => { if (img?.complete && img.naturalWidth) c.drawImage(img, x, y, w, h, dx, dy, dw, dh); };
/** Peça l em pé na madeira: (x, y) é o centro da base. */
const piece = (c, l, row, x, y, w) => bit(c, (l - 1) * 256, row, 256, 192, x - w / 2, y - w * 0.492, w, w * 0.75);
/** A faixa do bumbo, com o meio em y e half de cada lado. */
const bar = (c, row, x, y, half) => { const w = half * 2 * 1024 / 996; bit(c, 0, row, 1024, 128, x - w / 2, y - w * 0.062, w, w * 0.12); };
/** O cocho onde o bumbo cai: mais alto que a faixa, para aparecer entre os alvos. */
const trough = (c, x, y, half) => { const w = half * 2 * 1024 / 996, h = w * 0.185; bit(c, 0, TROUGH, 1024, 128, x - w / 2, y - h * 0.48, w, h); };

/** v: o que a esteira já calculou (view.js): { now, appr, lw, zNear, zFar, zAt, yAt, trap, pin, flame, still, COLOR, SY }. */
export function drawKit(c, p, v) {
  const { now, lw, SY, COLOR } = v, half = lw * COLS / 2, mid = l => (l - 2.5) * lw, k = Math.min(1, p.flame[0] / 220);
  for (let l = 1; l < COLS; l++) v.trap(l * lw - half - 0.8, l * lw - half + 0.8, v.zNear, v.zFar, 'rgba(214,170,120,.44)');
  trough(c, W / 2, SY, half);
  if (p.held & 1) { c.save(); c.translate(W / 2, SY); c.scale(half * 1.15 / 20, 1); c.globalCompositeOperation = 'lighter'; glow(c, 0, 0, 20, COLOR[0], 0.55); c.restore(); }
  for (let l = 1; l <= COLS; l++) {
    const down = p.held >> l & 1;
    if (down) v.trap(mid(l) - lw * 0.44, mid(l) + lw * 0.44, 1, 2.1, `rgba(${COLOR[l]},.22)`);
    v.pin(c, `${down ? 'TARGET_ON' : 'TARGET'}${l}`, W / 2 + mid(l), SY, lw * 1.14);
  }
  const zOf = n => v.zAt((n.ms - now) / v.appr);
  let end = p.first;
  while (end < p.notes.length && zOf(p.notes[end]) <= v.zFar) end++;
  for (let i = end - 1; i >= p.first; i--) {                // de trás para a frente
    const o = p.notes[i], z = zOf(o), y = v.yAt(z), dead = o.st === 2, star = o.flags & SP && !dead;
    if (o.st === 1 || z < v.zNear) continue;
    c.globalAlpha = dead ? 0.35 : Math.min(1, (v.zFar - z) * 1.6);
    if (o.mask & 1) {
      bar(c, p.spOn ? BAR_BLUE : BAR, W / 2, y - 5 / z, half / z);
      if (star) for (const s of [-1, 1]) fire(c, W / 2 + s * half * 0.86 / z, y - 5 / z, lw * 0.5 / z, now + i * 300, { blue: true, still: v.still, n: 0, a: 0.8 });
    }
    for (let l = 1; l <= COLS; l++) if (o.mask >> l & 1) {
      const x = W / 2 + mid(l) / z, w = lw * BIG / z;
      if (star) fire(c, x, y - w * 0.05, w * 0.8, now + i * 300, { blue: true, still: v.still, n: 0, a: 0.8 });      // enche a garrafa: já vem com a chama azul
      piece(c, l, p.spOn ? BLUE : NOTE, x, y, w);
    }
    c.globalAlpha = 1;
  }
  if (k > 0) {                                              // bumbada: a faixa inteira acende e dá um tranco para cima
    const up = (300 - p.flame[0]) / 300, h = lw * 0.8 * (0.5 + 0.5 * k);
    c.save(); c.globalCompositeOperation = 'lighter'; c.translate(W / 2, SY - 4); c.scale(half * 1.35 / 34, 1); glow(c, 0, 0, 34, p.spOn ? '90,190,255' : COLOR[0], 0.7 * k); c.restore();
    c.globalAlpha = 1 - up; bar(c, p.spOn ? BAR_BLUE : BAR, W / 2, SY - 5 - 16 * up, half * (1 + 0.12 * up));
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.8 * k;
    for (let s = -2; s <= 2; s++) spr(c, `FLAME${p.spOn ? '_SP' : ''}${(now / 42 + s * 3 + 6 | 0) & 7}`, W / 2 + s * half * 0.42 - lw * 0.3, SY - h + 5, lw * 0.6, h);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  }
}

/** Embaixo da esteira: em pé, os dois bumbos; no comecinho, o nome de cada peça, e com teclado a tecla dela também. text: de view.js. */
export function drawNames(c, p, now, lw, keys, text, SY) {
  const up = tall(), far = up ? W / 2 - 92 : lw * COLS / 2 + Math.min(58, side() + 48), y = up ? H - 26 : H - 52, on = p.held & 1, r = (on ? 0.93 : 1) * 56.5;
  if (up && !keys) for (const s of [-1, 1]) {
    c.globalAlpha = on ? 1 : 0.92; bit(c, 1024, 384, 256, 256, W / 2 + s * far - r, H - 62 - r * 1.05, r * 2, r * 2); c.globalAlpha = 1;
  }
  if (now >= 6000) return;
  for (let l = 1; l <= COLS; l++) { const x = W / 2 + (l - 2.5) * lw; text(c, PIECES[l], x, SY + 22, 15, '#ffe6b0', 'center'); if (keys) text(c, keys[l], x, SY + 42, 15, '#ffd36a', 'center'); }
  for (const s of keys ? [-1] : [-1, 1]) { text(c, PIECES[0], W / 2 + s * far, y, 15, '#ffe6b0', 'center'); if (keys) text(c, keys[0], W / 2 + s * far, y + 20, 15, '#ffd36a', 'center'); }
}
