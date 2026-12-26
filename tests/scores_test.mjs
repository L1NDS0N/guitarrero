// Marcas da música: confere as regras aqui e grava o roteiro para Scores.java dar o mesmo resultado (tests/android_test.sh).
import assert from 'node:assert';
import fs from 'node:fs';
import * as S from '../web/js/scores.js';
import { shift } from '../web/js/share.js';
import { limit } from '../server/songs.js';

let seed = 41;
const rnd = n => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) >> 8) % n, pick = l => l[rnd(l.length)], T = 20813;
const LANES = [2, 3, 4, 5, 6], dir = new URL('songs/charts/', import.meta.url), notes = [];

/* a impressão das notas e o teto */
const seen = new Map();
for (const f of fs.readdirSync(dir)) for (let diff = 0; diff < 4; diff++) for (const lanes of LANES) {
  const chart = JSON.parse(fs.readFileSync(new URL(f, dir))), n = S.pick(chart, diff, lanes), id = await S.print(n, diff, lanes);
  assert.match(id, /^[0-9a-f]{24}$/);
  assert(!seen.has(id), `${f} e ${seen.get(id)} com a mesma impressão`); seen.set(id, `${f}/${diff}/${lanes}`);
  assert.strictEqual(await S.print(S.pick(shift({ chords: [], ...chart }, 130, 1e6), diff, lanes), diff, lanes), id, 'só deslocada, é a mesma');
  for (const [i, by] of [[0, 1], [1, 1], [2, 1], [3, 1]]) { const m = n.map(x => [...x]); m[5][i] += by; assert.notStrictEqual(await S.print(m, diff, lanes), id, 'nota mexida é outra música'); }
  notes.push([f, diff, lanes, id, S.cap(n)]);
}
{ const f = 'na-gruta-do-rei-da-montanha', chart = JSON.parse(fs.readFileSync(new URL(`../shared/charts/${f}.json`, import.meta.url)));
  for (let d = 0; d < 4; d++) for (const l of LANES) assert.strictEqual(S.cap(S.pick(chart, d, l)), limit(f, d, l).score, 'o teto é o do servidor'); }

/* um roteiro longo, com lixo no meio */
const hex = i => i.toString(16).padStart(24, 'a'), row = () => [1 + rnd(9000) * 50, rnd(101), rnd(6), rnd(2), rnd(5) ? T - rnd(400) : 0];
const songs = ['meu-ab1', 'meu-ab1~1', 'meu-ab1~2.baixo', 'meu-ab1~0.baixo', 'baiao', 'Título Real', '', 'pasta.com.ponto'], names = ['Zé', 'ze', 'Maria do Pão', 'JOÃO', 'joão', 'X', '<b>oi</b>', 'Nome comprido demais para caber'];
const junk = l => { const c = structuredClone(l), i = rnd(c.length); [() => c[i].push(1), () => { c[i][1] = -5; }, () => { c[i][1] = 2e12; }, () => { c[i][1] = 1.5; }, () => { c[i][2] = 101; }, () => { c[i][4] = 2; }, () => { c[i][5] = T + 9; }, () => { c[i][0] = 'x'; }, () => { c[i][1] = '900'; }, () => { c[i] = null; }, () => { c.length = 0; }, () => { while (c.length <= S.ROWS) c.push(c[0]); }][rnd(12)](); return c; };
const steps = [];
let b = S.fresh();
for (let i = 0; i < 4000; i++) {
  const id = hex(rnd(i < 1500 ? 12 : 220)), kind = rnd(10);
  let s;
  if (kind < 3) { s = ['mine', id, `${pick(songs)}/${rnd(4)}/${pick([2, 4, 5, 6, 7])}`, row()]; S.mine(b, ...structuredClone(s.slice(1))); }
  else if (kind < 6) { s = ['friend', id, pick(names), pick(['saci', '', '../x']), row()]; S.friend(b, ...s.slice(1)); }
  else if (kind < 7) { s = ['older', id, `${pick(songs)}/1/5`, rnd(9000) * 50, rnd(101), rnd(6), 300000]; S.older(b, ...s.slice(1)); }
  else if (kind < 8) {
    let l = Array.from({ length: 1 + rnd(S.ROWS) }, () => [hex(rnd(300)), ...row()]);
    if (rnd(2)) l = junk(l);
    const ok = S.heard(l, T), who = pick(names);
    s = ['heard', l, who, 'boitata', ok ? 1 : 0];
    for (const [k, ...r] of ok ?? []) S.friend(b, k, who, 'boitata', r);
  } else if (rnd(12) === 0) { s = ['sweep', ['meu-ab1~1', 'meu-ab1~0.baixo']]; S.sweep(b, s[1]); }
  else if (rnd(12) === 0) { const t = JSON.stringify(b); s = ['read', pick([t, t.replace(/\d+\]/, '9.5]'), t.replace('"meu-', '"<meu-'), t.slice(0, -9), 'null', '{"v":2,"maps":[]}', '{"v":1,"maps":[["x"],3,null]}', ''])]; b = S.read(s[1], T); if (!b.maps.length) b = S.read(s[1] = t, T); }
  else s = ['rows', id, rnd(2), rnd(2), pick([100000, 1e9])], s.push(S.rows(b, id, !!s[2], s[3], ['Eu', 'saci'], s[4]));
  if (i % 40 === 0 || s[0] === 'read') s = [...s, { all: JSON.stringify(b), tell: S.tell(b) }];
  steps.push(s);
  assert(b.maps.length <= S.MAPS);
}
for (const m of b.maps) for (const two of [0, 1]) {
  assert(m[2].filter(r => r[3] === two).length <= S.TOP && m[3].filter(r => r[5] === two).length <= S.CREW);
  assert.strictEqual(new Set(m[3].filter(r => r[5] === two).map(r => r[0].normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase())).size, m[3].filter(r => r[5] === two).length, 'uma marca por pessoa');
}
for (const l of S.tell(b)) assert(JSON.stringify({ t: 'turma', l }).length <= 2048, 'cabe numa mensagem da sala');
assert(S.tell(b).length > 0 && S.tell(b).every(l => S.heard(l, T)));

/* casos escritos */
{ const c = S.fresh(), one = 'meu-x/1/5';
  S.older(c, hex(1), one, 5000, 80, 3, 9000); assert.deepStrictEqual(S.rows(c, hex(1), false, 0, ['Eu', ''], 9000), [['Eu', '', 5000, 80, 3, 0, 0, 1]]);
  S.mine(c, hex(1), one, [5000, 80, 3, 0, T]); assert.strictEqual(c.maps[0][2].length, 1, 'a mesma marca ganha data, e não vira duas'); assert.strictEqual(c.maps[0][2][0][4], T);
  S.older(c, hex(2), one, 5000, 80, 3, 9000); assert(!S.find(c, hex(2)), 'recorde das notas antigas não passa para as novas');
  S.older(c, hex(3), 'outra/1/5', 5000, 80, 3, 4000); assert(!S.find(c, hex(3)), 'acima do que as notas dão, é de outras notas');
  S.friend(c, hex(1), 'Zé', 'saci', [7000, 90, 4, 0, T]); S.friend(c, hex(1), 'ZE', 'saci', [6000, 90, 4, 0, T]);
  assert.deepStrictEqual(S.rows(c, hex(1), true, 0, ['Eu', ''], 9000).map(r => r[0]), ['Zé', 'Eu']); assert.deepStrictEqual(S.rows(c, hex(1), true, 0, ['Eu', ''], 6500).map(r => r[0]), ['Eu'], 'placar impossível não aparece');
  S.sweep(c, ['meu-x~1']); assert.strictEqual(S.find(c, hex(1))[2].length, 0, 'refazer as notas zera as minhas'); assert.strictEqual(S.find(c, hex(1))[3].length, 1);
  for (let i = 0; i < S.MAPS; i++) S.mine(c, hex(1000 + i), one, [900, 1, 1, 0, T]);
  assert.deepStrictEqual(S.tell(c).map(l => l.length), [S.ROWS, S.ROWS]);
  S.friend(c, hex(9999), 'Zé', '', [900, 1, 1, 0, T]); assert(!S.find(c, hex(9999)) && S.find(c, hex(1000)), 'marca dos outros não tira uma minha'); }
const cheers = [[900, 0, false, 0, false], [900, 0, true, 0, false], [900, 0, false, 500, false], [900, 0, false, 5000, false], [1234567, 34567, true, 0, false], [900, 600, true, 700, false], [900, 800, true, 700, false], [900, 900, true, 0, false], [300, 0, false, 0, true], [300, 100, true, 0, true], [300, 0, false, 9, true]].map(c => [...c, S.cheer(...c)]);
assert.match(cheers[4][5], /1\.200\.000 pontos a mais/); assert.match(cheers[5][5], /primeiro lugar da turma/); assert.doesNotMatch(cheers[6][5], /turma/); assert.match(cheers[8][5], /primeira pessoa/);
const days = [0, T + 1, T, T - 1, T - 2, 20454, 20513].map(d => [d, S.when(d, T)]);
assert.strictEqual(days[5][1], '01/01/2026');
assert.strictEqual(S.dayOf(Date.UTC(2026, 11, 26, 2), 180), S.dayOf(Date.UTC(2026, 11, 25, 12), 180), 'o dia é o da pessoa');

if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ today: T, notes, steps, cheers, days, empty: S.EMPTY, stale: [S.stale(1), S.stale(5)], last: JSON.stringify(b) }));
else console.log(`  ok   marcas: ${notes.length} impressões, ${steps.length} passos, turma, limites e lixo`);
