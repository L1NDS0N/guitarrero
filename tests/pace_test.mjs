// O perfil gráfico Automático: engasgada curta não muda nada, aparelho lento de verdade fica mais leve, e a qualidade volta quando dá.
//   node tests/pace_test.mjs [roteiro.json]      com o arquivo, grava o roteiro que tests/android/br/guitarrero/PaceCheck.java repete
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Pace, MENU, WAIT, FLOW, PLAZA } from '../web/js/pace.js';

/** Corre secs segundos; cost(ms, nível) é o que o quadro custa e mood(ms), onde o jogo está. Devolve as trocas, [segundo, nível]. */
function run(secs, cost, mood = () => MENU, p = new Pace(), log) {
  const out = [];
  for (let t = 0; t < secs * 1000;) {
    const dt = Math.max(16, cost(t, p.level)), m = mood(t);
    t += dt;
    const moved = p.frame(dt, m);
    log?.push([dt, m, +moved, p.level, p.fails]);
    if (moved) out.push([Math.round(t / 1000), p.level]);
  }
  return out;
}
const spike = (at, len) => t => t >= at && t < at + 16 ? len : 16, spell = (a, b, ms) => t => t >= a * 1000 && t < b * 1000 ? ms : 16;
const weak = (...ms) => (t, l) => ms[l];                    // aparelho que gasta isto em cada perfil
const song = (a, b) => t => t < a * 1000 ? MENU : t < (a + 4) * 1000 ? PLAZA : t < (a + 6) * 1000 ? WAIT : t < b * 1000 ? FLOW : MENU;

export function check() {
  for (const m of [MENU, WAIT, FLOW, PLAZA]) for (const len of [300, 700, 1000, 3000]) for (let at = 10000; at < 11500; at += 90) assert.deepEqual(run(30, spike(at, len), () => m), [], `uma engasgada de ${len} ms em ${at} mexeu na qualidade`);
  for (const m of [MENU, FLOW]) for (const [secs, ms] of [[2, 33], [3, 33], [1, 100]]) assert.deepEqual(run(30, spell(10, 10 + secs, ms), () => m), [], `${secs} s a ${ms} ms mexeram na qualidade`);
  assert.deepEqual(run(60, t => t % 5000 < 16 ? 500 : 16), [], 'uma engasgada a cada 5 s mexeu na qualidade');

  const slow = run(120, weak(45, 30, 18, 16));
  assert.deepEqual(slow.map(x => x[1]).slice(0, 2), [1, 2], 'aparelho lento: um passo por vez, até caber');
  assert(slow[1][0] <= 12, `demorou ${slow[1][0]} s para caber`);
  assert(slow.length <= 4, `ficou trocando: ${JSON.stringify(slow)}`);
  assert.deepEqual(run(20, weak(120, 90, 60, 40)).map(x => x[1]), [2, 3], 'travando: não espera');
  assert(run(20, weak(120, 90, 60, 40), song(0, 100))[0][0] <= 4, 'travando já na praça');

  // 30 quadros com nota na esteira: aguenta até a música acabar. Engasgando de verdade, troca no meio
  assert.deepEqual(run(41, (t, l) => t < 6000 || l ? 16 : 33, song(0, 40)), [[40, 1]], 'a troca tem de esperar a música acabar');
  assert.deepEqual(run(39, (t, l) => t < 6000 ? 16 : [55, 30, 16, 16][l], song(0, 40)).map(x => x[1]), [1], 'engasgando com nota na esteira');

  // Engasgando em qualquer perfil: fica no mais leve, e não volta a pesar com nota na esteira
  assert.deepEqual(run(39, () => 60, song(0, 40)).filter(x => x[0] >= 6).map(x => x[1]).filter((l, i, a) => i && l < a[i - 1]), [], 'a qualidade subiu no meio da música');
  assert.deepEqual(run(60, () => 120, () => FLOW, new Pace(1)).map(x => x[1]), [3], 'travando com nota na esteira');

  // Passou o que pesava: volta no menu, e não no meio da música
  const p = new Pace(), back = run(60, spell(5, 15, 40), undefined, p);
  assert(back.length >= 2 && p.level === 0, `não voltou: ${JSON.stringify(back)}`);
  assert.deepEqual(run(30, () => 16, () => FLOW, new Pace(2)), [], 'subiu com nota na esteira');
  // O menu é leve e a partida, pesada: sobe uma vez, desiste, e na terceira abertura não tenta mais
  let q = new Pace(1);
  const twice = run(300, (t, l) => t % 60000 < 20000 || l ? 16 : 50, t => t % 60000 < 20000 ? MENU : FLOW, q);
  assert.deepEqual(twice.map(x => x[1]), [0, 1], `subiu de novo: ${JSON.stringify(twice)}`);
  for (let i = 0; i < 2; i++) { q = new Pace(q.level, q.fails); run(60, (t, l) => t < 20000 || l ? 16 : 50, t => t < 20000 ? MENU : FLOW, q); }
  assert.equal(q.fails, 3);
  assert.deepEqual(run(60, () => 16, undefined, new Pace(q.level, q.fails)), [], 'quem falhou três vezes não insiste');

  // Economia de bateria: 30 por segundo em qualquer perfil. Não adianta tirar qualidade: ela volta e fica
  const cap = new Pace(); run(120, () => 33.3, undefined, cap);
  assert.equal(cap.level, 0, 'baixou a qualidade sem ganhar nada');
}
check();
if (process.argv[2] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let seed = 23;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, all = [];
  for (let i = 0; i < 60; i++) {
    const base = 14 + rnd() * 90, ease = [1, 0.6 + rnd() * 0.4, 0.3 + rnd() * 0.5, 0.15 + rnd() * 0.5], from = Math.floor(rnd() * 4), fails = Math.floor(rnd() * 4), log = [];
    let calm = 1;
    run(90, (t, l) => { if (rnd() < 0.002) calm = rnd() < 0.5 ? 0.2 : 1; return base * ease[l] * calm * (0.8 + rnd() * 0.4) + (rnd() < 0.004 ? 900 : 0); }, t => Math.floor(t / 11000 + i) % 4, new Pace(from, fails), log);
    all.push({ from, fails, log });
  }
  assert(all.some(a => a.log.some(l => l[2])), 'roteiro sem troca nenhuma');
  fs.writeFileSync(process.argv[2], JSON.stringify(all));
}
