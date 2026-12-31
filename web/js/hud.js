// A HUD: boca de teatro com cortina, botija de moedas, balança com o galo e Seu Zé no trapézio (tools/hud_art.py). O que cada peça faz se decide em props.js.
import { spr, glow, piece, bit, hudMarks, W, H, side, tall } from './art.js';
import { face } from './perfil.js';
import { dress } from './vida.js';
import { chordAt, chordColor } from './chords.js';
import { SP_MIN } from './game.js';
import { burst, plate } from './ember.js';
import { quiver } from './cue.js';
import { Past, COLS } from './past.js';
import { UPRIGHT } from './rival.js';
import { Props, drop, FIRE, EMBER, COAL, WOOD, SING, OFFER, PULL } from './props.js';

export const INK = ['40,230,80', '255,50,50', '255,220,40', '60,130,255', '255,145,30', '186,70,255'];
export const PICK = { 2: [0, 3], 3: [0, 1, 2], 4: [0, 1, 2, 3], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };   // cor de cada pista
export const BAR = { w: 521, h: 28 };
const COL = 3, MID = 12.4, HALF = 8.8, LOST = '#75655d';      // barra: largura da coluna, linha do meio, até onde ela cresce e a cor do erro
const LEFT = 0, RIGHT = 1, TAU = Math.PI * 2;
export const props = new Props();
let drape = null, song = null;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

export function resetHud() { props.reset(); song = null; }

/** Número ou palavra pintada na madeira: uma sombra funda e a tinta por cima. */
export function painted(c, s, x, y, size, color, align = 'center', font = 'Germania One') {
  c.font = `${size}px "${font}"`; c.textAlign = align; c.textBaseline = 'middle';
  c.fillStyle = 'rgba(18,6,3,.85)'; c.fillText(s, x + size * 0.03, y + size * 0.075 + 0.5);
  c.fillStyle = color; c.fillText(s, x, y);
}
// A largura de cada texto, por ponto de letra: medir de novo a cada quadro custava mais que escrever. O placar muda sempre, então a lista recomeça quando cresce
const widths = new Map();
function fitted(c, s, size, room, font = 'Germania One') {
  const key = `${font}|${s}`;
  let w = widths.get(key);
  if (w === undefined) {
    c.font = `100px "${font}"`; w = c.measureText(s).width / 100;
    if (widths.size > 400) widths.clear();
    if (document.fonts.check(c.font)) widths.set(key, w);      // antes de a letra chegar, a medida é de outra
  }
  return Math.min(size, room / w);
}
function rope(c, x0, y0, x1, y1, w = 1.6) {
  c.lineCap = 'butt';
  for (const [d, s] of [[w + 1.2, '#26140c'], [w, '#ba8648']]) { c.lineWidth = d; c.strokeStyle = s; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
}

/* ------------------------------------------------ moldura */

// O pano é pintado uma vez só, com cinco repetições das pregas, e depois só se estica
function cloth() {
  const w = 160, h = 332, k = 2, cv = new OffscreenCanvas(w * k, h * k), g = cv.getContext('2d');
  g.scale(k, k);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0);
  for (let i = 0; i <= 24; i++) g.lineTo(w * (0.86 + 0.14 * Math.cos(i / 24 * 3.3)), h * i / 24);
  g.lineTo(0, h); g.clip();
  for (let i = 0; i < 5; i++) { bit(g, 'CURTAIN', i * 32, 0, 32.3, h); bit(g, 'HEM', i * 32, h - 15, 32.3, 15); }
  const s = g.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, 'rgba(8,0,4,.72)'); s.addColorStop(0.14, 'rgba(8,0,4,.12)'); s.addColorStop(0.7, 'rgba(8,0,4,0)'); s.addColorStop(1, 'rgba(8,0,4,.08)');
  g.fillStyle = s; g.fillRect(0, 0, w, h);
  return cv;
}
/** Uma banda da cortina, presa na beirada da tela; w é quanto ela cobre. */
export function curtain(c, s, w) {
  drape ??= cloth();
  c.save(); c.translate(s === RIGHT ? W + side() : -side(), 28); if (s === RIGHT) c.scale(-1, 1);
  c.drawImage(drape, 0, 0, w, H - 28);
  c.restore();
}
let wide = false, round = false;                               // round: botões redondos nos cantos de baixo
/** Tocando nos pinos, deitado, a esteira vai de beira a beira e passa na frente das cortinas. */
export const setWide = (on, pads = false) => { wide = on; round = pads; };
/** k: quanto a esteira larga já está na frente delas; 1 com as cortinas abertas. */
function curtains(c, w, k) {
  const x0 = -side(), x1 = W + side(), y = (1 - k) * 280;
  c.save();
  if (wide && k > 0) { c.beginPath(); c.moveTo(x0, 0); c.lineTo(x1, 0); c.lineTo(x1, 288 + y); c.lineTo(W / 2, 85 + y); c.lineTo(x0, 288 + y); c.clip(); }      // a linha é a do trilho, de cada beira até o fundo
  for (const s of [LEFT, RIGHT]) curtain(c, s, w);
  c.restore();
}
/** Sem faixa vazia ao lado, a cortina encolhe até a franja. */
export const openWidth = () => clamp(side(), 14, 66);

export function lintel(c) {
  const n = 96;
  for (let x = -Math.ceil(side() / n + 0.5) * n; x < W + side(); x += n) bit(c, 'LINTEL', x, 0, n + 0.3, 31);
}

function frame(c, x, w) {                                   // as pontas da moldura ficam; o meio estica
  bit(c, 'FRAME', x, 0, 12, BAR.h, 0, 12);
  bit(c, 'FRAME', x + 12, 0, w - 24, BAR.h, 12, 52);
  bit(c, 'FRAME', x + w - 12, 0, 12, BAR.h, 64, 12);
}

/** A verga, com a barra ainda vazia. */
export function mouth(c, bar) { lintel(c); if (bar) squeeze(c, () => frame(c, W / 2 - BAR.w / 2, BAR.w)); }
/** Em pé a barra não cabe inteira: encolhe. */
function squeeze(c, draw) { const k = Math.min(1, (W + 2 * side() - 12) / BAR.w); c.save(); c.translate(W / 2, 3 * (1 - k)); c.scale(k, k); c.translate(-W / 2, 0); draw(); c.restore(); }

/** A música inteira: cada coluna nasce na linha do meio quando a nota passa e cresce igual para cima e para baixo; o que falta fica vazio (past.js). */
function drawBar(c, p, now, len) {
  const x = W / 2 - BAR.w / 2, x0 = x + 7, w = COLS * COL, k = 4, u = w * clamp(now / len, 0, 1);
  frame(c, x, BAR.w);
  if (song?.p !== p) { const cv = new OffscreenCanvas(w * k, HALF * 2 * k), g = cv.getContext('2d'); g.scale(k, k); song = Object.assign(new Past(p, len), { cv, g }); }
  for (const i of song.step()) {                            // cada coluna é pintada uma vez, e de novo só enquanto a nota soa
    const { tall, parts } = song.sum(i), h = Math.max(1.6, tall * HALF);
    for (const [l, till] of parts.reverse()) { song.g.fillStyle = l < 0 ? LOST : `rgb(${INK[PICK[p.lanes][l]]})`; song.g.fillRect(i * COL, HALF - h * till, COL - 0.5, h * till * 2); }
  }
  c.fillStyle = 'rgba(190,120,70,.28)'; c.fillRect(x0, MID - 0.25, w, 0.5);
  c.drawImage(song.cv, x0, MID - HALF, w, HALF * 2);
  c.fillStyle = '#eeb04e'; c.fillRect(x0, 23.7, u, 1.8);
  c.fillStyle = '#ffe8aa'; c.fillRect(x0 + u - 0.6, 3, 1.2, 19);
  c.fillStyle = '#fff4ce'; c.fillRect(x0 + u - 1, 22.9, 2, 3.4);
}
/** Sem a barra, só o pavio: o andamento da música. */
function fuse(c, now, len) {
  const w = BAR.w * clamp(now / len, 0, 1), x = W / 2 - BAR.w / 2;
  c.fillStyle = '#3c2014'; c.fillRect(x, 13, w, 3);
  c.fillStyle = '#d8b070'; c.fillRect(x + w, 13, BAR.w - w, 3);
  c.globalCompositeOperation = 'lighter'; glow(c, x + w, 14.5, 12, '255,150,50', 0.9); c.globalCompositeOperation = 'source-over';
}

/** Cinco medalhões: dois acordes que passaram, sem cor; o de agora, maior; os dois próximos. few: sem os que passaram. */
export function medals(c, list, now, x, y, few) {
  const i = chordAt(list, now);
  [[-2, -46, 8.8, 0.7], [-1, -25.5, 8.8, 0.85], [0, 0, 12.6, 1], [1, 25.5, 8.8, 1], [2, 46, 8.8, 0.9]].forEach(([d, dx, r, a]) => {
    const h = list[i + d];
    if (!h || (i < 0 && d < 1) || few && d < 0) return;
    const rgb = `rgb(${chordColor(h[1])})`;
    c.globalAlpha = a;
    bit(c, d ? 'DISC' : 'DISC_ON', x + dx - r * 14 / 13, y - r * 14 / 13, r * 28 / 13, r * 28 / 13);
    if (d >= 0) { c.lineWidth = d ? 1 : 1.5; c.strokeStyle = rgb; c.beginPath(); c.arc(x + dx, y, r * 0.88, 0, TAU); c.stroke(); }
    painted(c, h[1], x + dx, y + 0.4, fitted(c, h[1], r * 1.12, r * 1.5), d < 0 ? '#b5aaa2' : d ? rgb : '#fff0d0');
    c.globalAlpha = 1;
  });
}

/* ------------------------------------------------ peças: x, y é onde cai o canto da imagem do conjunto; s, pontos da tela por ponto da folha */

const smoke = (c, x, y, s, now, a) => { for (let i = 0; i < 4; i++) { const k = (now / 2600 + i / 4) % 1; glow(c, x + Math.sin(k * 5 + i * 2) * 8 * s, y - k * 110 * s, (14 + 34 * k) * s, '150,142,140', a * Math.sin(Math.PI * k)); } };

export function drawScale(c, p, x, y, s, now) {
  const m = hudMarks.S, r = props.needle, t = (r - 0.5) * 0.62, at = (q, dy = 0) => [x + q[0] * s, y + (q[1] + dy) * s], put = (n, dx = 0, dy = 0) => piece(c, n, x + dx * s, y + dy * s, s);
  const down = t * 45.6, tilt = -t * 0.45, lift = Math.abs(t) * 0;
  put('S_PLATE0', 0, down); put('S_PLATE1', 0, -down);
  const kind = props.fire, step = [m.log_x[0] - m.log[0], m.log_z[1] - m.log[1]], [px, py] = at(m.fire, down);
  if (kind === FIRE && !props.out) { c.globalCompositeOperation = 'lighter'; glow(c, px, py, 105 * s, p.spOn ? '40,120,255' : '255,120,30', 0.42); c.globalCompositeOperation = 'source-over'; }
  [[0, -1], [0, 0], [0, 1], [1, -0.5], [1, 0.5], [2, 0]].slice(0, props.logs).forEach(([row, col]) => put(`S_LOG${props.out ? COAL : kind}`, col * step[0], down + row * step[1]));
  if (props.out || kind === COAL) smoke(c, px, py, s, now, 0.30);
  if (kind === EMBER && !props.out) { smoke(c, px, py, s, now, 0.10); c.globalCompositeOperation = 'lighter'; glow(c, px, py + 14 * s, 66 * s, '255,70,16', 0.26 + 0.08 * Math.sin(now / 420)); c.globalCompositeOperation = 'source-over'; }
  if (kind === FIRE && !props.out) {
    const f = Math.abs(now / 90 | 0), id = `BONFIRE${p.spOn ? '_SP' : ''}`;
    c.globalCompositeOperation = 'lighter';
    spr(c, `${id}${f % 6}`, px - 68 * s, py - 132 * s, 136 * s, 170 * s);
    c.globalAlpha = 0.7; spr(c, `${id}${(f + 3) % 6}`, px - 62 * s, py - 72 * s, 104 * s, 116 * s); c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  put('S_BASE');
  c.save();
  c.translate(...at(m.pivot)); c.rotate(tilt);
  const [ox, oy] = [-m.pivot[0] * s, (-m.pivot[1] + lift) * s];
  piece(c, 'S_BEAM', ox, oy, s);
  if (props.out) c.rotate(1.25);                            // perdeu: o galo tomba
  else if (props.cock === SING) c.translate(0, -Math.abs(Math.sin(now / 130)) * 3 * s);
  piece(c, `S_COCK${props.out ? 3 : props.cock}`, ox, oy, s);
  c.restore();
  c.save();
  c.translate(...at(m.needle)); c.rotate(clamp((r - 0.5) * Math.PI, -1.32, 1.32) + Math.sin(now / 60) * 0.02);
  piece(c, 'S_NEEDLE', -m.needle[0] * s, -m.needle[1] * s, s);
  c.restore();
  if (p.rock < 333 && !props.out && now % 700 < 350) { c.globalCompositeOperation = 'lighter'; glow(c, x + m.needle[0] * s, y + (m.needle[1] - 40) * s, 110 * s, '255,40,10', 0.42); c.globalCompositeOperation = 'source-over'; }
}

/** from: de que altura as moedas caem. */
export function drawJar(c, p, x, y, s, now, from) {
  const m = hudMarks.J, mx = x + m.mouth[0] * s, my = y + m.mouth[1] * s;
  piece(c, 'J_POT', x, y, s);
  if (props.gold === 5) { c.globalCompositeOperation = 'lighter'; glow(c, mx, my - 20 * s, 130 * s, '255,170,50', 0.22 + 0.06 * Math.sin(now / 500)); c.globalCompositeOperation = 'source-over'; }
  for (const o of props.coins) {
    const k = drop(o, now), z = [40, 60, 48][o.size] * s, cx = mx + [-22, 20, -4][o.side] * s, cy = from + (my - from) * k;
    for (let i = 0; i < (o.size === 2 ? 4 : 1); i++) piece(c, `J_COIN${(now / 60 + i + o.side | 0) % 3}`, cx + [0, 26, -24, 6][i] * s - z / 2, cy - [0, 22, 30, 52][i] * s - z / 2, z / 120);
  }
  if (props.gold) piece(c, `J_GOLD${props.gold}`, x, y, s);
}

/** A cachaça vai até o nível; lá em cima, o menisco. */
function liquor(c, id, lv, x, y, s) {
  const m = hudMarks.Z, z = 0.07 + 1.52 * lv, top = m.bottom[1] + (m.full[1] - m.bottom[1]) * lv;
  piece(c, id, x, y, s, top);
  return [top, (z < 1.08 ? 0.385 : z < 1.32 ? 0.385 - (z - 1.08) * 0.21 : z < 1.56 ? 0.335 - (z - 1.32) * 0.75 : 0.15) * 70];
}

/** Um pêndulo só, preso na verga: tábua, Seu Zé, alambique e garrafa. As pernas repetem com atraso. */
export function drawZe(c, p, x, y, s, now) {
  const m = hudMarks.Z, a = props.swing * Math.PI / 180, ang = a * Math.sin(props.phase), arm = props.arm, live = props.glow(p), ready = p.sp >= SP_MIN || p.spOn, put = n => piece(c, n, 0, 0, 1);
  c.save();
  c.translate(x + m.top[0] * s, y + m.top[1] * s); c.scale(s, s); c.rotate(-ang); c.translate(-m.top[0], -m.top[1]);
  const line = (q, dx) => { c.lineWidth = 2.6; c.strokeStyle = 'rgba(222,196,150,.62)'; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] + dx, m.top[1]); c.stroke(); };
  for (const q of [m.rope0, m.rope1]) rope(c, q[0], q[1], q[0], m.top[1], 5);
  line(m.crown, -6);
  put('Z_STILL');
  c.globalCompositeOperation = 'lighter'; spr(c, `BONFIRE${Math.abs(now / 110 | 0) % 6}`, m.fire[0] - 19, m.fire[1] - 38, 38, 46); c.globalCompositeOperation = 'source-over';
  put('Z_BODY');
  [0.7, 1].forEach((late, i) => {                          // uma de cada lado do tronco; o joelho fica na beirada da tábua, a canela é que balança
    c.save(); c.translate(...m[`leg${i}`]); c.rotate(ang - a * 2.1 * Math.sin(props.phase - late)); c.translate(-m.knee[0], -m.knee[1]);
    put('Z_LEG'); c.restore();
  });
  c.save();                                                 // a cabeça acompanha; com raiva, treme
  c.translate(m.neck[0], m.neck[1]); c.rotate(Math.sin(props.phase - 1.2) * a * 0.7 + (props.face === 0 ? Math.sin(now / 45) * 0.018 : props.face === 5 ? Math.sin(now / 150) * 0.05 : 0)); c.translate(-m.neck[0], -m.neck[1]);
  put(`Z_HEAD${props.face}`); c.restore();
  c.save();
  if (arm === OFFER) c.translate(4, -17);
  if (ready && !p.spOn && props.swing > 0.1) c.translate(quiver(now) * 6, 0);      // já dá para quebrar: treme e descansa; com menos movimento, não
  if (live) { const k = live * (0.92 + 0.08 * Math.sin(now / 320)); c.globalCompositeOperation = 'lighter'; glow(c, m.bottom[0], m.bottom[1] - 70, 130, '255,150,40', 0.34 * k); c.globalCompositeOperation = 'source-over'; }
  const lv = clamp(props.level, 0, 1);
  if (lv > 0.012) {
    const [top, r] = liquor(c, 'Z_LIQUID', lv, 0, 0, 1);
    if (live) { c.globalAlpha = live; liquor(c, 'Z_SHINE', lv, 0, 0, 1); c.globalAlpha = 1; }
    c.fillStyle = `rgba(255,${190 + 40 * live | 0},${90 + 60 * live | 0},.85)`; c.beginPath(); c.ellipse(m.bottom[0], top, r, r * 0.13, 0, 0, TAU); c.fill();
    if (arm === PULL) { c.fillStyle = 'rgba(255,176,60,.86)'; c.fillRect(m.spout[0] - 4.5, m.spout[1], 9, top - m.spout[1]); c.fillStyle = 'rgba(255,240,190,.7)'; c.fillRect(m.spout[0] - 2.5, m.spout[1], 2, top - m.spout[1]); }
  }
  put('Z_GLASS');
  if (live) {                                               // a luz nasce na cachaça e atravessa o vidro; o azul fica no contorno
    if (lv > 0.012) { c.globalAlpha = 0.55 * live; liquor(c, 'Z_SHINE', lv, 0, 0, 1); }
    c.globalAlpha = live; put('Z_LIT'); c.globalAlpha = 1;
    c.globalCompositeOperation = 'lighter'; glow(c, m.bottom[0], m.bottom[1] - 20 - 60 * lv, 62, '255,120,10', 0.38 * live); c.globalCompositeOperation = 'source-over';
  }
  if (ready) {                                              // uma chama azul só, baixinha, na base
    const h = 40 + 14 * live;
    c.globalAlpha = 0.65 + 0.3 * live; spr(c, `FLAME_SP${now / 90 & 7}`, m.bottom[0] - 42, m.bottom[1] + 12 - h, 34, h); c.globalAlpha = 1;
  }
  c.restore();
  if (arm !== PULL && arm !== OFFER && !p.spOn) { const k = now / 1900 % 1; if (k < 0.5) { c.fillStyle = '#ffb63c'; c.beginPath(); c.ellipse(m.spout[0], m.spout[1] + 6 + (m.bottom[1] - 14 - m.spout[1]) * (k * 2) ** 2, 3, 5, 0, 0, TAU); c.fill(); } }
  c.save(); c.translate(m.lever[0], m.lever[1]); c.rotate(arm === PULL ? -2.35 : 0); c.translate(-m.lever[0], -m.lever[1]); put('Z_LEVER'); c.restore();
  put(`Z_ARM${arm}`);
  line(m[`hand${arm}`], 110);                               // por fora da aba do chapéu: não raspa no rosto
  c.restore();
}

/** Medalhão do multiplicador: os dez cravos acendem até dobrar. w: largura. */
export function drawWheel(c, p, x, y, w, now) {
  const u = w / 60, cx = x + w / 2, cy = y + w / 2, cheer = 1 - (now - p.doubled) / 700, m = `${p.mult}x`;
  burst(c, cx, cy, w * 0.95, 1 - cheer, p.spOn);
  bit(c, 'WHEEL', x, y, w, w);
  for (let i = 0; i < p.leds; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const x = cx + Math.cos(a) * 22.2 * u, y = cy + Math.sin(a) * 22.2 * u; c.globalCompositeOperation = 'lighter'; glow(c, x, y, 8 * u, '255,150,40', 0.7); c.globalCompositeOperation = 'source-over'; bit(c, 'STUD', x - 4 * u, y - 4 * u, 8 * u, 8 * u); }
  painted(c, m, cx, cy + 0.6, fitted(c, m, 21 * u, 29 * u, 'Sancreek'), ['#ffecc4', '#ffe45a', '#a8f090', '#ffb05c'][Math.min(3, p.level)], 'center', 'Sancreek');
}
export function drawRow(c, p, x, y, w) {
  bit(c, 'ROW', x, y, w, w * 28 / 58);
  painted(c, p.combo, x + w / 2, y + w * 0.175, w * 0.27, p.combo >= 50 ? '#ffd24a' : '#ffecc4');
}
export function drawScore(c, p, x, y, w) {
  const s = p.score.toLocaleString('pt-BR');
  bit(c, 'SCORE', x, y, w, w * 22 / 76);
  painted(c, s, x + w / 2, y + w * 0.148, fitted(c, s, w * 0.225, w * 0.84), '#ffecc4');
}

export const POWER_ART = { breu: 'POW_BREU', corda: 'POW_CORDA', susto: 'LOBO0' };
/** No duelo, os feitiços guardados ficam pendurados no lugar do trapézio. */
function slots(c, p, x, y, now) {
  p.powers.forEach((k, i) => {
    const s = i ? 34 : 50, u = x - (i ? 14 + i * 38 : 0) - s, v = y;
    for (const q of [0.2, 0.8]) rope(c, u + s * q, 28, u + s * q, v + 3);
    bit(c, 'SLOT', u, v, s, s); spr(c, POWER_ART[k], u + s * 0.13, v + s * 0.13, s * 0.74, s * 0.74);
  });
  if (p.powers.length && now % 900 < 600) bit(c, 'DALE', x - 52, y + 53, 54, 20);
}

/** Placar da outra pessoa da sala. Falando com filtro, valem o rosto e o nome dele. */
export function drawMate(c, p, mate, x, y, w) {
  const u = w / 112, dressed = mate.talking && mate.voice, name = dressed || mate.name;
  bit(c, 'MATE', x, y, w, 52 * u);
  if (!mate.online) c.globalAlpha = 0.45;
  face(c, dressed ? mate.mask : mate.pic, x + 8 * u, y + 8 * u, 30 * u);
  if (!dressed && mate.wear) dress(c, mate.pic, x + 8 * u, y + 8 * u, 30 * u, mate.wear);
  c.globalAlpha = 1;
  painted(c, name, x + 42 * u, y + 13 * u, fitted(c, name, 12 * u, (mate.talking ? 46 : 62) * u), dressed ? '#9fe06a' : mate.online ? '#ffe6b0' : '#a89a8a', 'left');
  if (mate.talking) for (let i = 0; i < 3; i++) { const h = (5 + 4 * Math.abs(Math.sin(performance.now() / 90 + i * 1.7))) * u; c.fillStyle = '#9fe06a'; c.fillRect(x + (91 + i * 5) * u, y + 13 * u - h / 2, 3 * u, h); }
  const s = mate.score.toLocaleString('pt-BR'), k = mate.online ? `${mate.mult}x` : 'caiu';
  painted(c, k, x + 42 * u, y + 29 * u, fitted(c, k, 13 * u, 22 * u), '#ffd8a0', 'left');
  painted(c, s, x + 104 * u, y + 29 * u, fitted(c, s, 13 * u, 38 * u), '#ffe6b0', 'right');
  if (p.mode === 'dupla') { const t = `Dupla ${(p.score + mate.score).toLocaleString('pt-BR')}`; painted(c, t, x + 56 * u, y + 43 * u, fitted(c, t, 10.5 * u, 96 * u), '#ffd36a'); }
  else { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x + 8 * u, y + 42 * u, 96 * u, 4 * u); c.fillStyle = mate.rock < 333 ? '#e0402a' : '#e8b83a'; c.fillRect(x + 8 * u, y + 42 * u, 96 * u * mate.rock / 1000, 4 * u); }
}

/** O nome de cada um pendurado em cima do seu músico, com a cor da pessoa. Fica abaixo dos acordes e da letra. */
export function drawNames(c, duo, tags, fall) {
  const up = -(1 - soft(fall)) * 260, w = 74, h = w * 22 / 76;
  tags.forEach(([at, top], k) => {
    const x = Math.min(Math.max(at, round ? 164 + w / 2 - side() : -1e9), W + side() - 162 - w / 2), l = x - w / 2, y = Math.max(k ? 65 : 61, top - h - 2) + up;      // à direita fica o botão de memes
    for (const q of [0.14, 0.86]) rope(c, l + w * q, 28, l + w * q, y + 3);
    bit(c, 'SCORE', l, y, w, h);
    painted(c, duo.who[k].name, x, y + w * 0.13, fitted(c, duo.who[k].name, 13, w * 0.86), '#ffecc4');
    c.fillStyle = duo.hues[k]; c.fillRect(l + 5, y + h - 4.5, w - 10, 2.5);
  });
}

/** Placar da turma (mais de duas pessoas): no duelo, todos em ordem; com a turma junta, a soma e os outros. */
export const ROW_H = 14.5;
export function crowdRows(p, mate) {
  const all = mate.crowd.map((q, i) => i === mate.you ? { ...q, score: p.score, me: true } : q);
  if (p.mode === 'dupla') return [{ total: true, name: 'Turma', score: all.reduce((s, q) => s + q.score, 0) }, ...all.filter(q => !q.me)];
  const out = q => q.how === 4 ? 2 : +(q.how === 2);
  return all.sort((a, b) => out(a) - out(b) || b.score - a.score);
}
function drawCrowd(c, p, mate, x, y, w, l = crowdRows(p, mate), from = 0) {
  if (wide && l.length > 4 && !from) { drawCrowd(c, p, mate, W + side() - 5 - w, y, w, l.slice(4), 4); l = l.slice(0, 4); }      // metade de cada lado, fora da esteira larga
  c.fillStyle = 'rgba(28,14,8,.72)'; c.fillRect(x, y, w, l.length * ROW_H + 3);
  l.forEach((q, i) => {
    const m = y + 1.5 + (i + 0.5) * ROW_H, gone = q.how === 1 || q.how === 2 || q.how === 4;
    if (q.me) { c.fillStyle = 'rgba(232,184,58,.28)'; c.fillRect(x, m - ROW_H / 2, w, ROW_H); }
    if (p.mode === 'duelo') painted(c, `${from + i + 1}`, x + 7, m, 9, '#ffd8a0');
    if (!q.total) { c.globalAlpha = gone ? 0.45 : 1; face(c, q.talking && q.mask || q.pic, x + 13, m - 6.5, 13); c.globalAlpha = 1; }
    const s = q.how === 1 ? 'caiu' : q.how === 2 ? 'apagou' : q.how === 4 ? 'saiu' : q.score.toLocaleString('pt-BR');
    painted(c, q.name, x + (q.total ? 5 : 29), m, fitted(c, q.name, 9.5, q.total ? 32 : 34), q.total ? '#ffd36a' : q.talking ? '#9fe06a' : gone ? '#a89a8a' : '#ffe6b0', 'left');      // verde: falando agora
    painted(c, s, x + w - 4, m, fitted(c, s, 9.5, q.total ? 56 : 31), q.total ? '#ffd36a' : gone ? '#e0705a' : '#ffecc4', 'right');
  });
}

/* ------------------------------------------------ tudo junto */

/** Escala e canto de cada conjunto. s: pontos da tela por ponto da folha de peças. */
export const ZE = 0.2585, SCALE = 0.257, JAR = 0.271;
export const DALE_X = 36, DALE_Y = 392;                     // em pé, a plaquinha da garrafa desce para perto do polegar: a contar da direita e de baixo
/** Há garrafa ou feitiço para soltar. */
export const ready = p => (p.mode === 'duelo' ? p.powers.length > 0 : p.sp >= SP_MIN && !p.spOn);
/** O alto da placa da outra pessoa: em pé, embaixo da letra e dos recados. */
export const mateY = few => tall() ? 275 : few ? 178 : 122;
/** A placa da outra pessoa, na sala de duas: a esteira larga e os botões só deixam livre o alto. */
export const mateAt = few => wide || round ? [60 - side(), 34] : [5 - side(), mateY(few)];
/** few: a esteira larga ou os botões redondos tomam os cantos de baixo, e as peças sobem, menores. fall: 0 as peças estão fora da tela, 1 no lugar; open: 0 cortina fechada, 1 aberta. */
export function drawStage(c, p, now, len, mate, bar, { fall, open }, still = false, few = false) {
  const x0 = -side(), x1 = W + side(), up = -(1 - soft(fall)) * 260, low = few ? up : (1 - soft(fall)) * 130, w = openWidth();
  const pull = w + (Math.min(w + 46, W * 0.16) - w) * soft(props.drape) * +(p.rock < 333 || props.drape > 0.02);
  if (open >= 1) curtains(c, pull, 1);
  if (fall > 0 && !p.free) {                                // na Cantoria não há placar
    const wheel = few ? 50 : 58, row = few ? 80 : 90, use = p.sp >= SP_MIN && !p.spOn && now % 900 < 600, near = tall() && ready(p);
    for (const x of [0.27, 0.73]) rope(c, x0 + 5 + wheel * x, 20, x0 + 5 + wheel * x, row + 10 + up);
    drawWheel(c, p, x0 + 5, (few ? 32 : 33) + up, wheel, now); drawRow(c, p, x0 + 6, row + up, wheel - 1);
    if (few) { drawJar(c, p, x0 - 3, 97 + low, 0.165, now, 104); drawScore(c, p, x0 + 3, 155 + low, 62); drawScale(c, p, x1 - 84, 103 + low, 0.158, now); }
    else { drawJar(c, p, x0 - 16, 248 + low, JAR, now, 118); drawScore(c, p, x0 + 6, 336 + low, 76); drawScale(c, p, x1 - 129, 249 + low, SCALE, now); }
    if (near) { const x = x1 - DALE_X - 31, y = H - DALE_Y - 11.5; plate(c, x, y, 62, now, still); bit(c, 'DALE', x, y, 62, 23); }
    if (p.mode === 'duelo') slots(c, p, x1 - 8, (few ? 74 : 92) + up, now);
    else if (few) {
      drawZe(c, p, x1 - 114, 17.5 + up, 0.19, now);
      if (use && !near) { plate(c, x1 - 146, 128 + up, 54, now, still); bit(c, 'DALE', x1 - 146, 128 + up, 54, 20); }
    } else {
      drawZe(c, p, x1 - 140, 17.5 + up, ZE, now);
      if (use) { plate(c, x1 - 107, 176 + up, 54, now, still); bit(c, 'DALE', x1 - 107, 176 + up, 54, 20); }
    }
    if (mate?.crowd) drawCrowd(c, p, mate, x0 + (round ? 60 : 5), (round ? 34 : mateY(few)) + up, 100);
    else if (mate) {
      const v = mate.rival?.on && mate.rival, at = mateAt(few), [x, y] = v ? v.plate(...at) : at;
      if (v?.spot) for (const k of [16, 84]) rope(c, x + k, 28, x + k, y + 4 + up);      // ao lado, a placa pende da verga
      if (v && (!tall() || H > UPRIGHT)) v.draw(c, x, y + up, (1 - soft(fall)) * 130, c.canvas.height / H, performance.now());      // em pé numa tela curta, a esteira tomaria o lugar
      drawMate(c, p, mate, x, y + up, 100);
    }
  }
  if (open < 1) shut(c, open);
  lintel(c);
  squeeze(c, () => { if (bar) drawBar(c, p, now, len); else fuse(c, now, len); });
}
/** Cortina correndo: 0 fechada, 1 aberta. */
export function shut(c, open) {
  const w = openWidth(), all = (W / 2 + side()) * 1.17;
  curtains(c, all + (w - all) * open, clamp(open * 5 - 4, 0, 1));
}
