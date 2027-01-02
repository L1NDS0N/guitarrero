// Guitarra no braço (#169): a aula dos dedos e o toque, com mãos sintéticas lidas pelo leitor do jogo (tests/maos/braco.json). Nada aqui foi medido com gente.
import assert from 'node:assert';
import fs from 'node:fs';
import { Arm, Lesson, reach, sane, sizeOf } from '../web/js/arm.js';
import { drawBands } from '../web/js/armview.js';
const SEQ = JSON.parse(fs.readFileSync(new URL('./maos/braco.json', import.meta.url))), wide = 4 / 3, ALL = [0, 1, 2, 3], med = a => [...a].sort((x, y) => x - y)[a.length >> 1];

// 1. O toque em movimento, com um dedo de cada vez levantando do braço, em cada velocidade de leitura. Com a aula, aprende numa metade e é cobrado na outra; sem ela, só sabe o jeito pousado
const RATES = [[30, 0.9, 0.85], [15, 0.9, 0.85], [10, 0.8, 0.8], [8, 0.75, 0.75], [6, 0, 0], [4, 0, 0]], told = [];
/** A mão p levada para cima da mão r, só por andar, girar e crescer. */
const laid = (p, r) => { const H = [0, 5, 9, 13, 17], c = q => H.reduce((s, i) => [s[0] + q[i][0] * wide / 5, s[1] + q[i][1] / 5], [0, 0]), a = c(p), b = c(r); let u = 0, v = 0, n = 0; for (const i of H) { const x = p[i][0] * wide - a[0], y = p[i][1] - a[1], X = r[i][0] * wide - b[0], Y = r[i][1] - b[1]; u += x * X + y * Y; v += x * Y - y * X; n += x * x + y * y; } return p.map(q => { const x = q[0] * wide - a[0], y = q[1] - a[1]; return [((x * u - y * v) / n + b[0]) / wide, (x * v + y * u) / n + b[1]]; }); };
const try_ = (rate, taught) => {
  let all = 0, good = 0, wrong = 0;
  const late = [];
  for (const { notes, points, fps } of SEQ) for (const part of [0, 1]) for (const phase of rate < fps ? [0, 0.33, 0.66] : [0]) {
    const half = points.length >> 1, study = k => k >= half !== !!part, on = (k, f) => notes.some(([a, s, h]) => s.includes(f) && k / fps >= a && k / fps < a + h), near = (k, f) => notes.some(([a, s, h]) => s.includes(f) && k / fps > a - 0.1 && k / fps < a + h + 0.1);
    const all21 = l => l[0].map((_, i) => [0, 1].map(c => med(l.map(p => p[i][c])))), mine = points.filter((p, k) => p && study(k)), base = all21(mine), fits = points.map(p => p && laid(p, base));
    const taken = (f, w) => fits.filter((p, k) => p && study(k) && w(k, f)), pose = base.map(q => [...q]);
    if (ALL.some(f => !taken(f, on).length)) continue;      // nesta metade um dos dedos não tocou
    for (const f of ALL) { const m = all21(taken(f, on)); for (let i = f * 4 + 5; i < f * 4 + 9; i++) pose[i] = m[i]; }      // o jeito pousado: cada dedo como estava quando tocou
    const arm = new Arm(4), hits = [], off = ALL.map(f => reach(all21(taken(f, (k, f) => !near(k, f))), pose, wide)[f]);
    arm.known = { pose, off: taught ? off : null }; arm.free.fill(true);
    let was = 0, due = phase / rate;
    points.forEach((p, k) => {
      if (study(k) || k / fps < due - 1e-6) return;
      due = Math.max(due, k / fps - 1 / rate) + 1 / rate;
      for (const e of arm.see(k / fps * 1000, [p, undefined], wide).events) { for (const l of ALL) if (e.held & ~was & 1 << l) hits.push([e.t, arm.order[l]]); was = e.held; }
    });
    const used = new Set();
    for (const [at, fingers] of notes) if (at * fps >= half === !!part) for (const f of fingers) {
      const i = hits.findIndex(([t, l], i) => !used.has(i) && l === f && Math.abs(t - at * 1000) <= 110);
      all++; if (i >= 0) { used.add(i); good++; late.push(hits[i][0] - at * 1000); }
    }
    wrong += hits.length - used.size;
  }
  return { good: good / all, wrong: wrong / all, late: med(late) };
};
for (const [rate, a, b] of RATES) {
  if (process.env.VER) { console.log(rate, JSON.stringify([try_(rate, true), try_(rate, false)])); continue; }
  const x = try_(rate, true), y = try_(rate, false), say = q => `${Math.round(q.good * 100)}%, ${Math.round(q.wrong * 100)}% de falsos`;
  told.push(`${rate}/s: ${say(x)} com a aula; ${say(y)} sem ela`);
  assert(x.good >= a && y.good >= b && x.wrong <= 0.15 && y.wrong <= 0.15 && Math.abs(x.late) < 40 && Math.abs(y.late) < 40, `toque a ${rate} leituras por segundo: ${JSON.stringify([x, y])}`);
}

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
/** Um jeito pousado que não é o da pessoa: as pontas noutro lugar. */
const crooked = pose => pose.map((q, i) => (TIP.includes(i) ? [q[0] + 0.25, q[1] + 0.1] : q));
/** A mão do braço que atravessa a tela: os dedos dela para a direita, e o antebraço, para a esquerda, por baixo das pontas da outra. */
const across = flip => {
  const c = k => TIP.reduce((s, i) => s + BASE[i][k] / 4, 0), m = [5, 9, 13, 17].reduce((s, i) => [s[0] + BASE[i][0] / 4, s[1] + BASE[i][1] / 4], [0, 0]), x = (m[0] - BASE[0][0]) * wide, y = m[1] - BASE[0][1], n = Math.hypot(x, y);
  return BASE.map(p => { const a = (p[0] - BASE[0][0]) * wide, b = p[1] - BASE[0][1], q = c(0) + ((a * x + b * y) / n + n) / wide + noise(); return [flip ? 1 - q : q, c(1) + (b * x - a * y) / n + noise()]; });
};
for (const flip of [false, true]) for (const eye of [0, 1]) {
  const lesson = new Lesson(0), see = (up, o = {}) => { const two = [hand(up, { flip, ...o }), across(flip)]; return eye ? two.reverse() : two; };
  let t = 0;
  for (; lesson.step === 0 && t < 9000; t += 33) lesson.put(t, see([]), wide);
  assert(lesson.step === 1 && t > 2500 && t < 4000, `a primeira pose saiu em ${t} ms`);
  for (let i = 0; i < 60; i++, t += 33) lesson.put(t, see([]), wide);
  assert(!lesson.known, 'sem levantar os dedos não acaba');
  for (let i = 0; i < 40; i++, t += 33) lesson.put(t, see([0, 1, 2]), wide);
  assert(!lesson.known && lesson.weak === 3, `o dedo que não levantou: ${lesson.weak}`);
  for (; !lesson.known && t < 20000; t += 33) lesson.put(t, see(ALL), wide);
  const known = sane(JSON.parse(JSON.stringify(lesson.known)));
  assert(known?.off && known.pose.length === 21, 'a aula acaba, e o que se guarda volta igual');
  for (const lanes of [2, 3, 4, 5]) {
    const arm = new Arm(lanes), n = Math.min(4, lanes);
    arm.known = known;
    const { spots } = arm.bands(wide);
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
    for (let i = 0; i < 8; i++, at += 33) for (const e of arm.see(at, eye ? [across(flip), null] : [null, across(flip)], wide).events) held = e.held;
    assert.strictEqual(held, 0, 'a mão sumiu: solta');
  }
}

// 3. Num celular lento a aula acaba, e sem aula nenhuma basta pousar os dedos (#169: a 8 leituras por segundo ela nunca acabava, e Tocar voltava sempre para a câmera)
for (const fps of [4, 6, 8, 10, 15, 30]) for (const flip of [false, true]) {
  const step = 1000 / fps, two = (up, o = {}) => [hand(up, { flip, ...o }), across(flip)], lesson = new Lesson(0);
  let t = 0;
  for (; !lesson.known && t < 15000; t += step) lesson.put(t, two(lesson.step ? ALL : []), wide);
  assert(lesson.known, `a aula acaba a ${fps} leituras por segundo`);
  const arm = new Arm(4);
  arm.see(0, [null, across(flip)], wide);
  assert(arm.bands(wide)?.spots.length === 4 && !arm.known, 'só com o braço à vista as cores já aparecem');
  let held = 0, at = 0;
  const go = (up, n = 4, o) => { for (let i = 0; i < n; i++, at += step) for (const e of arm.see(at, two(up, o), wide).events) held = e.held; return held; };
  go([], 5 * fps, { dy: 0.7 });
  assert(!arm.known, 'dedos longe do braço não ensinam nada');
  go([], 2 * fps);
  assert(arm.rested && held === 0, `os dedos pousados bastam a ${fps}/s, e pousar para aprender não toca`);
  go(ALL);
  for (const f of ALL) { assert.strictEqual(go(ALL.filter(x => x !== f)), 1 << arm.order.indexOf(f), `sem aula, o dedo ${f} a ${fps}/s`); assert.strictEqual(go(ALL), 0, 'levantou, soltou'); }
  const mine = arm.known;
  arm.reset(); go(ALL, 14 * fps);
  assert.strictEqual(arm.known, mine, 'o que já valeu um toque fica, mesmo num trecho longo sem notas');
  arm.reset(); go(ALL, 14 * fps);
  assert(arm.known, 'na introdução, sem tocar, o jeito pousado não se perde');
  arm.known = { ...mine, pose: crooked(mine.pose) }; arm.reset();
  for (let i = 0; i < 20 && arm.known; i++) go(i % 2 ? ALL : [], 1);
  assert(!arm.known, 'os dedos se mexem e nada vale: aprende de novo');
}
// 4. Como é no celular (#293): a mão do braço, fechada e de costas, não é vista, e a que toca aparece com a palma encurtada, o que fazia a leitura tremer o triplo
const flat = (p, shake) => p.map(([x, y], i) => { const k = i && (i - 1) % 4 === 0 || !i ? 0.55 : 1, b = BASE[i < 5 ? 0 : ((i - 5) >> 2) * 4 + 5]; return [x + noise() * shake, (k < 1 ? y : p[i < 5 ? 0 : ((i - 5) >> 2) * 4 + 5][1] + y - p[i < 5 ? 0 : ((i - 5) >> 2) * 4 + 5][1]) + (i < 5 ? 0 : (BASE[0][1] - b[1]) * 0.45) + noise() * shake]; });
for (const fps of [6, 10, 15]) for (const shake of [0, 2]) for (const lanes of [2, 4, 5]) {
  const arm = new Arm(lanes), step = 1000 / fps;
  let t = 0, held = 0;
  const go = (up, n = 4, o) => { for (let i = 0; i < n; i++, t += step) for (const e of arm.see(t, [flat(hand(up, o), shake), null], wide).events) held = e.held; return held; };
  go([], 1); assert(arm.bands(wide).spots.length === Math.min(4, lanes), 'as cores já aparecem embaixo dos dedos');
  go([], 2 * fps); assert(arm.rested, `só com a mão que toca, aprende a ${fps}/s`);
  go(ALL);
  for (const o of [{}, { dx: 0.06, dy: 0.04 }]) for (const f of arm.order) { assert.strictEqual(go(ALL.filter(x => x !== f), 4, o), 1 << arm.order.indexOf(f), `dedo ${f} a ${fps}/s, tremor ${shake}`); assert.strictEqual(go(ALL, 4, o), 0, 'levantou, soltou'); }
  const b = arm.bands(wide), p = flat(hand([], { dx: 0.06, dy: 0.04 }), 0);
  arm.order.forEach((f, l) => assert(Math.hypot((b.spots[l][0] - p[TIP[f]][0]) * wide, b.spots[l][1] - p[TIP[f]][1]) < sizeOf(p, wide) * 0.25, `a cor ${l} anda com a mão`));
}
{ // a mão aberta do braço aparece primeiro, e é ela que se aprende; quando a que toca chega, troca
  const arm = new Arm(4);
  let t = 0, held = 0;
  const go = (two, n) => { for (let i = 0; i < n; i++, t += 100) for (const e of arm.see(t, two(), wide).events) held = e.held; };
  go(() => [null, across(false)], 20); assert(arm.known, 'mão aberta e parada');
  go(() => [hand([]), across(false)], 20); assert(arm.known && arm.side[0].plays, 'passa a valer a que tem os dedos no braço');
  const p = hand([]); assert(TIP.every(i => Math.hypot(arm.known.pose[i][0] - p[i][0], arm.known.pose[i][1] - p[i][1]) < 0.03), 'e o jeito aprendido é o dela, não o da outra');
  go(() => [hand(ALL), across(false)], 4); go(() => [hand([1, 2, 3]), across(false)], 4);
  assert.strictEqual(held, 1 << arm.order.indexOf(0), 'e os toques são dela');
}
{ // o desenho: faixa nenhuma sai ao contrário, com o braço em pé, virado ou com um dedo fora da ordem
  const wide = [], pen = new Proxy({}, { get: (o, k) => (k === 'arc' ? (x, y, r) => wide.push(r) : o[k] ?? (() => {})), set: (o, k, v) => { if (k === 'lineWidth') wide.push(v); o[k] = v; return true; } });
  for (const s of [[[0, 0], [10, 5], [20, 9], [30, 14]], [[10, 90], [11, 60], [12, 30], [13, 0]], [[30, 0], [20, 1], [10, 2], [0, 3]], [[0, 0], [20, 30], [18, -20], [40, 5]], [[5, 5], [5, 5]]]) drawBands(pen, s, 20, 1, () => '#fff');
  assert(wide.length > 20 && wide.every(v => v > 0), 'larguras das faixas');
}
// O roteiro que Arm.java repete (ArmCheck): uma mão por notícia, como no leitor nativo, com e sem a aula
if (process.argv[2]) {
  const cut = p => p && p.map(q => q.map(v => Math.round(v * 1e4) / 1e4)), all = [];
  let known = null;
  for (let n = 0; n < 24; n++) {
    const flip = !!(n & 1), fps = [4, 8, 15, 30][n >> 1 & 3], arm = new Arm(2 + n % 4), steps = [], was = known && n % 3 === 1 ? { pose: known.pose, off: reach(known.pose, known.pose, wide).map(([a, b]) => [a * 0.8, b * 0.8]) } : n % 8 === 6 ? { pose: crooked(known.pose), off: null } : null;
    arm.known = structuredClone(was);
    let up = [];
    for (let i = 0; i < 40 + fps * 5; i++) {
      const t = i * 1000 / fps, k = i & 1, plays = k === (n >> 2 & 1), gone = i % 47 > 41;
      if (i > 2 * fps && i % 5 < 2) up = ALL.filter(() => noise() > -0.0008);
      const p = cut(gone ? null : plays ? hand(up, { flip, dx: Math.sin(i / 20) * 0.03 }) : across(flip)), b = (arm.see(t, k ? [undefined, p] : [p], wide)), x = arm.bands(wide);
      steps.push([t, k, p, b.events.map(e => [e.t, e.held]), x && [x.spots, x.size], arm.known ? 1 : 0, arm.side.map(s => (s.plays ? 1 : 0))]);
    }
    if (arm.rested) known = structuredClone(arm.known);
    all.push([arm.lanes, was, steps]);
  }
  assert(all.flatMap(a => a[2]).filter(s => s[3].length).length > 200 && known, 'roteiro sem toques');
  // A aula, uma mão por notícia: quem levanta todos, quem esquece um dedo e quem mostra uma mão só
  const lessons = [];
  for (let n = 0; n < 12; n++) {
    const flip = !!(n & 1), fps = [4, 8, 15][n % 3], l = new Lesson(50), steps = [];
    for (let i = 0; i < fps * 24; i++) {
      const t = 50 + i * 500 / fps, k = i & 1, plays = k === (n >> 2 & 1), up = !l.step ? [] : n % 4 === 2 && t < 7000 ? ALL.slice(1) : ALL;
      const p = cut(plays ? hand(up, { flip }) : n % 5 === 4 ? null : across(flip));
      steps.push([t, k, p, l.put(t, k ? [undefined, p] : [p], wide), l.step, l.weak]);
      if (l.known) break;
    }
    assert(l.known, `aula ${n} do roteiro`);
    lessons.push([steps, l.known]);
  }
  assert(lessons.some(l => l[0].some(s => s[5] >= 0)) && lessons.length === 12, 'aula com dedo esquecido');
  fs.writeFileSync(process.argv[2], JSON.stringify({ wide, all, lessons }));
}
assert(![null, {}, { on: 1 }, { on: [[0, 0]], off: [], tips: [] }].some(sane), 'guardado estragado não vale');
console.log(`guitarra no braço, com mãos sintéticas: ${told.join('; ')}. Aula e cores certas de 4 a 30 leituras por segundo, para canhoto e destro`);
