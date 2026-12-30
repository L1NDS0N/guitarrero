// Roteiro da junção de dois aparelhos: confere as regras aqui e grava os casos para Pack.java dar o mesmo resultado (tests/android_test.sh).
import assert from 'node:assert';
import fs from 'node:fs';
import { DAYS, clean, count, merge, text, total } from '../web/js/pack.js';

let seed = 23;
const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, pick = l => l[rnd(l.length)];
const songs = ['na-gruta', 'baiao', 'meu-abc1', 'meu-abc1~2', 'meu-abc1~2.baixo', 'na-gruta~0.baixo', '99', 'Título Real'], devs = ['aaaaaa', 'b00000', 'c1c1c1', 'zz9zz9', '123456'];
const VALUES = [true, false, 0, 1, 2, 90, 'Zé do Pão', 'saci', '', 'com "aspas"', -1, 1.5, null, [1], { a: 1 }], when = () => pick([0, 5, 10, 1766700000000]);
const some = (n, f) => Object.fromEntries(Array.from({ length: rnd(n) }, f));
function random(wide) {
  const p = { v: 1 };
  if (rnd(6)) p.set = some(8, () => [pick(['name', 'diff', 'bar', 'novo', 'Ruim', 'pic']), [pick(VALUES), when()]]);
  if (rnd(6)) p.fav = some(5, () => [pick(songs), [rnd(3), when()]]);
  if (rnd(6)) p.best = some(wide ? 700 : 9, () => [`${wide ? `musica-${rnd(900)}` : pick(songs)}/${rnd(5)}/${pick([2, 3, 4, 5, 6, 7])}`, [rnd(4) ? rnd(50000) : 0, rnd(6), rnd(101)]]);
  if (rnd(6)) p.car = some(5, () => [pick(['palco1', 'palco2', '7', 'x.y']), pick([0, 1, 3, -2, 'a'])]);
  if (rnd(6)) p.seen = some(5, () => [pick(['intro', 'letras', 'voz']), pick([1, 1, 1, 2, true])]);
  if (rnd(6)) p.got = some(5, () => [pick(['saci', 'cem', 'fogo']), pick([0, 5, 1766700000000])]);
  if (rnd(6)) p.sum = some(wide ? 160 : 7, () => [pick([wide ? `d/2026${1000 + rnd(300)}` : 'd/20261226', 'tocou', 's/baiao', '/x', 'frag']), some(5, () => [pick(devs), Array.from({ length: rnd(10) }, () => rnd(900))])]);
  if (!rnd(9)) p.novidade = { a: 1 };
  if (!rnd(12)) p.set = pick([null, 3, [], 'x']);
  return p;
}
const cases = [];
for (let i = 0; i < 700; i++) {
  const wide = i % 40 === 0, a = random(wide), b = random(wide), c = random(false), m = merge(a, b), t = text(m);
  assert.strictEqual(text(merge(b, a)), t, 'a ordem não importa');
  assert.strictEqual(text(merge(m, b)), t, 'juntar de novo não muda');
  if (!wide) assert.strictEqual(text(merge(merge(a, b), c)), text(merge(a, merge(b, c))), 'nem quem junta primeiro');
  assert(Buffer.byteLength(t) <= 34816, `passou de 34 KB: ${t.length}`);
  for (const p of [a, b]) for (const [k, v] of Object.entries(clean(p).best ?? {})) if (!wide) assert(m.best[k][0] >= v[0] && m.best[k][1] >= v[1], 'recorde sumiu');
  cases.push([JSON.stringify(a), JSON.stringify(b), t]);
}
// Cheio até a tampa: cabe, os dias velhos saem primeiro, e os recordes do jogo ficam antes dos das músicas da pessoa
const full = { v: 1, set: {}, best: {}, fav: {}, car: {}, got: {}, seen: {}, sum: { tocou: { aaaaaa: [1] } } }, id = i => `musica-de-nome-muito-comprido-que-nao-acaba-${i}`;
for (let i = 0; i < 900; i++) {
  full.best[`${id(i)}/3/5`] = [1e12 - i, 5, 100]; full.best[`meu-${i}/3/5`] = [9e12, 5, 100]; full.fav[id(i)] = [1, 1766700000000]; full.car[`p${i}`] = 1e12; full.got[`g${i}`] = 1766700000000; full.seen[`v${i}`] = 1;
  full.sum[`d/${20260000 + i}`] = { aaaaaa: [i, 1, 2, 3], bbbbbb: [i, 1, 2, 3] };
  full.set[Array.from(String(i), c => 'abcdefghij'[c]).join('')] = ['ç'.repeat(40), 1766700000000];
}
const kept = clean(full), bytes = Buffer.byteLength(text(full));
assert(bytes <= 34816 && bytes > 24000, `cheio: ${bytes}`);
assert(Object.keys(kept.sum).filter(k => k[0] === 'd').length === DAYS && kept.sum['d/20260899'] && kept.sum.tocou);
assert(kept.best[`${id(0)}/3/5`] && !Object.keys(kept.best).some(k => k.startsWith('meu-')));
cases.push([JSON.stringify(full), '{"v":1}', text(full)]);
// Campanha com mais vitórias do que cabem (#167): saem as últimas, nunca a história
{
  const car = Object.fromEntries([...Array(150).keys()].map(i => [`meu-m9${100 + i}abcdef`, 3])), p = { v: 1, car: { ...car, causo: 7 } }, l = clean(p).car;
  assert(l.causo === 7 && Object.keys(l).length > 50 && Object.keys(l).length < 151);
  cases.push([JSON.stringify(p), '{"v":1}', text(p)]);
}
// Recorde maior com menos estrelas (regra antiga só tem estrelas) e ajuste mais novo, campo a campo
assert.deepStrictEqual(merge({ v: 1, best: { 'baiao/0/5': [0, 5, 0] }, set: { diff: [2, 10], bar: [true, 5] } }, { v: 1, best: { 'baiao/0/5': [900, 4, 80] }, set: { diff: [1, 5], bar: [false, 9] } }),
  { v: 1, set: { bar: [false, 9], diff: [2, 10] }, best: { 'baiao/0/5': [900, 5, 80] } });
// Contadores: dois aparelhos sem internet, juntados três vezes, não contam duas
const a = { v: 1 }, b = { v: 1 };
count(a, 'tocou', 'aaaaaa', 1, 100); count(a, 'tocou', 'aaaaaa', 1, 50); count(b, 'tocou', 'bbbbbb', 1, 7);
let m = merge(merge(a, b), a);
count(m, 'tocou', 'aaaaaa', 1);
m = merge(merge(m, a), b);
assert.deepStrictEqual(total(m, 'tocou'), [4, 157]);
assert.deepStrictEqual(clean(JSON.parse('{"v":1,"__proto__":{"best":{"x/0/5":[1,1,1]}},"set":{"__proto__":[1,1],"constructor":[1,1]}}')), { v: 1, set: { constructor: [1, 1] } });
assert.strictEqual({}.best, undefined);
{ // a coleção inteira da Oficina e todas as conquistas cabem: se faltar lugar, saem as mais novas (#206)
  const read = f => JSON.parse(fs.readFileSync(new URL(`../shared/${f}.json`, import.meta.url))), O = read('oficina'), marks = JSON.stringify(read('vida').conquistas).match(/"id":"[^"]+"/g).map(t => t.slice(6, -1)), got = Object.fromEntries([...marks.map(k => [k, 1798600000000]), ...O.estilos.map(e => [`e.${e.id}`, 1]), ...O.bichos.flatMap(b => [[`s.${b.id}`, 1], [`a.${b.id}`, 1]])]);
  assert(marks.length > 20); assert.deepStrictEqual(Object.keys(clean({ v: 1, got }).got).sort(), Object.keys(got).sort(), 'a coleção não coube na conta');
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(cases));
else console.log(`PACOTE OK: ${cases.length} junções, cheio ${bytes} bytes`);
