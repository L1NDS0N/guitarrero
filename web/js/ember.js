// Luz de fogueira: o clarão com faísca e fumacinha, e o gesto que aponta para onde o dedo vai. Serve a qualquer figura da esteira. Igual a Ember.java.
import { bit, spr } from './art.js';

export const BEAT = 720;                                    // ms de um gesto inteiro
const TAU = Math.PI * 2, part = v => v - Math.floor(v), clamp = v => Math.min(1, Math.max(0, v));

/** O gesto, de 0 (parada) a 1 (no fim do caminho): espera, vai depressa, segura e volta sem pressa. */
export function push(now) {
  const t = part(now / BEAT), ease = k => 1 - (1 - clamp(k)) ** 3, back = clamp((t - 0.62) / 0.38);
  return ease((t - 0.08) / 0.32) * (1 - back * back * (3 - 2 * back));
}
/** Faísca i do gesto: [quanto andou na direção, quanto subiu, tamanho], de 0 a 1. Sai quando a figura arranca. */
export function spark(now, i) {
  const t = clamp((part(now / BEAT) - 0.14 - i * 0.07) / 0.5);
  return [t * (0.75 + i * 0.2), 0.5 * Math.sin(i * 2.4 + 1) * t + 0.35 * t * t, t > 0 && t < 1 ? (1 - t) * (1 - i * 0.12) : 0];
}
/** Brasa i que sobe do fogo: [para o lado, para cima, tamanho]. */
export function rise(now, i) {
  const t = part(now / 1100 + i * 0.37);
  return [Math.sin(i * 2.4 + t * 3) * (0.35 + 0.3 * t), t, Math.sin(Math.PI * t) * (1 - 0.5 * t)];
}
/** Fogo não brilha por igual. */
export const flicker = now => 0.86 + 0.09 * Math.sin(now / 90) + 0.05 * Math.sin(now / 37);

const lit = (c, f) => { c.globalCompositeOperation = 'lighter'; f(); c.globalCompositeOperation = 'source-over'; };
const dot = (c, id, x, y, r) => bit(c, id, x - r, y - r, r * 2, r * 2);

/** Clarão de raio r. blue: chama azul; still: parado, sem faísca nem fumaça; n: quantas faíscas. */
export function fire(c, x, y, r, now, { blue = false, still = false, a = 1, n = 3 } = {}) {
  const f = blue ? '_SP' : '', was = c.globalAlpha;
  if (!still && n) for (let i = 0; i < 2; i++) { const [u, v, z] = rise(now * 0.6, i + 5); c.globalAlpha = was * a * 0.30 * z; dot(c, 'PUFF', x + u * r * 0.6, y - (0.35 + v) * r, r * (0.25 + 0.3 * v)); }
  lit(c, () => {
    c.globalAlpha = was * a * (still ? 0.9 : flicker(now)); dot(c, `EMBER${f}`, x, y, r);
    if (!still) for (let i = 0; i < n; i++) { const [u, v, z] = rise(now, i); c.globalAlpha = was * a * Math.min(1, z * 1.4); dot(c, `FAISCA${f}`, x + u * r * 0.8, y - v * r, 1 + r * 0.07 * z); }
  });
  c.globalAlpha = was;
}

/** O que aponta: fio de fogo e fuligem em volta (halo, com a direção em ang) e, de perto (near), a faísca que corre na frente e a fumacinha que fica. Devolve quanto a figura andou. */
export function aim(c, x, y, r, ang, now, { halo = 'HALO_R', blue = false, still = false, near = true, a = 1 } = {}) {
  const f = blue ? '_SP' : '', dx = Math.cos(ang), dy = Math.sin(ang), go = still ? 0 : push(now) * r * 0.55, ox = dx * go, oy = dy * go, was = c.globalAlpha;
  if (near && !still) {
    const t = part(now / BEAT), z = clamp((t - 0.2) / 0.7);
    if (z > 0 && z < 1) { c.globalAlpha = was * a * 0.6 * Math.sin(Math.PI * z); dot(c, 'PUFF', x - dx * r * (0.9 + 0.25 * z), y - dy * r * (0.9 + 0.25 * z) - r * 0.4 * z, r * (0.28 + 0.3 * z)); }
  }
  c.globalAlpha = was * a * (still ? 1 : flicker(now));
  c.save(); c.translate(x + ox, y + oy); c.rotate(ang); bit(c, halo + f, -r * 1.5, -r * 0.75, r * 3, r * 1.5); c.restore();
  if (near && !still) lit(c, () => {
    c.globalAlpha = was * a * 0.75 * push(now); dot(c, `EMBER${f}`, x + ox + dx * r * 0.7, y + oy + dy * r * 0.7, r * 0.8);      // a ponta esquenta quando arranca
    for (let i = 0; i < 4; i++) {
      const [d, v, z] = spark(now, i);
      if (!z) continue;
      c.globalAlpha = was * a * Math.min(1, z * 1.6);
      const q = r * (0.7 + d * 1.1), w = r * v * 0.7;
      dot(c, `FAISCA${f}`, x + dx * q + dy * w, y + dy * q - Math.abs(dx) * w, 1 + r * 0.24 * z);
    }
  });
  c.globalAlpha = was;
  return [ox, oy];
}

/** Chama azul por trás da plaquinha da garrafa. */
export function plate(c, x, y, w, now, still) {
  fire(c, x + w / 2, y + 6, w * 0.75, now, { blue: true, still, a: 0.8 });
  lit(c, () => { for (let i = 0; i < 4; i++) { const h = w * (i % 3 ? 0.62 : 0.46); spr(c, `FLAME_SP${still ? i * 2 : Math.floor(Math.abs(now) / 80 + i * 3) & 7}`, x + w * (0.02 + i * 0.235), y + 8 - h, w * 0.26, h); } });
}
/** Punhado de faíscas que se espalha; k vai de 0 a 1. */
export function burst(c, x, y, r, k, blue = false) {
  if (k <= 0 || k >= 1) return;
  const was = c.globalAlpha;
  lit(c, () => {
    c.globalAlpha = was * (1 - k); dot(c, blue ? 'EMBER_SP' : 'EMBER', x, y, r * (0.7 + 0.3 * k));
    for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + 0.3 * Math.sin(i * 7), d = r * (0.35 + (0.55 + 0.2 * (i % 3)) * (1 - (1 - k) ** 2)); dot(c, blue ? 'FAISCA_SP' : 'FAISCA', x + Math.cos(a) * d, y + Math.sin(a) * d + r * 0.35 * k * k, 1 + r * 0.06 * (1 - k)); }
  });
  c.globalAlpha = was;
}
