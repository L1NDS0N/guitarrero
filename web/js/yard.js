// O quintal é o cenário do PS1 (src/scene.c) em WebAssembly, numa tela de 683x240: ver shared/cena.
import { W, H } from './art.js';

const SW = 683, SH = 240, TICK = 1000 / 60;
let cena, view, back, image, last = 0, owed = 0, cost = 0;

export async function loadYard() {
  const get = f => fetch(`assets/${f}`).then(r => r.arrayBuffer());
  const [code, pak] = await Promise.all([get('cena.wasm'), get('TEX.PAK')]);
  cena = (await WebAssembly.instantiate(code)).instance.exports;
  new Uint8Array(cena.memory.buffer).set(new Uint8Array(pak), cena.pak_at());
  cena.init();
  back = new OffscreenCanvas(SW, SH);
  view = back.getContext('2d', { alpha: false });
  image = new ImageData(new Uint8ClampedArray(cena.memory.buffer, cena.out_at(), SW * SH * 4), SW, SH);
}

// s: {beat, mult, star, scared, menu, fail, solo, sing}
export function drawYard(c, t, s) {
  owed = Math.min(6, owed + Math.max(0, t - last) / TICK);
  last = t;
  const every = cost > 7 ? 2 : 1;                           // aparelho lento: o cenário a 30 por segundo, as notas a 60
  if (owed >= every - 0.2) {
    const dt = Math.max(1, Math.round(owed)), t0 = performance.now();
    owed -= dt;
    cena.draw(dt, s.fail ? 0 : s.mult, Math.round(s.beat * 4096) & 0xffffff, !!s.star | !!s.scared << 1 | !s.menu << 2 | !!s.fail << 3 | !!s.solo << 4 | !!s.sing << 5 | !!s.menu << 6);
    view.putImageData(image, 0, 0);
    cost += (performance.now() - t0 - cost) / 30;
  }
  c.drawImage(back, 0, 0, W, H);
}
export const yardCost = () => cost;
