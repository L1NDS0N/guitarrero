// Guitarra no braço (#169): a aula dos dedos e o toque, com mãos sintéticas lidas pelo leitor do jogo (tests/maos/braco.json). Nada aqui foi medido com gente.
import assert from 'node:assert';
import fs from 'node:fs';
import { Arm, Lesson, reach, sane } from '../web/js/arm.js';
const SEQ = JSON.parse(fs.readFileSync(new URL('./maos/braco.json', import.meta.url))), wide = 4 / 3, med = a => [...a].sort((x, y) => x - y)[a.length >> 1];

// 1. O toque em movimento, com um dedo de cada vez levantando do braço: aprende numa metade e é cobrado na outra
let all = 0, good = 0, wrong = 0;
const late = [];
for (const { notes, points, fps } of SEQ) for (const part of [0, 1]) {
  const half = points.length >> 1, study = k => k >= half !== !!part, on = (k, f) => notes.some(([a, s, h]) => s.includes(f) && k / fps >= a && k / fps < a + h), near = (k, f) => notes.some(([a, s, h]) => s.includes(f) && k / fps > a - 0.1 && k / fps < a + h + 0.12);
  const of = (f, w) => [0, 1].map(c => med(points.flatMap((p, k) => (p && study(k) && w(k, f) ? [reach(p, wide)[f][c]] : [])))), first = points.find(Boolean), arm = new Arm(4), hits = [];
  const known = { on: [0, 1, 2, 3].map(f => of(f, on)), off: [0, 1, 2, 3].map(f => of(f, (k, f) => !near(k, f))), tips: [[0.1, 0], [0.2, 0], [0.3, 0], [0.4, 0]], size: 0.3, hand: first[9], arm: null, wrist: null };
  if (known.on.flat().some(v => v === undefined)) continue;      // nesta metade um dos dedos não tocou
  arm.known = known;
  let was = 0;
  points.forEach((p, k) => { if (!study(k)) for (const e of arm.see(k / fps * 1000, [p], wide).events) { for (let l = 0; l < 4; l++) if (e.held & ~was & 1 << l) hits.push([e.t, l]); was = e.held; } });
  const used = new Set();
  for (const [at, fingers] of notes) if (at * fps >= half === !!part) for (const f of fingers) {
    const i = hits.findIndex(([t, l], i) => !used.has(i) && l === f && Math.abs(t - at * 1000) <= 110);
    all++; if (i >= 0) { used.add(i); good++; late.push(hits[i][0] - at * 1000); }
  }
  wrong += hits.length - used.size;
}
assert(good >= all * 0.9 && wrong <= all * 0.1 && Math.abs(med(late)) < 30, `toque: ${good} de ${all}, ${wrong} falsos, ${med(late)} ms`);

// 2. A aula, e depois a partida: uma mão inventada a partir de uma leitura de verdade, com ruído, andando e girando
const BASE = SEQ[0].points.find(Boolean), TIP = [8, 12, 16, 20];
let seed = 7;
const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - 0.5) * 0.004;
/** up: os dedos no ar; dx, dy, turn: o quanto a mão andou e girou; flip: a outra mão. */
const hand = (up, { dx = 0, dy = 0, turn = 0, flip = false } = {}) => BASE.map((p, i) => {
  let [x, y] = p;
  if (i > 4) { const f = (i - 5) >> 2, n = (i - 5) % 4, b = BASE[5 + f * 4]; if (up.includes(f) && n) { x += (b[0] - x) * 0.22 * n; y += (b[1] - y) * 0.22 * n; } }
  const a = (x - BASE[0][0]) * wide, b = y - BASE[0][1], c = Math.cos(turn), s = Math.sin(turn);
  x = BASE[0][0] + (a * c - b * s) / wide + dx + noise(); y = BASE[0][1] + a * s + b * c + dy + noise();
  return [flip ? 1 - x : x, y];
});
const ALL = [0, 1, 2, 3], other = { dx: 0.3, dy: -0.55 };
for (const flip of [false, true]) for (const eye of [0, 1]) {
  const lesson = new Lesson(0), see = (up, o = {}) => { const two = [hand(up, { flip, ...o }), hand(ALL, { flip, ...other })]; return eye ? two.reverse() : two; };
  let t = 0;
  for (; lesson.step === 0 && t < 9000; t += 33) lesson.put(t, see([]), wide);
  assert(lesson.step === 1 && t > 2500 && t < 4000, `a primeira pose saiu em ${t} ms`);
  for (let i = 0; i < 60; i++, t += 33) lesson.put(t, see([]), wide);
  assert(!lesson.known, 'sem levantar os dedos não acaba');
  for (let i = 0; i < 40; i++, t += 33) lesson.put(t, see([0, 1, 2]), wide);
  assert(!lesson.known && lesson.weak === 3, `o dedo que não levantou: ${lesson.weak}`);
  for (; !lesson.known && t < 20000; t += 33) lesson.put(t, see(ALL), wide);
  const known = sane(JSON.parse(JSON.stringify(lesson.known)));
  assert(known?.arm, 'a aula acaba, e o que se guarda volta igual');
  for (const lanes of [2, 3, 4, 5]) {
    const arm = new Arm(lanes), n = Math.min(4, lanes);
    arm.known = known;
    const spots = arm.spots();
    assert(spots.length === n && spots.every((s, i) => !i || s[0] > spots[i - 1][0]), 'as cores vão da esquerda para a direita, para canhoto e destro');
    let held = 0, at = 1e5;
    const go = (up, o, times = 4) => { for (let i = 0; i < times; i++, at += 33) for (const e of arm.see(at, see(up, o), wide).events) held = e.held; return held; };
    assert.strictEqual(go(ALL), 0, 'no ar, nada');
    for (let l = 0; l < n; l++) for (const o of [{}, { dx: 0.05, dy: 0.03 }, { turn: 0.15 }]) {
      const f = arm.order[l];
      assert.strictEqual(go(ALL.filter(x => x !== f), o), 1 << l, `cor ${l} com a mão em ${JSON.stringify(o)}`);
      assert.strictEqual(go(ALL, o), 0, 'levantou, soltou');
    }
    assert.strictEqual(go(ALL.filter(x => x !== arm.order[0] && x !== arm.order[1])), 3, 'duas cores juntas');
    go(ALL); go(ALL.filter(x => x !== arm.order[0]), {}, 1);
    assert.strictEqual(go(ALL), 0, 'um tremor de uma imagem não toca');
    go(ALL.filter(x => x !== arm.order[0]));
    for (let i = 0; i < 8; i++, at += 33) for (const e of arm.see(at, eye ? [hand(ALL, { flip, ...other }), null] : [null, hand(ALL, { flip, ...other })], wide).events) held = e.held;
    assert.strictEqual(held, 0, 'a mão sumiu: solta');
  }
}
assert(![null, {}, { on: 1 }, { on: [[0, 0]], off: [], tips: [] }].some(sane), 'guardado estragado não vale');
console.log(`guitarra no braço: ${good} de ${all} toques e ${wrong} falsos com mãos sintéticas, no meio ${med(late).toFixed(0)} ms; aula e cores certas para canhoto e destro, em 2 a 5 cordas`);
