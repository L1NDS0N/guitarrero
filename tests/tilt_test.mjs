// Gestos (#44): séries de acelerômetro sintéticas na web, e o roteiro que Tilt.java repete.
//   node tests/tilt_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Tilt, sway, upright, OFF, LIGHT, NORMAL, STRONG, FIRM, EASY, LOOSE } from '../web/js/tilt.js';
import { ready, quiver } from '../web/js/cue.js';

const G = 9.81, rad = Math.PI / 180;
let seed = 21;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, runs = [];

/** Um aparelho na mão. lay: quanto está deitado (0 em pé, 90 no colo); roll(t): inclinado para a direita, em graus; push(t): [x, y, z] a mais. */
function hold({ sense = NORMAL, lithe = LOOSE, hz = 50, ms = 6000, lay = 40, roll = () => 0, push = () => [0, 0, 0], held = () => false, taken = () => false, stick = () => [0, 0], arrow = () => 0 }) {
  const m = new Tilt(), steps = [], want = [];
  let shakes = 0, most = 0, least = 0, at = 1000, key = 0, frame = 0;
  m.sense = sense; m.lithe = lithe;
  for (; at < 1000 + ms; at += 1000 / hz * (0.9 + rnd() * 0.2)) {
    const t = at - 1000, r = roll(t) * rad, l = lay * rad, p = push(t), n = () => (rnd() - 0.5) * 0.3;
    const a = [-G * Math.sin(r) + p[0] + n(), G * Math.cos(r) * Math.cos(l) + p[1] + n(), G * Math.cos(r) * Math.sin(l) + p[2] + n()].map(Math.fround);
    const [x, y] = stick(t).map(Math.fround), k = arrow(t), row = [at, ...a, +!!held(t), +!!taken(t), x, y, k];
    m.move(...a, at);
    m.stick(1, x, y);
    if (k !== key) { if (key) m.arrow(key, false); if (k) m.arrow(k, true); key = k; }
    const shook = m.take(), b = m.step(at, held(t), taken(t));
    shakes += shook; most = Math.max(most, b); least = Math.min(least, b);
    steps.push(row);
    if (shook || ++frame % 10 === 0) want.push([steps.length - 1, +shook, b, sway(b, at, (frame % 97) / 97)]);
  }
  runs.push({ sense, lithe, steps, want });
  return { shakes, most, least };
}
/** Quem bate os polegares na tela: um tranquinho curto a cada toque, para trás e de volta. */
function taps(peak) {
  const l = Array.from({ length: 90 }, (_, i) => ({ t: 300 + i * 130 + rnd() * 90, a: peak * (0.4 + 0.6 * rnd()), x: rnd() - 0.5, y: rnd() - 0.5 }));
  return t => l.reduce((s, q) => { const d = t - q.t, v = d < 0 || d > 120 ? 0 : q.a * Math.exp(-d / 22) * Math.cos(d / 12); return [s[0] + v * q.x, s[1] + v * q.y, s[2] - v]; }, [0, 0, 0]);
}
/** Vaivém de propósito: amplitude em m/s², duração de um vaivém, quantos. */
const jolt = (peak, period, times, from = 2000, dir = [1, 0.2, 0.1]) => t => { const d = t - from; return d < 0 || d > period * times ? [0, 0, 0] : dir.map(v => v * peak * Math.sin(2 * Math.PI * d / period)); };

export function check() {
  for (const hz of [50, 60, 100]) for (const lay of [5, 40, 85]) {
    // Só tocando, com qualquer sensibilidade e segurando notas longas: nada quebra, e a corda não anda sozinha
    for (const sense of [LIGHT, NORMAL, STRONG]) { const r = hold({ sense, hz, lay, ms: 12000, push: taps(9), held: t => t % 3000 > 800 }); assert(!r.shakes, `tocar quebrou a garrafa (${hz} Hz, ${lay} graus, ${sense})`); assert(Math.max(r.most, -r.least) < 0.15, `tocar ondulou ${r.most} ${r.least}`); }
    // Tranco: uma vez só, mesmo que a mão vá e volte várias vezes; a inclinação não acorda junto
    for (const [sense, peak] of [[LIGHT, 12], [NORMAL, 18], [STRONG, 27]]) for (const period of [160, 220, 300]) for (const times of [1, 2, 5]) {
      const r = hold({ sense, hz, lay, push: jolt(peak, period, times), held: () => true });
      assert.strictEqual(r.shakes, 1, `tranco de ${peak} em ${period} ms, ${times} vezes, ${hz} Hz: ${r.shakes}`);
      assert(Math.max(r.most, -r.least) < 0.35, `o tranco ondulou a nota: ${r.most} ${r.least}`);
    }
    // Inclinar, devagar ou no ritmo, nunca quebra; à direita dá positivo, à esquerda negativo, conte de onde contar
    for (const from of [-25, 0, 20]) {
      const slow = hold({ sense: LIGHT, hz, lay, held: t => t > 1000, roll: t => from + (t < 1500 ? 0 : 28 * Math.min(1, (t - 1500) / 600)) });
      assert(!slow.shakes && slow.most > 0.7 && slow.least > -0.1, `inclinar de ${from}: ${JSON.stringify(slow)}`);
      const swing = hold({ sense: LIGHT, hz, lay, held: t => t > 1000, roll: t => from + 22 * Math.sin(Math.max(0, t - 1200) / 1000 * 2 * Math.PI * 1.5) });
      assert(!swing.shakes && swing.most > 0.4 && swing.least < -0.4, `no ritmo de ${from}: ${JSON.stringify(swing)}`);
    }
    // Sensibilidade (#161): na mão firme, com o tremor de sempre, nada; o vaivém pequeno de quem toca, bem mais solto do que firme
    const hand = t => 0.6 * Math.sin(t / 900) + 0.35 * Math.sin(t / 170), wave = t => 6 * Math.sin(t / 1000 * 2 * Math.PI * 3);
    for (const lithe of [FIRM, EASY, LOOSE]) { const r = hold({ hz, lay, lithe, ms: 9000, roll: hand, held: t => t % 3000 > 800 }); assert(!r.shakes && Math.max(r.most, -r.least) < 0.05, `a mão parada ondulou ${JSON.stringify(r)}`); }
    const [firm, easy, loose] = [FIRM, EASY, LOOSE].map(lithe => { const r = hold({ sense: LIGHT, hz, lay, lithe, roll: wave, held: () => true }); assert(!r.shakes, 'ondular não quebra a garrafa'); return r.most - r.least; });      // de ponta a ponta: a nota pode começar no meio do vaivém
    assert(firm < 0.05 && easy > 0.1 && loose > 0.4, `6 graus, 3 vezes por segundo: ${firm} ${easy} ${loose}`);
    assert(!hold({ sense: LIGHT, hz, lay, roll: t => (t < 2000 ? 0 : Math.min(70, (t - 2000) / 4)) }).shakes, 'virar o aparelho de uma vez não é tranco');
  }
  assert.strictEqual(hold({ push: t => jolt(18, 220, 2)(t).map((v, i) => v + jolt(18, 220, 2, 3500)(t)[i]) }).shakes, 2, 'dois trancos separados');
  assert.strictEqual(hold({ sense: STRONG, push: jolt(12, 220, 2) }).shakes, 0, 'com força pede força');
  const off = hold({ sense: OFF, push: jolt(40, 220, 3), held: () => true, roll: t => t / 100 });
  assert(!off.shakes && !off.most, 'desligado não lê nada');
  assert(!hold({ roll: t => 30 * Math.sin(t / 300) }).most, 'sem nota longa, nada ondula');
  // Manche e setas valem mesmo com o balanço desligado; a lua (#22) tira o manche, e só ele
  const wag = t => [Math.sin(t / 150), -0.2];
  assert(hold({ sense: OFF, held: () => true, stick: wag }).least < -0.6, 'manche');
  assert(!hold({ sense: OFF, held: () => true, stick: wag, taken: () => true }).most, 'a lua tem prioridade');
  assert(!hold({ sense: OFF, held: () => true, stick: () => [0.2, 0.1] }).most, 'manche parado, com folga');
  const keys = hold({ sense: OFF, held: () => true, taken: () => true, arrow: t => (t / 900 | 0) % 3 - 1 });
  assert(keys.most > 0.9 && keys.least < -0.9, 'setas');
  // O lado de cima da tela, com o celular deitado para um lado e para o outro
  assert.deepStrictEqual([upright(G, 0, 90), upright(-G, 0, 270), upright(0, -G, 180), upright(0, G, 0)].map(v => v.map(n => n + 0)), Array(4).fill([0, G]));
  for (const q of [0, 1]) assert(Math.abs(sway(1, 500, q)) < 1e-9, 'as pontas da corda não saem do lugar');
  // O aviso: só com a garrafa pronta
  const p = { mode: null, sp: 2047, spOn: false, powers: [] };
  assert(!ready(p) && ready({ ...p, sp: 2048 }) && !ready({ ...p, sp: 4096, spOn: true }) && !ready({ ...p, mode: 'duelo', sp: 4096 }) && ready({ ...p, mode: 'duelo', powers: ['breu'] }));
  assert(quiver(200) !== 0 && [560, 900, 1500, 1799].every(t => quiver(t) === 0 && quiver(t + 1800) === 0), 'treme um pouco e descansa');
  return runs;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(runs.filter((_, i) => i % 9 === 0 || i > runs.length - 12)));
  console.log(`  ok   gestos: ${runs.length} séries de acelerômetro; tocar não dispara, tranco vale uma vez, inclinar não quebra a garrafa`);
}
