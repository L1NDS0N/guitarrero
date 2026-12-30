// O treino dos gestos (#148): quem faz certo passa, cada erro diz a frase dele, e o roteiro que Drill.java repete. node tests/drill_test.mjs [saida.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { Drill, strokes, stumbles, advise, SEE, CALM, TEMPO, OVER, MANY } from '../web/js/drill.js';
import { bend, spin } from '../web/js/thumbs.js';
import { wayOf } from '../web/js/moons.js';

const T = JSON.parse(fs.readFileSync(new URL('../shared/treino.json', import.meta.url))), W = T.why, by = id => T.lessons.find(l => l.id === id), drills = T.lessons.filter(l => !l.open), out = [];
for (const l of drills) for (const list of [l.see, l.one, l.run]) for (const [i, [ms, sus, m, kind]] of (list ?? []).entries()) {
  const next = list[i + 1];
  assert(m > 0 && m < 16 && (!next || ms + sus <= next[0]), `${l.id}: nota ${i}`);
  if (kind === 'p') assert((list[i - 1][2] & m) === m && list[i - 1][2] !== m, `${l.id}: a que fica já vem apertada`);
  if (kind === 's') assert(Math.abs(Math.log2(m) - Math.log2(list[i - 1][2])) === 1, `${l.id}: escorrega para o vizinho`);
}

/** Uma pessoa: segue os polegares, com o estrago pedido. bad(traço) -> traço mudado, ou null para não fazer. */
class Person {
  constructor(bad = s => s) { this.bad = bad; this.set = null; }
  act(d, step) {
    if (d.rest || d.over || d.stage === SEE) { this.set = null; return [0, 0, 0, 0, false]; }
    if (this.set !== d.play) { this.set = d.play; this.list = strokes(d.play.notes).map(this.bad).filter(Boolean); this.was = d.now; this.t = d.now; }
    const g = d.gate, was = this.t;                          // com o relógio parado, a pessoa segue no tempo dela
    this.t = g ? Math.max(this.t, d.now) + step * 0.7 : Math.max(this.t, d.now);
    let held = 0, down = 0, sw = 0;
    for (const s of this.list) {
      const f = t => (t - s.from) / (s.moon ? 700 : 200), k = t => bend((t - s.a) / (s.b - s.a));
      if (this.t < s.from || was >= s.till) continue;
      if (was < s.from) down |= 1 << s.l;
      if (this.t >= s.till) continue;
      held |= 1 << (s.to !== undefined && k(this.t) > 0.9 ? s.to : s.l);
      if (s.to !== undefined && k(this.t) > 0.9 && k(was) <= 0.9) sw |= 1 << 12 + s.to;
      if (s.dir && f(was) < 1 && f(this.t) >= 1) sw |= 1 << s.side * 4 + s.dir - 1;
      if (s.moon && f(was) < 1 && f(this.t) >= 1) sw |= spin(s.side, wayOf(s.arc) > 0 ? s.moon : s.moon << 2);
    }
    return [held | down, down, sw, held ? Math.sin(d.clock / 200) : 0, d.lesson.act === 'star' && d.now >= 1900];
  }
}
/** Joga até a etapa pedida, ou até a primeira queixa. */
function run(lesson, who, { from = SEE, till = OVER, says = null, max = 6000, step = 16, seed = 0 } = {}) {
  const d = new Drill(T, lesson), said = [], rec = { id: lesson.id, from, steps: [], want: [] };
  let x = seed * 7919 + 3;
  const rnd = () => (x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  if (from) d.jump(from);
  for (let i = 0; i < max && d.stage < till; i++) {
    const dt = seed ? 6 + Math.round(rnd() * 30) : step, a = who.act(d, dt);
    d.tick(dt, ...a);
    if (d.bad && said.at(-1) !== d.bad) said.push(d.bad);
    rec.steps.push([dt, a[0], a[1], a[2], a[3], a[4] ? 1 : 0]);
    if (i % 7 === 0) { const h = d.hands(), f = d.phone; rec.want.push([d.stage, d.now, d.wait, d.rest, d.done, d.group, d.slow, d.play.hits, d.play.misses, d.says, d.bad, h.map(p => p && [p.l, p.to, p.k, +p.down, p.off, p.dir, p.drag, p.turn, p.arc]), f && [f.shake, f.lean], d.curl[0], d.curl[1]]); }
    if (says && d.bad === says) break;
  }
  out.push(rec);
  return { d, said };
}

for (const l of drills) {                                    // só olhar: a demonstração sai certa, no mesmo julgamento da partida
  const { d } = run(l, { act: () => [0, 0, 0, 0, false] }, { till: CALM });
  assert.strictEqual(d.stage, CALM, `${l.id}: a demonstração não acaba`);
  const s = new Drill(T, l); while (!s.rest) s.tick(16);
  assert(s.play.misses === 0 && s.play.hits === s.play.notes.length && s.play.combo === s.play.notes.length && !s.bad, `${l.id}: a demonstração erra: ${s.play.hits}/${s.play.notes.length}`);
  for (const seed of [0, 1, 2, 3]) {                         // certo do começo ao fim, em aparelho lento ou não
    const { d, said } = run(l, new Person(), { seed });
    assert(d.over, `${l.id}: quem faz certo não passa; ficou em ${d.stage}, ${said}`);
    assert(said.every(t => t.startsWith('Isso!')), `${l.id}: reclamou de quem fez certo: ${said}`);
  }
}
// com calma, o relógio espera quem não faz nada
for (const l of drills) { const { d } = run(l, { act: () => [0, 0, 0, 0, false] }, { from: CALM, till: TEMPO, max: 1500 }); assert(d.stage === CALM && !d.bad && (d.wait > 5000 || l.act === 'star'), `${l.id}: não esperou: ${d.wait} ${d.bad}`); }

const a = s => s.from < 3000, cut = (s, by) => ({ ...s, till: s.till + by });
const CASES = [                                              // lição, etapa, estrago, frase
  ['hammer', CALM, s => (a(s) ? { ...s, till: s.from + 500 } : s), W.hammerCut], ['hammer', TEMPO, s => ({ ...s, till: Math.min(s.till, s.from + 150) }), W.hammerCut],
  ['hammer', TEMPO, s => (s.from % 2000 === 900 ? null : s), W.hammerMiss], ['hammer', TEMPO, s => (s.from % 2000 === 500 ? null : s), W.hold],
  ['hammer', TEMPO, s => (s.from % 2000 === 900 ? { ...s, from: s.from - 200 } : s), W.hammerEarly], ['hammer', TEMPO, s => ({ ...s, from: s.from - 300, till: s.till - 300 }), W.early], ['hammer', TEMPO, s => ({ ...s, from: s.from + 220, till: s.till + 220 }), W.late],
  ['pull', CALM, s => (s.till === 3900 ? cut(s, -600) : s), W.pullEarly], ['pull', CALM, s => (s.till === 3900 ? cut(s, 5000) : { ...s, till: 3000 }), W.pullWrong], ['pull', TEMPO, s => ({ ...s, till: s.from + 200 }), W.pullBoth],
  ['pull', TEMPO, s => cut(s, 900), W.pullMiss], ['pull', TEMPO, s => (s.side ? null : s), W.one], ['pull', TEMPO, () => null, W.both],
  ['slide', CALM, s => ({ ...s, till: s.from + 400 }), W.slideCut], ['slide', TEMPO, s => ({ ...s, a: s.a + 9000, b: s.b + 9000 }), W.slideMiss], ['slide', TEMPO, s => ({ ...s, a: s.a - 300, b: s.b - 300, till: s.b - 160 }), W.slideEnd],
  ['arrows', CALM, s => ({ ...s, till: s.from + 60 }), W.dragNone], ['arrows', CALM, s => ({ ...s, dir: s.dir === 1 ? 3 : 1 }), W.dragWay.replace('@', 'a direita')], ['arrows', TEMPO, s => ({ ...s, dir: 0, till: s.from + 900 }), W.dragLate],
  ['half', CALM, s => ({ ...s, till: s.from + 200 }), W.moonCut], ['half', TEMPO, s => ({ ...s, moon: 0, till: s.from + 1500 }), W.moonLate], ['full', CALM, s => ({ ...s, moon: 1 }), W.moonCut],
  ['half', CALM, s => ({ ...s, arc: s.arc % 2 ? s.arc + 1 : s.arc - 1, till: s.from + 1500 }), W.moonWay], ['twin', CALM, s => (s.side ? { ...s, till: s.from + 200 } : s), W.moonCut], ['twin', TEMPO, s => (s.side ? { ...s, moon: 0, till: s.from + 1500 } : s), W.moonLate], ['twin', TEMPO, s => (s.side ? null : s), W.one],
  ['sway', CALM, s => ({ ...s, till: s.from + 300 }), W.swayCut], ['pins', TEMPO, () => null, W.press], ['pins', TEMPO, s => ({ ...s, l: s.l ^ 1 }), W.other], ['up', TEMPO, () => null, W.press],
];
CASES.forEach(([id, from, bad, says], i) => { const { said } = run(by(id), new Person(bad), { from, says, seed: i % 3, max: 3000 }); assert(said.includes(says), `${id}, etapa ${from}: esperava "${says}", disse ${JSON.stringify(said)}`); });
{                                                            // nota longa sem inclinar
  const still = new Person(), act = still.act.bind(still); still.act = (d, s) => { const r = act(d, s); r[3] = 0; return r; };
  assert(run(by('sway'), still, { from: TEMPO, says: W.swayNone }).said.includes(W.swayNone));
}
{                                                            // com calma, outro botão só avisa; e a seta que falhou recomeça dela
  const d = new Drill(T, by('hammer')); d.jump(CALM); while (!d.gate) d.tick(16);
  d.tick(16, 8, 8); assert(d.bad === T.wrong && !d.rest, d.bad); d.tick(16, 2, 2); assert.strictEqual(d.play.notes[0].st, 1);
  const e = new Drill(T, by('arrows')), w = new Person(s => (s.dir === 2 && s.side ? null : s)); e.jump(CALM);
  for (let i = 0; i < 700 && e.group === 0; i++) { if (e.gate && e.done === 1) { e.tick(16, 4, 4); e.tick(16, 0); } else e.tick(16, ...w.act(e, 16)); }
  while (e.rest) e.tick(16);
  assert(e.group === 1 && e.skip === 1 && e.play.notes.length === 4 && e.play.notes[0].pull[1] === 2, `recomeça na seta que falhou: ${e.group} ${e.skip}`);
}
{                                                            // não saiu no tempo: de novo, mais devagar, até passar
  const { d } = run(by('hammer'), new Person(() => null), { from: TEMPO, max: 2400 });
  assert(d.stage === TEMPO && d.slow === 2, `mais devagar: ${d.slow}`);
}
{                                                            // convite do resultado
  const miss = (k, o) => Array.from({ length: k }, () => ({ st: 2, ...o })), hit = { st: 1 }, notes = [...miss(3, { from: hit, tie: 1 }), ...miss(4, { from: hit }), ...miss(9, { pull: [1, 0], soft: true }), ...miss(9, { from: { st: 2 }, tie: 2 }), ...miss(2, { moon: 2, turn: [5, 0] }), ...miss(1, { moon: 1, turn: [5, 6] }), ...miss(30, {})];
  assert.deepStrictEqual(stumbles(notes), { hammer: 3, slide: 4, full: 2, twin: 1 });
  assert.strictEqual(advise(notes, T.lessons, [], () => true).id, 'slide'); assert.strictEqual(advise(notes, T.lessons, ['slide'], () => true).id, 'hammer');
  assert.strictEqual(advise(notes, T.lessons, [], k => k !== 'slide').id, 'hammer', 'gesto desligado não é oferecido');
  assert.strictEqual(advise(notes.slice(1), T.lessons, ['slide'], () => true), null, `menos de ${MANY}`);
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out));
console.log(`  ok   treino: ${drills.length} lições, quem faz certo passa, e ${CASES.length + 1} erros dizem a frase certa`);
