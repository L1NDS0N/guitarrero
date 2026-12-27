// Desenhos em alta (tools/hd_atlas.py) e o tamanho das telas onde eles entram.
/** Medida das telas: 640x360, seja qual for o aparelho; em pé, na partida, 440 de largura e a altura que ele tiver. */
export let W = 640, H = 360;
export const tall = () => H > W;
/** A pessoa quis a tela em pé, e o aparelho está em pé. */
let up = false;
export const wantTall = on => { up = on; };
export const standing = () => up && innerHeight > innerWidth;
let k = 1, pos, hud, hudSheet, lateral = 0;
export let hudMarks = null;                    // eixos das peças da HUD, em pontos da folha delas
/** Quanto a tela da partida passa das 640 medidas, de cada lado: aparelho comprido ganha as cortinas. */
export const side = () => lateral;
export let logo;
export let sheet = null, atlas = null;          // imagem e onde está cada desenho

export async function loadArt(high) {
  const get = f => fetch(`assets/${f}`).then(r => { if (!r.ok) throw new Error(f); return r; });
  [atlas, sheet, hud, hudSheet] = await Promise.all([get('hd.json').then(r => r.json()), get(high ? 'hd.webp' : 'sd.webp').then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'premultiply' })),
    get('hud.json').then(r => r.json()), get('hud.webp').then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'premultiply' }))]);
  hudMarks = hud.marks;
  ({ k, pos } = atlas);
  if (!high) { for (const n in pos) pos[n] = pos[n].map(v => v / k); k = 1; }
  logo = cut('LOGO');
  // O papel e a moldura de cordel também vestem o HTML
  const css = document.documentElement.style;
  css.setProperty('--papel', `url(${cut('PAPER').toDataURL()})`);
  css.setProperty('--madeira', `url(${cut('WOOD').toDataURL()})`);
  for (const [k, n] of [['--tabua', 'PLATE'], ['--tabua-viva', 'PLATE_ON'], ['--tira', 'BAR'], ['--flecha', 'ARROW_R']]) css.setProperty(k, `url(${cut(n).toDataURL()})`);
  css.setProperty('--pausa', `url(${cut('PAUSE', hud.pos, hudSheet).toDataURL()})`);
  css.setProperty('--moldura', `url(${frame().toDataURL()})`);
}

export function cut(name, at = pos, img = sheet) {
  const [x, y, w, h] = at[name], c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
  return c;
}

function frame() {                               // borda de 12 pontos do PS1 em volta de um miolo vazio; o ponto de lá é estreito (0,625)
  const c = document.createElement('canvas'), t = c.getContext('2d'), b = 48, m = 256;
  c.width = (m + 2 * b) * 0.625; c.height = m + 2 * b;
  t.scale(0.625, 1);
  const [hx, hy, hw, hh] = pos.BORDER_H, [vx, vy, vw, vh] = pos.BORDER_V;
  for (const x of [0, b + m]) t.drawImage(sheet, vx, vy, vw, vh, x, b, b, m);
  for (const y of [0, b + m]) for (const x of [b - m, b, b + m]) t.drawImage(sheet, hx, hy, hw, hh, x, y, m, b);
  const [cx, cy, cw, ch] = pos.CORNER;
  for (const x of [0, b + m]) for (const y of [0, b + m]) t.drawImage(sheet, cx, cy, cw, ch, x, y, b, b);
  return c;
}

export function spr(c, name, x, y, w, h) {
  const p = pos[name];
  c.drawImage(sheet, p[0], p[1], p[2], p[3], x, y, w, h);
}
/** Camada esculpida da HUD: (x, y) é o canto do conjunto e s, o tamanho; top corta o que fica acima, em pontos do conjunto. */
export function piece(c, name, x, y, s, top) {
  const [px, py, w, h] = hud.pos[name], [ax, ay] = hud.at[name], o = top === undefined ? 0 : Math.min(h - 1, Math.max(0, top - ay));
  c.drawImage(hudSheet, px, py + o, w, h - o, x + ax * s, y + (ay + o) * s, w * s, (h - o) * s);
}
/** Placa da HUD; sx e sw escolhem uma fatia na largura, em pontos da tela. */
export function bit(c, name, x, y, w, h, sx = 0, sw = 0) {
  const p = hud.pos[name];
  c.drawImage(hudSheet, p[0] + sx * hud.k, p[1], sw ? sw * hud.k : p[2], p[3], x, y, w, h);
}
/** Desenho girado em volta de (x, y); half: 0 inteiro, -1 metade esquerda, 1 metade direita. */
export function turn(c, name, x, y, w, h, angle, half = 0) {
  const [px, py, pw, ph] = pos[name], q = half ? 0.5 : 1, o = half > 0 ? 0.5 : 0;
  c.save(); c.translate(x, y); c.rotate(angle);
  c.drawImage(sheet, px + pw * o, py, pw * q, ph, -w / 2 + w * o, -h / 2, w * q, h);
  c.restore();
}
export const strip = (c, name, v, x, y, w) => { const p = pos[name]; c.drawImage(sheet, p[0], p[1] + v * p[3] / 128, p[2], p[3] / 128, x, y, w, 1.5); };
export function glow(c, x, y, r, color, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

// As telas têm os pontos do aparelho, até 1920 de largura. Se ele não dá conta, menos pontos; se menos não ajudar, volta.
let scale = 1, sum = 0, n = 0, before = 0, stuck = false, last = 0;
export const keepSharp = () => { stuck = true; };       // para as fotos dos testes
export const small = () => { stuck = true; scale = 0; };          // sem placa de vídeo: a menor tela
export function fit(canvases, cover) {
  if (!cover && standing()) {
    const s = Math.min(innerWidth / 440, innerHeight / 560);
    W = innerWidth / s; H = innerHeight / s; lateral = 0;
    const q = Math.max(1, Math.min(devicePixelRatio * s, Math.sqrt(1920 * 1080 / (W * H))) * scale), cw = Math.round(W * q), ch = Math.round(H * q);      // a mesma quantidade de pontos nas duas posições
    for (const cv of canvases) if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    return;
  }
  W = 640; H = 360;
  const f = cover ? Math.max : Math.min, w = f(innerWidth, innerHeight * W / H) * devicePixelRatio;
  const cw = Math.round(Math.max(W, Math.min(1920, w) * scale)), ch = Math.round(cw * H / W);
  lateral = cover ? 0 : Math.max(0, Math.min(110, (innerWidth / innerHeight * H - W) / 2));
  const wide = lateral ? Math.round(ch * (W + 2 * lateral) / H) : cw;        // cenário e notas vão até as beiradas
  for (const cv of canvases) if (cv.width !== wide || cv.height !== ch) { cv.width = wide; cv.height = ch; }
}
export function pace(t) {                        // um quadro passou; devolve se mudou de tamanho
  const dt = t - last;
  last = t;
  if (stuck || dt > 120 || dt <= 0) return;
  sum += dt;
  if (++n < 100) return;
  const avg = sum / n;
  sum = n = 0;
  if (before && avg > before * 0.9) { scale /= 0.75; stuck = true; } else if (avg > 21 && scale > 0.45) { before = avg; scale *= 0.75; } else before = 0;
}
export const sharpness = () => scale;
