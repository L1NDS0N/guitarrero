// Luas do manche: a escolha das notas e o giro na web, e o roteiro que Moons.java repete.
//   node tests/moons_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Moons, pick, startOf, wayOf, HALF, FULL, TWIN, NONE, ORANGE, GREEN, BLUE, PURPLE } from '../web/js/moons.js';
import { LANES, Play, SP_MAX } from '../web/js/game.js';
import { spin } from '../web/js/thumbs.js';
import { fromE } from '../web/js/chords.js';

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

  // No toque, os fogos: uma lua acende o laranja; a dupla, o verde; verde com a garrafa, o roxo, até ela acabar. Nenhum mexe em pontos
  const lua = (ms, turn) => ({ ms, sus: 0, mask: 1, flags: 0, st: 0, moon: HALF, turn, till: ms + 900 }), list = [lua(1000, [3, 0]), lua(9000, [5, 6]), lua(20000, [5, 5]), lua(34000, [5, 6]), lua(60000, [0, 8]), lua(82000, [5, 6])], m = new Moons(list, [0], [0]), told = [];
  m.on = true; assert(m.touch && m.near(8000) === 0 && m.list.length === 6);
  let was = NONE;
  for (let t = 0; t < 95000; t += 10) {
    const h = m.next, n = h?.n, k = n ? (t - n.ms) / 400 : 0, blue = t >= 22000 && t < 38000 || t >= 80000 && t < 85000, lost = n === list[4];
    if (n && t >= n.ms) n.st = k < 1 ? 3 : lost ? 2 : 1;            // a última escapa: a nota se perde
    m.curl(n && t >= n.ms && !lost ? n.turn.map(v => (v ? wayOf(v) * Math.min(1, k) * 2.4 : 0)) : [0, 0]);
    if (n && t === n.ms + 200) assert(n.turn.every((v, s) => m.half(s) === (v && !lost ? 0.6 : 0)), 'quanto cada polegar já girou');
    m.step(t, blue);
    if (m.bar) told.push([t, 'alavanca', m.bar]);
    if (m.lit) told.push([t, 'uivo', m.lit]);
    if (m.fire !== was) told.push([t, 'fogo', was = m.fire]);
    const heat = m.heat(t, blue ? 9000 : 0); assert(heat >= 0 && heat <= 1 && (m.fire !== NONE || heat === 0));
  }
  assert.deepStrictEqual(told.filter(x => x[1] === 'fogo').map(x => [Math.round(x[0] / 1000), x[2]]), [[1, ORANGE], [6, NONE], [9, GREEN], [18, NONE], [20, GREEN], [22, PURPLE], [38, GREEN], [43, NONE], [80, BLUE], [82, PURPLE], [85, GREEN], [91, NONE]], 'os fogos, na ordem');
  assert.deepStrictEqual(told.filter(x => x[1] === 'uivo').map(x => x[2]), [ORANGE, GREEN, GREEN, PURPLE], 'um uivo cada vez que um fogo mais forte pega; quando é a garrafa que quebra, quem uiva é o lobisomem');
  assert(told.find(x => x[2] === PURPLE && x[1] === 'uivo')[0] > 82000, 'o roxo uivou na garrafa');
  assert.deepStrictEqual(told.filter(x => x[1] === 'alavanca').map(x => x[2]), [1, 2, 1, 2, 1, 2, 1, 2, 1, 3, 1, 2], 'a alavanca desce com a lua na mão, volta com a volta feita, e se cala quando ela escapa');
  assert.deepStrictEqual(['E', 'Em', 'F', 'Eb', 'A', 'Bb7', 'B', 'N.C.', undefined].map(fromE), [0, 0, 1, -1, 5, -6, -5, 0, 0]);
  const near = new Moons([lua(5000, [5, 6])], [0], [0]); near.on = true; assert.strictEqual(near.near(4000), TWIN);

  // Roteiros do toque, para o Java: as luas escolhidas, com as marcas do gerador e sem elas, e partidas com voltas certas, pela metade e para o outro lado
  const touch = []; let fires = new Set();
  for (const f of fs.readdirSync(DIR)) for (const lanes of LANES) for (const d of [2, 3]) {
    const base = load(f), z = base.beats.length, climax = rnd() < 0.5 ? null : [[0.2, 0.4], [0.6, 0.85]].map(x => x.map(k => base.beats[Math.floor(z * k)])), c = { ...base, climax }, play = moons => new Play(c, d, lanes, { touch: { split: true, moons, slide: false, tie: false } }), p = play(true), q = play(false), m = new Moons(p.notes, c.beats, c.bars, lanes), steps = [], want = [];
    const list = p.notes.map(n => [n.ms, n.mask, n.moon ?? 0, ...(n.turn ?? [0, 0]), n.moon ? n.till : 0]);
    assert.deepStrictEqual(p.notes.map(n => [n.ms, n.sus, n.worth]), q.notes.map(n => [n.ms, n.sus, n.worth]));
    m.on = true; p.sp = q.sp = SP_MAX;
    let i = 0, held = 0, up = [], turns = [];
    for (let t = 0; t < p.notes.at(-1).ms + 2500; t += 9 + rnd() * 12) {
      let down = 0, swipes = 0;
      up = up.filter(u => u[0] > t || (held &= ~u[1], false));
      for (; i < p.notes.length && p.notes[i].ms <= t; i++) {
        const n = p.notes[i]; down |= n.mask;
        for (const [s, v] of (n.turn ?? []).entries()) if (v) { const good = rnd() < 0.8; turns.push({ s, from: t, ms: 200 + rnd() * 200, far: wayOf(v) * (good ? 1 : -1) * (n.moon === FULL ? 5.4 : 2.4), bits: spin(s, (n.moon === FULL ? 3 : 1) << (wayOf(v) > 0 === good ? 0 : 2)) }); }
        up.push([n.moon ? t + (rnd() < 0.9 ? 500 : 100) : Math.max(t + 40, n.ms + n.sus), n.mask]);
      }
      held |= down;
      const curl = [0, 0];
      turns = turns.filter(x => { const k = Math.min(1, (t - x.from) / x.ms); curl[x.s] = x.far * k; if (k === 1 && !x.did) { swipes |= x.bits; x.did = true; } return t < x.from + 700; });
      p.step(t, held, down, swipes);
      const star = rnd() < 0.002; if (star) { p.sp = SP_MAX; p.star(); }
      m.curl(curl); m.step(t, p.spOn); fires.add(m.fire);
      steps.push([t, held, down, swipes, +star, ...curl]);
      if (steps.length % 25 === 0 || m.lit || m.bar) want.push([steps.length - 1, p.hits, p.misses, p.score, m.i, m.count, m.fire, m.lit, m.bar, m.since, m.heat(t, p.sp), m.half(0), m.half(1), m.near(t)]);
    }
    touch.push({ song: f, diff: d, lanes, climax, list, steps, want });
  }
  assert.strictEqual(fires.size, 5, 'todos os fogos nos roteiros do toque');
  return { runs, half, full, won, touch };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { runs, half, full, won, touch } = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ runs, touch }));
  console.log(`  ok   luas: ${half} meias e ${full} cheias escolhidas; ${won} giros certos em ${runs.length} roteiros, sem mexer no placar; ${touch.length} partidas no toque, com os cinco fogos`);
}
