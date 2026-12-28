// Operações do editor de notas (web/js/edit.js): confere cada uma e gera o roteiro que Edit.java repete (tests/android_test.sh).
//   node tests/edit_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as E from '../web/js/edit.js';
import { Desk } from '../web/js/desk.js';
import { masks } from '../web/js/game.js';
import { apart, found } from '../web/js/lyrics.js';
import { STRINGS, written } from '../web/js/rec.js';
import * as T from '../web/js/track.js';
import { GEN, rows } from '../web/js/transcribe.js';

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
  desk(); chords(); verses(); beats(); played();
  return `${charts.length} músicas, pôr, tirar, mover, esticar, grade e reduzir; acordes, letra e batidas; gravar tocando`;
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

// Batidas de meio em meio segundo a partir de 2000 ms; compasso a cada 768 ticks
const on = (chart, mode, ms = 2000) => { const d = new Desk(freeze(structuredClone(chart))); d.turn(mode); d.ms = ms; return d; };
function chords() {
  const d = on({ ...empty, chords: [[2000, 'C'], [4000, 'C'], [6000, 'G']] }, 1), now = (want, what) => assert.deepStrictEqual(d.doc.chords, want, what);
  now([[2000, 'C'], [6000, 'G']], 'vizinhos iguais são um só'); assert(!d.dirty && d.item === 0);
  assert.deepStrictEqual(d.out().chords.length, 3, 'sem mexer, o arquivo fica como estava');
  d.spot(4 * 192 + 20, 30); assert.deepStrictEqual([d.ms, d.item], [4000, 0], 'longe dos começos, cai na grade');
  assert(d.chord('Am', true)); now([[2000, 'C'], [4000, 'Am'], [6000, 'G']], 'pôr'); assert.strictEqual(d.item, 1);
  assert(d.dirty && !d.renoted); assert.deepStrictEqual(d.edits, ['chords'], 'só os acordes mudaram: os recordes ficam');
  assert(d.chord('F#m7') && !d.chord('F#m7')); now([[2000, 'C'], [4000, 'F#m7'], [6000, 'G']], 'trocar');
  assert(d.push(-1)); now([[2000, 'C'], [3500, 'F#m7'], [6000, 'G']], 'mover um passo'); assert.strictEqual(d.ms, 3500);
  d.drag(99999); assert.deepStrictEqual([d.live.ms, d.doc.chords[1][0]], [5900, 3500], 'arrastar só mostra, e para antes do vizinho');
  assert(d.drop() && d.undo() && d.ms === 3500); d.spot(8 * 192 - 10, 30); assert(d.item === 2 && d.ms === 6000, 'perto do começo, é ele');
  assert(d.chord('C', true)); now([[2000, 'C'], [3500, 'F#m7'], [6000, 'C']], 'pôr em cima de outro troca');
  d.ms = 3600; assert(d.remove()); now([[2000, 'C']], 'tirar emenda os vizinhos iguais'); assert(d.remove() && !d.remove() && d.item === -1);
  now([], 'sem acordes'); d.ms = 2500; assert(d.chord('E', true) && d.item === 0); now([[2500, 'E']], 'o primeiro acorde');
  d.walk(1); assert.strictEqual(d.ms, 3000); d.walk(-1); assert.strictEqual(d.ms, 2500, 'as setas param no começo do acorde');
  while (d.undo()); assert(!d.dirty && d.mode === 1); d.turn(0); assert.strictEqual(d.tick, 768, 'a escolha acompanha a troca de assunto'); d.redo(); assert.strictEqual(d.mode, 1, 'refazer leva ao assunto');
}
function verses() {
  const d = on(empty, 2), l = () => d.doc.lyrics, end = 22000;
  assert.strictEqual(l(), null); assert(!d.verse('oi') && !d.remove() && d.mark(3000) === -1);
  assert.strictEqual(d.bring('Primeiro verso\r\n\n[Refrão]\n segundo   verso \nterceiro\nquarto', 2000), -4);
  assert.deepStrictEqual(l(), [[2000, 6000, 'Primeiro verso'], [7000, 11000, 'segundo verso'], [12000, 16000, 'terceiro'], [17000, 21000, 'quarto']], 'um verso por linha, espalhados');
  assert.deepStrictEqual([d.mark(5000), l()[0], d.ms], [3, [5000, 7000, 'Primeiro verso'], 7000], 'o primeiro toque');
  assert.deepStrictEqual([d.mark(13000), l()[0], l()[1], l()[2]], [2, [5000, 9000, 'Primeiro verso'], [13000, 17000, 'segundo verso'], [17000, 19500, 'terceiro']], 'os que ficariam para trás se apertam no que resta');
  assert(l().every((v, i) => v[0] < v[1] && v[1] <= end + 4000 && (!i || v[0] >= l()[i - 1][1])));
  assert.deepStrictEqual([d.mark(13050), d.mark(15000), d.mark(16000), l()[3][0], l()[2][1]], [-1, 1, 0, 16000, 16000]);
  assert.deepStrictEqual(d.out().lyrics, l()); assert(E.check(d.out()) && !d.renoted);
  const was = l(); assert(d.align(18000) && d.ms === 18000); assert.deepStrictEqual(l().map(v => v[0]), was.map(v => v[0] + 2000)); assert(!d.align(30000));
  assert(d.verse('quarto  verso, mudado') && l()[3][2] === 'quarto verso, mudado' && !d.verse('quarto verso, mudado'));
  d.ms = 11500; assert(d.item === -1 && d.verse('novo', true) && !d.verse('de novo', true)); assert.deepStrictEqual(l()[1], [11500, 15000, 'novo']);
  assert(d.push(-1) && d.ms === 11400 && l()[0][1] === 11000); assert(d.verse('')); assert.strictEqual(l().length, 4, 'sem palavras, o verso sai');
  d.spot(0, 5); assert(d.ms === 2000 && d.item === -1); d.walk(1); assert.strictEqual(d.ms, 2500);
  assert.strictEqual(d.bring('[00:01.00]um\n[00:03.50]dois\n[09:00]fora', 2000), 2); assert.deepStrictEqual(l(), [[3000, 5500, 'um'], [5500, 9500, 'dois']], 'com tempos, como está');
  assert(d.mute()); assert.deepStrictEqual(d.out().lyrics, []); assert.strictEqual(d.bring('\n \n', 0), 0);
  while (d.undo()); assert(!d.dirty && !('lyrics' in JSON.parse(JSON.stringify(d.out()))), 'voltou a ser a da internet');
}
function beats() {
  const some = { ...empty, notes: [[], [], [], [[2500, 0, 0, 1, 1, 1, 1], [4250, 500, 0, 1, 1, 1, 1]]], chords: [[2000, 'C'], [4000, 'G']] }, notes = d => d.out().notes[3].map(n => n.slice(0, 2));
  let d = on(some, 3);
  assert.strictEqual(d.per, 4); d.walk(1); d.walk(1); assert(d.item === 2 && d.meter()); assert.deepStrictEqual(d.doc.bars, [0, 2, 6, 10, 14, 18, 22, 26, 30, 34, 38], 'o compasso começa aqui');
  assert.deepStrictEqual([d.edits, d.renoted, d.out().tuned], [['beats', 'bars', 'tuned'], false, 1]);
  d.ms = 5500; assert(d.meter(3)); assert.deepStrictEqual(d.doc.bars.slice(0, 5), [0, 2, 6, 9, 12], 'três por compasso, do compasso escolhido em diante');
  // As notas seguem as batidas que andam...
  assert(d.shift(1)); assert.deepStrictEqual([notes(d), d.doc.chords[1][0], d.doc.beats[0], d.ms], [[[2510, 0], [4260, 500]], 4010, 2010, 5510]);
  d.ms = 2510; assert(d.push(1) && d.ms === 2520); assert.deepStrictEqual(notes(d)[0], [2520, 0]); assert(d.renoted, 'outros tempos, outros recordes');
  d.drag(99999); assert(d.drop() && d.ms === 2950, 'não passa da vizinha');
  // ...e ficam onde estão quando muda o andamento
  d = on(some, 3);
  const was = notes(d); assert(d.twice()); assert.deepStrictEqual([d.doc.beats.length, d.doc.beats.slice(0, 3), d.doc.bars.slice(0, 3), notes(d)], [81, [2000, 2250, 2500], [0, 4, 8], was], 'o dobro');
  assert(d.half()); assert.deepStrictEqual([d.doc.beats, notes(d)], [some.beats, was], 'metade');
  assert.deepStrictEqual([T.pace([1, 2, 3]), T.pace([0, 100, 200, 300, 400])], [null, null]);
  const p = T.pace([1000, 1600, 2210, 3390, 4000]); assert(Math.abs(p.step - 600) < 5 && p.n === 6, 'uma batida pulada');
  assert(d.tempo([2300, 2900, 3500, 4100], true)); assert.deepStrictEqual([d.doc.beats.slice(0, 3), d.doc.beats.at(-1), d.doc.bars.slice(0, 2), notes(d)], [[2000, 2300, 2900], 22000, [1, 5], [[2500, 0], [4250, 500]]], 'a música toda');
  assert(d.undo() && d.tempo([4000, 4400, 4800, 5200], false)); assert.deepStrictEqual(d.doc.beats.slice(2, 11), [3000, 3500, 4000, 4400, 4800, 5200, 5500, 6000, 6500], 'só o trecho');
  assert(E.check(d.out()));
  assert.deepStrictEqual(E.keep(d.out()).beats, d.doc.beats); assert.deepStrictEqual(E.keep(some), {}); assert.deepStrictEqual(E.mended([[2000, 'C'], [4000, 'G7'], [5000, 'F']], { ...some, mended: [2000] }), [2000, 4000, 5000]); assert.deepStrictEqual(E.mended(some.chords, some), []);
}

/** Gravar tocando: batidas de 500 ms a partir de 2000, um tick a cada 2,6 ms. */
function played() {
  const rec = (div, ...hits) => written(hits, empty.beats, div), now = (got, want, what) => assert.deepStrictEqual(got, want, what);
  now(rec(4), [], 'nada tocado, nada gravado');
  now(rec(4, [2510, 2600, 0], [2980, 3100, 1]), [[192, 0, 1], [384, 0, 2]], 'prende na batida');
  now(rec(0, [2510, 2600, 0]), [[196, 0, 1]], 'livre, fica onde foi');
  now(rec(4, [2500, 2600, 0], [2530, 2610, 2]), [[192, 0, 5]], 'dedos quase juntos: combinação');
  now(rec(16, [2500, 2560, 0], [2625, 2700, 2]), [[192, 0, 1], [240, 0, 4]], 'seguidas não viram combinação');
  now(rec(4, [2510, 3480, 3]), [[192, 384, 8]], 'segurar faz nota longa, que acaba na batida');
  now(rec(4, [2500, 2890, 3], [3500, 3910, 3]), [[192, 0, 8], [576, 192, 8]], 'só de 400 ms em diante');
  now(rec(1, [2000, 2600, 3]), [[0, 230, 8]], 'sem linha da grade antes de soltar, acaba onde soltou');
  now(rec(4, [2500, 4000, 0], [3000, 3100, 1]), [[192, 168, 1], [384, 0, 2]], 'a longa acaba antes da nota seguinte');
  now(rec(4, [2495, 2550, 0], [2760, 2800, 1], [2990, 3050, 2], [3255, 3300, 3]), [[192, 0, 1], [288, 0, 2], [384, 0, 4], [480, 0, 8]], 'mais miúdo que a grade: prende na metade');
  now(rec(1, [2000, 2050, 0], [2500, 2550, 1], [3000, 3050, 2], [4000, 4050, 3]), [[0, 0, 1], [192, 0, 2], [384, 0, 4], [768, 0, 8]], 'grade de compasso, tocando em batidas');
  now(written([[3860, 3900, 0], [3920, 3990, 1], [4500, 4600, 2]], empty.beats, 4, 4000), [[768, 0, 2], [960, 0, 4]], 'o que se aperta na contagem não conta; quem se adianta um pouco, sim');
  now(rec(4, [21990, 22400, 0], [22001, 22100, 1]), [[7680, 0, 1]], 'a música acaba na última batida');
  // O que se grava num botão volta no mesmo botão, com o mesmo número de cordas
  for (const lanes of [2, 3, 4, 5]) {
    const hits = [], want = [];
    for (let i = 0; i < 30; i++) { const a = i * 7 % lanes, b = i % 3 ? a : i * 5 % lanes; for (const l of new Set([a, b])) hits.push([2000 + i * 500, 2100 + i * 500, STRINGS[lanes][l]]); want.push(1 << a | 1 << b); }
    const list = written(hits, empty.beats, 4);
    now(masks(rows(list, 9999, t => 2000 + t / 192 * 500), lanes), want, `${lanes} cordas`);
  }
  // Na mesa: troca só o trecho tocado, ou soma; um passo de desfazer
  const d = new Desk({ ...empty, notes: [[], [], [], [[2500, 0, 0, 1, 1, 1, 1], [3000, 0, 0, 1, 1, 1, 1], [3250, 0, 0, 1, 1, 1, 1], [4000, 0, 0, 1, 1, 1, 1]]] }), was = d.doc;
  assert.strictEqual(d.lay([[384, 0, 4], [480, 0, 6]]), 2); assert(d.doc === was && d.note[0] === 384, 'gravando, só mostra');
  assert(d.drop() && d.past.length === 1); now([d.doc.notes[3], d.tick, d.lane], [[[192, 0, 1], [384, 0, 4], [480, 0, 6], [768, 0, 1]], 384, 2], 'trocar');
  assert(d.undo() && d.doc === was && d.lay([[384, 0, 4], [576, 0, 6]], true) === 2 && d.drop()); now(d.doc.notes[3], [[192, 0, 1], [384, 0, 5], [480, 0, 1], [576, 0, 6], [768, 0, 1]], 'somar');
  assert(d.undo() && !d.dirty && d.lay([]) === 0 && !d.drop() && d.lay([[192, 0, 1]]) === 1 && !d.drop(), 'nada muda');
}

const BAD = c => [null, {}, { ...c, beats: [] }, { ...c, beats: [5, 3] }, { ...c, bars: [9999] }, { ...c, bars: null }, { ...c, notes: [[], [], []] }, { ...c, notes: [[], [], [], [[1, 0, 0, 1, 1, 1]]] },
  { ...c, notes: [[], [], [], [[1, 0, 0, 4, 1, 1, 1]]] }, { ...c, notes: [[], [], [], [[1, 0, 0, 1, 1, 0, 1]]] }, { ...c, notes: [[], [], [], [[9, 0, 0, 1, 1, 1, 1], [8, 0, 0, 1, 1, 1, 1]]] },
  { ...c, notes: [[], [], [], [['1', 0, 0, 1, 1, 1, 1]]] }, { ...c, chords: [[1]] }, { ...c, chords: 'C' }, { ...c, lyrics: [[1, 2]] }, { ...c, lyrics: [[1, 2.5, 'oi']] }];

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
  // Acordes, letra e batidas, também gesto por gesto, com notas no meio
  const texts = ['Primeira linha\nsegunda\u00a0 linha\r\n[Refrão]\nterceira', '[00:03.00]um\n[00:07.5]dois\n[00:07.55]três dois um\n[01:10]quatro', '', 'x'.repeat(230), Array.from({ length: 40 }, (_, i) => `verso ${i} da canção`).join('\n')];
  const tracks = [empty, { ...charts[0], lyrics: [[1000, 1500, 'antes'], [2500, 9000, 'depois']] }, ...charts.slice(1)].map(chart => {
    const d = new Desk(chart), steps = [], top = Math.min(chart.beats.at(-1), 60000);
    for (let i = 0; i < 900; i++) {
      const by = rnd(2) * 2 - 1, t = rnd(Math.min(d.end, 60 * 192) * 4) / 4, m = d.mode, names = ['C', 'G', 'Am', 'F#m7', 'Bb'];
      let s = rnd(12) ? [['spot', t, rnd(60)], ['spot', t, 40], ['walk', by], ['push', by], ['push', by], ['drag', t], ['drag', T.last(d.doc) ? rnd(d.end) : 0], ['drop'], ['undo'], ['redo'], ['div', [0, 1, 4, 16][rnd(4)]], ['ms', rnd(top)]][rnd(12)] : ['turn', rnd(4)];
      if (rnd(2) && m === 1) s = [['chord', names[rnd(5)], true], ['chord', names[rnd(5)], false], ['remove']][rnd(3)];
      if (rnd(2) && m === 2) s = [['verse', ['oi', 'uma  linha maior', '', texts[3]][rnd(4)], !!rnd(2)], ['mark', d.ms + rnd(3000) - 300], ['mark', rnd(top)], ['align', d.ms + rnd(800) - 400], ['bring', texts[rnd(5)], 2000], ['remove'], ['mute']][rnd(20) ? rnd(6) : 6];
      if (rnd(2) && m === 3) s = [['meter', 0], ['meter', 2 + rnd(5)], ['shift', by], ['twice'], ['half'], ['tempo', Array.from({ length: 3 + rnd(12) }, (_, k) => d.ms + k * 430 + rnd(50)), !!rnd(2)]][rnd(6)];
      if (rnd(3) && !m) s = [['tap', t, rnd(5), 30], ['grow', by], ['copy', 1 + rnd(3)], ['paste'], ['nudge', by, 0]][rnd(5)];
      if (!rnd(60)) s = ['saved'];
      let r = true;
      if (s[0] === 'div' || s[0] === 'ms') [, d[s[0]]] = s; else if (s[0] === 'saved') d.saved(d.out()); else if (s[0] === 'meter') r = d.meter(s[1] || undefined); else r = d[s[0]](...s.slice(1)) ?? true;
      steps.push([...s, { r, dirty: d.dirty, renoted: d.renoted, edits: d.edits.join(), mode: d.mode, ms: d.ms, at: d.shown.ms ?? d.ms, tick: d.tick, item: d.mode ? d.item : 0, per: d.mode === 3 ? d.per : 0 }, ...i % 9 ? [] : [structuredClone([d.doc.chords, d.doc.lyrics, d.doc.beats, d.doc.bars, d.doc.notes])]]);
    }
    const out = JSON.parse(JSON.stringify(d.out()));
    assert(E.check(out), 'faixas deixaram um arquivo que não se toca');
    return { chart, steps, out };
  });
  // Gravar tocando: apertos tortos, juntos, segurados e atropelados, em todas as grades, e o que fica na mesa
  const recs = [empty, ...charts].flatMap(chart => [0, 1, 2, 4, 8, 16].map(div => {
    const d = new Desk(chart), from = chart.beats[rnd(12)], hits = [];
    for (let t = from - 300; hits.length < 90; t += [30, 60, 110, 170, 250, 500, 900][rnd(7)] + rnd(40)) { hits.push([t, t + (rnd(4) ? 40 + rnd(200) : 300 + rnd(1500)), rnd(5)]); if (!rnd(4)) hits.push([t + rnd(70), t + 90, rnd(5)]); }
    d.pick(rnd(4));
    const notes = written(hits, chart.beats, div, from), laid = [false, true].map(mix => { const had = d.lay(notes, mix), did = d.drop(), out = [had, did, d.tick, d.lane, d.doc.notes[d.d]]; d.undo(); return out; });
    assert(notes.length > 20 && notes.every((n, i) => !i || n[0] - notes[i - 1][0] >= E.LEAST), `gravar em ${div}: ${notes.length}`);
    return { chart, div, from, hits, d: d.d, notes, laid };
  }));
  // Letras achadas na internet: as da mesma música, com os tempos antes, e nenhuma repetida
  const song = { title: 'Coco (Ao Vivo)', artist: 'Zé' }, hit = (duration, syncedLyrics, plainLyrics, trackName = 'côco', artistName = 'ZÉ') => ({ duration, syncedLyrics, plainLyrics, trackName, artistName });
  const reply = [hit(62.4, null, '\n Só texto \nfim'), hit(90, '[00:05.00]Longe', 'Longe'), hit(61, '[00:03.00]Perto\n[00:05]de casa', null), hit(60, '[00:03.00]Outra', '', 'Coco', 'Outro'), hit(59, '[00:03.00]Outra', '', 'Frevo'), hit(61, '[00:03.00]Perto\n[00:05]de casa', null),
    hit(60, 'sem tempo', '  '), hit(null, null, 'sem duração'), { duration: 60 }, null, hit(60, 'sem tempo', 'Mesma')], finds = found(reply, song, 60);
  assert.deepStrictEqual(finds.map(x => [x.synced, x.off, x.first, apart(x.off)]), [[true, 1, 'Perto', '1 s mais longa'], [true, 30, 'Longe', '30 s mais longa'], [false, 0, 'Mesma', 'mesma duração'], [false, 2, 'Só texto', '2 s mais longa']]);
  assert.deepStrictEqual([found({}, song, 60), found(null, song, 60), found(Array.from({ length: 9 }, (_, i) => hit(50 + i, null, `v${i}`)), song, 56.4).map(x => x.first)], [[], [], ['v6', 'v5', 'v7', 'v4']]);
  return { gen: GEN, finds: [song, reply, finds.map(x => [x.text, x.synced, x.off, x.first, apart(x.off)])], all, desks, tracks, recs, strings: [2, 3, 4, 5, 6].map(n => STRINGS[n]), check: [...charts, empty, ...BAD(charts[0])].map(c => [c, E.check(c)]) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`  ok   edição: ${check()}`);
  const s = script();
  assert.strictEqual(s.check.filter(c => !c[1]).length, 16);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(s));
}
