// Operações do editor de notas (web/js/edit.js): confere cada uma e gera o roteiro que Edit.java repete (tests/android_test.sh).
//   node tests/edit_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as E from '../web/js/edit.js';
import { GEN } from '../web/js/transcribe.js';

const dir = fileURLToPath(new URL('songs/charts/', import.meta.url)), charts = fs.readdirSync(dir).sort().map(f => JSON.parse(fs.readFileSync(dir + f)));
const N = (...l) => l, empty = { v: 1, beats: Array.from({ length: 41 }, (_, i) => 2000 + i * 500), bars: [0, 4, 8], solos: [], notes: [[], [], [], []], chords: [[2000, 'C']] };
const X = 3, freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };

export function check() {
  let d = freeze(E.open(empty));
  const step = (f, want, what) => { d = freeze(f(d)); assert.deepStrictEqual(d.notes[X], want, what); }, still = (f, what) => assert.strictEqual(f(d), d, what);
  // pôr, juntar em combinação e esticar até a nota seguinte
  step(d => E.put(d, X, 192, 1), N([192, 0, 1]), 'pôr');
  step(d => E.put(d, X, 768, 4, 96), N([192, 0, 1], [768, 96, 4]), 'pôr com duração');
  step(d => E.put(d, X, 384, 2), N([192, 0, 1], [384, 0, 2], [768, 96, 4]), 'pôr no meio, em ordem');
  step(d => E.put(d, X, 384, 8), N([192, 0, 1], [384, 0, 10], [768, 96, 4]), 'combinação');
  step(d => E.stretch(d, X, 384, 9999), N([192, 0, 1], [384, 360, 10], [768, 96, 4]), 'a nota longa para antes da seguinte');
  step(d => E.put(d, X, 576, 1), N([192, 0, 1], [384, 168, 10], [576, 0, 1], [768, 96, 4]), 'nota posta em cima da longa a encurta');
  // mover: no tempo, de trilha, e para cima de outra
  step(d => E.move(d, X, 576, 960), N([192, 0, 1], [384, 168, 10], [768, 96, 4], [960, 0, 1]), 'mover');
  step(d => E.move(d, X, 768, 768, 2), N([192, 0, 1], [384, 168, 10], [768, 96, 16], [960, 0, 1]), 'mudar de trilha');
  still(d => E.move(d, X, 768, 768, 1), 'sair pela direita');
  still(d => E.move(d, X, 192, 192, -1), 'sair pela esquerda');
  still(d => E.move(d, X, 192, -192), 'antes da música');
  still(d => E.move(d, X, 192, 41 * 192), 'depois da música');
  step(d => E.move(d, X, 960, 192, 1), N([192, 0, 3], [384, 168, 10], [768, 96, 16]), 'mover para cima de outra junta');
  // tirar uma trilha, a nota inteira, e o que não existe
  step(d => E.take(d, X, 192, 2), N([192, 0, 1], [384, 168, 10], [768, 96, 16]), 'tirar uma trilha');
  step(d => E.take(d, X, 384), N([192, 0, 1], [768, 96, 16]), 'tirar a nota');
  still(d => E.take(d, X, 384), 'tirar onde não há');
  still(d => E.put(d, X, 192, 1), 'pôr a mesma');
  still(d => E.put(d, X, 200, 32), 'trilha que não existe');
  // grade
  assert.deepStrictEqual([0, 1, 4, 8, 16].map(v => E.snap(500, v)), [500, 768, 576, 480, 480]);
  assert.deepStrictEqual([1, 4, 16].map(v => E.snap(10, v)), [0, 0, 0]);
  // arquivo: o que sai é tocável; sem mexer, sai igual; mexendo numa dificuldade, as outras ficam
  const out = E.close(d, empty);
  assert.deepStrictEqual(out.notes[X].map(n => n.slice(0, 2)), [[2500, 0], [4000, 250]]);
  assert(E.check(out) && E.check(empty) && E.check(E.blank(out)));
  assert.deepStrictEqual([out.beats, out.chords], [empty.beats, empty.chords]);
  assert.deepStrictEqual(E.blank(out), empty);
  assert.deepStrictEqual(E.counts(out), [0, 0, 0, 2]);
  for (const c of charts) {
    assert(E.check(c), c.id);
    assert.strictEqual(JSON.stringify(E.close(E.open(c), c)), JSON.stringify(c), `${c.id}: abrir e guardar mudou`);
    const n = E.open(c).notes[3][5], one = E.close(E.take(E.open(c), 3, n[0]), c);
    assert.strictEqual(one.notes[3].length, c.notes[3].length - 1);
    for (const i of [0, 1, 2]) assert.strictEqual(JSON.stringify(one.notes[i]), JSON.stringify(c.notes[i]));
    const easy = E.close(E.ease(E.open(c)), c);              // do Expert saem dificuldades cada vez mais cheias, e tocáveis
    assert(E.check(easy) && easy.notes[0].length > 5 && easy.notes.every((l, i) => !i || l.length >= easy.notes[i - 1].length), `${c.id}: ${E.counts(easy)}`);
  }
  // Partes: o baixo atravessa a edição da guitarra; em branco sai sem ele; estragado, não derruba a guitarra
  const low = { bass: { notes: [1, 2, 3, 4].map(n => Array.from({ length: n }, (_, i) => [2000 + i * 500, 0, 0, 1, 1, 1, 1])) } }, two = { ...empty, parts: low };
  assert.deepStrictEqual([E.close(E.put(E.open(two), X, 192, 1), two).parts, E.blank(two), E.extra(two), E.extra(empty)], [low, empty, { parts: { bass: [1, 2, 3, 4] } }, {}]);
  assert.deepStrictEqual([E.keep(empty, two).parts, E.keep(two, empty).parts, E.keep(empty, empty).parts], [low, low, undefined]);
  assert(charts.every(c => E.bass(c)), 'as músicas de teste têm baixo');
  return `${charts.length} músicas, pôr, tirar, mover, esticar, grade e reduzir`;
}

const BAD = c => [null, {}, { ...c, beats: [] }, { ...c, beats: [5, 3] }, { ...c, bars: [9999] }, { ...c, bars: null }, { ...c, notes: [[], [], []] }, { ...c, notes: [[], [], [], [[1, 0, 0, 1, 1, 1]]] },
  { ...c, notes: [[], [], [], [[1, 0, 0, 4, 1, 1, 1]]] }, { ...c, notes: [[], [], [], [[1, 0, 0, 1, 1, 0, 1]]] }, { ...c, notes: [[], [], [], [[9, 0, 0, 1, 1, 1, 1], [8, 0, 0, 1, 1, 1, 1]]] },
  { ...c, notes: [[], [], [], [['1', 0, 0, 1, 1, 1, 1]]] }, { ...c, chords: [[1]] }, { ...c, chords: 'C' }];

// O que o chart diz do baixo: total por dificuldade, ou null; o mapa da guitarra vale do mesmo jeito
const LOW = c => { const l = c.parts.bass.notes; return [c, empty, null, {}, { ...c, parts: undefined }, ...[null, 5, [], {}, { bass: null }, { bass: {} }, { bass: { notes: [] } }, { bass: { notes: l.slice(1) } }, { bass: { notes: [[], l[1], l[2], l[3]] } },
  { bass: { notes: [l[0], l[1], l[2], [[1, 0, 0, 4, 1, 1, 1]]] } }, { bass: { notes: [l[0], l[1], l[2], [[9, 0, 0, 1, 1, 1, 1], [8, 0, 0, 1, 1, 1, 1]]] } }, { bass: { ...c.parts.bass, rough: true } }].map(parts => ({ ...c, parts }))]; };

/** Muitas edições ao acaso, sempre as mesmas, com o que tem de dar depois de cada dezena. */
export function script() {
  let seed = 23;
  const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, all = [];
  for (const chart of [empty, ...charts]) {
    let d = E.open(chart);
    const steps = [], want = [], end = (chart.beats.length - 1) * 192;
    for (let i = 0; i < 300; i++) {
      const k = rnd(4), at = () => { const l = d.notes[k]; return l.length && rnd(3) ? l[rnd(l.length)][0] + rnd(5) - 2 : rnd(end + 400) - 200; }, tick = at(), div = [0, 1, 2, 4, 8, 16][rnd(6)], to = tick < 0 ? tick : E.snap(rnd(end + 200), div);
      const s = [['put', k, to, rnd(33), rnd(3) ? 0 : rnd(900)], ['take', k, tick, rnd(2) ? 31 : rnd(32)], ['move', k, tick, to, rnd(7) - 3], ['stretch', k, tick, rnd(1200) - 50], ['snap', tick, div], ['put', k, to, 1 << rnd(5), 0], ['ease']][i % 100 === 99 ? 6 : rnd(6)];
      steps.push(s);
      if (s[0] === 'snap') s.push(E.snap(s[1], s[2])); else d = E[s[0]](d, ...s.slice(1));
      if (i % 10 === 9) want.push(structuredClone(d.notes));
    }
    const out = E.close(d, chart);
    assert(E.check(out), 'edição deixou um mapa que não se toca');
    all.push({ chart, open: E.open(chart).notes, steps, want, out: out.notes, counts: E.counts(out) });
  }
  return { gen: GEN, all, check: [...charts, empty, ...BAD(charts[0])].map(c => [c, E.check(c)]), low: LOW(charts[0]).map(c => [c, E.bass(c) ? E.counts(E.bass(c)) : null, E.check(c)]) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`  ok   edição: ${check()}`);
  const s = script();
  assert.strictEqual(s.check.filter(c => !c[1]).length, 14);
  assert.deepStrictEqual(s.low.map(c => +!!c[1]), [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  assert.strictEqual(s.low.filter(c => !c[2]).length, 2, 'baixo estragado derrubou a guitarra');
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(s));
}
