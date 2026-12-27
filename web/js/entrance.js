// A entrada da música: a praça, a plateia de costas, a tolda e a cortina que abre. Só imagem; o relógio é o da música. Igual a Entrance.java.
import { bit, glow, hudMarks, side, tall, W, H } from './art.js';
import { painted, shut, mouth } from './hud.js';

export const OPENS = 2100, QUICK = 600, COUNT = 1200;                 // ms: quando a cortina abre, recomeço, contagem
export const FULL = 0, AGAIN = 1, NONE = 2, FADE = 3;                // inteira, só a cortina, nada (volta da pausa), menos movimento
const LONG = [OPENS + 600 + COUNT, COUNT, 0, COUNT];                  // cada uma acaba aqui, e só então a primeira nota aparece
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (e, a, b) => { const k = clamp((e - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;

/** clear: instante da música em que a esteira fica livre; pre: quanto a entrada corre antes de a música começar.
 *  first: a primeira nota; ahead: quanto antes ela aparece no fim da esteira; lead: onde a música soa, o mais tarde que a contagem espera. */
export function entryOf(kind, first, ahead, lead) {
  const clear = Math.min(lead, first - ahead);
  return { kind, clear, pre: Math.ceil(Math.max(0, LONG[kind] - clear)) };
}
/** Em que ponto está a cena. now: relógio da música; skip: o instante em que a pessoa pulou, ou null. */
export function stageAt({ kind, pre }, now, skip = null) {
  let e = now + pre;
  if (kind === NONE) return { plaza: 0, open: 1, fall: 1, words: true, dark: 0 };
  if (kind === FADE) return { plaza: 0, open: 1, fall: 1, words: true, dark: 1 - soft(e, 0, QUICK) };
  if (kind === AGAIN) return { plaza: 0, open: soft(e, 60, QUICK), fall: 1, words: e > QUICK / 2, dark: 0 };
  e = Math.max(e, skip === null ? 0 : OPENS + now - skip);
  return { e, plaza: 1 - soft(e, 1820, OPENS), open: soft(e, OPENS, 2700), fall: clamp((e - 2200) / 600, 0, 1), words: e >= 2800, dark: 0 };
}
/** 3, 2, 1 com a esteira ainda vazia. */
export const countAt = ({ kind, clear }, now) => kind === NONE || now < clear - COUNT || now >= clear ? 0 : Math.ceil((clear - now) / 400);

export function drawCount(c, n, now, { clear }) {
  const k = ((clear - now) % 400) / 400, s = 74 + 14 * k * k, x = W / 2, y = tall() ? H * 0.42 : 150;
  c.globalCompositeOperation = 'lighter'; glow(c, x, y, 92, '255,130,40', 0.34); c.globalCompositeOperation = 'source-over';
  bit(c, 'DISC_ON', x - s / 2, y - s / 2, s, s);
  painted(c, n, x, y + 2, s * 0.62, '#ffecc4', 'center', 'Sancreek');
}

const HOUSES = [[-486, 2], [-388, 3], [-268, 1], [-162, 0], [44, 3], [164, 2], [262, 1], [368, 0]], HOUSE = [[112, 92], [104, 94.5], [96, 103], [118, 92]];   // x e casa; largura e altura de cada uma
const CROWD = [[0, -118, 1, 0.92, 2], [1, -46, 0.95, 0.94, 2], [2, 40, 1, 0.9, 2], [0, 122, 0.9, 0.93, 2],                      // figura, x, tamanho, altura, fila
  [1, -212, 1.7, 1.12, 1], [0, -96, 1.75, 1.18, 1], [2, 12, 1.7, 1.2, 1], [1, 104, 1.7, 1.17, 1], [0, 216, 1.7, 1.12, 1],
  [0, -196, 3.1, 1.62, 0], [1, 178, 3.2, 1.6, 0]];
const SIZE = [[68, 133], [62, 124], [51, 95]];

/** Em pé: a praça de sempre, maior e no meio, com mais céu e mais chão. */
function plaza(c, e) {
  const zoom = tall() ? 1.45 : 1, lift = tall() ? H * 0.44 - 180 * zoom : 0;
  c.save(); c.translate(0, lift); c.scale(zoom, zoom);
  square(c, e, (W + 2 * side()) / zoom, -lift / zoom, (H - lift) / zoom);
  c.restore();
}
/** w, y0 e y1: a largura da tela e onde ela começa e acaba, em medidas da praça. */
function square(c, e, w, y0, y1) {
  const t = hudMarks.T, x0 = -side(), k = soft(e, 0, 1650), into = soft(e, 1500, 2100), tw = mix(mix(176, 372, k), 1500, into * into);
  const far = (tw / 176) ** 0.45, cx = w / 2 + x0, th = tw * t.tall, my = (t.left[1] + t.right[1]) / 2 * th, eye = mix(mix(150, 168, k), 180, into), ty = eye - my, ground = ty + th;
  const g = c.createLinearGradient(0, y0, 0, y1), mid = (216 - y0) / (y1 - y0);
  g.addColorStop(0, '#070a22'); g.addColorStop(mid, '#1a1c48'); g.addColorStop(1, '#0c0810');
  c.fillStyle = g; c.fillRect(x0, y0, w, y1 - y0);
  c.fillStyle = 'rgba(220,226,255,.7)';
  for (let i = 0; i < 40; i++) c.fillRect(x0 + (i * 137.5 % w), y0 + 6 + i * 53 % (110 - y0), 0.9, 0.9);
  const floor = mix(236, 262, k) + into * 60;
  c.fillStyle = '#161226';                                   // a igreja, ao fundo
  c.beginPath(); for (const [x, y] of [[-96, 0], [-96, 150], [-70, 176], [-44, 150], [-44, 128], [0, 158], [44, 128], [44, 0]]) c.lineTo(cx + (x + 30) * far, floor - y * far); c.fill();
  for (const [x, id] of HOUSES) {                            // a luz da tolda bate na quina mais perto dela
    const [wide, tall] = HOUSE[id];
    c.save(); c.translate(cx + (x + wide / 2) * far, floor - (tall - 3) * far); if (x > 0) c.scale(-1, 1);
    bit(c, `T_HOUSE${id}`, -wide / 2 * far, 0, wide * far, tall * far);
    c.restore();
  }
  const f = c.createLinearGradient(0, floor, 0, y1);
  f.addColorStop(0, '#2a1a1a'); f.addColorStop(1, '#0a0608');
  c.fillStyle = f; c.fillRect(x0, floor, w, y1 - floor);
  bit(c, 'GROUND', cx - 450 * far, floor, 900 * far, 131 * far);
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
    if (v > y1 + 6) continue;
    bit(c, `T_CROWD${id}`, u - a * s / 2, v, a * s, b * s);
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
