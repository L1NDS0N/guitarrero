// Estatísticas, conquistas, metas e suvenires: as contas da web, e o roteiro que Life.java e Prize.java repetem.
//   node tests/life_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as life from '../web/js/life.js';
import * as prize from '../web/js/prize.js';
import { Play } from '../web/js/game.js';

const T = JSON.parse(fs.readFileSync(new URL('../shared/vida.json', import.meta.url)));
export function check() {
  let seed = 3;
  const rnd = n => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n, copy = x => JSON.parse(JSON.stringify(x));
  for (const l of [T.conquistas, T.suvenires, T.adornos, T.metas.flat()]) assert.strictEqual(new Set(l.map(x => x.id)).size, l.length, 'chave repetida em vida.json');
  for (const a of T.adornos) assert(T.conquistas.some(c => c.id === a.by), `${a.id}: conquista que não existe`);

  // uma partida de verdade: aperta 40 ms atrasado, e erra o meio
  const chart = JSON.parse(fs.readFileSync(new URL('songs/charts/coco-do-lobisomem.json', import.meta.url))), p = new Play(chart, 1, 5), N = p.notes.length;
  for (let t = 0; !p.failed && p.first < N; t += 5) {
    let down = 0;
    for (const n of p.notes) if (!n.st && n.ms + 40 <= t && (n.i ??= p.notes.indexOf(n)) % 9 !== 4) down |= n.mask;
    p.step(t, down, down);
  }
  const s = life.sum(p.notes, 5);
  assert.strictEqual(s.hits, p.hits); assert.strictEqual(s.hits + p.misses, s.seen);
  assert(s.off >= 40 && s.off < 46 && s.late === s.hits && !s.early, `fora da hora: ${s.off}`);
  assert(s.hard && s.hard.pct < 100 && s.hard.b > s.hard.a, 'trecho mais difícil');
  assert.deepStrictEqual(life.sum([], 5).hard, null);

  const sums = [], steps = [], l = life.fresh(), w = prize.fresh(), last = [];
  for (let k = 0; k < 40; k++) {                            // partidas inventadas, cortadas em qualquer ponto
    const lanes = [2, 3, 4, 5, 6][k % 5], notes = Array.from({ length: rnd(k < 3 ? 2 : 90) }, (_, i) => ({ ms: 2000 + i * 230 + rnd(200), mask: 1 + rnd((1 << lanes) - 1), st: [1, 1, 1, 2, 0, 3][rnd(6)], off: rnd(221) - 110 }));
    sums.push({ lanes, notes: notes.map(n => [n.ms, n.mask, n.st, n.off]), want: copy(life.sum(notes, lanes)) });
  }
  let today = 20800;
  for (let k = 0; k < 260; k++) {
    today += rnd(4) ? 0 : 1 + rnd(2);
    const day = rnd(40) ? today : today - 5, done = !!rnd(4), all = 40 + rnd(300), hits = done && !rnd(8) ? all : rnd(all), seen = done ? all : Math.min(all, hits + rnd(30)), lane = Array.from({ length: 6 }, () => { const t = rnd(60); return [rnd(t + 1), t]; });
    const m = { id: `m${rnd(75)}`, title: ['Baião "do" Quintal', 'Coco\\do\nLobisomem', 'Ação 🔥 '.repeat(9), 'Xote'][rnd(4)], part: ['guitarra', 'guitarra', 'baixo'][rnd(3)], diff: rnd(4), lanes: [2, 3, 4, 5, 6][rnd(5)], day, ms: 20000 + rnd(200000), all, hits, seen, lane, best: rnd(hits + 1), done };
    life.record(l, m);
    life.push(last, [1.7e9 + k, m.id, m.title, m.diff, m.lanes, Math.floor(hits * 100 / all), rnd(1e6), m.best, +done, rnd(80) - (k < 130 ? 60 : 20)]);
    const news = prize.earn(w, l, T, today), id = T.adornos[rnd(T.adornos.length)].id, wore = prize.wear(w, T, id);
    steps.push({ m, today, wear: id, last: last[0], want: { life: JSON.stringify(l), prize: JSON.stringify(w), got: news.got.map(c => c.id), met: news.met.map(g => g.id), made: news.made, wore, whole: prize.whole(w, T), loose: prize.loose(w, T), mean: [0, 1, 2, 3].map(d => life.mean(l, d)), curve: life.curve(l, today, 14), trend: life.trend(l, today), lesson: life.lesson(l, last) } });
  }
  assert(l.days.length <= life.DAYS && l.songs.length === life.SONGS && last.length === life.LAST, 'teto');
  assert(JSON.stringify(l).length < 9000, `o resumo cresceu: ${JSON.stringify(l).length}`);
  const older = copy(l); older.cords.pop(); assert.deepStrictEqual(life.read(older), { ...l, cords: [...l.cords.slice(0, 4), [0, 0, 0, 0]] }, 'o que foi guardado antes das 3 trilhas continua');
  assert.deepStrictEqual(life.read(copy(l)), l); assert.deepStrictEqual(prize.read(copy(w)), w);
  for (const bad of [null, 5, {}, { ...copy(l), ms: -1 }, { ...copy(l), days: [[1]] }, { ...copy(l), songs: 'x' }]) assert.deepStrictEqual(life.read(bad), life.fresh());
  assert(w.got.length > 12 && prize.whole(w, T) === T.suvenires.length, `conquistas: ${w.got.length}, fragmentos: ${w.frag}`);
  const again = prize.earn(w, l, T, today);
  assert(!again.got.length && !again.met.length && !again.made.length, 'o mesmo prêmio duas vezes');
  const slots = w.wear.map(id => T.adornos.find(a => a.id === id).slot);
  assert.strictEqual(new Set(slots).size, slots.length, 'dois adornos no mesmo lugar');
  assert(!prize.wear(prize.fresh(), T, 'palha'), 'adorno preso não se usa');
  for (let d = 20000; d < 20800; d++) assert.strictEqual(new Set(prize.goals(T, d).map(g => g.stat)).size, 3, `dia ${d}: duas metas do mesmo tipo`);
  assert.strictEqual(new Set(Array.from({ length: 30 }, (_, d) => prize.goals(T, 20800 + d).map(g => g.id).join()).values()).size > 8, true, 'metas sempre iguais');
  for (const bad of [JSON.stringify({ ...l, ms: -1 }), 'lixo', JSON.stringify({ v: 2 })]) steps.push({ bad });
  return { sums, steps, last: JSON.stringify(last) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(r));
  console.log(`  ok   vida: ${r.sums.length} partidas resumidas, ${r.steps.length} guardadas, conquistas, metas e suvenires`);
}
