// Desenho das manobras do manche (tricks.js): a flecha no pino, a nota longa que entorta para o lado pedido e, ao lado da esteira, o manche fazendo o gesto. Igual a MoveView.java.
import { spr, glow } from './art.js';
import { aim, push } from './ember.js';
import { ember, SIZE } from './moonview.js';
import { LEAN, PUMP, FLICK, WIDE, SHOW } from './tricks.js';

const TIP = { [LEAN]: 'Empurre o manche para o lado da nota!', [PUMP]: 'Manche para lá e para cá, no ritmo!', [FLICK]: 'Aperte e empurre o manche!', [WIDE]: 'Os dois manches para fora!' }, told = new Set();
const GLOW = 700, FADE = 260;                               // quanto dura o brilho de quem acertou, e a marca de quem errou
/** Como se faz, uma vez por visita, quando a primeira de cada tipo vem chegando; ou null. */
export function tip(m, now) {
  const x = m.next;
  if (!x || told.has(x.kind) || now < x.n.ms - SHOW) return null;
  told.add(x.kind);
  return TIP[x.kind];
}

/** Para onde a pista l pede: nos dois manches, a da esquerda vai para a esquerda e a outra, para a direita. */
const toward = (m, l) => m.dir || (m.n.mask >> l + 1 ? -1 : 1);
const point = (c, x, y, r, d, now, o) => { const [ox] = aim(c, x, y, r, d < 0 ? Math.PI : 0, now, o); spr(c, d < 0 ? 'ARROW_L' : 'ARROW_R', x + ox - r, y - r / 2, r * 2, r); };
/** Por cima do pino, na pista l: (x, y) é o centro da base. */
export function moveNote(c, m, l, x, y, w, now, blue, still) {
  const o = { blue, still, near: w > 22 }, h = y - w * 0.56;
  if (m.kind !== PUMP) return point(c, x, h, w * 0.38, toward(m, l), now, o);
  const go = still ? 0 : -Math.cos(Math.PI * now / m.beat) * w * 0.10;
  for (const d of [-1, 1]) if (d < 0 ? !(m.n.mask & (1 << l) - 1) : !(m.n.mask >> l + 1)) point(c, x + d * w * 0.36 + go, h, w * 0.32, d, now, { ...o, still: true });       // as duas vão e vêm juntas; em acorde, uma em cada ponta
}
/** A nota longa que entorta: at(x, z) leva da esteira para a tela; X: meio da pista; z0 e z1: onde ela começa e acaba; za e zb: a parte à vista. */
export function moveTail(c, at, m, l, X, z0, z1, za, zb, col, a) {
  const N = 28, turns = m.n.sus / m.beat, pts = Array.from({ length: N + 1 }, (_, i) => {
    const z = za + (zb - za) * i / N, q = (z - z0) / (z1 - z0);
    return [X + toward(m, l) * (m.kind === PUMP ? 12 * Math.sin(Math.PI * q * turns) * Math.min(1, q * 6, (1 - q) * 6) : 17 * Math.sin(Math.PI * q)), z];
  });
  for (const [r, color, dx] of [[6.6, `rgba(16,8,10,${a * 0.75})`, 0], [5, `rgba(${col},${a})`, 0], [1.4, `rgba(255,255,255,${a * 0.42})`, -0.2]]) {
    c.fillStyle = color; c.beginPath();
    pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](...at(x + dx - r, z)));
    for (let i = N; i >= 0; i--) c.lineTo(...at(pts[i][0] + dx + r, pts[i][1]));
    c.fill();
  }
}

/** Um manche visto de frente, num aro de corda como o das luas; off: de -1 a 1, onde está a bola. */
function stick(c, x, y, off, gray, a) {
  const R = SIZE * 0.394, N = 26, disc = (px, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(px, y, r, 0, 2 * Math.PI); c.fill(); }, bx = x + off * R * 0.52;
  c.globalAlpha = a;
  disc(x, R + 5, 'rgba(16,8,10,.85)'); disc(x, R - 2, '#2a2140'); disc(x, R * 0.44, '#120b1c');
  c.lineWidth = 6;
  for (let i = 0; i < N; i++) { c.strokeStyle = gray ? i % 2 ? '#4a4448' : '#6a6468' : i % 2 ? '#8a5426' : '#e0a860'; c.beginPath(); c.arc(x, y, R + 1, i * 2 * Math.PI / N, (i + 1) * 2 * Math.PI / N + 0.02); c.stroke(); }
  c.strokeStyle = '#1a100e'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(bx, y); c.stroke(); c.lineCap = 'butt';
  disc(bx, R * 0.50, '#1a100e'); disc(bx, R * 0.44, gray ? '#5a5458' : '#a32a16'); disc(bx - R * 0.05, R * 0.30, gray ? '#6a6468' : '#c8452a'); disc(bx - R * 0.16, R * 0.11, gray ? '#8a8488' : '#ffe9c0');
  c.globalAlpha = 1;
}
/** De frente, ao lado da esteira, para não cobrir as notas: aparece antes da nota, mostra o gesto e depois onde o manche está; valeu, brilha; passou, se apaga. place(lado): onde fica. */
export function drawMoves(c, m, now, place, blue, still) {
  const show = (x, ok) => {
    const k = ok === undefined ? 0 : (now - m.last.t) / (ok ? GLOW : FADE), a = ok === undefined ? Math.min(1, (now - x.n.ms + SHOW) / 160) : 1 - k, t = now - x.n.ms;
    for (const s of x.kind === WIDE ? [-1, 1] : [x.dir]) {
      const [px, py] = place(s), hand = x.kind === WIDE ? m.x[s < 0 ? 0 : 1] : Math.abs(m.x[1]) > Math.abs(m.x[0]) ? m.x[1] : m.x[0];
      const show = x.kind === PUMP ? s * Math.cos(Math.PI * t / x.beat) : s * (still ? 1 : push(now)), off = ok ? s : Math.abs(hand) > 0.25 ? hand : show, d = x.kind === PUMP ? Math.sign(show) || s : s;
      if (ok) { c.globalCompositeOperation = 'lighter'; glow(c, px, py, SIZE * 0.95, blue ? '90,190,255' : '255,170,70', 0.8 * a); c.globalCompositeOperation = 'source-over'; }
      stick(c, px, py, off, ok === false, a);
      if (ok === false) continue;
      if (x.kind === PUMP && still) for (const e of [-1, 1]) arrow(c, px, py, e, now, blue, still, a); else arrow(c, px, py, d, now, blue, still, a);
      if (ok || m.part > 0.08) ember(c, px, py, SIZE, false, s * 2 * Math.PI * (ok ? 1 : m.part), 7, blue, a);
      if (ok && !still) for (let i = 0; i < 8; i++) { const q = i * 2.4, r = SIZE * (0.4 + 0.5 * k), z = 9 * (1 - k) + 1; c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; spr(c, 'SPARK', px + Math.cos(q) * r - z / 2, py + Math.sin(q) * r - z / 2 + 22 * k * k, z, z); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    }
  };
  if (m.last && m.on && now - m.last.t < (m.last.ok ? GLOW : FADE)) show(m.last.m, m.last.ok);
  if (m.next && now > m.next.n.ms - SHOW) show(m.next);
}
/** A flecha por fora do aro, do lado d. */
function arrow(c, x, y, d, now, blue, still, a) { c.globalAlpha = a; point(c, x + d * SIZE * 0.62, y, SIZE * 0.24, d, now, { blue, still: true, a }); c.globalAlpha = 1; }
