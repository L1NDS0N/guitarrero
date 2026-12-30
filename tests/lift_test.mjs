// O instrumento mais alto (web/js/lift.js) sem navegador: encaixe da faixa, soma que não estoura, ADPCM e o .ogg que embala o Opus.
// Grava os números para o Android conferir os dele (tests/android_test.sh): node tests/lift_test.mjs [arquivo.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { ALONE, BLUE, GONE, PLAY, REST, adpcm, fit, ogg, peak, raise, room, soft, unpack } from '../web/js/lift.js';

const RATE = 22050;
let seed = 3;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
/** Uma linha de notas curtas, cada música com as suas. */
function line(seconds, low, high, every, gain) {
  const out = new Float32Array(seconds * RATE);
  for (let t = 0; t < seconds - 1; t += every * (1 + Math.floor(rnd() * 3))) {
    const f = low * 2 ** (rnd() * Math.log2(high / low)), a = Math.round(t * RATE), n = Math.round(every * 1.5 * RATE);
    for (let i = 0; i < n && a + i < out.length; i++) for (let k = 1; k <= 5; k++) out[a + i] += gain / k * Math.sin(2 * Math.PI * f * k * i / RATE) * Math.exp(-i / n * 3) * Math.min(1, i / 60);
  }
  return out;
}
const add = (...l) => l[0].map((_, i) => l.reduce((s, x) => s + x[i], 0)), shift = (x, by) => { const o = new Float32Array(x.length); for (let i = 0; i < o.length; i++) o[i] = x[i - by] ?? 0; return o; };

/* encaixe: acha o desvio até a amostra, com a banda inteira por cima, e recusa o que daria eco */
const SECONDS = 24, guitar = line(SECONDS, 160, 700, 0.18, 0.2), bass = line(SECONDS, 41, 110, 0.4, 0.3), rest = line(SECONDS, 200, 2400, 0.13, 0.15), other = line(SECONDS, 160, 700, 0.18, 0.2), mix = add(guitar, bass, rest), cases = [];
const put = (name, stem, want, near = 0.6) => { const got = fit(mix, stem); if (want === null) assert.strictEqual(got, null, name); else assert(Math.abs(got - want) < near, `${name}: ${got}, e era ${want}`); cases.push([name, stem, got]); };
for (const by of [0, 137, -1105, 2200]) { put(`guitarra ${by}`, shift(guitar, by), by); put(`baixo ${by}`, shift(bass, by), by, 4); }
put('de outra música', other, null);
put('calada', new Float32Array(mix.length), null);
put('curta demais', guitar.slice(0, RATE), null);
const slip = shift(guitar, 0); slip.set(shift(guitar, 400).subarray(16 * RATE), 16 * RATE);
put('que escorrega no meio', slip, null);
const once = guitar.map((v, i) => (i > 10 * RATE ? 0 : v));
put('só no começo da música', once, 0);

/* soma: abaixo do joelho nada muda; acima, sobe sempre e não passa do teto; a música desce no máximo 1 dB */
for (let x = 0; x <= 0.9; x += 0.05) assert(soft(x) === x && soft(-x) === -x);
for (let x = 0.9; x < 2; x += 0.01) assert(soft(x) < 1 && soft(x + 0.01) > soft(x) && soft(-x) === -soft(x), `soft(${x})`);
assert(room(0.5, 0.5) === 1 && room(1, 0) === 1 && room(0.95, 0.1) > 0.95 && room(1.2, 1) === 0.89 && Math.abs(peak(Float32Array.of(0.2, -0.7)) - 0.7) < 1e-6);
assert(PLAY === 0.25 && BLUE === 0.6, 'os números do dono');

/* plano B: o som volta inteiro, no lugar, com o erro bem abaixo dele */
const box = { createBuffer: (_, n) => { const d = new Float32Array(n); return { length: n, getChannelData: () => d }; } };
const small = adpcm(guitar), back = (await unpack(small, box)).getChannelData(0), power = x => x.reduce((s, v) => s + v * v, 0), snr = 10 * Math.log10(power(guitar) / power(guitar.map((v, i) => v - back[i])));
assert(back.length === guitar.length && small.size === 4 + guitar.length / 2 && snr > 18 && fit(mix, back) !== null, `ADPCM: ${snr.toFixed(1)} dB`);

/* 22050 -> 48000: o mesmo som, nos tempos certos, também quando pedido aos pedaços */
const sine = Float32Array.from({ length: RATE }, (_, i) => Math.sin(2 * Math.PI * 3000 * i / RATE)), whole = raise(sine, 0, 40000);
for (let i = 200; i < 39000; i++) assert(Math.abs(whole[i] - Math.sin(2 * Math.PI * 3000 * i / 48000)) < 0.01, `raise ${i}: ${whole[i]}`);
assert.deepStrictEqual([...raise(sine, 12345, 50)], [...whole.subarray(12345, 12395)]);

/* .ogg: páginas em ordem, com a soma certa, e os pacotes de volta iguais, também os que passam de 255 bytes */
const packets = Array.from({ length: 333 }, (_, i) => Uint8Array.from({ length: [3, 120, 255, 700][i % 4] }, () => rnd() * 256)), file = new Uint8Array(await ogg(packets, 312, 333 * 960 - 1000).arrayBuffer()), got = [];
const crc = b => { let c = 0; for (const x of b) { c ^= x << 24; for (let k = 0; k < 8; k++) c = c << 1 ^ (c < 0 ? 0x04c11db7 : 0); } return c >>> 0; };
let pages = 0, hold = [], last = 0;
for (let p = 0; p < file.length; pages++) {
  const v = new DataView(file.buffer, p), n = file[p + 26], laces = file.subarray(p + 27, p + 27 + n), size = 27 + n + laces.reduce((a, b) => a + b, 0), page = file.slice(p, p + size);
  assert(String.fromCharCode(...page.subarray(0, 4)) === 'OggS' && v.getUint32(18, true) === pages && page[5] === (pages === 0 ? 2 : p + size === file.length ? 4 : 0), `página ${pages}`);
  const sum = v.getUint32(22, true); page.fill(0, 22, 26);
  assert.strictEqual(crc(page), sum, `soma da página ${pages}`);
  last = v.getUint32(6, true);
  let at = p + 27 + n;
  for (const l of laces) { hold.push(...file.subarray(at, at + l)); at += l; if (l < 255) { got.push(hold); hold = []; } }
  p += size;
}
assert(got.length === 335 && last === 312 + 333 * 960 - 1000 && String.fromCharCode(...got[0].slice(0, 8)) === 'OpusHead' && String.fromCharCode(...got[1].slice(0, 8)) === 'OpusTags');
packets.forEach((p, i) => assert.deepStrictEqual(got[i + 2], [...p], `pacote ${i}`));

if (process.argv[2]) {
  const dir = process.argv[2].replace(/\.json$/, ''), save = (n, x) => fs.writeFileSync(`${dir}-${n}.raw`, Buffer.from(Int16Array.from(x, v => Math.round(Math.max(-1, Math.min(1, v)) * 32767)).buffer));
  const raw = x => Float32Array.from(x, v => Math.round(Math.max(-1, Math.min(1, v)) * 32767));      // o Java recebe inteiros: a conta daqui é com os mesmos
  save('mix', mix); cases.forEach(([, x], i) => save(i, x));
  fs.writeFileSync(process.argv[2], JSON.stringify({ play: PLAY, blue: BLUE, gone: GONE, rest: REST, alone: ALONE, soft: Array.from({ length: 400 }, (_, i) => [(i - 200) / 100, soft((i - 200) / 100)]), room: [[0.5, 0.5], [1, 0], [0.95, 0.4], [1.2, 1], [0.99, 0.1]].map(([a, b]) => [a, b, room(a, b)]), fit: cases.map(([name, x]) => [name, fit(raw(mix), raw(x))]) }));
}
console.log(`  ok   instrumento mais alto: ${cases.length} encaixes, soma sem estourar, ADPCM a ${snr.toFixed(0)} dB, .ogg de ${pages} páginas`);
