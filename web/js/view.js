// Esteira em perspectiva, notas e painel (placa, garrafa e manômetro).
import { UP, sideOf } from './thumbs.js';
import { spr, turn, strip, glow, W, H } from './art.js';
import { drawWood, RAIL } from './yard.js';
import { drawString, drawHeld } from './strings.js';
import { chordAt, chordColor, boardColor } from './chords.js';
import { APPROACH, SP, HOPO, SP_MIN, SP_MAX, ROCK_MAX } from './game.js';
import { face } from './perfil.js';

const HY = 85, SY = 300, DEPTH = 3.2, FAR = SY - HY;       // horizonte, linha dos alvos, profundidade
const COLOR = ['40,230,80', '255,50,50', '255,220,40', '60,130,255', '255,145,30', '186,70,255'];
const PICK = { 2: [0, 3], 4: [0, 1, 2, 3], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };   // cor de cada pista
const LANE_W = { 2: 88, 4: 66, 5: 60, 6: 55 };
// O que a pessoa liga e desliga na tela Opções
export const shown = { bar: true, chords: true, tint: true, strings: true };
let chords = [], bar = null;
export const setChords = l => { chords = l ?? []; };
const top = () => shown.bar ? 9 : 0, hasChords = () => shown.chords && chords.length > 0;
let needle = 500, msg = { text: '', t: -9999 }, scroll = 0, lastNow = 0;

export const say = (text, t) => { msg = { text, t, lines: null }; };          // frase comprida fica mais tempo
export const saying = () => msg.text;

let lyrics = [], lyrI = 0;
export const setLyrics = l => { lyrics = l; lyrI = 0; };
export const singing = now => !!lyrics[lyrI] && now >= lyrics[lyrI][0] && now < lyrics[lyrI][1];
export const lyricAt = now => lyrics.find(l => now >= l[0] && now < l[1])?.[2] ?? '';

function drawLyrics(c, now) {                               // verso atual e, em tom suave, o próximo
  if (lyrics[lyrI - 1]?.[1] > now) lyrI = 0;
  while (lyrI < lyrics.length && now >= lyrics[lyrI][1]) lyrI++;
  const cur = lyrics[lyrI], on = cur && now >= cur[0], next = on ? lyrics[lyrI + 1] : cur;
  const line = (s, y, size, color) => { c.font = `${size}px "Germania One"`; text(c, s, W / 2, y, size * Math.min(1, 470 / c.measureText(s).width), color, 'center'); };
  if (on) line(cur[2], 18 + top(), 19, '#fff3cf');
  if (next && next[0] - now < 6000) line(next[2], 37 + top(), 15, '#b9aca0');
}

function drawMsg(c, star) {
  const age = performance.now() - msg.t, life = 1300 + msg.text.length * 32;
  if (age >= life) return;
  c.font = '19px "Sancreek"';
  if (!msg.lines) {                                         // até 330 numa linha só; senão, as duas mais parelhas
    const w = msg.text.split(' '), width = s => c.measureText(s).width, cut = i => [w.slice(0, i).join(' '), w.slice(i).join(' ')];
    msg.lines = [msg.text];
    if (width(msg.text) > 330) for (let i = 1, best = Infinity; i < w.length; i++) { const m = Math.max(...cut(i).map(width)); if (m < best) { best = m; msg.lines = cut(i); } }
    msg.fit = Math.min(1, 360 / Math.max(...msg.lines.map(width)));
  }
  const size = 19 * msg.fit + Math.max(0, 160 - age) / 16, y = 44 + top() + (lyrics.length ? 18 : 0) + (hasChords() ? 24 : 0) - Math.max(0, age - life + 400) / (lyrics.length ? 80 : 20);
  msg.lines.forEach((s, i) => text(c, s, W / 2, y + i * 21 * msg.fit, size, star ? '#aee8ff' : '#ffd36a', 'center', 'Sancreek'));
}
// Cinco acordes: dois que passaram, sem cor; o de agora, maior; os dois próximos, já coloridos
function drawChords(c, now) {
  const i = chordAt(chords, now), y = (lyrics.length ? 58 : 20) + top();
  [[-2, -78, 11, 0.45], [-1, -45, 12, 0.7], [0, 0, 23, 1], [1, 49, 14, 1], [2, 84, 13, 0.85]].forEach(([d, x, size, a]) => {
    const h = chords[i + d];
    if (!h || (i < 0 && d < 1)) return;
    c.globalAlpha = a;
    text(c, h[1], W / 2 + x, y, size, d < 0 ? '#b5aaa2' : `rgb(${chordColor(h[1])})`, 'center');
    c.globalAlpha = 1;
  });
}

// Barra de notas: cada uma aparece depois de tocada, na cor da pista ou cinza se errou. Só desenha o que é novo.
const BAR = { x: 7, y: 3, w: 592, h: 9, k: 2 };
function drawBar(c, p, now, len) {
  if (bar?.p !== p) { const cv = new OffscreenCanvas(BAR.w * BAR.k, BAR.h * BAR.k); bar = { p, cv, g: cv.getContext('2d'), i: 0 }; }
  const { g, cv } = bar, at = ms => Math.min(1, Math.max(0, ms / len)) * (BAR.w - 6) + 3;
  for (; bar.i < p.first; bar.i++) {
    const o = p.notes[bar.i], on = [...Array(p.lanes).keys()].filter(l => o.mask >> l & 1), h = (cv.height - 6) / on.length;
    on.forEach((l, j) => { g.fillStyle = o.st === 1 ? `rgb(${COLOR[PICK[p.lanes][l]]})` : '#77706f'; g.fillRect(at(o.ms) * BAR.k - 1.5, 3 + j * h, 3, h - (on.length > 1 ? 1 : 0)); });
  }
  c.fillStyle = 'rgba(14,9,20,.42)'; c.strokeStyle = 'rgba(214,190,160,.34)'; c.lineWidth = 0.75;
  c.beginPath(); c.roundRect(BAR.x, BAR.y, BAR.w, BAR.h, BAR.h / 2); c.fill(); c.stroke();
  c.globalAlpha = 0.8; c.drawImage(cv, BAR.x, BAR.y, BAR.w, BAR.h); c.globalAlpha = 1;
  c.fillStyle = '#fff1cf'; c.beginPath(); c.arc(BAR.x + at(now), BAR.y + BAR.h / 2, 3, 0, 7); c.fill();
}
const zAt = d => 1 + d * DEPTH;
const yAt = z => HY + FAR / z;
export const laneX = (l, n) => W / 2 + (l - (n - 1) / 2) * LANE_W[n];

export function laneAt(x, n) {                              // toque -> pista
  const l = Math.floor((x - W / 2) / LANE_W[n] + n / 2);
  return l >= -1 && l <= n ? Math.min(n - 1, Math.max(0, l)) : null;
}

function trap(c, x0, x1, za, zb, color) {                   // faixa deitada na esteira, x medido nos alvos
  const p = (x, z) => [W / 2 + x / z, yAt(z)];
  c.fillStyle = color;
  c.beginPath(); c.moveTo(...p(x0, za)); c.lineTo(...p(x1, za)); c.lineTo(...p(x1, zb)); c.lineTo(...p(x0, zb)); c.fill();
}

/** Seta de arrastar: dir 1 para o meio, 2 para cima (thumbs.js). */
const HEAD = (dir, side) => dir === UP ? 'ARROW_U' : side ? 'ARROW_L' : 'ARROW_R';
function arrow(c, x, y, r, dir, side) { if (dir === UP) turn(c, 'ARROW_U', x, y, r * 2, r, -Math.PI / 2); else spr(c, HEAD(dir, side), x - r, y - r / 2, r * 2, r); }
/** Pino em pé na mesa: (x, y) é o centro da base. */
const pin = (c, id, x, y, w) => spr(c, id, x - w / 2, y - w * 0.492, w, w * 0.75);
const PIN = 1.14;                                           // largura do desenho, com a sombra, em pistas

/** Pinos arrastados: o que valeu sai na direção da seta, com rastro; o que escapou tomba, e a seta se parte. */
function drawGone(c, p, n, pick, w, now) {
  for (const g of p.gone) {
    const s = sideOf(g.l, n), x = laneX(g.l, n), rgb = p.spOn ? '110,220,255' : COLOR[pick[g.l]], id = `GEM${p.spOn ? '_SP' : ''}${pick[g.l]}`;
    const k = (now - g.t) / (g.ok ? 480 : 640), vx = g.dir === UP ? 0 : s ? -1 : 1, vy = g.dir === UP ? -1 : -0.16;
    if (k < 0 || k >= 1) continue;
    if (g.ok) {
      const go = q => 190 * q * (0.45 + 0.55 * q), d = go(k);
      c.globalCompositeOperation = 'lighter';
      for (let j = 1; j < 7; j++) { const e = go(Math.max(0, k - j * 0.055)); glow(c, x + vx * e, SY - 12 + vy * e, w * (0.62 - j * 0.07), rgb, (1 - k) * (0.5 - j * 0.06)); }
      for (let j = 0; j < 6; j++) { const a = j * 2.4 + g.l, r = 10 + k * 34; spr(c, 'SPARK', x + vx * d * 0.55 + Math.cos(a) * r - 4, SY - 14 + vy * d * 0.55 + Math.sin(a) * r * 0.6 - 4 + k * k * 26, 8 * (1 - k) + 1, 8 * (1 - k) + 1); }
      c.globalCompositeOperation = 'source-over';
      for (let j = 2; j >= 0; j--) {
        const e = go(Math.max(0, k - j * 0.075)), z = w * (1 - 0.3 * k);
        c.globalAlpha = (1 - k) ** 1.3 * [1, 0.35, 0.16][j];
        pin(c, id, x + vx * e, SY - 6 + vy * e, z);
        if (!j) arrow(c, x + vx * (e + 20), SY - 22 + vy * (e + 20), w * 0.31, g.dir, s);
      }
    } else {
      const fall = 74 * k * k, a = (1 - k) ** 0.8;
      for (let j = 0; j < 5; j++) { const q = j * 1.9 + g.l; glow(c, x + Math.cos(q) * (14 + 30 * k), SY - 8 - k * 26 + Math.sin(q) * 10, 14 + 20 * k, '128,116,138', a * 0.34); }      // poeira
      c.globalAlpha = a;
      turn(c, `TARGET${pick[g.l]}`, x - vx * 26 * k, SY - 12 + fall, w * 0.94, w * 0.7, (vx || 1) * -1.5 * k);
      for (const h of [-1, 1]) turn(c, HEAD(g.dir, s), x + (g.dir === UP ? 0 : h * 8) + h * 22 * k, SY - 34 - (g.dir === UP ? h * 8 : 0) - 26 * k + 96 * k * k, w * 0.62, w * 0.31, (g.dir === UP ? -Math.PI / 2 : 0) + h * 1.9 * k, h);
    }
    c.globalAlpha = 1;
  }
}

/** Nota segurada que vem vindo: fita com beira escura e luz no meio. */
function ribbon(c, x, za, zb, col, a) {
  trap(c, x - 6.6, x + 6.6, za, zb, `rgba(16,8,10,${a * 0.75})`);
  trap(c, x - 5, x + 5, za, zb, `rgba(${col},${a})`);
  trap(c, x - 1.6, x + 1.2, za, zb, `rgba(255,255,255,${a * 0.42})`);
}

export function drawBoard(c, p, chart, now, speed) {
  const tint = shown.tint ? boardColor(chords, now) : null;
  const n = p.lanes, lw = LANE_W[n], half = lw * n / 2, appr = APPROACH[p.diff] / speed, pick = PICK[n];
  const zNear = FAR / (H - HY), zFar = zAt(1), D = ms => (ms - now) / appr, X = l => (l - (n - 1) / 2) * lw;
  scroll += Math.max(0, now - lastNow) / appr * 443;
  lastNow = now;
  const at = (x, z, up = 0) => [W / 2 + x / z, yAt(z) - up / z], row = z => 1 - ((z - 1) / DEPTH * 443 + scroll) / 128;
  const deck = drawWood(at, half, zNear, zFar, row);
  if (!deck) for (let y = Math.floor(yAt(zFar)); y < H; y++) {      // sem WebGL, uma linha de textura por linha da tela
    const z = FAR / (y + 0.5 - HY);
    strip(c, 'WOOD', ((row(z) % 1 + 1) % 1) * 128 | 0, W / 2 - half / z, y, half * 2 / z);
  }
  const dark = c.createLinearGradient(0, yAt(zFar), 0, H);
  dark.addColorStop(0, 'rgba(10,5,8,.95)'); dark.addColorStop(0.35, 'rgba(10,5,8,.25)'); dark.addColorStop(1, 'rgba(10,5,8,.12)');
  trap(c, -half, half, zNear, zFar, dark);
  const warm = c.createRadialGradient(W / 2, yAt(zFar) + 26, 0, W / 2, yAt(zFar) + 26, 150), beat = 0.8 + 0.2 * Math.sin(now / 90) * Math.sin(now / 37);
  warm.addColorStop(0, `rgba(${p.spOn ? '70,150,255' : '255,140,50'},${0.30 * beat})`); warm.addColorStop(1, 'rgba(255,120,40,0)');
  c.globalCompositeOperation = 'lighter'; trap(c, -half, half, zNear, zFar, warm); c.globalCompositeOperation = 'source-over';       // a fogueira, lá no fundo, clareia as tábuas
  if (p.spOn) trap(c, -half, half, zNear, zFar, 'rgba(40,120,255,.22)');
  if (tint) trap(c, -half, half, zNear, zFar, `rgba(${tint},.08)`);
  if (p.missFlash) trap(c, -half, half, zNear, zFar, `rgba(255,30,10,${p.missFlash / 800})`);
  if (p.slipFlash) { const a = p.slipFlash / 420; trap(c, -half, half, zNear, zFar, `rgba(18,10,34,${a * 0.5})`); trap(c, -half, half, 0.98, 1.03, `rgba(176,140,226,${a * 0.8})`); }      // arrasto errado: a esteira apaga, em vez de ficar vermelha
  for (let l = 0; l < n; l++) if (l === p.dead || !shown.strings || !drawString(c, at, X(l), p.cord[l], now, l / (n - 1), tint ?? (p.spOn ? '110,220,255' : COLOR[pick[l]]))) trap(c, X(l) - 1, X(l) + 1, zNear, zFar, p.spOn && !tint ? 'rgba(120,190,255,.6)' : 'rgba(214,170,120,.5)');
  const rail = tint ? `rgb(${tint})` : p.spOn ? '#50c8ff' : '#e28c46';
  if (!deck) { trap(c, -half - 5, -half, zNear, zFar, rail); trap(c, half, half + 5, zNear, zFar, rail); }
  else for (const s of [-1, 1]) {                           // filete aceso na quina do trilho e, por fora, a queda da sombra
    const side = (x0, x1, color) => { c.fillStyle = color; c.beginPath(); c.moveTo(...at(s * x0, zNear, RAIL[1])); c.lineTo(...at(s * x1, zNear, RAIL[1])); c.lineTo(...at(s * x1, zFar, RAIL[1])); c.lineTo(...at(s * x0, zFar, RAIL[1])); c.fill(); };
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.22; side(half - 3, half + 5, rail); c.globalAlpha = 0.8; side(half - 0.4, half + 1.6, rail); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    trap(c, s * half, s * (half - 7), zNear, zFar, 'rgba(6,3,6,.42)');
  }

  const bars = chart.barSet ??= new Set(chart.bars);
  for (let i = chart.beatI ?? 0; i < chart.beats.length; i++) {
    const z = zAt(D(chart.beats[i]));
    if (z > zFar) break;
    if (z < zNear) { chart.beatI = i; continue; }
    const big = bars.has(i), t = (big ? 0.02 : 0.008) * z, a = (big ? 0.9 : 0.42) * Math.min(1, (zFar - z) * 1.5);      // traste de latão: sombra, corpo e fio de luz
    trap(c, -half, half, z - t * 2.1, z, `rgba(8,4,6,${a * 0.6})`);
    trap(c, -half, half, z - t, z + t, `rgba(168,104,46,${a})`);
    trap(c, -half, half, z, z + t * 0.8, `rgba(255,222,160,${a * 0.85})`);
  }

  for (let l = 0; l < n; l++) {
    const on = p.held >> l & 1, w = lw * PIN, x = laneX(l, n);
    if (on && !p.hold[l]) trap(c, X(l) - lw * 0.44, X(l) + lw * 0.44, 1, 2.1, `rgba(${COLOR[pick[l]]},.22)`);
    pin(c, `${on ? 'TARGET_ON' : 'TARGET'}${pick[l]}`, x, SY, w);
  }
  p.hold.forEach((h, l) => {                                // rastro da nota segurada
    if (!h) return;
    const ze = Math.min(zFar, Math.max(1, zAt(D(h.ms + h.sus))));
    const rgb = tint ?? (p.spOn ? '110,220,255' : COLOR[pick[l]]);
    if (shown.strings) drawHeld(c, at, X(l), p.cord[l], now, l / (n - 1), rgb, ze);
    else trap(c, X(l) - 5.6, X(l) + 5.6, 1, ze, `rgb(${rgb})`);
  });

  let end = p.first;
  while (end < p.notes.length && zAt(D(p.notes[end].ms)) <= zFar) end++;
  for (let i = end - 1; i >= p.first; i--) {                // de trás para a frente
    const o = p.notes[i], z = zAt(D(o.ms)), dead = o.st === 2, a = Math.min(1, (zFar - z) * 1.6);
    if (o.st === 1 || o.st === 3) continue;
    for (let l = 0; l < n; l++) if (o.mask >> l & 1) {
      const col = dead ? '90,84,88' : p.spOn ? '90,210,255' : COLOR[pick[l]];
      if (o.sus) {
        const ze = Math.min(zFar, zAt(D(o.ms + o.sus))), za = Math.max(zNear, z);
        if (ze > za) ribbon(c, X(l), za, ze, col, 0.9);
      }
      if (z < zNear) continue;
      const w = lw * PIN / z, x = W / 2 + X(l) / z + (p.susto ? Math.sin(now / 45 + i * 2) * 9 / z : 0), y = yAt(z) + (p.susto ? Math.cos(now / 38 + i) * 5 / z : 0);
      const id = p.spOn ? (o.flags & HOPO ? 'HOPO_SP' : `GEM_SP${pick[l]}`) : (o.flags & SP ? 'STARGEM' : o.flags & HOPO ? 'HOPO' : 'GEM') + pick[l];
      c.globalAlpha = dead ? 0.35 : a;
      if (o.flags & SP && !dead) { c.globalCompositeOperation = 'lighter'; glow(c, x, y, w * 0.8, col, 0.35); c.globalCompositeOperation = 'source-over'; }
      pin(c, id, x, y, w);
      const dir = !dead && o.pull?.[sideOf(l, n)];
      if (dir) { c.globalCompositeOperation = 'lighter'; glow(c, x, y - w * 0.58, w * 0.48, col, 0.7 * a); c.globalCompositeOperation = 'source-over'; }
      if (dir) arrow(c, x, y - w * ((dir === UP ? 0.72 : 0.56) + 0.03 * Math.sin(now / 110)), w * 0.31, dir, sideOf(l, n));
      c.globalAlpha = 1;
    }
  }
  if (p.armed) for (let l = 0; l < n; l++) if (p.armed.mask >> l & 1 && p.armed.pull[sideOf(l, n)]) {       // na mão: arraste agora
    const s = sideOf(l, n), dir = p.armed.pull[s], x = laneX(l, n), w = lw * PIN;
    pin(c, p.spOn ? 'HOPO_SP' : `HOPO${pick[l]}`, x, SY - 5, w);
    c.globalCompositeOperation = 'lighter'; glow(c, x, SY - 30, w * 0.8, p.spOn ? '110,220,255' : COLOR[pick[l]], 0.6); c.globalCompositeOperation = 'source-over';
    for (let j = 0; j < 3; j++) {                           // três setas em fila, correndo para onde o dedo deve ir
      const k = ((now - p.armed.at) / 330 + j / 3) % 1;
      c.globalAlpha = Math.min(1, 1.7 * Math.sin(Math.PI * k));
      arrow(c, x + (dir === UP ? 0 : (s ? -1 : 1) * k * 46), SY - 32 - (dir === UP ? k * 46 : 0), w * 0.33, dir, s);
    }
    c.globalAlpha = 1;
  }
  if (p.susto) {                                            // o Lobisomem atravessa a esteira
    c.globalAlpha = Math.min(0.75, p.susto / 900);
    spr(c, `LOBO${(now / 160 | 0) & 1}`, W / 2 - 70 + Math.sin(now / 420) * 70, 96, 140, 170);
    c.globalAlpha = 1;
  }
  if (p.breu) {                                             // Breu no Quintal: só se enxerga rente aos alvos
    const k = Math.min(1, p.breu / 500, (6000 - p.breu) / 250 + 0.1), g = c.createLinearGradient(0, yAt(zFar), 0, 262);
    g.addColorStop(0, `rgba(2,2,8,${k})`); g.addColorStop(0.8, `rgba(2,2,8,${0.97 * k})`); g.addColorStop(1, 'rgba(2,2,8,0)');
    trap(c, -half, half, 1.22, zFar, g);
  }
  if (p.dead >= 0) {
    const l = p.dead, x = laneX(l, n);
    trap(c, X(l) - lw * 0.46, X(l) + lw * 0.46, zNear, zFar, 'rgba(8,4,6,.8)');
    spr(c, 'POW_CORDA', x - 28, SY - 62, 56, 40);
    text(c, `Bata! ${p.deadHits}`, x, SY - 74, 15, '#ffd36a', 'center');
  }
  c.globalCompositeOperation = 'lighter';
  c.globalCompositeOperation = 'source-over';
  drawGone(c, p, n, pick, lw * PIN, now);
  c.globalCompositeOperation = 'lighter';
  p.flame.forEach((f, l) => {
    if (!f) return;
    const long = !!p.hold[l], age = 300 - f, k = long ? 0.8 : Math.min(1, f / 220), x = laneX(l, n), sfx = p.spOn ? '_SP' : pick[l] === 5 ? '_RX' : '', w = lw * (0.95 + 0.25 * k), h = w * 1.5 * (0.7 + 0.45 * k);
    glow(c, x, SY - 6, lw * 0.95, COLOR[pick[l]], 0.55 * k);
    c.globalAlpha = k;
    spr(c, `FLAME${sfx}${(now / 42 + l * 3 | 0) & 7}`, x - w / 2, SY - h + 9, w, h);
    if (!long) {                                            // a onda leva a gravura do pino, por cima do fogo, e some no fim
      const q = 1 - (1 - age / 300) ** 2, r = lw * (0.5 + 0.9 * q);
      c.globalAlpha = 1 - (age / 300) ** 3; spr(c, `WAVE${p.spOn ? '_SP' : ''}${pick[l]}`, x - r, SY - r / 2, r * 2, r);
    }
    for (let i = 0; i < 7; i++) {                           // brasas: cada uma com seu rumo, sempre o mesmo
      const t = long ? (now / 520 + i * 0.37 + l * 0.2) % 1 : age / 300 * (0.8 + i % 3 * 0.1), a = i * 2.4 + l * 1.3, z = (1 - t) * (i % 2 ? 7 : 5) + 1.5;
      c.globalAlpha = (1 - t) * 0.95;
      spr(c, 'SPARK', x + Math.cos(a) * lw * (0.15 + 0.62 * t) - z / 2, SY - 10 - (26 + i * 9) * t + 22 * t * t - z / 2, z, z);
    }
    c.globalAlpha = 1;
  });
  c.globalCompositeOperation = 'source-over';
}

export function text(c, s, x, y, size, color, align = 'left', font = 'Germania One') {
  c.font = `${size}px "${font}"`; c.textAlign = align; c.textBaseline = 'middle';
  c.lineWidth = Math.max(3, size / 6); c.lineJoin = 'round';
  c.strokeStyle = 'rgba(20,8,6,.9)'; c.strokeText(s, x, y);
  c.fillStyle = color; c.fillText(s, x, y);
}

export const POWER_ART = { breu: 'POW_BREU', corda: 'POW_CORDA', susto: 'LOBO0' };

// Placar da outra pessoa da sala
function drawMate(c, p, mate) {
  spr(c, 'SIGN', 4, 184, 130, 86);
  c.font = '13px "Germania One"';
  const dressed = mate.talking && mate.voice;             // falando com filtro: o rosto e o nome dele
  let name = dressed || mate.name;
  while (c.measureText(name).width > 108) name = `${name.replace(/\.{3}$/, '').slice(0, -1).trim()}...`;
  text(c, name, 14, 200, 13, dressed ? '#9fe06a' : mate.online ? '#ffe6b0' : '#a89a8a');
  if (!mate.online) c.globalAlpha = 0.45;
  face(c, dressed ? mate.mask : mate.pic, 12, 209, 38);
  c.globalAlpha = 1;
  if (mate.talking) for (let i = 0; i < 3; i++) { const h = 5 + 4 * Math.abs(Math.sin(performance.now() / 90 + i * 1.7)); c.fillStyle = '#9fe06a'; c.fillRect(108 + i * 5, 241 - h / 2, 3, h); }
  text(c, mate.score.toLocaleString('pt-BR'), 122, 226, 14, '#ffe6b0', 'right');
  text(c, mate.online ? `${mate.mult}x` : 'caiu', 56, 241, 14, '#d8c4ae', 'left');
  if (p.mode === 'dupla') text(c, `Dupla ${(p.score + mate.score).toLocaleString('pt-BR')}`, 16, 177, 13, '#ffd36a');
  else { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(14, 250, 108, 4); c.fillStyle = mate.rock < 333 ? '#e0402a' : '#e8b83a'; c.fillRect(14, 250, 108 * mate.rock / ROCK_MAX, 4); }
}

export function drawHud(c, p, now, len, keys, mate) {
  if (shown.bar) drawBar(c, p, now, len);
  else {                                                    // só o pavio: andamento da música
    const w = W * Math.min(1, Math.max(0, now / len));
    c.fillStyle = '#8a6a44'; c.fillRect(w, 2, W - w, 2);
    c.fillStyle = 'rgba(40,26,22,.8)'; c.fillRect(0, 2, w, 2);
    c.globalCompositeOperation = 'lighter'; glow(c, w, 3, 12, '255,150,50', 0.9); c.globalCompositeOperation = 'source-over';
  }

  spr(c, 'SIGN', 4, 276, 130, 80);
  text(c, p.score.toLocaleString('pt-BR'), 122, 293, 15, '#ffe6b0', 'right');
  const m = `${p.mult}x`, cheer = 1 - (now - p.doubled) / 700;
  if (cheer > 0 && cheer <= 1) { c.globalCompositeOperation = 'lighter'; glow(c, 34, 318, 46, p.spOn ? '90,180,255' : '255,150,50', cheer * 0.8); c.globalCompositeOperation = 'source-over'; }
  text(c, m, 14, 326, [26, 26, 26, 22, 17, 14][Math.min(5, m.length)], p.spOn ? '#8fe0ff' : ['#d8c4ae', '#ffe45a', '#8ff078', '#ff9a3c'][Math.min(3, p.level)], 'left', 'Sancreek');
  if (p.spOn) text(c, 'Fogo Assombrado', 69, 272, 14, '#8fe0ff', 'center');
  const led = p.leds;
  for (let i = 0; i < 10; i++) {
    c.fillStyle = i < led ? (p.spOn ? '#6cc8ff' : '#ff8a2a') : 'rgba(0,0,0,.45)';
    c.fillRect(66 + i * 5.6, 315, 4, 4);
  }
  text(c, p.combo, 122, 332, 15, p.combo >= 50 ? '#ffd24a' : '#e8d8c4', 'right');

  needle += (p.rock - needle) * 0.12;                       // manômetro no barril
  spr(c, 'METER', 504, 272, 132, 86);
  if (p.rock < 333 && now % 500 < 250) { c.globalCompositeOperation = 'lighter'; glow(c, 570, 315, 60, '255,40,10', 0.5); c.globalCompositeOperation = 'source-over'; }
  const a = Math.PI * (1 - needle / ROCK_MAX) + Math.sin(now / 60) * 0.02, cx = 570, cy = 317;
  c.strokeStyle = '#6a120c'; c.lineWidth = 3.4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * 38, cy - Math.sin(a) * 26); c.stroke();
  c.fillStyle = '#20100c'; c.beginPath(); c.arc(cx, cy, 5, 0, 7); c.fill();

  if (mate) drawMate(c, p, mate);
  if (p.mode === 'duelo') p.powers.forEach((k, i) => {        // feitiços guardados no lugar da garrafa
    const s = i ? 36 : 50;
    c.fillStyle = 'rgba(20,8,6,.7)'; c.fillRect(632 - s, 214 - i * 42 - (i ? 0 : 8), s, s);
    spr(c, POWER_ART[k], 634 - s, 216 - i * 42 - (i ? 0 : 8), s - 4, s - 4);
  });
  if (p.mode === 'duelo' && p.powers.length && now % 900 < 600) text(c, 'Solta!', 576, 232, 14, '#ffd36a', 'right');
  if (p.mode === 'duelo') return drawTail(c, p, now, keys);

  const x = 596, y = 158, ready = p.sp >= SP_MIN || p.spOn, lv = p.sp / SP_MAX * 84;     // garrafa
  if (ready || p.spFlash) { c.globalCompositeOperation = 'lighter'; glow(c, x + 16, y + 60, 62, '60,150,255', 0.45 + 0.2 * Math.sin(now / 110)); c.globalCompositeOperation = 'source-over'; }
  spr(c, 'BOTTLE', x, y, 32, 110);
  c.fillStyle = ready ? 'rgba(90,190,255,.85)' : 'rgba(240,160,50,.85)';
  c.fillRect(x + 6, y + 104 - Math.min(lv, 64), 20, Math.min(lv, 64));
  if (lv > 64) c.fillRect(x + 13, y + 104 - lv, 6, lv - 64);
  c.globalAlpha = 0.72; spr(c, 'ROTULO', x + 7, y + 42, 18, 60); c.globalAlpha = 1;
  c.globalCompositeOperation = 'lighter'; spr(c, 'GLASS', x, y, 32, 110); c.globalCompositeOperation = 'source-over';
  spr(c, 'BICA', x + 1, y - 16, 34, 22);
  if (p.sp >= SP_MIN && !p.spOn && now % 900 < 600) text(c, 'Solta!', x + 38, y - 24, 14, '#9fe2ff', 'right');

  drawTail(c, p, now, keys);
}

function drawTail(c, p, now, keys) {
  if (now < 0) text(c, Math.min(3, Math.ceil(-now / 1000)), W / 2, 160, 72, '#ffd36a', 'center', 'Sancreek');
  if (keys && now < 6000) keys.forEach((k, l) => text(c, k, laneX(l, p.lanes), SY + 24, 15, '#ffe6b0', 'center'));
  if (lyrics.length) drawLyrics(c, now);
  if (hasChords()) drawChords(c, now);
  drawMsg(c, p.spOn);
}
export function resetView() { bar = null; scroll = 0; lastNow = 0; needle = ROCK_MAX / 2; msg.t = -9999; }
