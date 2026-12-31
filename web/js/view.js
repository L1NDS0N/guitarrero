// Esteira em perspectiva, notas e textos. O painel, a moldura e a cortina são de hud.js.
import { UP, DOWN, HAMMER, PULL, bend, source, legs, sideOf, toward } from './thumbs.js';
import { spr, skins, turn, strip, glow, detail, side, standing, tall, W, H } from './art.js';
import { WAVES } from './pintor.js';
import { drawWood, RAIL, duet } from './yard.js';
import { drawString, drawHeld } from './strings.js';
import { boardColor } from './chords.js';
import { aim, fire } from './ember.js';
import { drawStage, drawNames, medals, setWide, props, ready, resetHud, INK as COLOR, PICK, DALE_X, DALE_Y } from './hud.js';
import { APPROACH, SP, HOPO } from './game.js';
import { moonNote, drawMoons } from './moonview.js';
import { moveNote, moveTail, drawMoves } from './moveview.js';
import { words } from './rival.js';
import { light, lit } from './silaba.js';
import * as kit from './kitview.js';
import { drawPads } from './padview.js';

const DEPTH = 3.2;
let HY = 85, SY = 300, FAR = SY - HY;                       // horizonte, linha dos alvos e a distância entre os dois
// Largura da pista na linha dos alvos: a de sempre e com a tela em pé. Tocando nos pinos, deitado, a esteira vai de uma beira da tela à outra
const LANE_W = [{ 2: 88, 3: 76, 4: 66, 5: 60, 6: 55 }, { 2: 130, 3: 120, 4: 100, 5: 82, 6: 68 }], BIG = 124;      // o pino não cresce mais do que BIG, por mais larga que seja a pista
/** O dedo aperta o próprio pino, numa esteira que toma a tela: em pé, sempre; deitado, se a pessoa quis. */
export const pins = () => shown.pins || standing();
const wide = () => shown.pins && !tall() && !shown.kit;     // na bateria, de cada lado da esteira sobra o bumbo, para qualquer polegar
const laneW = n => wide() ? (W + 2 * side()) / n : shown.kit && shown.pins && !tall() ? 100 : LANE_W[+tall()][n];
/** Põe a esteira na tela de agora; a cada quadro, depois de fit (art.js). Medidas iguais às de Board.java. */
export function place() { setWide(wide()); HY = tall() ? 118 : 85; SY = tall() ? H - 158 : 300; FAR = SY - HY; }
// Os botões redondos, com o celular deitado e fora dos pinos: [x, y, raio] de cada pista (arrange.js), ou nenhum. A cada quadro, depois de place
let spots = [];
export const setPads = l => { spots = l.map(([x, y, r]) => [x - side(), y, r]); setWide(wide(), spots.length > 0); };
export const buttons = () => spots.length > 0;
/** As peças do painel sobem, menores: a esteira larga ou os botões tomam os cantos de baixo. */
export const raised = () => pins() || buttons();
/** A largura da tela, na medida da esteira: é nela que arrange.js põe os botões. */
export const spread = () => W + 2 * side();
/** O que a esteira da outra pessoa não pode cobrir: os botões, com a corda em volta, ou a botija e a balança. */
export const taken = () => (buttons() ? spots.map(([x, y, r]) => [x + side(), y, r * 1.12]) : [[30, 310, 58], [spread() - 64, 310, 68]]);
/** Onde o dedo aperta a pista l: no botão ou no pino. */
export const spot = (l, n) => spots[l] ?? [laneX(l, n), SY, 0];
// O que a pessoa liga e desliga na tela Opções
export const shown = { bar: true, chords: true, tint: true, strings: true, pins: false, kit: false, still: false };       // still: menos movimento ou aparelho fraco, sem faísca nem fumaça
let chords = [];
export const setChords = l => { chords = l ?? []; };
let moons = null;                                            // luas do manche, só desta partida (moons.js)
export const setMoons = m => { moons = m; };
let moves = null;                                            // manobras do manche, só desta partida (tricks.js)
export const setMoves = m => { moves = m; };
const hasChords = () => shown.chords && chords.length > 0;
let msg = { text: '', t: -9999 }, scroll = 0, lastNow = 0, tail = 0;                        // tail: a nota mais antiga que ainda pode estar passando
let dx = 0;                                                  // quanto a esteira chega para o lado, com a da outra pessoa junto (rival.js)
export const shift = v => { dx = v; };
/** Meia largura da esteira na linha dos alvos, com os trilhos. */
export const span = n => laneW(n) * n / 2 + RAIL[0];

let down = 0;                                                // cantando, os versos descem para junto das faixas (canto.js)
export const low = v => { down = v; };
export const say = (text, t) => { msg = { text, t, lines: null }; };          // frase comprida fica mais tempo
export const saying = () => msg.text;

let lyrics = [], lyrI = 0, heat = [];                       // heat: de cada verso, a hora das sílabas (silaba.js)
/** melody: a melodia da voz, que diz quando acender cada sílaba. */
export const setLyrics = (l, melody) => { lyrics = l; lyrI = 0; heat = light(l, melody); };
const SUNG = '#ffc24d', HOT = '#ff7a1a';                    // a já cantada e a de agora, em brasa
export const lyricAt = now => lyrics.find(l => now >= l[0] && now < l[1])?.[2] ?? '';

const SKY = 270;                                            // em pé, a letra fica no céu, entre a botija e Seu Zé, para não cobrir a turma; cantando, desce para junto das faixas
function drawLyrics(c, now, x, room) {                               // verso atual e, em tom suave, o próximo
  if (lyrics[lyrI - 1]?.[1] > now) lyrI = 0;
  while (lyrI < lyrics.length && now >= lyrics[lyrI][1]) lyrI++;
  const up = tall(), cur = lyrics[lyrI], on = cur && now >= cur[0], next = on ? lyrics[lyrI + 1] : cur;
  const line = (s, y, size, color, row) => {
    c.font = `${size}px "Germania One"`;
    const wide = c.measureText(s).width, k = Math.min(1, room / wide), left = x - wide * k / 2;
    text(c, s, x, y, size * k, color, 'center');
    const [from, to] = row ? lit(row, now) : [0, 0];
    if (!to) return;
    c.textAlign = 'left';
    if (from) { c.fillStyle = SUNG; c.fillText(s.slice(0, from), left, y); }
    c.fillStyle = HOT; c.fillText(s.slice(from, to), left + (from ? c.measureText(s.slice(0, from)).width : 0), y);
  };
  if (on) line(cur[2], up ? down ? 196 : 84 : 43 + down, down ? 23 : 19, '#fff3cf', heat[lyrI]);
  if (next && next[0] - now < 6000) line(next[2], up ? down ? 217 : 104 : 60 + down, 15, '#b9aca0');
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
  const size = 19 * msg.fit + Math.max(0, 160 - age) / 16, y = (tall() ? 246 : 54 + (lyrics.length ? 33 : hasChords() ? 24 : 0)) - Math.max(0, age - life + 400) / (lyrics.length ? 80 : 20);
  msg.lines.forEach((s, i) => text(c, s, W / 2 + dx, y + i * 21 * msg.fit, size, star ? '#aee8ff' : '#ffd36a', 'center', 'Sancreek'));
}
const zAt = d => 1 + d * DEPTH;
const yAt = z => HY + FAR / z;
export const laneX = (l, n) => W / 2 + (l - (n - 1) / 2) * laneW(n);

/** Toque -> pista. Nos pinos, a que está debaixo do dedo, que se abre para baixo junto com o desenho; longe dos alvos, nenhuma. */
const NEAR = 1.6;
/** O botão redondo debaixo do dedo, ou o mais perto dele; slack: até quantos raios. */
export function padAt(x, y, slack = 1.9) {
  let near = null, best = slack;
  spots.forEach(([a, b, r], l) => { const d = Math.hypot(x - a, y - b) / r; if (d < best) { best = d; near = l; } });
  return near;
}
export function laneAt(x, y, n) {
  if (buttons()) {                                          // em cima do botão, ele; na esteira, a pista, como sempre foi na web; perto de um botão, ele também
    const l = Math.floor((x - W / 2 - dx) / laneW(n) + n / 2);
    return padAt(x, y, 1.03) ?? (y > 150 && l >= 0 && l < n ? l : padAt(x, y));
  }
  if (!pins()) { const l = Math.floor((x - W / 2 - dx) / laneW(n) + n / 2); return y > 150 && l >= -1 && l <= n ? Math.min(n - 1, Math.max(0, l)) : null; }
  const z = Math.max(1, FAR / (y + 30 - HY)), l = (x - W / 2 - dx) * z / laneW(n) + n / 2;      // no pino e embaixo dele, a pista é reta
  return y + 30 <= HY || z > NEAR || l < -0.6 || l > n + 0.6 ? null : Math.max(0, Math.min(n - 1, Math.floor(l)));
}
/** Bateria: em cima das pistas, a peça; embaixo delas e dos dois lados da esteira, o bumbo, ao alcance de qualquer polegar. */
export function pieceAt(x, y) {
  const z = !pins() ? 1 : y + 30 <= HY ? 9 : Math.max(1, FAR / (y + 30 - HY)), l = Math.floor((x - W / 2) * z / laneW(kit.COLS) + kit.COLS / 2);
  return z > NEAR || y <= 150 ? null : y > SY + (tall() ? 44 : 22) || l < 0 || l >= kit.COLS ? 0 : l + 1;
}
/** O toque que solta o Star Power: na garrafa. Nos pinos, no cenário, lá no alto, ou na plaquinha perto do polegar; entre ele e os pinos, nada, para um dedo adiantado não o gastar. */
export function starAt(x, y, p) {
  if (buttons()) return y > 50 && laneAt(x, y, p.lanes) === null;      // como no aplicativo: fora dos botões
  if (!pins()) return x > Math.max(555, W + side() - 140) && y > 66 && y < 215;
  return y < HY + FAR / 2.4 || tall() && ready(p) && Math.abs(x - W + DALE_X) < 42 && Math.abs(y - H + DALE_Y) < 34;
}

function trap(c, x0, x1, za, zb, color) {                   // faixa deitada na esteira, x medido nos alvos
  const p = (x, z) => [W / 2 + x / z, yAt(z)];
  c.fillStyle = color;
  c.beginPath(); c.moveTo(...p(x0, za)); c.lineTo(...p(x1, za)); c.lineTo(...p(x1, zb)); c.lineTo(...p(x0, zb)); c.fill();
}

/** Seta de arrastar, na direção de thumbs.js: a de cima e a de baixo são o mesmo desenho, virado. */
const HEAD = ([vx, vy]) => vy ? 'ARROW_U' : vx < 0 ? 'ARROW_L' : 'ARROW_R';
function arrow(c, x, y, r, v) { if (v[1]) turn(c, 'ARROW_U', x, y, r * 2, r, v[1] * Math.PI / 2); else spr(c, HEAD(v), x - r, y - r / 2, r * 2, r); }
/** Seta com a luz da fogueira em volta, fazendo o gesto. near: já dá para ver faísca e fumaça. */
function point(c, x, y, r, dir, side, now, o) {
  const v = toward(dir, side), [ox, oy] = aim(c, x, y, r, Math.atan2(v[1], v[0]), now, { halo: v[1] ? 'HALO_U' : 'HALO_R', still: shown.still, ...o });
  arrow(c, x + ox, y + oy, r, v);
}
/** Pino em pé na mesa: (x, y) é o centro da base. */
const pin = (c, id, x, y, w) => { const own = skins.get(id); if (own) c.drawImage(own, x - w / 2, y - w * 0.492, w, w * 0.75); else spr(c, id, x - w / 2, y - w * 0.492, w, w * 0.75); };
const PIN = 1.14;                                           // largura do desenho, com a sombra, em pistas

/** Pinos arrastados: o que valeu sai na direção da seta, com rastro; o que escapou tomba, e a seta se parte. */
function drawGone(c, p, n, pick, w, now) {
  for (const g of p.gone) {
    const s = sideOf(g.l, n), x = laneX(g.l, n), id = `GEM${p.spOn ? '_SP' : ''}${pick[g.l]}`;
    const k = (now - g.t) / (g.ok ? 480 : 640), v = toward(g.dir, s), vx = v[0], vy = v[1] || -0.16;
    if (k < 0 || k >= 1) continue;
    if (g.ok) {
      const go = q => 190 * q * (0.45 + 0.55 * q), d = go(k);
      for (let j = 1; j < (detail > 1 ? 2 : 5); j++) { const e = go(Math.max(0, k - j * 0.08)); fire(c, x + vx * e, SY - 12 + vy * e, w * (0.62 - j * 0.09), now, { blue: p.spOn, still: true, a: (1 - k) * (0.75 - j * 0.12) }); }      // rastro de fogo
      c.globalCompositeOperation = 'lighter';
      for (let j = 0; j < 6; j++) { const a = j * 2.4 + g.l, r = 10 + k * 34; spr(c, 'SPARK', x + vx * d * 0.55 + Math.cos(a) * r - 4, SY - 14 + vy * d * 0.55 + Math.sin(a) * r * 0.6 - 4 + k * k * 26, 8 * (1 - k) + 1, 8 * (1 - k) + 1); }
      c.globalCompositeOperation = 'source-over';
      for (let j = 2; j >= 0; j--) {
        const e = go(Math.max(0, k - j * 0.075)), z = w * (1 - 0.3 * k);
        c.globalAlpha = (1 - k) ** 1.3 * [1, 0.35, 0.16][j];
        pin(c, id, x + vx * e, SY - 6 + vy * e, z);
        if (!j) arrow(c, x + vx * (e + 20), SY - 22 + vy * (e + 20), w * 0.31, v);
      }
    } else {
      const fall = 74 * k * k, a = (1 - k) ** 0.8;
      for (let j = 0; j < 5; j++) { const q = j * 1.9 + g.l; glow(c, x + Math.cos(q) * (14 + 30 * k), SY - 8 - k * 26 + Math.sin(q) * 10, 14 + 20 * k, '128,116,138', a * 0.34); }      // poeira
      c.globalAlpha = a;
      turn(c, `TARGET${pick[g.l]}`, x - vx * 26 * k, SY - 12 + fall, w * 0.94, w * 0.7, (vx || 1) * -1.5 * k);
      for (const h of [-1, 1]) turn(c, HEAD(v), x + (v[1] ? 0 : h * 8) + h * 22 * k, SY - 34 - (v[1] ? h * 8 : 0) - 26 * k + 96 * k * k, w * 0.62, w * 0.31, v[1] * Math.PI / 2 + h * 1.9 * k, h);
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

/** Slide: a fita larga que sai do pino, atravessa para o trilho vizinho e acaba num anel, sem pino novo. b: a chegada; X: pista -> meio dela; own: a cor de cada pista; e a saída e a chegada (legs). */
const laneOf = n => 31 - Math.clz32(n.mask), mix = (p, q, k) => p.split(',').map((v, i) => Math.round(v * (1 - k) + q.split(',')[i] * k)).join();
export const glideAt = (a, b, t) => bend((t - a.ms) / (b.ms - a.ms));
function drawGlide(c, b, now, appr, X, zNear, zFar, own, w, blue, [l0, l1]) {
  const a = b.from, on = a.st === 1 && !b.cut, x0 = X(l0), x1 = X(l1), cols = [own(l0), own(l1)], z = t => zAt((t - now) / appr), N = 20, pts = [];
  const t0 = Math.max(a.ms, on ? now : now + (zNear - 1) / DEPTH * appr), t1 = Math.min(b.ms, now + appr), al = Math.min(1, (zFar - z(t0)) * 1.6);
  if (t1 > t0) for (let i = 0; i <= N; i++) { const t = t0 + (t1 - t0) * i / N; pts.push([x0 + (x1 - x0) * glideAt(a, b, t), z(t)]); }
  const at = (x, d) => [W / 2 + x / d, yAt(d)], cut = b.cut || b.st === 2;
  if (pts.length > 1) {
    const g = c.createLinearGradient(0, yAt(pts[0][1]), 0, yAt(pts.at(-1)[1])), k0 = glideAt(a, b, t0), k1 = glideAt(a, b, t1);
    for (let i = 0; i <= 4; i++) g.addColorStop(i / 4, cut ? '#5a5458' : `rgb(${mix(cols[0], cols[1], k0 + (k1 - k0) * i / 4)})`);
    const band = (r, color, dx = 0) => { c.fillStyle = color; c.beginPath(); pts.forEach(([x, d], i) => c[i ? 'lineTo' : 'moveTo'](...at(x - r + dx, d))); for (let i = pts.length; i--;) c.lineTo(...at(pts[i][0] + r + dx, pts[i][1])); c.fill(); };
    c.globalAlpha = al * (cut ? 0.35 : 1);
    if (on) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.3; band(17, g); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    band(11, 'rgba(16,8,10,.8)'); band(8.6, g); band(2.4, 'rgba(255,255,255,.62)', -2);
    if (!cut) for (let j = 0; j < 3; j++) {                  // brasas correndo pela fita, para onde o dedo deve ir
      const k = shown.still ? (j + 1) / 4 : (now / 620 + j / 3) % 1, t = a.ms + (b.ms - a.ms) * k, d = z(t);
      if (t < t0 || t > t1) continue;
      const [x, y] = at(x0 + (x1 - x0) * glideAt(a, b, t), d), r = 11 / d;
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = al * Math.sin(Math.PI * k); glow(c, x, y, r * 1.5, blue ? '90,190,255' : '255,190,90', 0.9); spr(c, 'SPARK', x - r, y - r, r * 2, r * 2); c.globalCompositeOperation = 'source-over';
    }
  }
  const d = Math.max(on ? 1 : zNear, z(b.ms));               // o anel da chegada; com o slide na mão, ele espera na linha
  if (d <= zFar && b.st !== 1) {
    const [x, y] = at(x1, d), r = Math.min(BIG, w) * 0.40 / d, ring = (q, width, color) => { c.strokeStyle = color; c.lineWidth = width / d; c.beginPath(); c.ellipse(x, y - 3 / d, r * q, r * q * 0.5, 0, 0, 2 * Math.PI); c.stroke(); };
    if (b.sus && d < zFar) ribbon(c, x1, d, Math.min(zFar, z(b.ms + b.sus)), cut ? '90,84,88' : cols[1], 0.9);
    c.globalAlpha = Math.min(1, (zFar - d) * 1.6) * (cut ? 0.35 : 1);
    ring(1, 9, 'rgba(16,8,10,.85)'); ring(1, 5.5, cut ? '#5a5458' : `rgb(${cols[1]})`); ring(1, 1.5, 'rgba(255,255,255,.8)');
  }
  if (on) fire(c, W / 2 + (b.got ? x1 : x0 + (x1 - x0) * glideAt(a, b, now)), SY - 16, Math.min(BIG, w) * 0.8, now, { blue, still: shown.still, n: 5 });      // onde o dedo deve estar agora
  c.globalAlpha = 1;
}

/** Ligadas: a corda de cordel que une os dois pinos, um em cada mão, e a fita de quem fica segurado. No pull-off, a barra no fim da fita é a hora de soltar. b: a segunda nota. */
function drawTie(c, b, now, appr, X, zNear, zFar, col, lw, blue) {
  const a = b.from, on = a.st === 1 && !b.cut, z = t => zAt((t - now) / appr), at = (x, d, up = 0) => [W / 2 + x / d, yAt(d) - up / d], dim = b.cut || b.st === 2 ? 0.35 : 1;
  const l0 = source(b), l1 = laneOf(b), z0 = Math.max(on ? 1 : zNear, z(a.ms)), z1 = Math.min(zFar, z(b.ms)), al = Math.min(1, (zFar - z0) * 1.6) * dim, gray = '90,84,88';
  for (const l of b.tie === PULL ? [l0, l1] : [l0]) if (z1 > z0) {
    if (on) { c.globalCompositeOperation = 'lighter'; trap(c, X(l) - 17, X(l) + 17, z0, z1, `rgba(${col(l)},.3)`); c.globalCompositeOperation = 'source-over'; }
    ribbon(c, X(l), z0, z1, dim < 1 ? gray : col(l), al);
  }
  if (b.tie === PULL && z(b.ms) > zNear && z1 < zFar) {
    const t = 0.05 * z1, r = Math.min(BIG, lw) * 0.44;
    if (b.sus) ribbon(c, X(l1), z1, Math.min(zFar, z(b.ms + b.sus)), dim < 1 ? gray : col(l1), 0.9 * dim);
    trap(c, X(l0) - r - 2, X(l0) + r + 2, z1 - t * 0.6, z1 + t * 1.6, `rgba(16,8,10,${0.85 * dim})`); trap(c, X(l0) - r, X(l0) + r, z1, z1 + t, `rgba(${dim < 1 ? gray : col(l0)},${dim})`); trap(c, X(l0) - r, X(l0) + r, z1 + t * 0.3, z1 + t * 0.6, `rgba(255,255,255,${0.85 * dim})`);
  }
  const flat = b.tie === PULL, N = 16, p = Array.from({ length: N + 1 }, (_, i) => { const k = i / N; return at(X(l0) + (X(l1) - X(l0)) * k, z0 + ((flat ? z0 : z1) - z0) * k, 10 + Math.sin(Math.PI * k) * (flat ? 16 : 30)); });
  if (!flat || !on) for (const [w, color, step] of [[9, 'rgba(16,8,10,.8)', 1], [6, '#ffcf78', 1], [6, '#b4702c', 2]]) {      // corda torcida: um claro, um escuro
    c.globalAlpha = al; c.strokeStyle = color; c.lineWidth = w / z0 + 0.6; c.lineCap = 'round';
    for (let i = 0; i < N; i += step) { c.beginPath(); c.moveTo(...p[i]); c.lineTo(...p[i + 1]); c.stroke(); }
  }
  c.lineCap = 'butt'; c.globalAlpha = 1;
  if (on) for (const l of flat ? [l0, l1] : [l0]) fire(c, W / 2 + X(l), SY - 16, Math.min(BIG, lw) * 0.7, now + l * 200, { blue, still: shown.still, n: 4 });
}

/** Quanto antes da hora de tocar a nota aparece no fim da esteira, em ms. */
export const ahead = (diff, speed) => APPROACH[diff] / speed;
export function drawBoard(c, p, chart, now, speed) {
  const lua = moons?.notes === p.notes ? moons : null, tint = shown.tint ? boardColor(chords, now) : null;
  const strings = shown.strings && detail < 3;              // no perfil Mínimo, paradas
  const n = p.kit ? kit.COLS : p.lanes, lw = laneW(n), pw = Math.min(BIG, lw), half = lw * n / 2, appr = ahead(p.diff, speed), pick = PICK[n];
  const zNear = FAR / (H - HY), zFar = zAt(1), D = ms => (ms - now) / appr, X = l => (l - (n - 1) / 2) * lw;
  scroll += Math.max(0, now - lastNow) / appr * 443;
  lastNow = now;
  const at = (x, z, up = 0) => [W / 2 + x / z, yAt(z) - up / z], row = z => 1 - ((z - 1) / DEPTH * 443 + scroll) / 128;
  c.translate(dx, 0);
  const deck = drawWood((x, z, up) => { const p = at(x, z, up); p[0] += dx; return p; }, half, zNear, zFar, row);      // a placa de vídeo não segue o translate
  if (!deck) for (let y = Math.floor(yAt(zFar)); y < H; y++) {      // sem WebGL, uma linha de textura por linha da tela
    const z = FAR / (y + 0.5 - HY);
    strip(c, 'WOOD', ((row(z) % 1 + 1) % 1) * 128 | 0, W / 2 - half / z, y, half * 2 / z);
  }
  const dark = c.createLinearGradient(0, yAt(zFar), 0, H);
  dark.addColorStop(0, 'rgba(10,5,8,.95)'); dark.addColorStop(0.35, 'rgba(10,5,8,.25)'); dark.addColorStop(1, 'rgba(10,5,8,.12)');
  trap(c, -half, half, zNear, zFar, dark);
  if (detail < 3) {
    const warm = c.createRadialGradient(W / 2, yAt(zFar) + 26, 0, W / 2, yAt(zFar) + 26, 150), beat = 0.8 + 0.2 * Math.sin(now / 90) * Math.sin(now / 37);
    warm.addColorStop(0, `rgba(${p.spOn ? '70,150,255' : '255,140,50'},${0.30 * beat})`); warm.addColorStop(1, 'rgba(255,120,40,0)');
    c.globalCompositeOperation = 'lighter'; trap(c, -half, half, zNear, zFar, warm); c.globalCompositeOperation = 'source-over';       // a fogueira, lá no fundo, clareia as tábuas
  }
  if (p.spOn) trap(c, -half, half, zNear, zFar, 'rgba(40,120,255,.22)');
  if (tint) trap(c, -half, half, zNear, zFar, `rgba(${tint},.08)`);
  if (p.missFlash) trap(c, -half, half, zNear, zFar, `rgba(255,30,10,${p.missFlash / 800})`);
  if (p.slipFlash) { const a = p.slipFlash / 420; trap(c, -half, half, zNear, zFar, `rgba(18,10,34,${a * 0.5})`); trap(c, -half, half, 0.98, 1.03, `rgba(176,140,226,${a * 0.8})`); }      // arrasto errado: a esteira apaga, em vez de ficar vermelha
  for (let l = 0; l < n && !p.kit; l++) if (l === p.dead || !strings || !drawString(c, at, X(l), p.cord[l], now, l / (n - 1), tint ?? (p.spOn ? '110,220,255' : COLOR[pick[l]]), p.hold[l] ? p.bend : 0)) trap(c, X(l) - 1, X(l) + 1, zNear, zFar, p.spOn && !tint ? 'rgba(120,190,255,.6)' : 'rgba(214,170,120,.5)');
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

  if (p.kit) {
    kit.drawKit(c, p, { now, appr, lw, zNear, zFar, zAt, yAt, pin, SY, COLOR, still: shown.still, trap: (...a) => trap(c, ...a) });
    c.globalCompositeOperation = 'lighter';
    p.flame.forEach((f, l) => { if (f && l) blaze(c, p, l, f, laneX(l - 1, n), lw, l, now); });
    c.globalCompositeOperation = 'source-over'; c.translate(-dx, 0);
    return;
  }
  for (let l = 0; l < n; l++) {
    const on = p.held >> l & 1, w = pw * PIN, x = laneX(l, n);
    if (on && !p.hold[l]) trap(c, X(l) - lw * 0.44, X(l) + lw * 0.44, 1, 2.1, `rgba(${COLOR[pick[l]]},.22)`);
    pin(c, `${on ? 'TARGET_ON' : 'TARGET'}${pick[l]}`, x, SY, w);
  }
  p.hold.forEach((h, l) => {                                // rastro da nota segurada
    if (!h || h === p.glide?.from) return;
    const ze = Math.min(zFar, Math.max(1, zAt(D(h.ms + h.sus))));
    const rgb = tint ?? (p.spOn ? '110,220,255' : COLOR[pick[l]]);
    if (strings) drawHeld(c, at, X(l), p.cord[l], now, l / (n - 1), rgb, ze, p.bend);
    else trap(c, X(l) - 5.6, X(l) + 5.6, 1, ze, `rgb(${rgb})`);
  });

  let end = p.first;
  while (end < p.notes.length && zAt(D((p.notes[end].from ?? p.notes[end]).ms)) <= zFar) end++;
  tail = Math.min(tail, p.first);
  while (tail < p.first && zAt(D(p.notes[tail].ms + p.notes[tail].sus)) < zNear) tail++;
  for (let i = end - 1; i >= tail; i--) {                   // de trás para a frente
    const o = p.notes[i], z = zAt(D(o.ms)), dead = o.st === 2, a = Math.min(1, (zFar - z) * 1.6);
    if (o.sus && (o.st === 1 && !o.to || dead && i < p.first)) for (let l = 0; l < n; l++) if (o.mask >> l & 1 && (dead || o.end?.[l] < o.ms + o.sus)) {      // nota longa que escapou, inteira ou só o fim: segue apagada até acabar de passar
      const ze = Math.min(zFar, zAt(D(o.ms + o.sus))), za = Math.max(zNear, z);
      if (ze > za) ribbon(c, X(l), za, ze, '90,84,88', 0.9);
      if (dead && z >= zNear) { c.globalAlpha = 0.35; pin(c, `GEM${pick[l]}`, W / 2 + X(l) / z, yAt(z), pw * PIN / z); c.globalAlpha = 1; }
    }
    if (o.st === 1 || o.st === 3 || i < p.first) continue;
    const own = l => p.spOn ? '90,210,255' : COLOR[pick[l]];
    if (o.tie && o.from.st !== 2) { drawTie(c, o, now, appr, X, zNear, zFar, own, lw, p.spOn); if (o.tie === PULL) continue; }
    if (o.from && !o.tie && o.from.st !== 2) { for (const leg of legs(o)) drawGlide(c, o, now, appr, X, zNear, zFar, own, lw, p.spOn, leg); continue; }
    if (z > zFar) continue;
    const move = !dead && moves?.notes === p.notes && moves.of(o);
    for (let l = 0; l < n; l++) if (o.mask >> l & 1) {
      const col = dead ? '90,84,88' : p.spOn ? '90,210,255' : COLOR[pick[l]];
      if (o.sus && !(o.to && !dead)) {
        const ze = Math.min(zFar, zAt(D(o.ms + o.sus))), za = Math.max(zNear, z);
        if (ze > za) if (move) moveTail(c, at, move, l, X(l), z, zAt(D(o.ms + o.sus)), za, ze, col, 0.9); else ribbon(c, X(l), za, ze, col, 0.9);
      }
      if (z < zNear) continue;
      const w = pw * PIN / z, x = W / 2 + X(l) / z + (p.susto ? Math.sin(now / 45 + i * 2) * 9 / z : 0), y = yAt(z) + (p.susto ? Math.cos(now / 38 + i) * 5 / z : 0);
      const tied = o.flags & HOPO && !skins.has(`GEM${pick[l]}`) || o.tie === HAMMER || o.to?.tie === PULL && o.to.mask >> l & 1;
      const id = p.spOn ? (tied ? 'HOPO_SP' : `GEM_SP${pick[l]}`) : (o.flags & SP ? 'STARGEM' : tied ? 'HOPO' : 'GEM') + pick[l];
      c.globalAlpha = dead ? 0.35 : a;
      if (o.flags & SP && !dead) fire(c, x, y - w * 0.05, w * 0.8, now + i * 300, { blue: true, still: shown.still, n: 0, a: 0.8 });      // enche a garrafa: já vem com a chama azul
      const moon = !dead && moons?.notes === p.notes && moons.of(o);
      if (moon) moonNote(c, moon, x, y, w, now, col, p.spOn, a, o.turn?.[sideOf(l, n)]); else pin(c, id, x, y, w);
      if (move) moveNote(c, move, l, x, y, w, now, p.spOn, shown.still);
      const dir = !dead && !p.bare && o.pull?.[sideOf(l, n)];
      if (dir) point(c, x, y - w * (dir === UP || dir === DOWN ? 0.66 : 0.56), w * 0.31, dir, sideOf(l, n), now, { blue: p.spOn, near: z < 3 });
      c.globalAlpha = 1;
    }
  }
  if (p.armed?.pull) for (let l = 0; l < n; l++) if (p.armed.mask >> l & 1 && p.armed.pull[sideOf(l, n)]) {       // na mão: arraste agora
    const s = sideOf(l, n), dir = p.armed.pull[s], [vx, vy] = toward(dir, s), x = laneX(l, n), w = pw * PIN;
    pin(c, p.spOn ? 'HOPO_SP' : `HOPO${pick[l]}`, x, SY - 5, w);
    fire(c, x, SY - 26, w * 0.72, now, { blue: p.spOn, still: shown.still, n: 4 });
    for (let j = 0; j < 3; j++) {                           // três setas em fila, correndo para onde o dedo deve ir
      const k = ((now - p.armed.at) / 330 + j / 3) % 1;
      c.globalAlpha = Math.min(1, 1.7 * Math.sin(Math.PI * k));
      point(c, x + vx * k * 46, SY - 32 + vy * k * 46, w * 0.33, dir, s, now, { blue: p.spOn, still: true });
    }
    c.globalAlpha = 1;
  }
  if (p.armed?.moon) for (let l = 0; l < n; l++) if (p.armed.mask >> l & 1) fire(c, laneX(l, n), SY - 26, pw * PIN * 0.72, now, { blue: p.spOn, still: shown.still, n: 4 });      // a lua na mão
  if (p.susto) {                                            // o Lobisomem atravessa a esteira
    c.globalAlpha = Math.min(0.75, p.susto / 900);
    spr(c, `LOBO${(now / 160 | 0) & 1}`, W / 2 - 70 + Math.sin(now / 420) * 70, HY + 11, 140, 170);
    c.globalAlpha = 1;
  }
  if (p.breu) {                                             // Breu no Quintal: só se enxerga rente aos alvos
    const k = Math.min(1, p.breu / 500, (6000 - p.breu) / 250 + 0.1), g = c.createLinearGradient(0, yAt(zFar), 0, SY - 38);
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
  drawGone(c, p, n, pick, pw * PIN, now);
  if (lua) drawMoons(c, lua, now, s => [W / 2 + (s ? 1 : -1) * (wide() ? W / 2 + side() - 108 : Math.min(half + 52, W / 2 - 46)), tall() ? HY + 150 : wide() ? 214 : SY - 40], p.spOn, o => sideOf(Math.log2(o.mask) | 0, n));
  if (moves?.notes === p.notes) drawMoves(c, moves, now, s => [W / 2 + s * (wide() ? W / 2 + side() - 108 : Math.min(half + 52, W / 2 - 46)), tall() ? HY + 200 : wide() ? 214 : SY - 40], p.spOn, shown.still);
  c.globalCompositeOperation = 'lighter';
  p.flame.forEach((f, l) => { if (f) blaze(c, p, l, f, laneX(l, n), pw, pick[l], now); });
  c.globalCompositeOperation = 'source-over';
  c.translate(-dx, 0);
}
/** Acerto: labareda, onda de choque na madeira e brasas. l: a pista; ink: a cor. */
function blaze(c, p, l, f, x, lw, ink, now) {
  const long = !!p.hold[l], age = 300 - f, k = long ? 0.8 : Math.min(1, f / 220), sfx = p.spOn ? '_SP' : ink === 5 ? '_RX' : '', w = lw * (0.95 + 0.25 * k), h = w * 1.5 * (0.7 + 0.45 * k);
  glow(c, x, SY - 6, lw * 0.95, COLOR[ink], 0.55 * k);
  c.globalAlpha = k;
  spr(c, `FLAME${sfx}${(now / 42 + l * 3 | 0) & 7}`, x - w / 2, SY - h + 9, w, h);
  if (!long) {                                            // a onda leva a gravura do pino, por cima do fogo, e some no fim
    const q = 1 - (1 - age / 300) ** 2, r = lw * (0.5 + 0.9 * q);
    const own = skins.get(`WAVE${p.spOn ? '_SP' : ''}${ink}`);
    if (own) { const s = own.width, e = lw * 1.5; c.globalAlpha = 1; if (!own.light) c.globalCompositeOperation = 'source-over'; c.drawImage(own, 0, Math.min(WAVES - 1, age * WAVES / 300 | 0) * s, s, s, x - e, SY - e * 0.56, e * 2, e * 1.12); c.globalCompositeOperation = 'lighter'; }      // a do botão da Oficina já vem com os quadros e o sumiço
    else { c.globalAlpha = 1 - (age / 300) ** 3; spr(c, `WAVE${p.spOn ? '_SP' : ''}${ink}`, x - r, SY - r / 2, r * 2, r); }
  }
  for (let i = 0; i < (detail > 1 ? 3 : 7); i++) {        // brasas: cada uma com seu rumo, sempre o mesmo
    const t = long ? (now / 520 + i * 0.37 + l * 0.2) % 1 : age / 300 * (0.8 + i % 3 * 0.1), a = i * 2.4 + l * 1.3, z = (1 - t) * (i % 2 ? 7 : 5) + 1.5;
    c.globalAlpha = (1 - t) * 0.95;
    spr(c, 'SPARK', x + Math.cos(a) * lw * (0.15 + 0.62 * t) - z / 2, SY - 10 - (26 + i * 9) * t + 22 * t * t - z / 2, z, z);
  }
  c.globalAlpha = 1;
}

export function text(c, s, x, y, size, color, align = 'left', font = 'Germania One') {
  c.font = `${size}px "${font}"`; c.textAlign = align; c.textBaseline = 'middle';
  if (detail < 3) { c.lineWidth = Math.max(3, size / 6); c.lineJoin = 'round'; c.strokeStyle = 'rgba(20,8,6,.9)'; c.strokeText(s, x, y); }
  else { c.fillStyle = 'rgba(20,8,6,.9)'; c.fillText(s, x + 1, y + 1.4); }      // contorno de letra pesa: no Mínimo, só a sombra
  c.fillStyle = color; c.fillText(s, x, y);
}

/** stage: duo, os dois músicos da sala (duo.js); fall, quanto as peças já desceram; open, quanto a cortina já abriu; words, se já há letra, acordes e recados. */
export function drawHud(c, p, now, len, keys, mate, stage) {
  props.step(now, p, stage.calm);
  drawStage(c, p, now, len, mate, shown.bar, stage, shown.still, raised());
  if (stage.duo && stage.fall > 0 && !tall()) drawNames(c, stage.duo, duet.tags(), stage.fall);
  if (stage.words) drawTail(c, p, now, keys, mate);
}

/** Os botões redondos, por cima de tudo, até da cortina. */
export const drawControls = (c, p, now) => { if (buttons() && !p.kit) drawPads(c, p, now, spots, moons?.notes === p.notes ? moons : null, shown.still, (x, y, r, dir, s, far) => { const [vx, vy] = toward(dir, s); point(c, x + vx * far, y + vy * far, r, dir, s, now, { blue: p.spOn, still: true }); }); };

function drawTail(c, p, now, keys, mate) {
  drawControls(c, p, now);
  if (p.kit) kit.drawNames(c, p, now, laneW(kit.COLS), keys, text, SY);
  else if (keys && now < 6000) keys.forEach((k, l) => text(c, k, laneX(l, p.lanes) + dx, SY + 24, 15, '#ffe6b0', 'center', p.late ? 'Sancreek' : undefined));      // U e V, em Libras, são iguais na outra letra
  const [m, few, x, room] = words(W / 2 + side() + dx, (wide() || buttons() && !mate?.rival?.spot) && mate && !mate.crowd ? 160 : dx ? buttons() ? 62 : 68 : -1e9, W + 2 * side() - (buttons() ? 118 : 145));      // de lado, sem encostar no medalhão do multiplicador
  const up = tall(), five = hasChords();
  if (lyrics.length) drawLyrics(c, now, up && !down ? W / 2 - 15 : five && !up ? x - side() : W / 2 + dx, up ? down ? 320 : SKY : five ? room : 400);
  if (five) medals(c, chords, now, up ? W / 2 - 26 : lyrics.length ? m - side() : W / 2 + dx, 47, few && !up && lyrics.length > 0);
  drawMsg(c, p.spOn);
}
export function resetView() { dx = down = 0; shown.kit = false; resetHud(); scroll = tail = 0; lastNow = 0; msg.t = -9999; }
