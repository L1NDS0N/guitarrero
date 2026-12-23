// Atlas de sprites do PS1 e as variações de cor do fogo.
export const W = 640, H = 360;
let img, pos;
const tinted = {};

const swap = { SP: (r, g, b) => [b, (g + r) >> 1, r], RX: (r, g, b) => [(r * 3 + b) >> 2, g >> 2, r] };

function recolor(name, f) {
  const [x, y, w, h] = pos[name], c = new OffscreenCanvas(w, h), t = c.getContext('2d');
  t.drawImage(img, x, y, w, h, 0, 0, w, h);
  const d = t.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) [d.data[i], d.data[i + 1], d.data[i + 2]] = f(d.data[i], d.data[i + 1], d.data[i + 2]);
  t.putImageData(d, 0, 0);
  return c;
}

export async function loadArt() {
  const i = new Image();
  i.src = 'assets/atlas.png';
  [pos] = await Promise.all([fetch('assets/atlas.json').then(r => r.json()), i.decode()]);
  img = i;
  for (let f = 0; f < 6; f++) tinted[`BONFIRE_SP${f}`] = recolor(`BONFIRE${f}`, swap.SP);
  for (let f = 0; f < 4; f++) for (const k in swap) tinted[`HIT_${k}${f}`] = recolor(`HIT${f}`, swap[k]);
  // O papel e a moldura de cordel também vestem o HTML
  const css = document.documentElement.style;
  css.setProperty('--papel', `url(${cut('PAPER', 1).toDataURL()})`);
  css.setProperty('--madeira', `url(${cut('WOOD', 1).toDataURL()})`);
  css.setProperty('--moldura', `url(${frame().toDataURL()})`);
}

export function cut(name, k = 1) {
  const [x, y, w, h] = pos[name], c = document.createElement('canvas');
  c.width = w * k; c.height = h * k;
  const t = c.getContext('2d');
  t.imageSmoothingEnabled = false;
  t.drawImage(img, x, y, w, h, 0, 0, w * k, h * k);
  return c;
}

function frame() {                               // 12 px de borda em volta de um miolo vazio
  const c = document.createElement('canvas'), t = c.getContext('2d');
  c.width = c.height = 88;
  const [hx, hy, hw, hh] = pos.BORDER_H, [vx, vy, vw, vh] = pos.BORDER_V;
  for (const y of [0, 76]) t.drawImage(img, hx, hy, hw, hh, 12, y, 64, 12);
  for (const x of [0, 76]) t.drawImage(img, vx, vy, vw, vh, x, 12, 12, 64);
  t.fillStyle = '#7a1f12';
  for (const x of [0, 76]) for (const y of [0, 76]) t.fillRect(x, y, 12, 12);
  return c;
}

export function spr(c, name, x, y, w, h, flip) {
  const t = tinted[name], p = pos[name];
  if (flip) { c.save(); c.translate(x + w, y); c.scale(-1, 1); x = y = 0; }
  if (t) c.drawImage(t, x, y, w, h); else c.drawImage(img, p[0], p[1], p[2], p[3], x, y, w, h);
  if (flip) c.restore();
}
export const strip = (c, name, v, x, y, w) => { const p = pos[name]; c.drawImage(img, p[0], p[1] + v, p[2], 1, x, y, w, 1.5); };
export function glow(c, x, y, r, color, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
