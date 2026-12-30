// Plateia: a partida refeita pelos eventos bate nota por nota com a que foi tocada, com perda, atraso, queda e entrada no meio.
// Confere aqui e grava o roteiro para Tape.java, Rules.java e Crowd.java darem o mesmo resultado (tests/android_test.sh).
import assert from 'node:assert';
import fs from 'node:fs';
import { Play, POWERS } from '../web/js/game.js';
import { Tape, Feed, touchOf, WAIT, LOT, HIT, SOFT, HURT, SCORE, ROCK } from '../web/js/tape.js';
import { source, spin, PULL } from '../web/js/thumbs.js';
import { wayOf } from '../web/js/moons.js';
import { Log, feed, CHUNK } from '../server/crowd.js';

let seed = 88;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, int = n => Math.floor(rnd() * n);
const dir = new URL('songs/charts/', import.meta.url), LANES = [2, 4, 5, 6], real = Math.random;
Math.random = rnd;                                          // feitiços e corda sorteados: o roteiro é sempre o mesmo

const ends = p => p.notes.map(n => (n.end ?? []).map(v => v ?? -1));
/** O que se vê na tela, em números. */
const look = p => [p.hits, p.misses, p.combo, p.best, p.level, p.mult, p.score, p.rock, p.sp, +p.spOn, p.first, p.missFlash, p.slipFlash, p.spFlash, p.breu, p.susto, p.dead, p.deadHits, p.held, p.gone.length,
  p.powers.reduce((a, k) => a * 4 + POWERS.indexOf(k) + 1, 0), p.flame.reduce((a, v) => a * 3 + v, 0), p.cord.reduce((a, c) => a * 3 + c.kind + c.t / 1000, 0), ends(p).flat().reduce((a, v) => a + (v < 0 ? 0 : v), 0)];

/** Uma partida inteira, quadro a quadro. Devolve o aperto de cada quadro e chama each(p, t) depois dele. */
function perform(chart, { diff, lanes, mode, how, touch, off = 0, hurts = 0 }, each) {
  const p = new Play(chart, diff, lanes, { auto: how === 'auto', mode, touch }), tape = p.tape = new Tape(off, touch), press = p.notes.map(n => n.mask), steps = [];
  const late = p.notes.map(() => how === 'ruim' ? rnd() * 300 - 150 : rnd() * 120 - 60), end = p.notes.at(-1).ms + 3000;
  let i = 0, held = 0, up = [], pulls = [];
  for (let t = -300; t < end; t += 8 + rnd() * 26) {
    let down = 0, swipes = 0;
    up = up.filter(u => u[0] > t || (held &= ~u[1], false));
    while (i < p.notes.length && p.notes[i].ms + late[i] <= t) {
      const n = p.notes[i], drag = n.moon ? t + 300 + rnd() * 500 : n.pull ? t + 20 + rnd() * 500 : 0;
      if (n.tie === PULL && n.from.st === 1) { i++; continue; }      // no pull-off a segunda nota soa ao soltar a primeira
      down |= press[i];
      if (drag) pulls.push([drag, n.moon ? rnd() < 0.85 ? [0, 1].reduce((a, s) => a | (n.turn[s] && spin(s, wayOf(n.turn[s]) > 0 ? n.moon : n.moon << 2)), 0) : 0 : n.pull.reduce((a, d, s) => a | (d && 1 << s * 4 + d - 1), 0) << (rnd() < 0.85 ? 0 : n.pull.some(d => d === 4) ? -1 : 1)]);
      if (n.to && rnd() < 0.8) { const b = n.to; up.push([b.ms + (b.tie === PULL ? rnd() * 80 - 40 : 90), 1 << source(b)]); if (b.tie === PULL) up.push([b.ms + 90, b.mask]); i++; continue; }      // slide e ligadas: segura até a segunda
      up.push([Math.max(t + 40 + n.sus * rnd() * 1.4, drag + 30), press[i]]); i++;
    }
    if (how === 'ruim' && rnd() < 0.01) down |= 1 << int(lanes);
    held |= down;
    pulls = pulls.filter(([at, d]) => at > t || (swipes |= d, false));
    const star = rnd() < 0.02;
    if (rnd() < hurts) p.hurt(POWERS[int(3)]);
    p.step(t, held, down, swipes);
    if (star) p.star();
    const n = touch ? null : p.notes.find(n => n.i % 11 === 5 && n.st === 1 && !n.trick);      // de vez em quando, uma manobra do manche (tricks.js)
    if (n) { n.trick = true; p.trick(n); }
    if (mode === 'dupla') p.rock = 500 + Math.round(400 * Math.sin(t / 3000));      // o ponteiro da dupla vem da sala
    steps.push([t, held, down, +star, swipes, p.rock, n?.i ?? -1]);
    each?.(p, t, tape);
  }
  return { p, tape, steps };
}
const top = p => ({ score: 1e12, notes: p.notes.length });
const same = (a, b, what) => {
  assert.deepStrictEqual(b.notes.map(n => n.st), a.notes.map(n => n.st), `${what}: notas`);
  assert.deepStrictEqual([b.hits, b.misses, b.combo, b.best, b.score, b.spOn, b.level, b.rock], [a.hits, a.misses, a.combo, a.best, a.score, a.spOn, a.level, Math.round(a.rock)], `${what}: placar`);
  assert(Math.abs(a.sp - b.sp) < 30, `${what}: garrafa com ${a.sp}, e aqui ${b.sp}`);
  const x = ends(a), y = ends(b);
  x.forEach((l, i) => l.forEach((v, k) => assert(Math.abs(v - y[i][k]) <= 1.001, `${what}: a nota ${i} soou até ${v}, e aqui até ${y[i][k]}`)));
};

const out = { tapes: [], logs: [] };
let games = 0, moons = 0, ties = 0, lost = 0, most = 0, sizes = 0, sent = 0;
const HOUSE = '../../../shared/charts/na-gruta-do-rei-da-montanha.json';      // as de teste quase não têm lugar para lua no toque
for (const f of [...fs.readdirSync(dir), HOUSE]) for (const lanes of LANES) for (const [how, mode] of [['auto', 'dupla'], ['bom', 'duelo'], ['ruim', 'duelo'], ['dedos', 'dupla'], ['ruim', null]]) {
  const chart = JSON.parse(fs.readFileSync(new URL(f, dir))), diff = how === 'dedos' ? f === HOUSE ? 2 + int(2) : int(4) : how === 'auto' ? 3 : int(4), off = rnd() < 0.3 ? int(400) - 200 : 0, col = 3 + LANES.indexOf(lanes);
  const touch = how === 'dedos' ? { split: f === HOUSE || rnd() < 0.7, easy: true, moons: f === HOUSE || rnd() < 0.8, pins: f !== HOUSE && rnd() < 0.3, flat: f !== HOUSE && lanes === 2, slide: f === HOUSE || lanes !== 5, tie: f === HOUSE || lanes !== 6, fair: f !== HOUSE && lanes === 3 } : null;
  if (touch) for (const n of chart.notes[diff]) if (rnd() < 0.12 && lanes > 2) n[col] = (1 << Math.min(lanes, 3 + int(3))) - 1;
  if (!chart.notes[diff].length) continue;
  // A sala: a conta do servidor, com quem joga caindo de vez em quando e quem assiste chegando em horas diferentes
  let log = null, wire = [], down = 0, first = null;
  const seats = [], own = { get log() { return log; }, who: 0 };
  const enter = t => { const s = { since: t, box: [], f: new Feed(), play: new Play(chart, diff, lanes, { mode, touch }), slow: 0, bench: { at: new Map() }, free: () => s.box.length < 6 && rnd() < 0.8, send: m => s.box.push([JSON.parse(JSON.stringify(m)), s.now + 30 + rnd() * 900]) }; s.now = t; seats.push(s); };
  const joins = [-1000, 9000, 25000].map(t => t + int(3000));
  const net = (p, t, tape) => {
    log ??= new Log(top(p), lanes);
    if (joins.length && t >= joins[0]) { joins.shift(); enter(t); tape.back(true, log.next); }
    if (!down && rnd() < 0.0006) { down = t + 500 + rnd() * 4000; wire = []; lost++; }       // caiu: o que estava no caminho se perde
    if (down && t >= down) { down = 0; tape.back(!!seats.length, log.next); }
    const m = tape.step(t, p);
    if (m) { const s = JSON.stringify(m); sizes = Math.max(sizes, s.length); sent++; if (!down && rnd() < 0.97) wire.push([JSON.parse(s), t + 20 + rnd() * 300]); }
    while (wire.length && wire[0][1] <= t) if (log.add(wire.shift()[0], t - off) < 0) tape.back(true, log.next);
    watchers(t);
  };
  const watchers = t => {
    for (const s of seats) {
      s.now = t;
      feed(s, [own], 1);
      while (s.box.length && s.box[0][1] <= t) { const [m] = s.box.shift(); assert(m.e.length <= CHUNK * 3 && s.f.push(m.n, m.e), 'chegou fora de ordem'); }
      s.f.step(s.play, t - off - WAIT);
    }
  };
  const shift = off ? { ...chart, beats: chart.beats.map(t => t + off), notes: chart.notes.map(d => d.map(n => [n[0] + off, ...n.slice(1)])) } : chart;      // quem toca com outra gravação tem as notas deslocadas
  const { p, tape, steps } = perform(shift, { diff, lanes, mode, how, touch, off, hurts: mode === 'duelo' ? 0.0015 : 0 }, net);
  down = 0; tape.back(true, log.next);
  let t = p.now;
  for (let turn = 0; turn < 40 && (!turn || log.next < tape.count); turn++) for (const m of tape.end(p)) log.add(JSON.parse(JSON.stringify(m)), t);
  assert.strictEqual(log.next, tape.count, 'sobrou evento'); assert.deepStrictEqual(log.l, tape.l); assert.strictEqual(log.k, touch ? 1 | touch.split << 1 | 4 | touch.moons << 3 | touch.pins << 4 | touch.flat << 5 | !touch.slide << 6 | !touch.tie << 7 | touch.fair << 8 : 0); if (touch) assert.deepStrictEqual(touchOf(log.k), { ...touch, air: false });
  for (let i = 0; i < 400; i++) watchers(t += 30);
  assert.strictEqual(seats.length, 3);
  if (off) for (const n of p.notes) if (n.end) n.end = n.end.map(v => v - off);
  for (const s of seats) { const q = s.f.sum(t); assert.deepStrictEqual([q.score, q.combo], [p.score, p.combo], 'só o placar'); }
  for (const s of seats) same(p, s.play, `${f} ${lanes} ${how} ${mode} desde ${Math.round(s.since)}`);
  games++; moons += p.notes.filter(n => n.moon && n.st === 1).length;  ties += p.notes.filter(n => n.from && n.st === 1).length; most = Math.max(most, tape.count);
  // para o Java: grava os mesmos eventos a partir dos mesmos apertos (sem sorteio) e refaz a partida igual
  if (games % 4 === 0 || touch) {
    const r = new Play(chart, diff, lanes, { mode, touch }), feedAll = new Feed(), want = [];
    feedAll.push(0, tape.l);
    for (let t = -200; t < p.notes.at(-1).ms + 3000; t += 170 + int(90)) { feedAll.step(r, t); want.push([t, ...look(r)]); }
    out.tapes.push({ notes: chart.notes[diff].map(n => [n[0], n[1], n[2], n[col]]), beats: chart.beats, bars: chart.bars, diff, lanes, mode, k: log.k, off, log: tape.l, want, steps: mode === 'duelo' || how === 'auto' ? null : steps });
  }
}
assert(moons > 5, `só ${moons} luas dadas no toque`);
assert(ties > 20, `só ${ties} slides e ligadas`);
assert(sizes < 2048, `lote de ${sizes} bytes não cabe`);

/* o que a sala recusa: tipo, tamanho, ordem e número impossível; e a mesma resposta no Java */
const good = [[-50, ROCK, 500], [1000, HIT, 0], [1200, 1, 1], [1200, 5, 3], [1500, SCORE, 700], [1500, ROCK, 511], [1600, HURT, 8]].flat();
const cases = [
  [{ n: 0, k: 0, e: good }, 2000, 1], [{ n: 0, k: 0, e: good }, 2000, 0], [{ n: 5, k: 3, e: [...good.slice(15), 1700, HIT, 4] }, 2000, 1], [{ n: 20, k: 0, e: [1800, HIT, 5] }, 2000, -1],
  ...[null, 'x', [], [1, 2], [1800, HIT], [1800, HIT, 0], [1800, 1, 4], [1800, HIT, 10], [1800, HIT, 5, 1800, 1, 5], [1500, HIT, 5], [9000, HIT, 5], [1800, 14, 0], [1800, -1, 0], [1800, 5, 5], [1800, 4, 7], [1800, SCORE, 9e9], [1800, ROCK, 1001], [1800, 8, 3], [1800, 6, 1], [1800, HIT, 1.5], [1800, HIT, '5'], [1800, HURT, 24], [1800.5, HIT, 5], [1800, SOFT, 10], Array(LOT * 3 + 3).fill(1800)].map(e => [{ n: 8, k: 0, e }, 2000, 0]),
  [{ n: 8, k: 1024, e: [1800, HIT, 5] }, 2000, 0], [{ n: '8', k: 0, e: [1800, HIT, 5] }, 2000, 0], [{ n: 8, e: [1800, HIT, 5] }, 2000, 0],
];
for (const [i, [m, now, want]] of cases.entries()) {        // cada um numa sala nova, já com os três primeiros
  const l = new Log({ score: 1e6, notes: 10 }, 5), all = i > 2 ? cases.slice(0, 3).concat([cases[i]]) : cases.slice(0, i + 1);
  assert.strictEqual(all.map(c => l.add(c[0], c[1])).at(-1), want, JSON.stringify(m)?.slice(0, 80));
  out.logs.push([all.map(c => [c[0], c[1]]), want, l.next]);
}
const bad = new Log({ score: 1e6, notes: 10 }, 5);
for (let i = 0; i < 5; i++) bad.add({ n: 0, k: 0, e: [1] }, 0);
assert.strictEqual(bad.add(cases[0][0], 2000), 0, 'quem insiste em lixo é ignorado');
assert.strictEqual(new Feed().push(1, [0, 0, 0]), false);
{ // eventos falsos não derrubam a tela de quem assiste
  const chart = JSON.parse(fs.readFileSync(new URL('coco-do-lobisomem.json', dir))), p = new Play(chart, 1, 5, { mode: 'duelo' }), f = new Feed();
  f.push(0, Array.from({ length: 3000 }, (_, i) => i % 3 === 0 ? i * 3 : i % 3 === 1 ? int(20) - 2 : int(5000) - 1000));
  for (let t = 0; t < 12000; t += 50) f.step(p, t);
  assert(Number.isFinite(p.score) && p.rock >= 0 && p.rock <= 1000 && p.powers.length <= 3);
}
Math.random = real;
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out));
console.log(`  ok   plateia: ${games} partidas refeitas nota por nota, até ${most} eventos em lotes de até ${sizes} bytes, com ${lost} quedas, ${moons} luas e ${ties} slides e ligadas no toque; ${cases.length} lotes conferidos`);
