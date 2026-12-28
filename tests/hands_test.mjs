// A leitura da mão sem câmera: pontos que o leitor do jogo tirou de mãos sintéticas (tools/maos_sinteticas.py e ler_maos.mjs).
import fs from 'node:fs';
import assert from 'node:assert';
import { Hands, gaps, laneOf, PRESS, FREE } from '../web/js/hands.js';
import { Air, lagOf, fixOf } from '../web/js/air.js';
const read = f => JSON.parse(fs.readFileSync(new URL(`maos/${f}.json`, import.meta.url))), WIDE = 4 / 3, STEP = 1000 / 30;
const poses = read('poses'), moves = read('gestos');

for (const [lanes, want] of [[2, [[0], [1]]], [3, [[1, 0], [2]]], [4, [[1, 0], [2, 3]]], [5, [[2, 1, 0], [3, 4, -1]]], [6, [[2, 1, 0], [3, 4, 5]]]])
  want.forEach((w, s) => w.forEach((l, f) => assert.strictEqual(laneOf(s, f, lanes), l, `${lanes} cordas, mão ${s}, dedo ${f}`)));

// Mão parada: a pinça aperta a pista do dedo; a mão aberta ou em descanso não aperta nada
const names = { pinca_indicador: 0, pinca_medio: 1, pinca_anelar: 2 }, sum = {};
for (const q of poses) {
  if (!/pinca|quase|aberta|relaxada|^5$/.test(q.pose)) continue;
  const h = new Hands(6), k = q.side, p = q.points.map(([x, y]) => [x / 2 + k / 2, y]);      // cada mão no seu lado
  const held = h.see(0, k ? [, p] : [p], WIDE * 2).events.at(-1)?.held ?? 0, s = sum[q.pose] ??= { all: 0, right: 0, wrong: 0 };
  s.all++;
  if (held) held === 1 << laneOf(k, names[q.pose] ?? 9, 6) ? s.right++ : s.wrong++;
}
console.table(sum);
for (const p of ['aberta', 'relaxada', '5']) assert(!sum[p].right && !sum[p].wrong, `${p}: a mão solta tocou`);

// Gestos inteiros, uma mão de cada vez e as duas juntas, a 30 imagens por segundo e em posições diferentes do tempo
const err = [];
let miss = 0, twice = 0, other = 0, n = 0;
for (const a of moves) for (const both of [null, ...moves.filter(m => m.side !== a.side)]) for (let shift = 0; shift < 3; shift++) {
  const h = new Hands(6), lane = laneOf(a.side, a.finger - 1, 6), ups = [], put = (m, i) => m.frames[Math.min(11, Math.max(0, i))].map(([x, y]) => [x / 2 + m.side / 2, y]);
  let held = 0;
  for (let i = -3; i < 16; i++) {
    for (const e of h.see((i + 3) * STEP, [a, both].reduce((all, m) => { if (m) all[m.side] = put(m, i - (m === both ? shift : 0)); return all; }, []), WIDE * 2).events) { for (let l = 0; l < 6; l++) if (e.held & ~held & 1 << l) ups.push([l, e.t - 3 * STEP]); held = e.held; }
  }
  n++;
  const mine = ups.filter(u => u[0] === lane);
  if (!mine.length) miss++; else err.push(mine[0][1] - a.touch * STEP);
  if (mine.length > 1) twice++;
  if (ups.some(u => u[0] !== lane && !(both && u[0] === laneOf(both.side, both.finger - 1, 6)))) other++;
  assert.strictEqual(held, 0, 'soltou os dedos e a pista ficou presa');
}
err.sort((x, y) => x - y);
console.log(`${n} gestos: ${miss} perdidos, ${twice} em dobro, ${other} com pista errada; hora do toque de ${err[0].toFixed(0)} a ${err.at(-1).toFixed(0)} ms, meio ${err[err.length >> 1].toFixed(0)} ms`);
assert(!miss && !twice && !other, 'gesto lido errado');
assert(err.every(e => Math.abs(e) < 60), 'hora do toque longe do encostar das pontas');

// A mão some da imagem com o dedo encostado: solta sozinha. E as duas mãos abertas no alto soltam o Star Power uma vez
{
  const a = moves[0], h = new Hands(6), p = a.frames[a.touch].map(([x, y]) => [x / 2, y]);
  h.see(0, [p], 2.6); assert(h.held);
  h.see(60, [null], 2.6); assert(h.held, 'uma imagem perdida não solta a nota longa');
  h.see(100, [undefined, null], 2.6); assert(h.held, 'notícia da outra mão não solta esta');
  h.see(200, [null], 2.6); assert(!h.held);
  const wide = [0, 1].map(k => poses.find(q => q.pose === 'aberta' && q.side === k).points.map(([x, y]) => [x / 2 + k / 2, y - 0.15]));
  const s = Array.from({ length: 40 }, (_, i) => h.see(1000 + i * STEP, wide, 2.6).star);
  assert.strictEqual(s.filter(Boolean).length, 1, 'Star Power uma vez só');
}

// A espera: com atraso que varia de imagem para imagem, cada aperto sai na hora em que foi feito
{
  let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const ages = Array.from({ length: 200 }, () => 50 + rnd() * 60), air = new Air(lagOf(ages, 30), 30), late = [], tap = Array.from({ length: 100 }, (_, i) => 500 + i * 220);
  const mail = tap.flatMap((t, i) => [[t + 50 + rnd() * 60, t, 1 << i % 6], [t + 160, t + 100, 0]]).sort((a, b) => a[0] - b[0]);
  let got = 0;
  for (let now = 0; now < 24000; now += 16.7) {
    while (mail.length && mail[0][0] <= now) { const [, t, h] = mail.shift(); air.put(t, h); }
    if (air.read(now).down) late.push(now - air.lag - (tap[got++] - 30));
  }
  assert.strictEqual(got, 100);
  assert(late.every(e => e >= 0 && e < 34), `aperto fora da hora: ${Math.min(...late)} a ${Math.max(...late)}`);
  assert.strictEqual(fixOf([40, 42, 39, 45, 300, 41]), 42); assert.strictEqual(fixOf([1, 2, 3]), null); assert.strictEqual(fixOf([0, 90, 180, 270, 360, 10]), null);
}
// Aviso atrasado de uma mão entra no lugar dele, e só mexe na pista dela
{
  const air = new Air(100);
  air.put(50, 1); air.put(30, 1 | 8); air.put(60, 8);
  assert.deepStrictEqual([air.read(130), air.read(150), air.read(160)], [{ held: 8, down: 8 }, { held: 9, down: 1 }, { held: 8, down: 0 }]);
}
console.log('MAOS OK');
