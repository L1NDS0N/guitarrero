// A câmera do quintal na partida: quando ela chega perto (web/js/lens.js) e o que a cena mostra com ela (closeup, em shared/cena/web.c).
//   node tests/lens_test.mjs [roteiro.json]; o Android repete o roteiro em LensCheck.java.
import assert from 'node:assert';
import fs from 'node:fs';
import { reach, shots, NEAR } from '../web/js/lens.js';

/* ------------------------------------------------ quando */
const beats = Array.from({ length: 200 }, (_, i) => 2000 + i * 500), bars = Array.from({ length: 50 }, (_, i) => i * 4), song = (solos, extra) => ({ beats, bars, solos, ...extra });
assert.deepStrictEqual(shots(song([[10100, 20100]]), []), [[10000, 20000]], 'um triz depois da virada ainda é a virada');
assert.deepStrictEqual(shots(song([[10400, 20400]]), []), [[12000, 22000]], 'espera a próxima virada, para ir e para voltar');
assert.deepStrictEqual(shots(song([]), [[10000, 11800]]), [], 'curto demais');
assert.deepStrictEqual(shots(song([[10000, 20000]]), [[22000, 30000]]), [[10000, 30000]], 'solo e solo vocal quase juntos são um plano só');
assert.deepStrictEqual(shots(song([[40000, 50000]]), [[10000, 20000]]), [[10000, 20000], [40000, 50000]]);
assert.deepStrictEqual(shots(song([[95000, 101000]]), []), [[96000, 1e9]], 'até o fim da música');
assert.deepStrictEqual(shots({ beats, bars }, []), []); assert.deepStrictEqual(shots({ beats: [], bars: [0], solos: [[1, 9000]] }, []), []);
let seed = 9;
const rnd = n => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n, list = [];
for (let k = 0; k < 120; k++) {
  const b = [2000], spans = n => Array.from({ length: n }, () => { const a = rnd(90000); return [a, a + rnd(16000)]; });
  while (b.length < 160) b.push(b.at(-1) + 300 + rnd(500));
  const by = 3 + rnd(2), turns = Array.from({ length: 60 }, (_, i) => i * by), solos = spans(rnd(4)), leads = spans(rnd(4)), want = shots({ beats: b, bars: turns, solos }, leads), looks = [];
  want.forEach(([x, y], i) => assert(turns.some(t => b[t] === x) && (y === 1e9 || turns.some(t => b[t] === y)) && y - x >= 4000 && (!i || x - want[i - 1][1] >= 4000), 'fora da virada, curto ou em vaivém'));
  let was = 0, most = 0;
  for (let t = 0; t < 110000; t += 16) { const v = reach(want, t); assert(v >= 0 && v <= NEAR); most = Math.max(most, Math.abs(v - was)); was = v; if (!rnd(400)) looks.push([t, v]); }
  assert(most <= 16, `a câmera saltou ${most} num quadro`);
  list.push([b, turns, solos, leads, want, looks]);
}
assert(list.filter(l => l[4].length).length > 60);

/* ------------------------------------------------ a cena */
const code = fs.readFileSync('web/assets/cena.wasm'), PLAY = 4, SOLO = 16;
async function yard(w) {
  const c = (await WebAssembly.instantiate(code)).instance.exports;
  let n = 0;
  c.width(w); c.init();
  return { c, step(k = 1, f = PLAY) { for (; k--; n++) c.draw(1, 3, Math.round(n * 131) & 0xffffff, f, 0); },
    v() { const q = c.list(); return new Float32Array(c.memory.buffer, c.vtx_at(), q * 32).slice(); } };
}
const wide = v => v[8] - v[0];                              // o céu, a primeira figura, vai de beira a beira
for (const w of [683, 854, 1000]) for (const part of [0, 1, 2, 3, 4]) {
  const p = await yard(w), q = await yard(w);
  p.c.lead(part, 1); q.c.lead(part, 1); p.step(60); q.step(60); q.c.closeup(4096);
  p.c.closeup(4096 + NEAR);
  let spot = null, far = 0;
  for (let k = 0; k < 400; k++) {
    if (k === 300) p.c.closeup(4096);
    p.step(1, PLAY | SOLO); q.step(1, PLAY | SOLO);
    const a = p.v(), b = q.v(), z = wide(a) / wide(b);
    assert.strictEqual(a.length, b.length, 'a câmera desenhou a mais');
    assert(z >= 1 && z <= 1.2501 && (k < 200 || k >= 300 || z > 1.249), `lente em ${z} no quadro ${k}`);
    let l = 1e9, r = -1e9, t = 1e9, u = -1e9, x = 0;
    for (let i = 0; i < a.length; i += 8) { l = Math.min(l, a[i]); r = Math.max(r, a[i]); t = Math.min(t, a[i + 1]); u = Math.max(u, a[i + 1]); }
    assert(l <= 0.01 && r >= w - 0.01 && t <= 0.01 && u >= 239.9, `mostrou vazio: ${[l, r, t, u]}`);
    if (k === 200) { x = -a[0] / (z - 1); spot = [x, -a[1] / (z - 1)]; assert(x > 40 && x < w / 2 - 80 && spot[1] > 60 && spot[1] < 120, `olhou para ${spot}`); }      // o ponto parado: o rosto, à esquerda da esteira
    far = z;
  }
  assert.strictEqual(far, 1, 'não abriu de volta'); assert.deepStrictEqual(p.v(), q.v(), 'sobrou lente');
}
{                                                             // com o par da sala de duas pessoas, e no fim de jogo, a câmera não anda
  const p = await yard(854); p.c.pair(0, 1, 0, 0); p.c.closeup(5120); p.step(80); assert.strictEqual(wide(p.v()), 854, 'o par saiu da tela');
  const q = await yard(854); q.c.closeup(5120); q.step(80); assert(wide(q.v()) > 1060); q.step(200, 8); assert.strictEqual(wide(q.v()), 854, 'fim de jogo de perto');
}
if (process.argv[2]) {
  const p = await yard(854), scene = [];
  for (let k = 0; k < 150; k++) {
    const part = rnd(6) ? -1 : rnd(5), near = 4096 + rnd(2) * rnd(NEAR + 1);
    if (part >= 0) p.c.lead(part, 1);
    p.c.closeup(near); p.step(12);
    const v = p.v(); let sum = 0;
    for (let i = 0; i < v.length; i += 8) sum += Math.floor(v[i] * 8 + 0.5) * 3 + Math.floor(v[i + 1] * 8 + 0.5);
    scene.push([part, near, v.length / 32, sum]);
  }
  fs.writeFileSync(process.argv[2], JSON.stringify({ shots: list, scene }));
}
console.log('  ok   câmera: vai e volta só na virada do compasso, sem salto e sem vazio, no rosto de quem está no microfone; parada com o par e no fim de jogo');
