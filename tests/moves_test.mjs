// Manobras do manche (#22): a escolha das notas, séries sintéticas de manche e o placar, na web; e o roteiro que Moves.java repete.
//   node tests/moves_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Moves, pick, LEAN, PUMP, FLICK, WIDE } from '../web/js/tricks.js';
import { Moons } from '../web/js/moons.js';
import { LANES, Play, SP_MAX } from '../web/js/game.js';
import { limit, songs } from '../server/songs.js';

const DIR = new URL('songs/charts/', import.meta.url), HOUSE = '../../../shared/charts/na-gruta-do-rei-da-montanha.json', files = [...fs.readdirSync(DIR), HOUSE], top = n => 31 - Math.clz32(n.mask);
/** As músicas de teste têm poucas notas longas: com long, uma em cada cinco cresce até quase a seguinte, e a seguinte repete a pista. */
function load(f, long) {
  const c = JSON.parse(fs.readFileSync(new URL(f, DIR)));
  if (long) for (const l of c.notes) for (let i = 0; i + 4 < l.length; i++) if (i % 5 === 0) { l.splice(i + 1, 2); l[i][1] = Math.min(2600, Math.max(0, l[i + 1]?.[0] - l[i][0] - 60)); if (i % 10) for (let k = 3; k < l[i].length; k++) l[i + 1][k] = l[i][k]; }
  return c;
}
const make = (c, d, lanes) => { const p = new Play(c, d, lanes), moons = new Moons(p.notes, c.beats, c.bars, lanes); return { p, moons, m: new Moves(moons, c.beats, c.bars, lanes, d) }; };

export function check() {
  let seed = 22;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, runs = [], seen = [0, 0, 0, 0, 0], many = [0, 0, 0, 0];

  // Escolha: longe das luas e umas das outras, na nota que dá tempo, para o lado da melodia; a dificuldade diz quantas e quais
  for (const f of files) for (const long of [false, true]) for (const lanes of LANES) {
    const c = load(f, long);
    for (let d = 0; d < 4; d++) {
      const { p, moons, m } = make(c, d, lanes), l = m.list;
      l.forEach((x, k) => {
        const n = x.n, i = p.notes.indexOf(n), next = p.notes[i + 1], prev = p.notes[i - 1], len = Math.min(n.sus, next ? next.ms - n.ms : 1e9);
        assert(!(n.flags & 6), 'manobra em nota de cachaça');
        assert(!moons.list.some(o => o.n === n || o.n.ms > n.ms && o.n.ms < n.ms + n.sus + 900 || o.n.ms < n.ms && o.n.ms > n.ms - 1700), 'manobra em cima da lua');
        assert(!k || n.ms - l[k - 1].n.ms - l[k - 1].n.sus >= 4000, 'manobras coladas');
        assert(x.kind <= [LEAN, FLICK, FLICK, WIDE][d] && (d > 1 || x.kind !== PUMP), `manobra ${x.kind} na dificuldade ${d}`);
        if (x.kind === FLICK) assert(!(n.mask & n.mask - 1) && !n.sus && (!next || next.ms - n.ms >= 300), 'empurrão sem folga'); else assert(len >= 600, 'nota longa curta');
        if (x.kind === PUMP) assert(len >= x.beat * 2 && x.beat >= 300 && x.beat <= 600, 'fole sem tempo');
        if (x.kind === WIDE) assert(x.dir === 0 && (lanes < 5 || !p.notes.some(o => o.mask >> 4 && o.ms > n.ms - 400 && o.ms < n.ms + len + 400)), 'os dois manches com o polegar direito ocupado');
        else { assert(Math.abs(x.dir) === 1); const go = next ? Math.sign(top(next) - top(n)) : 0; assert(!go || x.dir === go, 'para o lado contrário da melodia'); if (!go && prev && top(prev) !== top(n)) assert.strictEqual(x.dir, Math.sign(top(n) - top(prev))); }
        assert(!k || x.kind !== l[k - 1].kind || x.kind !== PUMP && x.kind !== WIDE, 'fole ou dois manches duas vezes seguidas');
        seen[x.kind]++;
      });
      assert(l.length <= Math.ceil(c.bars.length / [16, 12, 8, 6][d]), 'manobras demais');
      many[d] += l.length;
    }
  }
  assert(seen.slice(1).every(n => n > 20), `escolhidas: ${seen}`); assert(many[0] < many[1] && many[1] < many[2] && many[2] < many[3], `por dificuldade: ${many}`);

  // Uma manobra de cada vez. push(ms desde a nota) -> [esquerdo, direito]; till: até quando a nota foi segurada
  const one = (kind, push, { dir = 1, hit = true, on = true, sus = kind === FLICK ? 0 : 2000, till = 1e9 } = {}) => {
    const n = { ms: 5000, sus, mask: 1, flags: 0, st: 0 }, m = new Moves({ notes: [n], list: [] }, [0, 500], [0], 4, 3);
    m.list = [{ n, kind, dir, beat: 500 }]; m.on = on;
    for (let t = 4000; t < 8000; t += 8) {
      if (t >= 5000 && !n.st) n.st = hit ? 1 : 2;
      push(t - 5000).forEach((x, k) => m.stick(k, x));
      if (m.step(t, [n.st === 1 && t < 5000 + Math.min(sus, till) ? n : null])) assert(m.busy(t + 499) && !m.busy(t + 501), 'o resto do gesto não solta o Star Power');
    }
    assert.strictEqual(m.i, 1, 'a manobra ficou presa'); assert.strictEqual(m.last.ok, m.count === 1);
    return m.count;
  };
  const side = (from, to, x = 1, k = 0) => t => { const v = t >= from && t < to ? x : 0; return k ? [0, v] : [v, 0]; }, swing = (beat, x = 1) => t => [t < 0 ? 0 : Math.floor(t / beat) % 2 ? -x : x, 0];
  assert.strictEqual(one(LEAN, side(300, 700)), 1); assert.strictEqual(one(LEAN, side(300, 700, 1, 1)), 1, 'qualquer manche'); assert.strictEqual(one(LEAN, side(-300, 400)), 1, 'chegou já empurrando');
  assert.strictEqual(one(LEAN, side(300, 700, -1)), 0, 'lado contrário'); assert.strictEqual(one(LEAN, side(300, 700, -1), { dir: -1 }), 1); assert.strictEqual(one(LEAN, side(300, 480)), 0, 'balançada curta'); assert.strictEqual(one(LEAN, side(300, 700, 0.5)), 0, 'mal encostou');
  assert.strictEqual(one(LEAN, side(300, 700), { till: 400 }), 0, 'soltou a nota no meio'); assert.strictEqual(one(LEAN, side(2100, 2700)), 0, 'depois do fim'); assert.strictEqual(one(LEAN, side(300, 700), { hit: false }), 0); assert.strictEqual(one(LEAN, side(300, 700), { on: false }), 0, 'sem manche em uso');
  assert.strictEqual(one(PUMP, swing(500)), 1); assert.strictEqual(one(PUMP, swing(500, -1)), 1, 'começar para o outro lado também vale'); assert.strictEqual(one(PUMP, swing(330)), 1); assert.strictEqual(one(PUMP, swing(120)), 0, 'chacoalhar não é fole'); assert.strictEqual(one(PUMP, side(0, 2000)), 0); assert.strictEqual(one(PUMP, swing(900)), 0, 'devagar demais');
  assert.strictEqual(one(FLICK, side(60, 160)), 1); assert.strictEqual(one(FLICK, side(-150, 0)), 1, 'um pouco antes'); assert.strictEqual(one(FLICK, side(-900, 900)), 0, 'já estava empurrado'); assert.strictEqual(one(FLICK, side(450, 700)), 0, 'tarde'); assert.strictEqual(one(FLICK, side(60, 160, -1)), 0); assert.strictEqual(one(FLICK, side(60, 160), { hit: false }), 0);
  assert.strictEqual(one(WIDE, t => (t > 300 && t < 700 ? [-1, 1] : [0, 0]), { dir: 0 }), 1); assert.strictEqual(one(WIDE, t => (t > 300 && t < 700 ? [1, -1] : [0, 0]), { dir: 0 }), 0, 'para dentro'); assert.strictEqual(one(WIDE, side(300, 900, -1), { dir: 0 }), 0, 'um só');

  // Errar não custa nada, e valer só enche a garrafa. Mesmo com um bônus em toda nota, o placar não passa do teto do servidor: o ranking é o mesmo
  for (let d = 0; d < 4; d++) for (const lanes of LANES) {
    const [id] = songs.keys(), c = load(files.find(x => x.endsWith(`${id}.json`))), p = new Play(c, d, lanes), max = limit(id, d, lanes);
    let next = 0;
    for (let t = 0; t < c.beats.at(-1) + 4000; t += 16) {
      let down = 0;
      for (; next < p.notes.length && p.notes[next].ms <= t; next++) down |= p.notes[next].mask;
      const was = p.hits;
      p.step(t, (1 << lanes) - 1, down);
      if (p.hits > was) p.trick(p.notes[next - 1]);
      p.star();
    }
    assert(p.misses === 0 && p.hits === max.notes && p.score > 0 && p.score <= max.score && p.mult <= max.mult, `placar ${p.score} com o teto em ${max.score}`);
  }

  // Roteiros sorteados, para o Java repetir passo a passo; a única diferença no jogo é a garrafa
  files.forEach((f, at) => { for (let d = 0; d < 4; d++) {
    const c = load(f, d > 1), lanes = LANES[(at + d) % 5], { p, m } = make(c, d, lanes), q = new Play(c, d, lanes), steps = [], want = [];
    let x = [0, 0], till = 0, bonus = 0, held = 0, up = [];
    for (let t = 0; t < 62000; t += 9 + rnd() * 12) {
      let down = 0;
      up = up.filter(u => u[0] > t || (held &= ~u[1], false));
      for (let i = p.first; i < p.notes.length && p.notes[i].ms <= t; i++) if (!p.notes[i].st && (i * 7 + d) % 17) { const n = p.notes[i]; down |= n.mask; up = up.filter(u => !(u[1] & n.mask)); up.push([t + 60 + n.sus * (rnd() < 0.8 ? 1.2 : rnd()), n.mask]); }
      held |= down;
      p.step(t, held, down); q.step(t, held, down);
      const w = m.next, on = (t / 20000 | 0) !== 1, near = w && t > w.n.ms - 30 && t < w.n.ms + Math.max(400, w.n.sus);
      if (t > till) {
        till = t + 150 + rnd() * 400;
        const s = rnd() < 0.5 ? -1 : 1;
        x = near && w.kind === PUMP ? [(x[0] > 0 ? -1 : 1) * 0.9, 0] : near && w.kind === WIDE ? [-0.9, 0.8] : near && rnd() < 0.8 ? rnd() < 0.5 ? [w.dir * 0.9, 0] : [0, w.dir * 0.7] : [s * rnd(), s * rnd() * -1];
        if (near && w.kind === PUMP) till = t + w.beat * (0.7 + rnd() * 0.6);
        if (near && w.kind === WIDE) till = t + 500;
      }
      x = x.map(Math.fround); m.on = on; m.stick(0, x[0]); m.stick(1, x[1]);
      const ok = m.step(t, p.hold);
      if (ok) { p.trick(ok.n); bonus++; }
      steps.push([t, held, down, ...x, +on]);
      if (steps.length % 20 === 0 || ok) want.push([steps.length - 1, m.i, m.count, m.part, +m.busy(t), m.of(p.notes[Math.min(p.notes.length - 1, p.first + 1)])?.kind ?? 0, m.last?.t ?? -1, +!!m.last?.ok, p.sp]);
    }
    assert.deepStrictEqual([p.score, p.rock, p.best, p.combo, p.hits, p.misses], [q.score, q.rock, q.best, q.combo, q.hits, q.misses], 'a manobra mexeu no placar');
    assert.strictEqual(p.sp, Math.min(SP_MAX, p.sp)); assert(p.sp >= q.sp && p.sp <= q.sp + bonus * SP_MAX / 16);
    runs.push({ notes: p.notes.map(n => [n.ms, n.sus, n.flags, n.mask]), beats: c.beats, bars: c.bars, diff: d, lanes, list: m.list.map(o => [o.n.ms, o.kind, o.dir, Math.round(o.beat * 100)]), steps, want, count: m.count });
  } });
  const won = runs.reduce((n, r) => n + r.count, 0);
  assert(won > 25, `só ${won} manobras no roteiro`);
  return { runs, seen, won, many };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { runs, seen, won } = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(runs));
  console.log(`  ok   manobras: ${seen[LEAN]} puxadas, ${seen[PUMP]} foles, ${seen[FLICK]} empurrões e ${seen[WIDE]} de dois manches escolhidos; ${won} certas em ${runs.length} roteiros, e o placar não passa do teto do servidor`);
}
