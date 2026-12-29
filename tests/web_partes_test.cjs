// A divisão dos casos da web: nada fica de fora, e a conferência acusa o que falta, o que repete e o que falhou
const assert = require('node:assert'), { split, check } = require('./web_partes.cjs');
const all = ['contas', 'mao', 'cantar', 'semana', 'caso novo', 'letra', 'duelo'];
for (const n of [1, 2, 3, 5, 9]) {
  const parts = Array.from({ length: n }, (_, i) => split(all, ['mao'], `${i + 1}/${n}`)), files = parts.map((p, i) => [`web-parte-${i + 1}-de-${n}.json`, { all, spent: Object.fromEntries(p.map(c => [c, 1])), bad: 0 }]);
  assert.deepStrictEqual(parts.flat().sort(), [...all].sort());
  assert.strictEqual(check(files), all.length);
  if (n > 1) assert.throws(() => check(files.slice(1)), /falta uma parte/);
  const with0 = spent => [[files[0][0], { ...files[0][1], spent }], ...files.slice(1)], [one] = parts[0];
  assert.throws(() => check(with0(Object.fromEntries(parts[0].slice(1).map(c => [c, 1])))), /nenhuma máquina/, one);
  if (n > 1) assert.throws(() => check(with0({ ...files[0][1].spent, [parts[1][0]]: 1 })), /repetidos/);
  assert.throws(() => check([[files[0][0], { ...files[0][1], bad: 1 }], ...files.slice(1)]), /1 falhas/);
}
for (const bad of ['0/3', '4/3', '3', 'a/b', '']) assert.throws(() => split(all, [], bad));
console.log('  ok   divisão dos casos: todos rodam, uma vez só, e o que falta é acusado');
