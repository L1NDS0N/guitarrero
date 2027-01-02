// A câmera de mentira dos testes do leitor de mãos: as mãos sintéticas de gestos.webp, em cada formato e giro em que uma câmera as entrega.
import { execFileSync } from 'node:child_process';
const root = new URL('../../', import.meta.url);
export const W = 640, H = 480;
const open = f => execFileSync('ffmpeg', ['-v', 'error', '-i', new URL(`tests/maos/${f}.webp`, root).pathname, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 });
const sheet = open('gestos'), SW = 200 * 8;
/** A mão direita fazendo uma das seis letras de Libras (letras.webp), e a esquerda fora da imagem. */
export const letter = l => {
  const o = Buffer.alloc(W * H * 4, 255), from = open('letras');
  for (let y = 0; y < H; y++) for (let x = 0; x < 320; x++) { const i = ((300 + (y / 1.6 | 0)) * 1200 + l * 200 + (x / 1.6 | 0)) * 4; from.copy(o, (y * W + (W - 1 - (320 + x))) * 4, i, i + 4); }
  return o;
};
/** Como a câmera de mentira do E2E: a mão esquerda da pessoa à direita da imagem, sem espelho. rows e cols: qual mão e qual quadro do beliscão. */
export const scene = (rows, cols) => {
  const o = Buffer.alloc(W * H * 4, 255);
  rows.forEach((row, side) => {
    if (row === null) return;
    for (let y = 0; y < H; y++) for (let x = 0; x < 320; x++) sheet.copy(o, (y * W + (W - 1 - (side * 320 + x))) * 4, ((row * 300 + (y / 1.6 | 0)) * SW + cols[side] * 200 + (x / 1.6 | 0)) * 4, ((row * 300 + (y / 1.6 | 0)) * SW + cols[side] * 200 + (x / 1.6 | 0)) * 4 + 4);
  });
  return o;
};
/** Guitarra no braço: uma mão deitada, com o antebraço para a esquerda de quem olha no espelho, e a outra em pé, com as pontas em cima dele. col: o quadro do beliscão da que toca; null, só o braço; 'ar', os quatro dedos dobrados, fora dele. */
export const lap = col => {
  const other = col === 'ar' && open('letras');
  const o = Buffer.alloc(W * H * 4, 255), put = (x, y, row, col, u, v) => { if (u >= 0 && u < 200 && v >= 0 && v < 300) { const own = col === 'ar', i = ((row * 300 + (v | 0)) * (own ? 1200 : SW) + (own ? 1 : col) * 200 + (u | 0)) * 4; (own ? other : sheet).copy(o, (y * W + W - 1 - x) * 4, i, i + 4); } };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { put(x, y, 3, 0, y / 1.2, (W - x) / 1.2); if (col !== null) put(x, y, 0, col, (x - 50) / 1.13, (y - 140) / 1.13); }
  return o;
};
/** A mesma cena com pouca luz: mais escura e com o chuvisco que a câmera faz. */
export const night = p => {
  const o = Buffer.from(p);
  for (let i = 0, s = 7; i < o.length; i++) if (i % 4 < 3) { s = s * 48271 % 2147483647; o[i] = Math.max(0, Math.min(255, p[i] * 0.6 + (s / 2147483647 - 0.5) * 40 + 8)); }
  return o;
};
const spin = (p, turn, W, H) => {                                  // como o sensor a guardaria, para ficar em pé depois de girada
  if (!turn) return [p, W, H];
  const w = turn === 180 ? W : H, h = turn === 180 ? H : W, o = Buffer.alloc(p.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [a, b] = turn === 90 ? [y, W - 1 - x] : turn === 180 ? [W - 1 - x, H - 1 - y] : [H - 1 - y, x]; p.copy(o, (b * w + a) * 4, (y * W + x) * 4, (y * W + x) * 4 + 4); }
  return [o, w, h];
};
export function frame(rgba, format, turn, W = 640, H = 480) {
  const [p, w, h] = spin(rgba, turn, W, H), n = w * h, o = Buffer.alloc(format === 'RGBA' ? n * 4 : n * 3 / 2);
  if (format === 'RGBA') p.copy(o);
  else for (let i = 0; i < n; i++) {
    const [r, g, b] = [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]], x = i % w, y = i / w | 0;
    o[i] = 16 + 0.257 * r + 0.504 * g + 0.098 * b;
    if (x % 2 || y % 2) continue;
    const c = (y / 2) * w / 2 + x / 2, u = 128 - 0.148 * r - 0.291 * g + 0.439 * b, v = 128 + 0.439 * r - 0.368 * g - 0.071 * b;
    if (format === 'NV12') { o[n + c * 2] = u; o[n + c * 2 + 1] = v; } else { o[n + c] = u; o[n + n / 4 + c] = v; }
  }
  return { bytes: new Uint8Array(o), format, w, h, turn, planes: format === 'RGBA' ? [[0, w * 4]] : format === 'NV12' ? [[0, w], [n, w]] : [[0, w], [n, w / 2], [n + n / 4, w / 2]] };
}
