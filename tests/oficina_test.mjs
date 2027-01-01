// A coleção da Oficina: chances, garantia, repetidas e botões, e o roteiro que Oficina.java repete.
//   node tests/oficina_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import * as cola from '../web/js/cola.js';
import * as of from '../web/js/oficina.js';
import { clean } from '../web/js/pack.js';
import { createHash } from 'node:crypto';
import { LANES, Pintor, relief } from '../web/js/pintor.js';

const file = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), T = JSON.parse(file('shared/oficina.json')), life = JSON.parse(file('shared/vida.json'));
assert.strictEqual(file('shared/oficina.json'), file('web/data/oficina.json'), 'web/data/oficina.json é cópia de shared/');
const all = of.pieces(T), ids = all.map(p => p.id), marks = life.conquistas.map(c => c.id), copy = x => JSON.parse(JSON.stringify(x));
assert.strictEqual(new Set(ids).size, ids.length); assert.strictEqual(T.chances.reduce((a, b) => a + b), 100);
for (const [c, id] of Object.entries(T.certas)) assert(marks.includes(c) && ids.includes(id), `peça certa: ${c} ${id}`);
for (const id of T.casa) assert(ids.includes(id)); for (let r = 0; r < 4; r++) assert(all.some(p => p.rar === r));
const got = Object.fromEntries([...marks.map((m, i) => [m, 1798600000 + i]), ...ids.map(i => [i, 1])]);
assert.strictEqual(Object.keys(clean({ v: 1, got }).got).length, marks.length + ids.length, 'a coleção inteira e as conquistas cabem na conta');

// as chances, sem a garantia e com ela
const N = 100000, tally = [0, 0, 0, 0], free = { ...T, garantia: 1e9 }, o = of.fresh(77);
for (let i = 0; i < N; i++) tally[of.piece(T, of.draw(o, free, []).id).rar]++;
tally.forEach((n, r) => assert(Math.abs(n / N * 100 - T.chances[r]) < 0.5, `raridade ${r}: ${n / N * 100}%`));
{ const q = of.fresh(5); let dry = 0, most = 0; for (let i = 0; i < N; i++) { dry = of.piece(T, of.draw(q, T, []).id).rar >= 2 ? 0 : dry + 1; most = Math.max(most, dry); } assert.strictEqual(most, T.garantia - 1, 'garantia'); }
let mean = 0; for (let s = 0; s < 300; s++) { const q = of.fresh(s * 7919); while (q.tem.length < 20) of.draw(q, T, []); mean += q.n / 600; }

{ // o que rende sorteio: a mesma sequência não paga duas vezes no dia
  const q = of.fresh(1); assert.strictEqual(of.rolls(q, T, 9, { met: 1, stars: of.shine(2, 5), best: 260 }), 5); assert.strictEqual(of.rolls(q, T, 9, { met: 0, stars: of.shine(4, 3), best: 260 }), 0); assert.strictEqual(of.rolls(q, T, 9, { met: 0, stars: 0, best: 900 }), 1); assert.strictEqual(of.rolls(q, T, 10, { met: 0, stars: 0, best: 100 }), 1);
  assert(of.has(q, T, [], T.casa[0]) && !of.has(q, T, [], 'e.neon') && of.has(q, T, ['cheias'], 'e.neon'), 'casa e conquista');
  assert(!of.put(q, T, [], 0, { style: 'neon' }) && of.worn(q, T, []).every(u => !u), 'o que não se tem não se usa');
  assert(of.put(q, T, ['cheias'], 2, { style: 'neon', all: true }) && of.worn(q, T, ['cheias']).every(u => u[1] === 'neon') && of.worn(q, T, []).every(u => !u));
  of.plain(q, 2); assert(!q.use[2] && q.use[1]); of.plain(q, -1); assert(q.use.every(u => !u));
  q.tem = [['s.boi', 5]]; const m = of.melt(q, T, [], 0); assert(m.isNew && of.piece(T, m.id).rar === 1 && q.tem[0][1] === 1 && of.has(q, T, [], 's.boi') && !of.melt(q, T, [], 0), 'juntar deixa sempre uma');
}
{ // adesivos: um só se cola num lugar por vez, descolado volta, e o colado não se junta com outros
  const q = of.fresh(2), look = ['couro', 'boi']; assert.strictEqual(of.dressed(q, T, [], 'c.avo', look), null, 'de início, como veio');
  assert.strictEqual(of.loose(q, T, [], 'boi'), 1); assert.strictEqual(of.glue(q, T, [], 'c.avo', 'boi', [10, 20, 90, 370]), 0); assert.deepStrictEqual(q.cola['c.avo'], ['', [['boi', 10, 20, 90, 10]]]);
  assert.strictEqual(of.glue(q, T, [], 'p.wah', 'boi', [0, 0, 100, 0]), -1, 'já está no amplificador'); assert.strictEqual(of.glue(q, T, [], 'p.wah', 'zebu', [0, 0, 100, 0]), -1, 'não tem');
  assert(!of.coat(q, T, [], 'p.wah', 'neon') && of.coat(q, T, [], 'p.wah', 'xilo')); assert.deepStrictEqual(of.dressed(q, T, [], 'p.wah', ['vhs', 'cururu']), { style: 'xilo', list: [['cururu', 0, 0, 100, 0]] }, 'só o estilo: o bicho da casa continua');
  of.peel(q, 'c.avo', 0); of.coat(q, T, [], 'p.wah', ''); assert.deepStrictEqual(q.cola, {}); assert.strictEqual(of.loose(q, T, [], 'boi'), 1, 'voltou para a coleção');
  q.tem = [['a.boi', 5]]; for (const k of ['p.wah', 'c.avo']) of.glue(q, T, [], k, 'boi', [0, 0, 100, 0]); assert.strictEqual(of.spare(q, T, 0), 3); assert.strictEqual(of.melt(q, T, [], 0), null, 'dois estão colados');
  assert(!of.has(of.join(q, T, ['s.tatu']) && q, T, [], 'a.tatu'), 'o selo não é adesivo'); const old = of.fresh(3); delete old.cola; assert.deepStrictEqual(of.read(old, 9), of.fresh(3), 'guardado de versão antiga');
}
for (const bad of [null, 3, {}, { ...of.fresh(), use: [0] }, { ...of.fresh(), tem: [['e.neon', 0]] }, { ...of.fresh(), n: -1 }]) assert.deepStrictEqual(of.read(bad, 4), of.fresh(4));

// roteiro: dias de jogo inventados
let seed = 9; const rnd = n => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
const steps = [], q = of.fresh(-123456789), mine = []; let day = 20800;
for (let k = 0; k < 400; k++) {
  if (!rnd(3)) day++;
  if (!rnd(40)) mine.push(marks[rnd(marks.length)]);
  const m = { met: rnd(3), ...(([a, b]) => ({ old: a, now: b, stars: of.shine(a, b) }))([rnd(6), rnd(6)]), best: rnd(600) }, lane = rnd(6), seal = rnd(2) ? T.bichos[rnd(20)].id : null, style = rnd(2) ? T.estilos[rnd(20)].id : null, whole = !rnd(4), rar = rnd(4), join = rnd(25) ? [] : [ids[rnd(ids.length)], 'e.outra'];
  const n = of.rolls(q, T, day, m), won = Array.from({ length: n }, () => of.draw(q, T, mine)), fused = of.melt(q, T, mine, rar);
  of.join(q, T, join); const ok = of.put(q, T, mine, lane, { seal, style, all: whole }); const off = rnd(9) ? null : lane - 1; if (off !== null) of.plain(q, off); 
  // pedais e amplificadores: cola, mexe, descola, troca de estilo
  const key = ['p.brasa', 'p.wah', 'c.avo'][rnd(3)], beast = T.bichos[rnd(20)].id, at = [rnd(500) - 250, rnd(700) - 350, rnd(260), rnd(1500) - 750], i = rnd(4) - 1, kind = rnd(6), coat = rnd(3) ? T.estilos[rnd(20)].id : '';
  const did = kind < 2 ? of.glue(q, T, mine, key, beast, at) : kind === 2 ? of.shift(q, key, i, at) : kind === 3 ? of.peel(q, key, i) : kind === 4 ? of.lift(q, key, i) : of.coat(q, T, mine, key, coat);
  assert(Object.values(q.cola).every(([c, l]) => l.length <= of.STICK && (c || l.length)) && T.bichos.every(b => of.loose(q, T, mine, b.id) >= 0), 'colou mais do que tem');
  steps.push({ key, beast, at, i, kind, coat, look: (d => (d ? [d.style, ...d.list.map(a => a.join())].join(' ') : ''))(of.dressed(q, T, mine, key, ['neon', 'lacrau'])), did: did ?? null, loose: of.loose(q, T, mine, beast), day, got: [...mine], ...m, lane, seal, style, all: whole, rar, join, ...off === null ? {} : { plain: off }, want: { won: won.map(w => `${w.id}${+w.isNew}`), fused: fused ? `${fused.id}${+fused.isNew}` : '', ok, spare: [0, 1, 2, 3].map(r => of.spare(q, T, r)), worn: of.worn(q, T, mine).map(u => (u ? u.join('+') : '')) } });
  assert.deepStrictEqual(of.read(copy(q)), q);
  steps.at(-1).state = JSON.stringify(q);
}
// os dedos no adesivo: um arrasta, dois giram e esticam, o canto estica; Cola.java tem de dar o mesmo
const hands = [];
for (let k = 0; k < 300; k++) {
  const kind = rnd(2) ? 'p' : 'c', [W, H] = kind === 'p' ? [252, 432] : [420, 420], n = 1 + rnd(3), l = Array.from({ length: n }, () => [T.bichos[rnd(20)].id, ...of.within([rnd(320) - 160, rnd(400) - 200, 30 + rnd(150), rnd(360) - 180])]), b = l.map(a => T.bichos.find(t => t.id === a[0])), i = rnd(n), pt = () => [rnd(W * 8) / 8, rnd(H * 8) / 8], from = rnd(2) ? [pt()] : [pt(), pt()], to = from.map(pt), pull = !rnd(3), now = rnd(n + 1) - 1, at = pt();
  hands.push({ kind, l, i, now, at, from, to, pull, fit: cola.fit(kind, b[i]), hit: cola.hit(kind, b, l, now, ...at), drag: of.within(cola.drag(kind, cola.grab(kind, l[i], from, pull), to)), corner: cola.corners(kind, b[i], l[i]).flat().map(v => v.toFixed(3)) });
}
{ const a = ['boi', 10, -20, 80, 30], m = cola.corners('p', T.bichos.find(b => b.id === 'boi'), a), c = [(m[0][0] + m[2][0]) / 2, (m[0][1] + m[2][1]) / 2], q = [c[0] + 40, c[1]], r = [c[0], c[1] + 80];
  assert.deepStrictEqual(cola.drag('p', cola.grab('p', a, [c]), [c]), a.slice(1), 'parado não muda'); assert.deepStrictEqual(cola.drag('p', cola.grab('p', a, [q], true), [r]), [10, -20, 160, 120], 'o canto: o dobro, e um quarto de volta');
  for (const b of T.bichos) for (const k of ['p', 'c']) assert(cola.fit(k, b) >= 40, `${b.id} em ${k}: ${cola.fit(k, b)}`); }
// o motor: cada estilo e cada onda, num bicho inventado; Pintor.java tem de dar os mesmos pontos
const sum = createHash('sha256'); for (const f of ['tinta.c', 'estilos.c', 'letras_gen.h']) sum.update(file(`shared/oficina/${f}`));
assert.strictEqual(file('web/assets/oficina/tinta.sum').trim(), sum.digest('hex'), 'motor velho: rode tools/build_oficina.sh');
const w = 121, h = 96, wide = 2 * (w + 1), px = new Uint8Array(wide * 5 * h * 4), open = async f => new Pintor((await WebAssembly.instantiate(fs.readFileSync(new URL(`../web/assets/oficina/${f}.wasm`, import.meta.url)))).instance.exports);
for (let q = 0; q < 10; q++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const u = x / w * 2 - 1, v = y / h * 2 - 1, r = Math.hypot(u, v) * (1 + 0.25 * Math.sin(5 * Math.atan2(v, u))), on = r < 0.86;
  px[(((q >> 1) * h + y) * wide + q % 2 * (w + 1) + x) * 4] = on ? [128 + u * 90, 128 + v * 90, 220 - r * 160, 255, r > 0.76 ? 255 : 0, 230, r < 0.2 ? 255 : 0, y < 20 ? 255 : 0, 150, 110][q] : q < 2 ? 128 : 0;
}
const beast = relief(px, wide, w, h), bodies = [];
for (const name of ['simples', 'tinta']) {
  const p = await open(name); p.use({ w, h }, beast);
  bodies.push(T.estilos.map((e, i) => { const [a, b] = p.faces(i, LANES[i % 7]), c = p.wave(e.onda, LANES[i % 7]), d = p.chip(64, i, 0, 0); for (const m of [a, b]) assert(m.px[(m.h / 2 | 0) * m.w * 4 + (m.w >> 1) * 4 + 3] === 255 && !m.px[3], `${e.id}: miolo`); return [a, b, c, d].map(m => m.px); }));
}
let off = 0; bodies[0].forEach((l, i) => l.forEach((a, k) => { let s = 0; for (let z = 0; z < a.length; z++) s += Math.abs(a[z] - bodies[1][i][k][z]); off = Math.max(off, s / a.length); }));
assert(off < 1.5, `os dois motores discordam: ${off}`);
const paints = bodies[0].map(l => l.map(a => createHash('sha256').update(a).digest('hex')));
const wholes = []; { const p = await open('simples'), z = { id: 'x', w, h, grita: 'CARNIÇA', latim: 'Bos\ntaurus' }; for (const [k, i] of [['p', 1], ['c', 1], ['c', 19], ['p', 7], ['c', 0], ['p', 9], ['c', 9], ['p', 18], ['c', 18], ['p', 19]]) { const o = p.piece(k, i, [[z, beast, 0, 10, 90, 0], [z, beast, 60, -70, 45, 30]], 0.7); wholes.push([k, i, o.w, o.h, createHash('sha256').update(o.px).digest('hex')]); } }
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ seed: -123456789, steps, hands, w, h, wide, px: Buffer.from(px.filter((_, i) => i % 4 === 0)).toString('base64'), paints, wholes }));
console.log(`  ok   oficina: chances ${tally.map(n => (n / N * 100).toFixed(1)).join(', ')}; nunca mais de ${T.garantia - 1} sem rara; 20 das ${ids.length} peças em ${Math.round(mean)} sorteios; 20 estilos pintados, motores a ${off.toFixed(2)} ponto`);
