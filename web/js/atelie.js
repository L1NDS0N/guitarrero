// O ateliê (#208): busca os relevos e o motor, e pinta. Serve ao trabalhador (oficina-worker.js) e, onde ele não abre, à própria página.
import { LANES, Pintor, relief } from './pintor.js';

const HOME = new URL('../assets/oficina/', import.meta.url), KEEP = 8;       // relevos guardados abertos: uns 0,8 MB cada
const FAST = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);      // o navegador tem SIMD?
const get = f => fetch(new URL(f, HOME)).then(r => (r.ok ? r : Promise.reject(new Error(f))));
let brush = null;
const open = new Map();

async function planes(b) {
  let p = open.get(b.id);
  if (!p) {
    const i = await createImageBitmap(await (await get(`${b.id}.webp`)).blob()), c = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }) : new OffscreenCanvas(i.width, i.height), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(i, 0, 0);
    p = relief(g.getImageData(0, 0, i.width, i.height).data, i.width, b.w, b.h);
    if (open.size >= KEEP) open.delete(open.keys().next().value);
  }
  open.delete(b.id); open.set(b.id, p);
  return p;
}
/** job: { beast, style, wave, lane } um botão inteiro, na cor da pista e na do Fogo Assombrado; { beast, style, side, tint } uma amostra; { piece, style, list, k } um pedal ou amplificador, com os adesivos [bicho, x, y, tamanho, giro]. -> lista de imagens { w, h, px } */
export async function paint({ beast, style, wave, lane, side, tint, piece, list, k }) {
  brush ??= get(WebAssembly.validate(FAST) ? 'tinta.wasm' : 'simples.wasm').then(r => r.arrayBuffer()).then(b => WebAssembly.instantiate(b)).then(m => new Pintor(m.instance.exports));
  brush.catch(() => { brush = null; });                      // sem internet agora: a próxima tenta de novo
  if (piece) { const l = []; for (const [b, ...at] of list) l.push([b, await planes(b), ...at]); return [(await brush).piece(piece, style, l, k)]; }
  const p = await planes(beast), b = await brush;
  b.use(beast, p);
  return side ? [b.chip(side, style, tint ? 1 : 0, tint ?? 0)] : [LANES[lane], LANES[6]].flatMap(c => [...b.faces(style, c), b.wave(wave, c)]);
}
