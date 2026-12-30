// O Início (#192): a música de Continuar e o rosto que faz de capa. Uso: node tests/home_test.mjs [roteiro.json]; o Android repete o roteiro em HomeCheck.java.
import assert from 'node:assert';
import fs from 'node:fs';
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [] };
const { faceOf, resume } = await import('../web/js/home.js');

const ids = ['a', 'coco-do-lobisomem', 'minha-1735500000000', 'cação-é-ã', 'x'.repeat(90), 'sala~3', ''], faces = [], picks = [];
for (const id of ids) for (const n of [12, 17]) for (const artist of ['', 'Alguém']) {
  const f = faceOf(id, artist, n);
  assert(f >= 0 && f < n && (f === n - 1) === !artist, `${id}: ${f}`);      // o rádio só sem artista
  faces.push([id, artist, n, f]);
}
for (const [last, have, want] of [
  [[], ['a', 'b'], [0, false]], [['b', 'a'], ['a', 'b'], [1, true]], [['sumiu', 'a'], ['b', 'a'], [1, true]],
  [['sumiu'], ['a'], [0, false]], [['a'], [], [-1, false]], [[], [], [-1, false]],
]) { assert.deepStrictEqual(resume(last, have), want); picks.push([last, have, want[0], +want[1]]); }
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ faces, picks }));
console.log(`  ok   início: a música de Continuar em ${picks.length} casos e a capa de ${ids.length} músicas`);
