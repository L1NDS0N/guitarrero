// Separa as músicas de moves_fit.py (guarda as faixas na pasta de cada uma) e grava em duvidas.json as medidas de cada ponto em que a altura parece andar.
//   node moves_bench.mjs pasta...
import fs from 'node:fs';
import { listen } from '../../web/js/ear.js';
import { moves } from '../../web/js/moves.js';
import { Engine, NETS, Sound } from '../../web/js/separa.js';

const at = new URL('../../web/assets/ouvido/', import.meta.url), read = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const module = new WebAssembly.Module(read(new URL('motor.wasm', at))), engine = new Engine(module);
for (const k of NETS) engine.load(k, read(new URL(`${k}.net`, at)));
for (const dir of process.argv.slice(2)) {
  const all = new Float32Array(read(`${dir}/mix.f32`)), n = all.length >> 1, left = Float32Array.from({ length: n }, (_, i) => all[2 * i]), right = Float32Array.from({ length: n }, (_, i) => all[2 * i + 1]);
  const mix = Float32Array.from({ length: n >> 1 }, (_, i) => (left[2 * i] + left[2 * i + 1] + right[2 * i] + right[2 * i + 1]) / 4), files = NETS.map(k => `${dir}/faixa_${k}.f32`);
  if (!files.every(f => fs.existsSync(f))) {
    const sound = new Sound(module, left, right), out = NETS.map(() => new Float32Array(n >> 1));
    for (let s = 0; s < sound.count; s++) { const mag = sound.piece(s); sound.give(s, NETS.map(k => engine.run(k, mag)), out); }
    files.forEach((f, i) => fs.writeFileSync(f, out[i]));
  }
  listen(mix, Object.fromEntries(NETS.map((k, i) => [k, new Float32Array(read(files[i]))])), ['guitarra']);
  fs.writeFileSync(`${dir}/duvidas.json`, JSON.stringify(moves.last));
}
