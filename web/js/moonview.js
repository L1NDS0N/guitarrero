// Desenho das luas do manche (moons.js): deitada na esteira, no lugar do pino, e de frente ao lado dela, na hora do giro. Igual a MoonView.java.
import { spr, turn, glow } from './art.js';
import { FULL } from './moons.js';

export const SIZE = 78;                                     // tamanho de frente
const RIM = 0.394, SHOW = 700, BIG = 1.4;                             // raio da corda na largura do desenho; quanto dura o brilho de quem acertou; BIG: quanto a da esteira passa de um pino
let img = null, calm = false;
export const still = on => { calm = on; if (!img) { img = new Image(); img.src = 'assets/luas.webp'; } };      // on: "Menos movimento"
const span = kind => kind === FULL ? 2 * Math.PI : Math.PI;

const moon = (c, i, x, y, w) => { if (img?.complete && img.naturalWidth) c.drawImage(img, i * 256, 0, 256, i < 2 ? 192 : 256, x - w / 2, y - w * (i < 2 ? 0.492 : 0.54), w, w * (i < 2 ? 0.75 : 1)); };
/** Brasa pela corda da beira, do alto até end (radianos; negativo: para o outro lado), com o rastro tail para trás. flat: deitada. */
export function ember(c, x, y, w, flat, end, tail, blue, a) {
  const rx = w * RIM, ry = rx * (flat ? 0.5 : 0.94), n = 9, s = Math.sign(end) || 1, at = q => [x + Math.sin(q) * rx, y - Math.cos(q) * ry];
  c.globalCompositeOperation = 'lighter';
  for (let j = n; j >= 0; j--) {
    const q = end - s * Math.min(Math.abs(end), tail) * j / n, k = 1 - j / (n + 1), [px, py] = at(q);
    glow(c, px, py, w * (0.10 + 0.10 * k), blue ? '90,190,255' : j < 3 ? '255,190,90' : '255,110,30', a * (0.25 + 0.6 * k));
  }
  const [px, py] = at(end), z = w * 0.13;
  c.globalAlpha = a; spr(c, 'SPARK', px - z / 2, py - z / 2, z, z); c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  return [px, py];
}
/** O gesto mostrado: um cometa em volta; parado, um risco com a seta na ponta. */
function hint(c, kind, x, y, w, flat, now, blue, a) {
  const all = span(kind);
  if (!calm) { const k = now / (kind === FULL ? 1300 : 900) % 1; ember(c, x, y, w, flat, all * Math.min(1, k * 1.25), 1.5, blue, a * Math.min(1, (1 - k) * 5)); return; }
  const end = kind === FULL ? all * 0.94 : all, [px, py] = ember(c, x, y, w, flat, end, all, blue, a);
  c.globalAlpha = a; turn(c, 'ARROW_R', px, py, w * 0.34, w * 0.17, end); c.globalAlpha = 1;
}

/** Na esteira, no lugar do pino: (x, y) é o centro da base. */
export function moonNote(c, kind, x, y, w, now, col, blue, a) {
  w *= BIG;
  c.globalCompositeOperation = 'lighter'; glow(c, x, y, w * 0.75, col, 0.5 * a); glow(c, x, y - w * 0.04, w * (calm ? 0.8 : 0.78 + 0.08 * Math.sin(now / 130)), '225,235,255', 0.55 * a); c.globalCompositeOperation = 'source-over';       // a cor da pista, e o luar
  c.globalAlpha = a; moon(c, kind - 1, x, y, w); c.globalAlpha = 1;
  if (w > 18) hint(c, kind, x, y - w * 0.04, w, true, now, blue, a);
}

/** No toque, em volta do próprio botão: o caminho do dedo e, com a nota na mão, quanto já foi. */
export function around(c, m, n, x, y, r, now, blue) {
  const w = r * 1.12 / RIM, part = m.hand?.n === n ? m.part : 0;
  if (part > 0.08) ember(c, x, y, w, false, (m.spun < 0 ? -1 : 1) * part * span(n.moon), 7, blue, 1); else hint(c, n.moon, x, y, w, false, now, blue, 1);
}

/** De frente, ao lado da esteira, para não cobrir as notas: o giro que falta e, quando vale, o brilho. sideX(nota): onde fica; from: de onde sai. */
export function drawMoons(c, m, now, place, blue) {
  const h = m.hand, won = m.won && now - m.won.t < SHOW ? m.won : null;
  if (won) {
    const k = Math.max(0, (now - won.t) / SHOW), [x, y] = place(won.m.n), w = SIZE * (calm ? 1 : 1 + 0.35 * k), a = (1 - k) ** 1.2;
    c.globalCompositeOperation = 'lighter'; glow(c, x, y, w * 0.95, blue ? '90,190,255' : '255,170,70', 0.8 * a); c.globalCompositeOperation = 'source-over';
    c.globalAlpha = a; moon(c, won.m.kind + 1, x, y, w); c.globalAlpha = 1;
    ember(c, x, y, w, false, 2 * Math.PI, 2 * Math.PI, blue, a);
    if (!calm) for (let i = 0; i < 8; i++) { const q = i * 2.4, r = w * (0.4 + 0.5 * k), z = 9 * (1 - k) + 1; c.globalAlpha = a; spr(c, 'SPARK', x + Math.cos(q) * r - z / 2, y + Math.sin(q) * r - z / 2 + 22 * k * k, z, z); c.globalAlpha = 1; }
  }
  if (!h) return;
  const [x, y] = place(h.n), a = Math.min(1, (now - h.n.ms + 140) / 160);
  if (a <= 0) return;
  c.globalAlpha = a; moon(c, h.kind + 1, x, y, SIZE); c.globalAlpha = 1;
  if (m.part > 0.08) ember(c, x, y, SIZE, false, Math.sign(m.spun || 1) * m.part * span(h.kind), 7, blue, a);
  else hint(c, h.kind, x, y, SIZE, false, now, blue, a);
}
