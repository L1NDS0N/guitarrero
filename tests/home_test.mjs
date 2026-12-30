// O Início (#192): a música de Continuar e o rosto que faz de capa. Uso: node tests/home_test.mjs [roteiro.json]; o Android repete o roteiro em HomeCheck.java.
import assert from 'node:assert';
import fs from 'node:fs';
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [] };
const { faceOf, resume } = await import('../web/js/home.js'), { groups, near } = await import('../web/js/passos.js');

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
// O grupo do alto: as abas da pessoa só ganham lugar quando são mais de uma (passos.js = Steps.java)
const house = { id: 'casa', name: 'Da Casa' }, a1 = { id: 'x', name: 'Festa', own: true }, a2 = { id: 'y', name: 'Roça', own: true }, tabs = [];
for (const [cats, now, names, at] of [
  [[house], 'todas', 'Todas,Da Casa,Minhas', 0], [[house], 'casa', 'Todas,Da Casa,Minhas', 1], [[house], 'minhas', 'Todas,Da Casa,Minhas', 2], [[house, a1], 'x', 'Todas,Da Casa,Minhas', 2],
  [[house, a1, a2], 'todas', 'Todas,Da Casa,Minhas,Abas', 0], [[house, a1, a2], 'y', 'Todas,Da Casa,Minhas,Roça', 3], [[house, a1, a2], 'minhas', 'Todas,Da Casa,Minhas,Abas', 2], [[], 'todas', 'Todas,Minhas', 0], [[house], 'sumiu', 'Todas,Da Casa,Minhas', 0],
]) { const [l, i] = groups(cats, now); assert.deepStrictEqual([l.map(k => k[1]).join(), i], [names, at]); tabs.push([cats.map(k => [k.id, k.name, +!!k.own]), now, l, i]); }
const row = [[0, 0, 10, 10], [20, 0, 10, 10], [40, 0, 10, 10], [18, 30, 10, 10]];
assert.deepStrictEqual([near(row, 0, 1, 0), near(row, 1, 1, 0), near(row, 2, 1, 0), near(row, 1, 0, 1), near(row, 3, 0, -1), near(row, 0, -1, 0)], [1, 2, 2, 3, 1, 0]);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ faces, picks, tabs }));
console.log(`  ok   início: a música de Continuar em ${picks.length} casos e a capa de ${ids.length} músicas`);
