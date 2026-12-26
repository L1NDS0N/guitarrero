// Operações do editor de notas (web/js/edit.js): confere cada uma e gera o roteiro que Edit.java repete (tests/android_test.sh).
//   node tests/edit_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as E from '../web/js/edit.js';
import { Desk } from '../web/js/desk.js';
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
  // copiar um trecho e colar: fica no lugar do que havia, a longa para no fim do trecho, e o que passa da música cai fora
  assert.deepStrictEqual(E.copy(d, X, 192, 800), [[0, 0, 1], [576, 32, 16]]);
  const clip = [[0, 0, 1], [576, 192, 16]];
  assert.deepStrictEqual(E.paste(d, X, 768, 768, clip).notes[X], N([192, 0, 1], [768, 0, 1], [1344, 192, 16]), 'colar');
  assert.deepStrictEqual(E.paste(d, 0, 40 * 192, 768, clip).notes, [N([7680, 0, 1]), [], [], d.notes[X]], 'colar no fim, noutra dificuldade');
  assert.deepStrictEqual(E.paste(d, X, 0, 768, []).notes[X], N([768, 96, 16]), 'colar um trecho vazio limpa');
  still(d => E.paste(d, X, 192, 24, [[0, 0, 1]]), 'colar por cima do mesmo');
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
  // Baixo, letra e o que mais vier no arquivo e o editor não conhece: atravessa a edição sem mudar um byte, e só a guitarra muda
  const more = freeze({ ...charts[0], parts: { bass: { notes: [[], [], [], [[2500, 0, 0, 1, 1, 1, 1]]], outra: 1 } }, lyrics: [[1, 2, 'oi']], futuro: { x: [1.5, null, 'é'] } }), mine = new Desk(more);
  assert(mine.tap(5 * 192, 2, 10) || mine.erase());
  assert(mine.dirty);
  const kept = mine.out();
  assert.deepStrictEqual(Object.keys(kept), Object.keys(more));
  for (const k of Object.keys(more)) assert((JSON.stringify(kept[k]) === JSON.stringify(more[k])) === (k !== 'notes'), `editar a guitarra mexeu em ${k}`);
  assert.strictEqual(JSON.stringify(E.since(kept, 9000).parts), JSON.stringify(more.parts));
  desk();
  return `${charts.length} músicas, pôr, tirar, mover, esticar, grade e reduzir`;
}

/** A mesa: o que cada gesto faz. */
function desk() {
  const d = new Desk(freeze(structuredClone(empty))), notes = () => d.doc.notes[d.d], now = (want, what) => assert.deepStrictEqual([notes(), d.tick, d.lane], want, what);
  assert(d.tap(500, 2, 30)); now([N([576, 0, 4]), 576, 2], 'toque longe de tudo cai na grade');
  assert(!d.tap(590, 2, 30)); now([N([576, 0, 4]), 576, 2], 'toque em cima da nota só escolhe');
  assert(d.tap(590, 0, 30)); now([N([576, 0, 5]), 576, 0], 'outra corda perto: combinação');
  assert(d.erase()); now([N([576, 0, 4]), 576, 0], 'tirar só a corda escolhida');
  assert(d.erase()); now([N(), 576, 0], 'tirar de novo leva o resto');
  assert(!d.erase() && d.undo() && d.undo()); now([N([576, 0, 5]), 576, 0], 'desfazer duas vezes');
  assert(d.redo()); now([N([576, 0, 4]), 576, 0], 'refazer');
  assert(d.dirty && d.undo() && d.undo() && d.undo() && !d.undo() && !d.dirty, 'desfeito tudo, não há o que salvar');
  assert(d.redo() && d.past.length === 1 && d.future.length === 3);
  assert(d.grow(1)); now([N([576, 192, 4]), 576, 2], 'esticar um passo');
  assert(!d.future.length, 'gesto novo apaga o refazer');
  assert(d.nudge(1, 1)); now([N([768, 192, 8]), 768, 3], 'mover no tempo e de corda');
  assert(d.nudge(0, 1) && !d.nudge(0, 1)); now([N([768, 192, 16]), 768, 4], 'a esteira acaba na quinta corda');
  assert(d.grow(-1) && !d.grow(-1)); now([N([768, 0, 16]), 768, 4], 'encurtar para no zero');
  d.div = 16;
  assert(d.grow(1)); now([N([768, 48, 16]), 768, 4], '125 ms: ainda é longa');
  const fast = new Desk({ ...empty, beats: empty.beats.map(b => b / 2) });
  fast.div = 16; fast.tap(768, 1, 5);
  assert(fast.grow(1) && fast.note[1] === 96, 'semicolcheia rápida demais para ser longa: vai ao passo seguinte');
  assert.deepStrictEqual(E.open(fast.out()).notes[3], fast.doc.notes[3], 'o que se vê é o que se guarda');
  d.pull(300, 0); d.pull(960, 9); assert.deepStrictEqual([d.note, d.shown.lane, notes()], [[960, 48, 16], 4, N([768, 48, 16])], 'arrastar só mostra');
  assert(d.drop()); now([N([960, 48, 16]), 960, 4], 'soltar vale');
  d.pull(960, 4); assert(!d.drop() && d.past.length === 7, 'soltar no mesmo lugar não conta');
  d.rub(1152); assert(d.drop()); now([N([960, 192, 16]), 960, 4], 'puxar a ponta');
  d.div = 4;
  assert(d.go(-1) && d.tick === 768 && d.go(0, -4) && !d.go(0, -1) && d.lane === 0);
  d.tick = 900; assert(d.go(1) && d.tick === 960 && d.go(1) && d.tick === 1152);
  d.tick = 0; assert(d.go(-1) && d.tick === 0); d.tick = d.end; assert(d.go(1) && d.tick === d.end);
  d.div = 1; d.tick = 700; assert(d.go(1) && d.tick === 768 && d.go(1) && d.tick === 960, 'nota fora da grade: as setas param nela');
  d.div = 0; assert(d.go(1) && d.tick === 984); d.tick = 960; assert(d.nudge(1) && d.tick === 964, 'livre: passo miúdo');
  assert(!new Desk(empty).ease() && !new Desk(empty).flip.call(Object.assign(new Desk(empty), { tick: -5 })), 'nada a fazer');
  assert(d.flip() && d.on && d.flip() && !d.on);
  assert(d.ease() && d.doc.notes[0].length === 1 && !d.ease());
  assert.deepStrictEqual([[0, 1], [0, -1], [768, 1], [768, -1], [900, -1], [800, -1], [99999, 1]].map(([t, by]) => E.leap([0, 4, 8], t, by)), [768, 0, 1536, 0, 768, 0, 99999]);
  const c = new Desk(empty);
  assert(c.copy(1) === 0 && !c.clip && !c.paste(), 'nada a copiar');
  c.tap(192, 0, 5); c.tap(576, 4, 5); assert(c.copy(1) === 2 && c.copy(2) === 2);
  c.tick = 700; assert(!c.paste(), 'colar no mesmo compasso não muda nada');
  c.tick = 900; assert(c.copy(1) === 0 && c.paste() && c.tick === 768 && c.undo() && c.redo());
  assert.deepStrictEqual(c.doc.notes[3], N([192, 0, 1], [576, 0, 16], [960, 0, 1], [1344, 0, 16]), 'copiar e colar');
  c.pick(0); c.tick = 40; assert(c.paste() && c.doc.notes[0].length === 2 && c.tick === 0, 'cola em outra dificuldade');
  const one = E.since({ ...empty, notes: [[], [], [], [[10, 0, 0, 1, 1, 1, 1], [20, 0, 0, 1, 1, 1, 1]]] }, 20);
  assert.deepStrictEqual([one.notes[3].length, one.beats], [1, empty.beats]);
}

const BAD = c => [null, {}, { ...c, beats: [] }, { ...c, beats: [5, 3] }, { ...c, bars: [9999] }, { ...c, bars: null }, { ...c, notes: [[], [], []] }, { ...c, notes: [[], [], [], [[1, 0, 0, 1, 1, 1]]] },
  { ...c, notes: [[], [], [], [[1, 0, 0, 4, 1, 1, 1]]] }, { ...c, notes: [[], [], [], [[1, 0, 0, 1, 1, 0, 1]]] }, { ...c, notes: [[], [], [], [[9, 0, 0, 1, 1, 1, 1], [8, 0, 0, 1, 1, 1, 1]]] },
  { ...c, notes: [[], [], [], [['1', 0, 0, 1, 1, 1, 1]]] }, { ...c, chords: [[1]] }, { ...c, chords: 'C' }];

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
  // A mesa do editor, gesto por gesto, como quem edita: escolhe, põe, tira, move, arrasta, estica, troca de dificuldade e volta atrás
  const desks = [empty, ...charts].map(chart => {
    const d = new Desk(chart), steps = [], span = Math.min(d.end, 40 * 192);
    for (let i = 0; i < 500; i++) {
      const by = rnd(2) * 2 - 1, t = rnd(span * 4) / 4;
      const s = [['tap', t, rnd(5), 5 + rnd(60)], ['tap', t, rnd(5), 5 + rnd(60)], ['tap', d.tick + rnd(200) - 100, rnd(5), 30], ['flip'], ['erase'], ['go', by, 0], ['go', 0, by], ['nudge', by, 0], ['nudge', rnd(2) * by, by], ['grow', by], ['grow', 1],
        ['copy', 1 + rnd(4)], ['paste'],
        ['pull', t, rnd(5)], ['pull', d.tick + rnd(400) - 200, rnd(5)], ['rub', d.tick + rnd(900) - 100], ['drop'], ['undo'], ['undo'], ['redo'], ['pick', rnd(4)], ['ease'], ['div', [0, 1, 2, 4, 8, 16][rnd(6)]], ['saved']][rnd(24)];
      let r = true;
      if (s[0] === 'div') d.div = s[1]; else if (s[0] === 'saved') { if (i % 5) continue; d.saved(d.out()); } else if (s[0] === 'ease' && i % 4) continue; else r = d[s[0]](...s.slice(1)) ?? true;
      steps.push([...s, r, d.dirty, d.d, d.tick, d.lane, d.shown.tick, d.shown.lane, d.note, d.on]);
    }
    const out = d.out();
    assert(E.check(out));
    assert.deepStrictEqual(E.open(out).notes.map(l => l.length), d.doc.notes.map(l => l.length));
    return { chart, steps, notes: d.doc.notes, out: out.notes, since: E.since(out, 9000).notes, past: d.past.length, leaps: Array.from({ length: 30 }, () => { const t = rnd(d.end), by = rnd(2) * 2 - 1; return [t, by, E.leap(chart.bars, t, by)]; }) };
  });
  return { gen: GEN, all, desks, check: [...charts, empty, ...BAD(charts[0])].map(c => [c, E.check(c)]) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`  ok   edição: ${check()}`);
  const s = script();
  assert.strictEqual(s.check.filter(c => !c[1]).length, 14);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(s));
}
