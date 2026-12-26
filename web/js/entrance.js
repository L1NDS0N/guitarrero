// A entrada da música: a praça, a plateia de costas, a tolda e a cortina que abre. Só imagem; o relógio é o da música. Igual a Entrance.java.
import { bit, glow, hudMarks, side, W, H } from './art.js';
import { painted, shut, mouth } from './hud.js';

export const PRE = 2500, LONG = 4500, OPENS = 2100, QUICK = 600;    // ms: antes de o áudio começar, a entrada toda, quando a cortina abre, recomeço
export const FULL = 0, AGAIN = 1, NONE = 2, FADE = 3;                // inteira, só a cortina, nada (volta da pausa), menos movimento
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (e, a, b) => { const k = clamp((e - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;

/** Em que ponto está a cena. now: relógio da música; skip: o instante em que a pessoa pulou, ou null. */
export function stageAt(kind, now, skip = null) {
  if (kind === NONE) return { plaza: 0, open: 1, fall: 1, words: true, dark: 0 };
  if (kind === FADE) return { plaza: 0, open: 1, fall: 1, words: true, dark: 1 - soft(now, 0, QUICK) };
  if (kind === AGAIN) return { plaza: 0, open: soft(now, 60, QUICK), fall: 1, words: now > QUICK / 2, dark: 0 };
  const e = Math.max(now + PRE, skip === null ? 0 : OPENS + now - skip);
  return { e, plaza: 1 - soft(e, 1820, OPENS), open: soft(e, OPENS, 2900), fall: clamp((e - 2600) / 700, 0, 1), words: e >= 3200, dark: 0 };
}
/** 3, 2, 1 no fim do silêncio: lead é onde a música soa. */
export const countAt = (now, lead) => now < lead - 1200 || now >= lead ? 0 : Math.ceil((lead - now) / 400);

export function drawCount(c, n, now, lead) {
  const k = ((lead - now) % 400) / 400, s = 74 + 14 * k * k, x = W / 2, y = 150;
  c.globalCompositeOperation = 'lighter'; glow(c, x, y, 92, '255,130,40', 0.34); c.globalCompositeOperation = 'source-over';
  bit(c, 'DISC_ON', x - s / 2, y - s / 2, s, s);
  painted(c, n, x, y + 2, s * 0.62, '#ffecc4', 'center', 'Sancreek');
}

const HOUSES = [[-440, 112, 84, '#241a2a', 30, 78], [-330, 96, 92, '#182a22', 22, 62], [-236, 104, 80, '#401a18', 0, 40], [-134, 74, 104, '#2a1c1a', 14, 44], [70, 88, 98, '#26201e', 0, 50], [156, 110, 84, '#1a2c24', 60, 22], [264, 104, 94, '#3a1c20', 24, 66], [366, 110, 82, '#1c2434', 58, 20]];   // x, largura, altura, cor, janela acesa, porta
const CROWD = [[0, -118, 1, 0.92, 2], [1, -46, 0.95, 0.94, 2], [2, 40, 1, 0.9, 2], [0, 122, 0.9, 0.93, 2],                      // figura, x, tamanho, altura, fila
  [1, -212, 1.7, 1.12, 1], [0, -96, 1.75, 1.18, 1], [2, 12, 1.7, 1.2, 1], [1, 104, 1.7, 1.17, 1], [0, 216, 1.7, 1.12, 1],
  [0, -196, 3.1, 1.62, 0], [1, 178, 3.2, 1.6, 0]];
const SIZE = [[70, 80], [64, 80], [48, 60]];

function plaza(c, e) {
  const t = hudMarks.T, x0 = -side(), w = W + 2 * side(), k = soft(e, 0, 1650), into = soft(e, 1500, 2100), tw = mix(mix(176, 372, k), 1500, into * into);
  const far = (tw / 176) ** 0.45, cx = W / 2, th = tw * t.tall, my = (t.left[1] + t.right[1]) / 2 * th, eye = mix(mix(150, 168, k), 180, into), ty = eye - my, ground = ty + th;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#070a22'); g.addColorStop(0.6, '#1a1c48'); g.addColorStop(1, '#0c0810');
  c.fillStyle = g; c.fillRect(x0, 0, w, H);
  c.fillStyle = 'rgba(220,226,255,.7)';
  for (let i = 0; i < 40; i++) c.fillRect(x0 + (i * 137.5 % w), 6 + i * 53 % 110, 0.9, 0.9);
  const floor = mix(236, 262, k) + into * 60;
  c.fillStyle = '#161226';                                   // a igreja, ao fundo
  c.beginPath(); for (const [x, y] of [[-96, 0], [-96, 150], [-70, 176], [-44, 150], [-44, 128], [0, 158], [44, 128], [44, 0]]) c.lineTo(cx + (x + 30) * far, floor - y * far); c.fill();
  for (const [x, wide, tall, color, win, door] of HOUSES) {
    const u = cx + x * far, y = floor - tall * far, box = (tint, a, b, p, q) => { c.fillStyle = tint; c.fillRect(u + a * far, y + b * far, p * far, q * far); };
    box(color, 0, 0, wide, tall);
    box('rgba(0,0,0,.4)', 0, 0, wide, 4); box('rgba(190,150,130,.22)', 0, 8, wide, 1.5); box('rgba(190,150,130,.12)', 0, 22, wide, 1);
    for (let i = 5; i < wide - 8; i += 11) box('rgba(210,170,140,.10)', i, 12, 6, 6);
    box('rgba(40,60,120,.35)', 0, tall - 12, wide, 12);
    box('rgba(150,170,220,.20)', door - 1.5, tall - 47, 21, 47); box('#0e0b14', door, tall - 45, 18, 45);
    if (win) {
      box('rgba(120,90,70,.9)', win - 2, 30, 19, 25); box('#ffd890', win, 32, 15, 21); box('#50281a', win + 7, 32, 1.2, 21); box('#50281a', win, 42, 15, 1.2);
      c.globalCompositeOperation = 'lighter'; glow(c, u + (win + 7) * far, y + 42 * far, 34 * far, '255,170,70', 0.3); c.globalCompositeOperation = 'source-over';
    }
  }
  const f = c.createLinearGradient(0, floor, 0, H);
  f.addColorStop(0, '#2a1a1a'); f.addColorStop(1, '#0a0608');
  c.fillStyle = f; c.fillRect(x0, floor, w, H - floor);
  c.globalCompositeOperation = 'lighter';
  glow(c, cx, ground, tw * 0.9, '255,120,40', 0.20);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {      // varal de lâmpadas
    const v = i / 8, x = cx + s * (70 + v * 300) * far, y = (40 + 26 * Math.sin(v * Math.PI) + (i & 1) * 5) * mix(1, 0.7, k) - into * 90;
    glow(c, x, y, 13 * far, '255,190,100', 0.75); glow(c, x, y, 4.5 * far, '255,240,200', 1);
  }
  c.globalCompositeOperation = 'source-over';
  bit(c, 'T_TENT', cx - tw / 2, ty, tw, th);
  for (const [id, x, size, y, row] of CROWD) {               // quem está mais perto passa mais depressa e some por baixo
    const near = [2.3, 1.35, 0.8][row], z = 1 + (tw / 176 - 1) * near * 0.62, [a, b] = SIZE[id], s = size * z * 0.92, u = cx + x * z * (row === 0 ? 1.12 : 1), v = 190 + (y - 0.62) * 150 + (z - 1) * [78, 62, 40][row];
    if (v > H + 6) continue;
    bit(c, `CROWD${id}`, u - a * s / 2, v, a * s, b * s);
    if (v + b * s < H) { c.fillStyle = '#100a10'; c.fillRect(u - a * s * 0.46, v + b * s - 1, a * s * 0.92, H - v - b * s + 1); }
  }
}

/** A praça por cima de tudo, enquanto não chegou à boca do teatro. */
export function drawPlaza(c, st, touch, bar) {
  plaza(c, st.e);
  if (st.plaza < 1) { c.globalAlpha = 1 - st.plaza; shut(c, 0); mouth(c, bar); c.globalAlpha = 1; }
  if (st.e < 1700) painted(c, touch ? 'Toque para pular' : 'Aperte uma tecla para pular', W + side() - 14, H - 16, 15, '#e6d6be', 'right');
}
/** Só escurece: a entrada de quem pede menos movimento. */
export function drawDark(c, a) { c.fillStyle = `rgba(8,4,8,${a})`; c.fillRect(-side(), 0, W + 2 * side(), H); }
