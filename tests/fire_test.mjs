// A cor da fogueira (issue 164), na cena de verdade (web/assets/cena.wasm) pintada pela CPU: cada fogo na sua cor, cada um maior que o anterior, e a esteira de fora.
//   node tests/fire_test.mjs [pasta das fotos]
import assert from 'node:assert';
import fs from 'node:fs';

const W = 854, H = 240, PLAY = 4, NAMES = ['de sempre', 'laranja', 'verde', 'azul', 'roxo'], TICKS = 90;
const cena = (await WebAssembly.instantiate(fs.readFileSync('web/assets/cena.wasm'))).instance.exports;
new Uint8Array(cena.memory.buffer).set(fs.readFileSync('web/assets/TEX.PAK'), cena.pak_at());
cena.width(W); cena.init();
new Float32Array(cena.memory.buffer, cena.rect_at(), 48).set(Array.from({ length: 48 }, (_, i) => [i, i + 0.25, i + 0.5, i + 0.75][i % 4] + 1));      // cada labareda com um lugar só dela

let beat = 0;
const run = (n, kind, flags = PLAY, mult = 3) => { for (let i = 0; i < n; i++) { cena.flame(kind); cena.draw(1, mult, beat += 60, flags | (kind > 2 ? 1 : 0), 0); } };
const shot = () => { cena.paint(); return new Uint8Array(cena.memory.buffer.slice(cena.out_at(), cena.out_at() + W * H * 4)); };
/** Altura da maior labareda do quadro, em pontos. As da fogueira são as figuras 0 a 11 da folha, e quem diz o lugar de cada uma na folha é rect_at. */
const height = () => {
  const n = cena.list(), v = new Float32Array(cena.memory.buffer, cena.vtx_at(), n * 32), r = new Float32Array(cena.memory.buffer, cena.rect_at(), 12 * 4); let h = 0;
  for (let i = 0; i < n; i++) if ([...Array(12).keys()].some(k => Math.abs(v[i * 32 + 3] - r[k * 4 + 1]) < 1e-6 && Math.min(Math.abs(v[i * 32 + 2] - r[k * 4]), Math.abs(v[i * 32 + 2] - r[k * 4 + 2])) < 1e-6)) h = Math.max(h, v[i * 32 + 17] - v[i * 32 + 1]);
  return h;
};
/** Média de várias fotos, que a chama treme: a cor do miolo do fogo e a altura da chama, pela lista de figuras (a maior das três labaredas). */
function look(kind, flags, mult) {
  let sum = [0, 0, 0], lit = 0, tall = 0; const all = [];
  for (let k = 0; k < 12; k++) {
    run(5, kind, flags, mult); tall += height() / 12; const p = shot(); all.push(p);
    for (let y = 40; y < 118; y++) for (let x = W / 2 - 46; x < W / 2 + 46; x++) { const o = (y * W + x) * 4, m = Math.max(p[o], p[o + 1], p[o + 2]); if (m > 150) { lit++; for (let c = 0; c < 3; c++) sum[c] += p[o + c]; } }
  }
  return { rgb: sum.map(v => Math.round(v / Math.max(1, lit))), size: Math.round(tall), lit: Math.round(lit / 12), all };
}
const HUE = [null, ([r, g, b]) => r > 1.55 * g && r > 2 * b, ([r, g, b]) => g > 1.25 * r && g > 1.25 * b, ([r, g, b]) => b > r && g > r, ([r, g, b]) => b > 1.2 * g && r > 1.1 * g];
const got = [];
for (let kind = 0; kind < 5; kind++) {
  run(kind ? TICKS : 200, kind); got.push(look(kind));
  if (process.argv[2]) fs.writeFileSync(`${process.argv[2]}/fogueira-${kind}.rgba`, got[kind].all[5]);
  run(200, 0);
}
console.log(got.map((g, k) => `${NAMES[k]}: ${g.rgb}, ${g.size} de altura`).join('; '));
for (let k = 1; k < 5; k++) { assert(HUE[k](got[k].rgb), `o fogo ${NAMES[k]} saiu ${got[k].rgb}`); assert(got[k].size > got[k - 1].size, `o fogo ${NAMES[k]} não passa do ${NAMES[k - 1]}: ${got[k].size} e ${got[k - 1].size}`); }
const back = look(0); assert(Math.abs(back.size / got[0].size - 1) < 0.1 && back.rgb.every((v, c) => Math.abs(v - got[0].rgb[c]) < 14), `a fogueira não voltou à cor de sempre: ${back.rgb} em ${back.size}`);
run(TICKS, 0, PLAY | 8, 0); const dark = look(0, PLAY | 8, 0); run(TICKS, 2, PLAY | 8, 0); const out = look(2, PLAY | 8, 0); assert(!out.size && Math.abs(out.lit - dark.lit) < 200, `apagada no fim de jogo: ${out.size}, ${out.lit} e ${dark.lit}`);
console.log('  ok   fogueira: laranja, verde, azul e roxo, cada um maior que o outro; volta à cor de sempre, e no fim de jogo apaga');
