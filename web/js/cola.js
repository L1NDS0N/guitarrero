// O dedo no adesivo (#206, #208): onde ele está, quem foi tocado, e arrastar, girar e esticar. Só contas; Cola.java é igual, por roteiro em tests/oficina_test.mjs.
// Tudo em pontos da folha da peça (PIECES, em pintor.js), com y para baixo. Um adesivo é [bicho, x, y, tamanho, giro], como em oficina.js.
import { PIECES } from './pintor.js';

const RAY = 110, RAD = Math.PI / 180;                        // pontos por raio nos relevos
const ROOM = { p: [2.5, 2.3], c: [2.6, 1.95] };             // em raios: o que sobra entre os botões e o pisante, e a tela do alto-falante
/** O maior tamanho em que o bicho cabe no meio da peça. */
export const fit = (kind, b) => Math.min(100, Math.floor(100 * Math.min(ROOM[kind][0] * RAY / b.w, ROOM[kind][1] * RAY / b.h)));
const mid = (kind, a) => { const p = PIECES[kind]; return [p.x + p.cx + a[1] / 100 * p.r, p.y + p.cy - a[2] / 100 * p.r]; };
const half = (kind, b, a) => { const k = PIECES[kind].r / RAY / 200 * a[3]; return [b.w * k, b.h * k]; };
/** Os quatro cantos, do alto à esquerda, como o relógio. O terceiro é o que estica. */
export function corners(kind, b, a) {
  const [X, Y] = mid(kind, a), [w, h] = half(kind, b, a), c = Math.cos(a[4] * RAD), s = Math.sin(a[4] * RAD);
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([u, v]) => [X + u * c - v * s, Y + u * s + v * c]);
}
/** Quem está debaixo do dedo: primeiro o escolhido, depois do de cima para o de baixo; -1: ninguém. beasts: o bicho de cada um. */
export function hit(kind, beasts, list, now, x, y) {
  const on = i => { const a = list[i]; if (!a) return false; const [X, Y] = mid(kind, a), [w, h] = half(kind, beasts[i], a), c = Math.cos(a[4] * RAD), s = Math.sin(a[4] * RAD), u = x - X, v = y - Y; return Math.abs(u * c + v * s) < w && Math.abs(v * c - u * s) < h; };
  if (on(now)) return now;
  for (let i = list.length - 1; i >= 0; i--) if (on(i)) return i;
  return -1;
}
const span = ([a, b]) => [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.atan2(b[1] - a[1], b[0] - a[0])];
/** Pega o adesivo. at: um dedo, ou dois; pull: pelo canto que estica. */
export function grab(kind, a, at, pull = false) {
  const m = mid(kind, a), two = at.length > 1, c = two ? [(at[0][0] + at[1][0]) / 2, (at[0][1] + at[1][1]) / 2] : at[0];
  return { two, pull: !two && pull, dx: c[0] - m[0], dy: c[1] - m[1], span: two ? span(at) : span([m, at[0]]), a: [...a] };
}
/** Os dedos andaram: [x, y, tamanho, giro], que within, em oficina.js, põe nos limites. */
export function drag(kind, g, at) {
  const p = PIECES[kind], [, x, y, size, turn] = g.a, c = g.two ? [(at[0][0] + at[1][0]) / 2, (at[0][1] + at[1][1]) / 2] : at[0];
  const now = g.two ? span(at) : g.pull ? span([mid(kind, g.a), at[0]]) : null, k = now ? now[0] / Math.max(4, g.span[0]) : 1, r = now ? (now[1] - g.span[1]) / RAD : 0;
  return [g.pull ? x : Math.round((c[0] - g.dx - p.x - p.cx) / p.r * 100), g.pull ? y : Math.round((p.y + p.cy - c[1] + g.dy) / p.r * 100), Math.round(size * k), Math.round(turn + r)];
}
