// Esteira de bateria (kit.js): a peça certa em cada dificuldade, os dois polegares e as mesmas regras. Com um caminho, grava a música e os roteiros para o KitCheck do Android.
import assert from 'node:assert';
import fs from 'node:fs';
import { Play } from '../web/js/game.js';
import { pieces, hands, fills, Strike } from '../web/js/kit.js';
import { RES, easier, rows, timeAt } from '../web/js/transcribe.js';

let seed = 41;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, K = 1, S = 2, H = 4, T = 8, C = 16;
/** Uma bateria como as que ear.js escreve: prato na virada de frase, bumbo e caixa com o chimbal em colcheias, e uma descida de tambores a cada oito compassos. */
function song(bpm, bars) {
  const beats = Array.from({ length: bars * 4 + 9 }, (_, i) => Math.round(2000 + i * 60000 / bpm)), set = new Map(), put = (bar, eighth, m) => set.set((4 + bar * 4) * RES + Math.round(eighth * RES / 2), m);
  for (let b = 0; b < bars; b++) {
    const roll = b % 8 === 7;
    for (let e = 0; e < 8; e++) {
      if (roll && e > 3) { put(b, e, e % 2 ? T | S : T); put(b, e + 0.5, e < 6 ? S : T); continue; }
      put(b, e, e === 0 ? K | (b % 4 ? H : C) : e === 2 || e === 6 ? S : e === 4 || e === 5 && b % 2 ? K | H : H);
    }
    if (b % 4 === 1) put(b, 3.5, K);
  }
  const expert = [...set].sort((a, b) => a[0] - b[0]).map(([t, m]) => [t, 0, m]), ms = beats, time = t => Math.round(timeAt(ms, t));
  return { v: 1, beats, bars: beats.map((_, i) => i).filter(i => i % 4 === 0), solos: [], notes: [...easier(expert, ms), expert].map(l => rows(l, expert.at(-1)[0], time)) };
}
export const chart = song(112, 32);
const real = new Map(chart.notes[3].map(n => [n[0], n[5]])), count = m => m.toString(2).replaceAll('0', '').length;
let wrong = 0;
for (let d = 0; d < 4; d++) {
  const m = pieces(chart.notes, d);
  m.forEach((v, i) => {
    const row = chart.notes[d][i], all = real.get(row[0]);
    assert(v && (v & all) === v, `dificuldade ${d}, nota ${i}: peça que não toca ali`);
    assert(count(v) === Math.min(count(all), [1, 2, 3, 5][d]), 'peças a menos');
    if ((row[5] & all) !== row[5]) wrong++;
  });
}
assert(wrong > 10, 'as pistas espremidas já diziam a peça: pieces() não precisava existir');
for (let m = 1; m < 32; m++) {                             // toda combinação cabe em dois polegares, sem peça inventada
  const [n] = hands([{ mask: m }]), left = count(n.mask & 6), right = count(n.mask & 24);
  assert(n.mask && (n.mask & m) === n.mask && left < 2 && right < 2 && left + right + (n.mask & 1) < 3 && n.worth === count(m), `combinação ${m}`);
}

// as viradas e quando o efeito dos pedais soa (#205)
const rolls = [3].map(d => fills(chart.notes[d].map((n, i) => ({ ms: n[0], mask: pieces(chart.notes, d)[i] }))))[0];
assert.strictEqual(rolls.length, 4, `uma virada a cada oito compassos: ${rolls.length}`);
assert.deepStrictEqual(fills([[0, 8], [100, 8], [200, 8], [350, 17]].map(([ms, mask]) => ({ ms, mask }))), [[0, 3]], 'a virada vai até a nota que a fecha');
assert.deepStrictEqual(fills([[0, 8], [100, 4], [200, 8], [900, 8], [1000, 2]].map(([ms, mask]) => ({ ms, mask }))), [], 'tambor solto não é virada');
{ const n = [0, 100, 200, 350].map((ms, i) => ({ ms, mask: i < 3 ? 8 : 17, st: 0 })), s = new Strike(n); s.step(0, n, 0); assert(!s.held);
  n.forEach((v, i) => { v.st = 1; s.step(v.ms, n, i + 1); assert(s.held && s.bend === (i === 3 ? 1 : 0)); }); s.step(1700, n, 4); assert(s.held && s.bend); s.step(1800, n, 4); assert(!s.held && !s.bend);
  n.forEach((v, i) => { v.st = i === 1 ? 2 : 1; }); const t = new Strike(n); t.step(350, n, 3); assert(t.held && !t.bend, 'virada com erro não ganha o eco'); t.step(700, n, 3); assert(!t.held); }

const out = [];
for (let d = 0; d < 4; d++) for (const touch of [null, { split: true, easy: true, moons: true }]) for (const mode of ['bom', 'ruim']) {
  const p = new Play(chart, d, 5, { kit: true, touch }), steps = [], want = [], fx = [], strike = new Strike(chart.notes[d].map((n, i) => ({ ms: n[0], mask: pieces(chart.notes, d)[i] }))), late = p.notes.map(() => mode === 'bom' ? rnd() * 100 - 50 : rnd() * 320 - 160), done = new Set();
  assert(p.notes.every(n => !n.sus && !n.pull && !n.moon && !n.to), 'bateria com seta, lua, slide ou nota longa');
  let held = 0, now = 0;
  for (let t = 1000; t < p.notes.at(-1).ms + 500; t += 10 + rnd() * 14) {
    let down = 0;
    p.notes.forEach((n, i) => { if (!done.has(i) && n.ms + late[i] <= t) { done.add(i); down |= n.mask; } });
    held = mode === 'bom' ? held | down : down;            // no bom, a mão nunca solta a peça: a nota repetida vale mesmo assim
    p.step(t, held, down); now = t;
    const star = rnd() < 0.01 ? 1 : 0;
    if (star) p.star();
    strike.step(t, p.notes, p.hits); fx.push((strike.held ? 1 : 0) + 2 * strike.bend);
    steps.push([t, held, down, star]);
    if (steps.length % 40 === 0) want.push([p.hits, p.misses, p.combo, p.score, p.rock, p.sp, p.mult]);
  }
  assert(p.failed || p.hits + p.misses === p.notes.length, `sobrou nota até ${now}`);
  if (mode === 'bom') assert(p.hits === p.notes.length, `sem soltar: ${p.hits} de ${p.notes.length}`);
  out.push({ diff: d, touch: !!touch, masks: p.notes.map(n => n.mask), steps, want, fx });
}
const main = process.argv[1]?.endsWith('kit_test.mjs');
if (main && process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ chart, runs: out }));
console.log(`  ok   bateria: a peça certa nas quatro dificuldades (${wrong} estavam trocadas de pista), dois polegares bastam, e repetir sem soltar vale`);
