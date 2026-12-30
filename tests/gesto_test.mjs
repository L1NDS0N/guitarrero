// O som dos gestos (web/js/gesto.js) sem navegador: o que cada um faz com a nota, o volume, os estalos, e quem percebe o gesto na partida.
// Grava as contas para o Android conferir as dele (tests/android_test.sh): node tests/gesto_test.mjs [arquivo.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { Play } from '../web/js/game.js';
import { Moons } from '../web/js/moons.js';
import { Sound, Watch, UP, DOWN, LEFT, RIGHT, HALF, FULL, RISE, FALL, TIE, DIVE, OPEN, SHUT } from '../web/js/gesto.js';

const RATE = 24000, TAU = 2 * Math.PI, NAME = { UP, DOWN, LEFT, RIGHT, HALF, FULL, RISE, FALL, TIE, DIVE, OPEN, SHUT };
const string = (f, sec = 2, cut = 1) => Float64Array.from({ length: sec * RATE }, (_, i) => { const t = i / RATE; let s = 0; for (let h = 1; h * f < 6000 && h < 24; h++) s += 0.2 / h * Math.sin(TAU * f * h * t + h) * Math.exp(-t * (0.6 + h * 0.06) * cut); return s * Math.min(1, t * 200); });
/** O gesto k aos 0,4 s, com 1 s até a próxima nota; a lua, com o dedo dando a volta em 0,4 s. */
const run = (x, k, len = 1, more = () => {}) => {
  const g = new Sound(RATE), l = [], r = [];
  x.forEach((v, i) => { const t = i / RATE; if (i === 0.4 * RATE) g.start(k, len); if ((k === HALF || k === FULL) && t >= 0.4 && i % 400 === 0) g.turn(Math.min(1, (t - 0.4) / 0.4), t >= 0.8); more(g, i); g.step(v); l.push(g.l); r.push(g.r); });
  assert(g.idle, `o gesto ${k} não acabou`);
  return { l, r, m: l.map((v, i) => (v + r[i]) / 2) };
};
const loud = (y, a, b) => { let s = 0; for (let i = Math.round(a * RATE); i < b * RATE; i++) s += y[i] ** 2; return Math.sqrt(s / ((b - a) * RATE)); }, dB = (a, b) => 20 * Math.log10(a / b);
const height = (y, at, near) => {                           // em semitons, a partir de near, pelos três primeiros harmônicos
  let best = -1, f0 = 0; const n = 0.08 * RATE, a = Math.round(at * RATE);
  for (let c = -14; c <= 6; c += 0.05) {
    let p = 0;
    for (const h of [1, 2, 3]) { const f = h * near * 2 ** (c / 12); let re = 0, im = 0; for (let i = 0; i < n; i += 2) { const w = 0.5 - 0.5 * Math.cos(TAU * i / n), v = y[a + i] * w; re += v * Math.cos(TAU * f * i / RATE); im += v * Math.sin(TAU * f * i / RATE); } p += Math.hypot(re, im) / h ** 0.5; }
    if (p > best) { best = p; f0 = c; }
  }
  return f0;
};
const jump = (y, a, b) => { let m = 0; for (let i = Math.round(a * RATE); i < b * RATE; i++) m = Math.max(m, Math.abs(y[i] - 2 * y[i - 1] + y[i - 2])); return m; };

const said = [];
for (const f of [82.4, 196, 330]) {
  const x = string(f), dry = Array.from(x), semi = (k, at) => height(run(x, k).m, at, f), near = (v, want, off, what) => assert(Math.abs(v - want) <= off, `${what}, em ${f} Hz: ${v.toFixed(2)} semitons, e não ${want}`);
  near(semi(UP, 0.58), 2, 0.4, 'a seta para cima'); near(semi(UP, 1.5), 0, 0.1, 'depois da seta'); near(semi(DOWN, 0.68), -5, 0.8, 'a seta para baixo'); near(semi(DOWN, 1.2), 0, 0.1, 'de volta do mergulho');
  assert(semi(RISE, 0.41) < -1.2 && semi(FALL, 0.41) > 1.2, 'o slide vem de longe'); near(semi(RISE, 0.7), 0, 0.1, 'e chega na nota'); near(semi(DIVE, 0.85), -7, 3.5, 'o mergulho do fogo azul');
  const left = run(x, LEFT), right = run(x, RIGHT); assert(dB(loud(left.l, 0.7, 1), loud(left.r, 0.7, 1)) > 15 && dB(loud(right.r, 0.7, 1), loud(right.l, 0.7, 1)) > 15, 'o lado');
  const full = run(x, FULL); assert(dB(loud(full.r, 0.55, 0.65), loud(full.l, 0.55, 0.65)) > 6 && dB(loud(full.l, 0.95, 1.05), loud(full.r, 0.95, 1.05)) > 6, 'a lua cheia passa pelos dois lados');
  const diff = (a, b, at, to) => dB(Math.sqrt(a.slice(at * RATE, to * RATE).reduce((s, v, i) => s + (v - b[at * RATE + i]) ** 2, 0)), Math.sqrt(b.slice(at * RATE, to * RATE).reduce((s, v) => s + v * v, 0)));
  for (const [name, k] of Object.entries(NAME)) {
    const y = run(x, k), lift = dB(Math.hypot(loud(y.l, 0.45, 0.7), loud(y.r, 0.45, 0.7)), Math.hypot(loud(dry, 0.45, 0.7), loud(dry, 0.45, 0.7)));
    assert([...y.l, ...y.r].every(Number.isFinite) && lift > -1 && lift < 6, `${name} em ${f} Hz: ${lift.toFixed(1)} dB`);
    assert(diff(y.m, dry, 0.42, 0.5) > (k === TIE ? -16 : -12), `${name} quase não se ouve, em ${f} Hz: ${diff(y.m, dry, 0.42, 0.5).toFixed(1)}`);
    for (let i = 0; i < x.length; i++) if (i < 0.4 * RATE - 1 || i > 1.75 * RATE) assert(y.l[i] === x[i] && y.r[i] === x[i], `${name} mexeu no som fora do gesto`);
    const crack = Math.max(jump(y.l, 0.399, 1.7), jump(y.r, 0.399, 1.7)) / jump(dry, 0.3, 0.5); said.push(crack);
    assert(crack < (k === TIE ? 7 : k >= OPEN || k === HALF ? 5 : 3.2), `${name} estala em ${f} Hz: ${crack.toFixed(1)}`);
  }
}
{ // um gesto por cima do outro espera a vez, e a volta que valeu antes de começar não se perde; a ligada não interrompe; quem escapa se cala
  const x = string(196), y = run(x, UP, 1, (g, i) => { if (i === 0.6 * RATE) { g.start(HALF, 2.5); g.turn(1, true); } }); assert(Math.abs(height(y.m, 1.3, 196)) < 0.1);
  run(x, UP, 1, (g, i) => { if (i === 0.5 * RATE) { g.start(TIE, 1); g.start(TIE, 1); } });
  const cut = run(x, UP, 1, (g, i) => { if (i === 0.6 * RATE) g.cut(); }); for (let i = 0.62 * RATE; i < x.length; i++) assert.strictEqual(cut.l[i], x[i]);
  const none = new Sound(RATE); none.start(UP, 1); for (let i = 0; i < 2 * RATE; i++) { none.step(0); assert(none.l === 0 && none.r === 0, 'silêncio'); }
}

/* quem percebe: a partida automática de uma música de teste, com e sem as marcas da gravação */
const beats = Array.from({ length: 81 }, (_, i) => i * 500), bars = beats.map((_, i) => i).filter(i => i % 4 === 0);
const notes = Array.from({ length: 70 }, (_, i) => [2000 + i * 500, i % 5 === 0 ? 300 : 0, 0, 1 << i % 4, 1 << i % 4, 1 << i % 4, 1 << i % 4, 1 << i % 4]), scripts = [];
const watch = (list, moves, touch) => {
  const chart = { notes: [list, list, list, list], beats, bars, moves, climax: null }, play = new Play(chart, 3, 4, { auto: true, touch }), moons = new Moons(play.notes, beats, bars, 4, moves), w = new Watch(list, moves), got = [];
  moons.on = moons.touch;
  for (let t = 0; t < 38000; t += 16) { play.step(t, 0, 0, 0); moons.step(t, play.spOn); w.step(t, play, moons, { gesture: (k, len) => got.push([t, k, +len.toFixed(3)]), turn: (p, won) => got.push([t, 'volta', p, won]), cut: () => got.push([t, 'corta']) }); }
  return { play, got };
};
const touch = { split: true, easy: true, moons: true }, free = watch(notes, null, touch), kinds = new Set(free.got.map(g => g[1]));
assert(free.got.length > 5 && [...kinds].some(k => k >= UP && k <= RIGHT) && kinds.has(HALF), `gestos: ${JSON.stringify(free.got)}`);
for (const g of free.got) if (typeof g[1] === 'number') assert(g[2] >= 0.26 && g[2] <= 2.5, 'duração');
const slid = notes.filter((_, i) => i % 8 === 0).map(n => [n[0], n[0] + 500, 1, 2]), real = watch(notes, slid, touch).got.map(g => g[1]);
assert(!real.some(k => k === RISE || k === FALL) && real.some(k => k === OPEN || k === SHUT), `com a gravação já escorregando, o gesto realça: ${real}`);

if (process.argv[2]) {
  const x = Array.from(string(110, 1.6), Math.fround), cases = Object.values(NAME).map(k => { const g = new Sound(RATE), out = []; x.forEach((v, i) => { if (i === 6000) g.start(k, 0.8); if (i === 20000) g.start(HALF, 1); if (i >= 6000 && i % 400 === 0) g.turn(Math.min(1, (i - 6000) / 9000), i > 15000); if (i === 30000) g.cut(); g.step(v); if (i % 7 === 0) out.push([g.l, g.r]); }); return { kind: k, out }; });
  fs.writeFileSync(process.argv[2], JSON.stringify({ rate: RATE, x, cases }));
}
console.log(`  ok   som dos gestos: ${Object.keys(NAME).length} em três alturas, sem estalo (${Math.max(...said).toFixed(1)}), e a nota fora do gesto igual, amostra por amostra`);
