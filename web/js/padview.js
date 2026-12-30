// Os botões redondos da tela, com o que cada gesto pede do dedo: a seta, a volta da lua, o caminho do slide e o aro das ligadas. Igual a controls em Board.java.
import { spr, glow, skins } from './art.js';
import { PULL, legs, sideOf, source } from './thumbs.js';
import { INK as COLOR, PICK } from './hud.js';
import { around } from './moonview.js';

const SOON = 700, laneOf = n => 31 - Math.clz32(n.mask);
const mix = (p, q, k) => p.split(',').map((v, i) => Math.round(v * (1 - k) + q.split(',')[i] * k)).join();
function hoop(c, x, y, r, col) {
  for (const [w, color] of [[10.8, 'rgba(16,8,10,.85)'], [6.6, `rgb(${col})`], [1.8, 'rgba(255,255,255,.8)']]) { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.stroke(); }
}
const dot = (c, x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill(); };

/** list: [x, y, raio] de cada pista; moons: as luas da partida, ou null; still: menos movimento; point(x, y, r, direção, lado): a seta (view.js). */
export function drawPads(c, p, now, list, moons, still, point) {
  const pick = PICK[p.lanes], next = p.notes.slice(p.first, p.first + 3).filter(n => n.st === 0 && n.ms - now < SOON), o = p.armed ?? next.find(n => n.pull || n.moon);
  list.forEach(([x, y, b], l) => {
    const on = p.held >> l & 1, r = b * (on ? 0.94 : 1), k = pick[l], s = sideOf(l, p.lanes), mine = o && o.mask >> l & 1, own = skins.get(`PAD${k}`), box = [x - r * 1.12, y - r * 1.2, r * 2.24, r * 2.24];      // own: o de Meus botões
    c.globalAlpha = on ? 1 : 0.88; own ? c.drawImage(own, ...box) : spr(c, `${on ? 'PAD_ON' : 'PAD'}${k}`, ...box); c.globalAlpha = 1;
    if (on) glow(c, x, y, r * 1.5, COLOR[k], 0.5);
    if (mine && o.moon && moons) around(c, moons, o, s, x, y, b, now, p.spOn);
    if (mine && o.pull?.[s]) for (let j = 0; j < 2; j++) {      // aqui e para lá
      const q = (now / 420 + j / 2) % 1;
      c.globalAlpha = Math.max(0, Math.min(1, 1.7 * Math.sin(Math.PI * q))); point(x, y, b * 0.72, o.pull[s], s, q * b * 0.7); c.globalAlpha = 1;
    }
  });
  const g = p.glide ?? next.find(n => n.to)?.to;
  if (g) for (const [from, to] of g.tie ? [[source(g), laneOf(g)]] : legs(g)) path(c, p, g, now, list, pick, still, from, to);
}
/** O caminho de um botão ao outro: do slide, ou os aros da ligada. */
function path(c, p, g, now, list, pick, still, from, to) {
  const [x0, y0, r0] = list[from], [x1, y1, r1] = list[to], c0 = COLOR[pick[from]], c1 = COLOR[pick[to]];
  if (g.tie) {                                              // ligada: o aro que fecha é a hora de bater; o que abre, a de soltar
    const k = Math.min(1, Math.max(0, (g.ms - now) / (g.ms - g.from.ms))), mine = p.glide === g, two = g.tie === PULL;
    c.globalAlpha = mine && two ? 0.35 + 0.65 * (1 - k) : 1;
    hoop(c, x0, y0, r0 * (mine && two ? 1.5 - 0.45 * k : 1.04), c0); c.globalAlpha = 1;
    if (two || mine) hoop(c, x1, y1, r1 * (mine && !two ? 1.04 + 0.6 * k : 1.04), c1);
    return;
  }
  const dots = Math.max(24, Math.hypot(x1 - x0, y1 - y0) / 3 | 0);
  for (const wide of [3, 0]) for (let i = 0; i <= dots; i++) { const k = i / dots; dot(c, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 2.5 + 5.5 * k + wide, wide ? '#10080a' : `rgb(${mix(c0, c1, k)})`); }      // engorda no caminho: sai fina de baixo do dedo e chega larga
  c.globalCompositeOperation = 'lighter';
  for (let j = 0; j < 3; j++) {
    const k = still ? (j + 1) / 4 : (now / 620 + j / 3) % 1, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, a = Math.max(0, Math.sin(Math.PI * k));
    glow(c, x, y, 17, p.spOn ? '90,190,255' : '255,190,90', 0.9 * a); c.globalAlpha = a; spr(c, 'SPARK', x - 9, y - 9, 18, 18); c.globalAlpha = 1;
  }
  c.globalCompositeOperation = 'source-over';
  hoop(c, x1, y1, r1 * 1.04, c1);
}
