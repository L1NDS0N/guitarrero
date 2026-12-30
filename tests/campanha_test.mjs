// Contas da campanha (#167): node tests/campanha_test.mjs [roteiro.json], que CampanhaCheck.java refaz passo a passo.
import assert from 'node:assert';
import fs from 'node:fs';
import { MIN, after, at, far, follow, join, list, need, open, tidy, toggle, win } from '../web/js/campanha.js';

const ids = ['meu-a1', 'meu-b2', 'meu-c3', 'meu-d4', 'meu-e5'];
let c = tidy({});
assert.deepStrictEqual(c, { songs: [], won: {} });
assert.strictEqual(need(list(c, ids)), 'Faltam 4 músicas');
for (const k of ids.slice(0, 3)) c = toggle(c, k);
assert.strictEqual(need(list(c, ids)), 'Falta 1 música');
c = toggle(c, ids[3]);
assert.strictEqual(list(c, ids).length, MIN);
assert.deepStrictEqual([0, 1, 2, 3, 4].map(i => open(c, list(c, ids), i)), [true, false, false, false, false], 'no começo, só a primeira');
assert.strictEqual(after(c, c.songs, ids[0]), null, 'perdeu a primeira: a segunda continua fechada');
c = win(c, ids[0], 3);
assert.strictEqual(after(c, c.songs, ids[0]), ids[1]);
assert.strictEqual(win(c, ids[0], 1).won[ids[0]], 3, 'tocar pior não tira estrela');
assert.strictEqual(far(c, c.songs), '1 de 4 vencida');
// Mudar a lista não apaga o que foi vencido
c = toggle(c, ids[0]); assert(!c.songs.includes(ids[0])); assert.strictEqual(c.won[ids[0]], 3);
c = toggle(c, ids[0]); assert.strictEqual(c.songs.at(-1), ids[0]); assert(open(c, c.songs, 3), 'vencida, continua aberta em outro lugar');
// Música apagada do aparelho some da lista, e as outras seguem
assert.deepStrictEqual(list(c, ids.slice(2)), [ids[2], ids[3]]);
for (const k of c.songs) c = win(c, k, 2);
assert.strictEqual(far(c, c.songs), 'Campanha completa!'); assert.strictEqual(at(c, c.songs), 4); assert.strictEqual(after(c, c.songs, c.songs[3]), null);
assert.deepStrictEqual(join(c, { [ids[1]]: 5, [ids[4]]: 1, [ids[2]]: 1, lixo: 9, causo: 'x' }).won, { ...c.won, [ids[1]]: 5, [ids[4]]: 1 });
assert.deepStrictEqual(tidy({ songs: ['a', 'a', 3, null, 'com espaço', 'b'], won: { a: 0, b: 6, c: 2, d: '3' } }), { songs: ['a', 'b'], won: { c: 2 } });
for (const x of [null, 5, 'x', [], { songs: {}, won: [1] }]) assert.deepStrictEqual(tidy(x), { songs: [], won: {} });
assert.strictEqual(follow(['a', 'b', 'c'], 'c'), 'a'); assert.strictEqual(follow(['a'], 'a'), null); assert.strictEqual(follow([], 'a'), null); assert.strictEqual(follow(['b'], 'a'), 'b', 'a de agora saiu da aba');

let seed = 31;
const rnd = n => Math.floor((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff * n), all = Array.from({ length: 12 }, (_, i) => `meu-${(i * 7919 + 36).toString(36)}`), steps = [];
c = tidy({});
const sorted = c => ({ songs: c.songs, won: Object.fromEntries(Object.entries(c.won).sort(([a], [b]) => (a < b ? -1 : 1))) });
for (let n = 0; n < 600; n++) {
  const what = rnd(9), id = all[rnd(12)], stars = 1 + rnd(5), here = all.filter(() => rnd(6)), got = Object.fromEntries(all.filter(() => !rnd(5)).map(k => [k, rnd(7)]));
  c = what < 4 ? toggle(c, id) : what < 7 ? win(c, id, stars) : what < 8 ? join(c, got) : tidy(JSON.parse(JSON.stringify(c)));
  const l = list(c, here);
  steps.push({ what, id, stars, here, got, want: { c: sorted(c), l, at: at(c, l), open: l.map((_, i) => open(c, l, i)), after: after(c, l, id), follow: follow(here, id), need: need(l), far: far(c, l) } });
}
const bad = ['', '{', '[]', '{"songs":["a","a",3,null,"com espaço","b"],"won":{"a":0,"b":6,"c":2,"d":"3"}}', '{"songs":{},"won":[1]}'].map(s => { let o = {}; try { o = JSON.parse(s); } catch { /* estragado */ } return [s, sorted(tidy(o))]; });
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ steps, bad }));
console.log(`  ok   campanha: ${steps.length} passos; vencer abre a próxima, e mudar a lista não apaga nada`);
