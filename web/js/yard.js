// O quintal escuro: céu, casa, banda em volta do fogo e o que passa atrás da cerca.
import { spr, glow, W, H } from './art.js';

const FIRE = { x: 320, y: 158 };
const stars = Array.from({ length: 90 }, (_, i) => [(i * 197.3) % W, (i * 61.7) % 105, (i % 5) / 5 + 0.3, i]);
let back = null, sparks = [], ghost = null, nextGhost = 5000, star = 0, fire = 60, last = 0;

function still() {                               // o que não se mexe é desenhado uma vez só
  back = new OffscreenCanvas(W, H);
  const c = back.getContext('2d');
  c.imageSmoothingEnabled = false;
  const sky = c.createLinearGradient(0, 0, 0, 150);
  sky.addColorStop(0, '#05061a'); sky.addColorStop(0.7, '#131a3e'); sky.addColorStop(1, '#2a2c55');
  c.fillStyle = sky; c.fillRect(0, 0, W, 152);
  glow(c, 505, 40, 90, '150,170,230', 0.35);
  spr(c, 'MOON', 477, 16, 56, 50);
  c.fillStyle = '#0c1024';
  c.beginPath(); c.moveTo(0, 150);
  for (let x = 0; x <= W; x += 8) c.lineTo(x, 122 + Math.sin(x / 47) * 7 + Math.sin(x / 19 + 2) * 3);
  c.lineTo(W, 150); c.fill();
  spr(c, 'PALM', 4, 22, 108, 138); spr(c, 'TREE', 118, 62, 108, 94);
  spr(c, 'TREE', 545, 52, 124, 106, true);
  spr(c, 'HOUSE', 430, 78, 124, 84);
  for (let x = 0; x < W; x += 122) spr(c, 'FENCE', x, 128, 124, 34);
  spr(c, 'CACTUS', 236, 92, 40, 66); spr(c, 'CACTUS', 392, 100, 34, 58, true);
  const dirt = c.createLinearGradient(0, 155, 0, H);
  dirt.addColorStop(0, '#2c1a14'); dirt.addColorStop(1, '#150b0a');
  c.fillStyle = dirt; c.fillRect(0, 156, W, H - 156);
  for (let i = 0; i < 900; i++) {                // terra batida
    const y = 158 + ((i * 7919) % 1000) / 1000 * (H - 158), x = (i * 104729) % W;
    c.fillStyle = i % 2 ? 'rgba(120,76,48,.22)' : 'rgba(0,0,0,.28)';
    c.fillRect(x, y, 3 + (y - 150) / 24, 1 + (y - 150) / 90);
  }
  for (const [x, w] of [[-10, 124], [100, 96], [450, 100], [540, 124]]) spr(c, 'BUSH', x, 146, w, 24);
}

// Bonecos de blocos, como no PS1: rosto e chapéu são sprites, o corpo é pintado com o lado escuro longe do fogo
const band = [
  { x: 420, y: 184, h: 66, face: 'CANTORA', top: '#d62832', leg: '#e2d6c8', skin: '#b6744c', skirt: 1, hair: '#1a100c' },
  { x: 222, y: 184, h: 66, face: 'TRIANGULO', top: '#3468a8', leg: '#c4b492', skin: '#7a4a32', hat: 'HAT_PALHA', item: 'TRIANG' },
  { x: 516, y: 188, h: 64, face: 'VO', top: '#963c78', leg: '#783060', skin: '#ba7a54', skirt: 1, hair: '#b8b0a8' },
  { x: 170, y: 208, h: 92, face: 'DRUMMER', top: '#d4b460', leg: '#3c2c24', skin: '#dea072', hat: 'HAT_QUENGA', item: 'DRUM', chiq: 1 },
  { x: 474, y: 212, h: 98, face: 'SANFONEIRO', top: '#e2d6ba', leg: '#5c3e28', skin: '#aa6a44', hat: 'HAT', item: 'SANF' },
  { x: 66, y: 298, h: 186, face: 'GUITARIST', top: '#962219', leg: '#2c345c', skin: '#c48054', hat: 'HAT', item: 'GUITAR' },
  { x: 578, y: 284, h: 170, face: 'BASSIST', top: '#22222a', leg: '#463e38', skin: '#965c3a', hat: 'HAT_COWBOY', item: 'BASS', hair: '#3a281e' },
];

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.min(255, v * k) | 0).join()})`;
}

function actor(c, a, beat, i, scared) {
  const u = a.h / 100, side = a.x < FIRE.x ? -1 : 1, b = Math.sin((beat + i * 0.13) * Math.PI * 2);
  const bob = Math.abs(b) * 2.2 * u, sway = b * 1.5 * u;
  const box = (x, y, w, h, col, d = 4) => {      // frente clara, lado escuro
    c.fillStyle = shade(col, 0.42);
    c.fillRect(side < 0 ? x - d * u : x + w, y + u, d * u, h);
    const g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(side < 0 ? 1 : 0, shade(col, 1.05)); g.addColorStop(side < 0 ? 0 : 1, shade(col, 0.62));
    c.fillStyle = g; c.fillRect(x, y, w, h);
  };
  c.fillStyle = 'rgba(0,0,0,.4)';
  c.beginPath(); c.ellipse(a.x + side * 10 * u, a.y, 24 * u, 4 * u, 0, 0, 7); c.fill();
  c.save();
  c.translate(a.x + sway, a.y - bob * 0.5);
  const tap = Math.max(0, b) * 3 * u;
  if (a.skirt) { c.fillStyle = shade(a.leg, 0.85); c.beginPath(); c.moveTo(-10 * u, -48 * u); c.lineTo(10 * u, -48 * u); c.lineTo(17 * u, -3 * u); c.lineTo(-17 * u, -3 * u); c.fill(); }
  else for (const s of [-1, 1]) {
    box(s * 7 * u - 5 * u, -42 * u, 10 * u, 38 * u - (s > 0 ? tap : 0), a.leg, 2);
    box(s * 7 * u - 6 * u, -5 * u - (s > 0 ? tap : 0), 13 * u, 5 * u, '#4a2f1c', 2);
  }
  const ty = -74 * u - bob;
  if (a.hair) spr(c, 'HAIR', -17 * u, ty - 24 * u, 34 * u, 44 * u);
  box(-13 * u, ty, 26 * u, 34 * u, a.top);
  box(-13 * u, ty + 30 * u, 26 * u, 4 * u, '#2a1a12', 4);
  const s = 25 * u, hx = -s / 2 + sway * 0.6, hy = ty - s + 2 * u + (scared ? Math.random() * 2 : 0);
  c.fillStyle = shade(a.skin, 0.4);
  c.fillRect(side < 0 ? hx - 4 * u : hx + s, hy + u, 4 * u, s - 2 * u);
  if (a.chiq) for (const q of [-1, 1]) spr(c, 'CHIQUINHA', q * 17 * u - 5 * u, hy + 4 * u, 10 * u, 24 * u);
  spr(c, `FACE_${a.face}`, hx, hy, s, s);
  if (a.hat) spr(c, a.hat, hx - 8 * u, hy - 13 * u, s + 16 * u, 22 * u);
  const arm = (x0, y0, x1, y1) => {
    c.lineCap = 'butt'; c.lineWidth = 7.5 * u;
    c.strokeStyle = shade(a.top, 0.75); c.beginPath(); c.moveTo(x0, y0); c.lineTo((x0 + x1) / 2, (y0 + y1) / 2 + 3 * u); c.stroke();
    c.strokeStyle = shade(a.skin, 0.95); c.lineWidth = 6 * u; c.beginPath(); c.moveTo((x0 + x1) / 2, (y0 + y1) / 2 + 3 * u); c.lineTo(x1, y1); c.stroke();
  };
  const str = b * 4 * u, my = ty + 24 * u;
  if (a.item === 'GUITAR' || a.item === 'BASS') {
    const f = a.x < FIRE.x ? 1 : -1;
    c.save(); c.translate(0, my); c.scale(f, 1); c.rotate(-0.42 + b * 0.03);
    c.filter = 'none';
    spr(c, a.item, -22 * u, -12 * u, 66 * u, 25 * u);
    c.restore();
    arm(-f * 14 * u, ty + 5 * u, -f * 3 * u, my + 2 * u + str); arm(f * 14 * u, ty + 5 * u, f * 30 * u, my - 13 * u);
  } else if (a.item === 'DRUM') {
    spr(c, 'DRUM', -17 * u, my - 6 * u, 34 * u, 30 * u);
    arm(-14 * u, ty + 5 * u, -9 * u, my + str); arm(14 * u, ty + 5 * u, 9 * u, my - str);
  } else if (a.item === 'SANF') {
    const o = 9 + b * 6;
    spr(c, 'SANF_F', -o * u, my - 14 * u, o * 2 * u, 27 * u);
    spr(c, 'SANF_T', -(o + 12) * u, my - 16 * u, 13 * u, 31 * u); spr(c, 'SANF_B', o * u, my - 16 * u, 12 * u, 31 * u);
    arm(-14 * u, ty + 5 * u, -(o + 8) * u, my + 4 * u); arm(14 * u, ty + 5 * u, (o + 8) * u, my + 4 * u);
  } else if (a.item === 'TRIANG') {
    arm(-14 * u, ty + 5 * u, -12 * u, my - 6 * u); arm(14 * u, ty + 5 * u, 3 * u, my + str);
    spr(c, 'TRIANG', -20 * u, my - 8 * u, 18 * u, 20 * u);
  } else {                                       // batendo palma
    const p = 3 + Math.abs(b) * 7;
    arm(-14 * u, ty + 5 * u, -p * u, my - 8 * u); arm(14 * u, ty + 5 * u, p * u, my - 8 * u);
  }
  c.restore();
}

const GHOSTS = [['MULA', 4, 96, 72, 1], ['BOITATA', 4, 104, 50, 1], ['LOBO', 2, 54, 78, -1], ['CURUPIRA', 2, 40, 50, 0], ['CAIPORA', 2, 74, 62, 1]];

function ghosts(c, t, s) {
  if (!ghost && t > nextGhost && (s.mult >= 2 || s.menu)) {
    const [n, k, w, h, face] = GHOSTS[Math.random() * GHOSTS.length | 0], dir = Math.random() < 0.5 ? 1 : -1;
    ghost = { n, k, w, h, dir, face, t };
  }
  if (!ghost) return;
  const g = ghost, d = (t - g.t) / 5200, x = g.dir > 0 ? -g.w + d * (W + g.w * 2) : W + g.w - d * (W + g.w * 2);
  if (d > 1) { ghost = null; nextGhost = t + (s.star ? 1500 : 7000 + Math.random() * 6000); return; }
  c.globalAlpha = Math.min(1, d * 6, (1 - d) * 6) * 0.92;
  spr(c, `${g.n}${(t / 130 | 0) % g.k}`, x, 154 - g.h + Math.sin(t / 160) * 3, g.w, g.h, g.face !== 0 && g.dir !== g.face);
  c.globalAlpha = 1;
}

// s: {beat, mult, star, scared, menu, fail}
export function drawYard(c, t, s) {
  if (!back) still();
  const dt = Math.min(60, t - last);
  last = t;
  star += ((s.star ? 1 : 0) - star) * Math.min(1, dt / 160);
  const size = s.fail ? 26 : [62, 62, 80, 98, 118][Math.min(4, s.star ? 4 : s.mult)];
  fire += (size - fire) * Math.min(1, dt / 300);
  const flick = 1 + Math.sin(t / 71) * 0.04 + Math.sin(t / 37) * 0.03, col = star > 0.5 ? '70,150,255' : '255,120,36';

  c.drawImage(back, 0, 0);
  for (const [x, y, a, i] of stars) { c.fillStyle = `rgba(230,235,255,${a * (0.6 + 0.4 * Math.sin(t / 500 + i))})`; c.fillRect(x, y, 1.4, 1.4); }
  if (!s.scared && t % 6100 < 5900) for (const [x, y] of [[40, 146], [268, 140], [590, 144]]) if ((t / 2600 + x | 0) % 3) spr(c, 'EYES', x, y, 18, 5);
  ghosts(c, t, s);

  c.globalCompositeOperation = 'lighter';        // clarão no chão e na cerca
  c.save(); c.translate(FIRE.x, FIRE.y + 22); c.scale(1, 0.42);
  glow(c, 0, 0, fire * 3.4 * flick, col, 0.55);
  c.restore();
  glow(c, FIRE.x, FIRE.y - fire * 0.4, fire * 1.9 * flick, col, 0.42);
  c.globalCompositeOperation = 'source-over';
  const fh = fire * 1.25 * flick, fw = fire * 0.95;
  spr(c, `BONFIRE${star > 0.5 ? '_SP' : ''}${(t / 85 | 0) % 6}`, FIRE.x - fw / 2, FIRE.y + 6 - fh, fw, fh);

  band.forEach((a, i) => { if (!s.fail) actor(c, a, s.beat, i, s.scared); });

  c.globalCompositeOperation = 'soft-light';     // tudo banhado pela luz do fogo
  glow(c, FIRE.x, FIRE.y + 30, 420, col, 0.75 * flick);
  c.globalCompositeOperation = 'lighter';
  if (Math.random() < dt / 40 * (0.3 + fire / 120) && sparks.length < 60) sparks.push([FIRE.x + (Math.random() - 0.5) * 30, FIRE.y - 24, (Math.random() - 0.5) * 0.03, 0.035 + Math.random() * 0.05, t]);
  sparks = sparks.filter(p => t - p[4] < 1900);
  for (const p of sparks) {
    const age = (t - p[4]) / 1900;
    p[0] += (p[2] + Math.sin(t / 200 + p[4]) * 0.02) * dt; p[1] -= p[3] * dt;
    c.fillStyle = `rgba(${star > 0.5 ? '130,200,255' : '255,180,80'},${1 - age})`;
    c.fillRect(p[0], p[1], 2, 2);
  }
  c.globalCompositeOperation = 'source-over';
}
