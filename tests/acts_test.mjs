// A turma e a música: o passo dela e o solo vocal, na web, e o roteiro que Acts.java repete.
//   node tests/acts_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gape, mouth, pace, vocals, voices } from '../web/js/acts.js';

export function check() {
  const beats = bpm => Array.from({ length: 200 }, (_, i) => 2000 + Math.round(i * 60000 / bpm)), chart = (notes, extra) => ({ notes: [[], [], [], notes], ...extra }), paces = [], leads = [];
  for (let bpm = 50; bpm <= 240; bpm++) {
    const b = beats(bpm), k = pace(b);
    assert(bpm / k <= 101 && (k === 1 || bpm / k >= 49), `${bpm} por minuto em passos de ${k}`);
    paces.push([b, k]);
  }
  assert.strictEqual(pace([]), 1); assert.strictEqual(pace([500]), 1);

  const verse = [[10000, 13000, 'a'], [13000, 17000, 'b'], [40000, 41000, 'c']];
  assert.deepStrictEqual(vocals(chart([[9000, 500], [19000, 0], [39000, 0], [42000, 0]]), verse), [[9800, 17400]], 'larga depois da nota, volta antes da próxima');
  assert.deepStrictEqual(vocals(chart([[9000, 0], [11000, 0], [14000, 0], [17000, 0]]), verse), [], 'violão tocando');
  assert.deepStrictEqual(vocals(chart([[9000, 9000], [18500, 0]]), verse), [], 'nota longa também é violão');
  assert.deepStrictEqual(vocals(chart([[2000, 0], [9000, 0]]), []), [], 'sem letra não há como saber');
  assert.deepStrictEqual(vocals(chart([], { vocals: [[1, 2]] }), verse), [[1, 2]], 'a marca das notas vale mais');
  assert.deepStrictEqual(vocals(chart([], { vocals: [] }), verse), [], 'marcada e sem solo vocal');

  assert.deepStrictEqual(voices(chart([]), [[1000, 5000, 'Oh'], [6000, 7000, 'um verso comprido']]), [[1000, 2200], [6000, 7000]], 'verso curto não segura a boca aberta');
  assert.deepStrictEqual(voices(chart([], { voice: [[5, 9]] }), verse), [[5, 9]]);
  let seed = 3;
  const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  for (let k = 0; k < 200; k++) {
    const notes = [], lines = [];
    for (let t = rnd(9000); t < 90000; t += rnd(5) ? 200 + rnd(900) : 3000 + rnd(12000)) notes.push([t, rnd(4) ? 0 : rnd(5000)]);
    for (let t = rnd(9000); t < 90000; t += rnd(9000)) lines.push([t, t += 300 + rnd(5000), 'x'.repeat(1 + rnd(40))]);
    const want = vocals(chart(notes), lines);
    want.forEach(([a, b], i) => assert(b - a >= 2500 && (!i || a > want[i - 1][1]) && notes.every(([t, len]) => t + len <= a - 300 || t >= b + 900), 'solo vocal por cima de nota'));
    leads.push([notes, lines, want, voices(chart(notes), lines)]);
  }
  assert(leads.filter(l => l[2].length).length > 100);
  // A boca de quem canta: a curva que veio nas notas, ou as sílabas da melodia; a mesma abertura na web e no Android
  const jaws = [];
  for (let k = 0; k < 60; k++) {
    const melody = [], voice = [];
    for (let t = rnd(3000); t < 20000; t += rnd(4) ? rnd(300) : 1500) { const len = 60 + rnd(900); melody.push([t, len, rnd(5) ? 50 + rnd(20) : 0]); if (rnd(3)) voice.push([t, t + len + rnd(200)]); t += len; }
    const c = { ...k % 3 !== 1 && { melody }, ...k % 2 && { voice }, ...k % 3 === 0 && { mouth: [rnd(4000) - 1000, Array.from({ length: 300 }, () => rnd(10)).join('')] } }, m = mouth(c), at = Array.from({ length: 80 }, () => rnd(230000) / 10 - 500);
    assert.strictEqual(!m, !c.mouth && !c.melody);
    if (!c.mouth && m) for (const [t, len] of melody) if (len > 250) assert(gape(m, t + 100) > 2000, 'sílaba de boca fechada');
    jaws.push([c, at, at.map(t => gape(m, t))]);
  }
  return { paces, leads, jaws };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out));
  console.log('  ok   passo da turma e solo vocal');
}
