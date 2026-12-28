// Luas do manche: a escolha das notas e o giro na web, e o roteiro que Moons.java repete.
//   node tests/moons_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Moons, pick, HALF, FULL } from '../web/js/moons.js';
import { LANES, Play } from '../web/js/game.js';

const T = Math.PI * 2, DIR = new URL('songs/charts/', import.meta.url), load = f => JSON.parse(fs.readFileSync(new URL(f, DIR)));
export function check() {
  let seed = 9;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, runs = [];

  // Escolha: nota solta, com folga, uma por frase; a cheia só depois de três meias
  let half = 0, full = 0;
  for (const f of fs.readdirSync(DIR)) for (let d = 0; d < 4; d++) for (const lanes of LANES) {
    const c = load(f), p = new Play(c, d, lanes), l = pick(p.notes, c.beats, c.bars);
    l.forEach((m, k) => {
      const i = p.notes.indexOf(m.n), next = p.notes[i + 1];
      assert(!(m.n.mask & m.n.mask - 1) && !(m.n.flags & 6), 'lua em combinação ou em nota de cachaça');
      assert(!next || next.ms - m.n.ms >= (m.kind === FULL ? 500 : 300), 'lua sem folga');
      assert(!k || m.n.ms - l[k - 1].n.ms >= 4000, 'luas coladas');
      if (m.kind === FULL) { full++; assert(l.slice(Math.max(0, k - 3), k).every(x => x.kind === HALF) && k >= 3, 'cheia fora de hora'); } else half++;
    });
  }
  assert(half > 100 && full > 5, `${half} meias e ${full} cheias`);

  // Uma lua de cada vez. spin: voltas do manche; late: quanto depois da nota ele começa; hit: se a nota foi tocada
  const one = (kind, { spin = 0.5, late = 0, ms = 300, hit = true, on = true, stick = 0, way = 1, r = 1 } = {}) => {
    const n = { ms: 5000, mask: 1, flags: 0, st: 0 }, m = new Moons([n], [0], [0]);
    m.list = [{ n, kind }]; m.on = on;
    for (let t = 4000; t < 7000; t += 8) {
      const k = (t - 5000 - late) / ms;
      if (t >= 5000 && !n.st) n.st = hit ? 1 : 2;
      m.turn(stick, ...(k < 0 || k > 1 ? [0, 0] : [r * Math.sin(k * spin * T * way), -r * Math.cos(k * spin * T)]));
      if (m.step(t)) assert(m.busy(t + 499) && !m.busy(t + 501), 'o resto do giro não solta o Star Power');
    }
    assert.strictEqual(m.i, 1, 'a lua ficou presa');
    return m.count;
  };
  const soon = new Moons([{ ms: 5000, mask: 1, flags: 0, st: 0 }], [0], [0]); soon.on = true; assert.deepStrictEqual([3600, 3800, 4900, 5100].map(t => soon.near(t)), [0, soon.list[0].kind, soon.list[0].kind, 0], 'o aviso sai antes de ela chegar');
  assert.strictEqual(one(HALF), 1); assert.strictEqual(one(HALF, { way: -1 }), 1); assert.strictEqual(one(HALF, { stick: 1 }), 1);
  assert.strictEqual(one(FULL), 0, 'meio giro não é a volta inteira'); assert.strictEqual(one(FULL, { spin: 1, ms: 500 }), 1);
  assert.strictEqual(one(HALF, { late: -250 }), 1, 'começou um pouco antes'); assert.strictEqual(one(HALF, { late: -900 }), 0, 'girou antes da hora');
  assert.strictEqual(one(HALF, { late: 900 }), 0, 'girou tarde demais'); assert.strictEqual(one(HALF, { hit: false }), 0, 'nota perdida');
  assert.strictEqual(one(HALF, { on: false }), 0, 'sem manche em uso'); assert.strictEqual(one(HALF, { spin: 0.2 }), 0); assert.strictEqual(one(HALF, { r: 0.4 }), 0, 'manche quase parado');

  // O placar é o mesmo com luas e sem elas; e roteiros sorteados, para o Java repetir passo a passo
  for (const f of fs.readdirSync(DIR)) for (let d = 0; d < 4; d++) {
    const c = load(f), lanes = LANES[(fs.readdirSync(DIR).indexOf(f) + d) % 5], p = new Play(c, d, lanes), q = new Play(c, d, lanes), m = new Moons(p.notes, c.beats, c.bars), steps = [], want = [];
    let a = 0, speed = 0, r = 0;
    for (let t = 0; t < 70000; t += 9 + rnd() * 12) {
      let down = 0;
      for (let i = p.first; i < p.notes.length && p.notes[i].ms <= t; i++) if (!p.notes[i].st && (i * 7 + d) % 13) down |= p.notes[i].mask;
      p.step(t, down, down); q.step(t, down, down);
      const next = m.next, near = next && Math.abs(t - next.n.ms - 150) < 350;
      if (rnd() < 0.03 || near && r < 0.5) { speed = (rnd() < 0.5 ? -1 : 1) * (0.05 + rnd() * 0.25); r = near || rnd() < 0.5 ? 0.6 + rnd() * 0.4 : rnd() * 0.5; }
      a += speed;
      const x = Math.fround(r * Math.cos(a)), y = Math.fround(r * Math.sin(a)), k = rnd() < 0.5 && !near ? 1 : 0, on = (t / 20000 | 0) !== 1;
      m.on = on; m.turn(k, x, y);
      const ok = m.step(t);
      steps.push([t, down, k, x, y, +on]);
      if (steps.length % 20 === 0 || ok) want.push([steps.length - 1, m.i, m.count, m.spun, m.part, +m.busy(t), +!!m.hand, m.of(p.notes[Math.min(p.notes.length - 1, p.first + 1)])]);
    }
    assert.deepStrictEqual([p.score, p.sp, p.rock, p.best, p.hits, p.misses], [q.score, q.sp, q.rock, q.best, q.hits, q.misses], 'a lua mexeu no placar');
    runs.push({ song: f, diff: d, lanes, list: m.list.map(x => [x.n.ms, x.kind]), steps, want, count: m.count });
  }
  const won = runs.reduce((n, r) => n + r.count, 0);
  assert(won > 10, `só ${won} luas no roteiro`);
  return { runs, half, full, won };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { runs, half, full, won } = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(runs));
  console.log(`  ok   luas: ${half} meias e ${full} cheias escolhidas; ${won} giros certos em ${runs.length} roteiros, sem mexer no placar`);
}
