#!/usr/bin/env node
// Atraso, variação e perda simulados: largada e placar da outra pessoa, como eram e como são. node tests/net_sim.mjs
// Tempo virtual e sorteio fixo: o resultado é sempre o mesmo. As redes abaixo são hipóteses, não medições.
import fs from 'node:fs';
import assert from 'node:assert';
import { Play } from '../web/js/game.js';
import { SyncClock, Ghost, Chase, pack, unpack } from '../web/js/sync.js';

const NETS = {                    // ida em ms: até o servidor, direto; variação média; perda
  boa: { hop: 25, p2p: 12, jit: 3, loss: 0.001 },
  comum: { hop: 70, p2p: 30, jit: 15, loss: 0.01 },
  ruim: { hop: 110, p2p: 60, jit: 45, loss: 0.05 },
};
let seed = 1;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const jit = n => -Math.log(1 - rnd()) * n.jit;
const pct = (l, p) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))];

/** Um trecho TCP: perda vira espera pela retransmissão, e nada passa à frente do que foi perdido. */
function tcp(net, asym = 0) {
  let last = 0;
  return t => { let d = net.hop + asym + jit(net); while (rnd() < net.loss) d += 200 + net.hop * 2; return last = Math.max(last, t + d); };
}
const direct = net => t => rnd() < net.loss ? null : t + net.p2p + jit(net);

/** Diferença da largada entre dois aparelhos que esperaram wait ms na sala. */
function starts(net, wait) {
  const old = [], now = [];
  for (let k = 0; k < 400; k++) {
    const err = [0, 1].map(() => {
      const drift = (rnd() * 2 - 1) * 60e-6, base = rnd() * 1e6, local = t => base + t * (1 + drift), up = tcp(net), down = tcp(net);
      const c = new SyncClock();
      let best = Infinity, off = 0;
      for (let i = 0, t = 0; t < wait; i++, t += i < 6 ? 150 : 2000) {
        const s = Math.floor(up(t)), back = down(s), rtt = local(back) - local(t);
        if (i < 6 && Math.round(rtt) < best) { best = Math.round(rtt); off = s + best / 2 - Math.round(local(back)); }
        c.add(local(t), s, local(back));
      }
      const l = local(wait);
      return [l + off - wait, c.now(l) - wait];
    });
    old.push(Math.abs(err[0][0] - err[1][0])); now.push(Math.abs(err[0][1] - err[1][1]));
  }
  return [old, now];
}

/** Erro do placar mostrado, em % do que a pessoa tinha naquele instante, e atraso da informação. */
function scores(net) {
  const chart = JSON.parse(fs.readFileSync(new URL('./songs/charts/frevo-do-saci.json', import.meta.url))), out = { old: [], ws: [], now: [] }, age = { old: [], ws: [], now: [] };
  for (let k = 0; k < 6; k++) {
    const p = new Play(chart, 2, 5, {}), notes = p.notes.map(n => [n.ms, n.mask]), truth = [], sent = { old: [], ws: [], now: [] };
    const miss = notes.map(() => rnd() < 0.06), late = notes.map(() => rnd() * 100 - 50);
    const a = tcp(net), b = tcp(net), a2 = tcp(net), b2 = tcp(net), d = direct(net);
    let i = 0, n = 0, held = 0, up = 0;
    for (let t = 0; t < 60000; t += 10) {
      let down = 0;
      if (t > up) held = 0;
      while (i < notes.length && notes[i][0] + late[i] <= t) { if (!miss[i]) { down |= notes[i][1]; held |= notes[i][1]; up = t + 60; } i++; }
      p.step(t, held, down, 0);
      truth.push(p.score);
      const m = { at: t, score: p.score, combo: p.combo, mult: p.mult, rock: 500 };
      if (t % 200 === 0) { sent.old.push([b(a(t)), m]); }
      if (t % 100 === 0) sent.ws.push([b2(a2(t)), { ...m, n: t / 10 }]);
      if (t % 200 === 0) sent.now.push([sent.old[sent.old.length - 1][0], { ...m, n: t / 10 }]);       // o WebSocket continua ao lado
      if (t % 50 === 0) { const at = d(t); if (at !== null) sent.now.push([at, unpack(pack({ ...m, n: t / 10 }))]); }
      n++;
    }
    for (const how of ['old', 'ws', 'now']) {
      const q = sent[how].sort((x, y) => x[0] - y[0]), g = new Ghost();
      let j = 0, last = 0, seen = 0;
      for (let t = 0; t < 60000; t += 10) {
        for (; j < q.length && q[j][0] <= t; j++) { const m = q[j][1]; if (how === 'old') { last = m.score; seen = m.at; } else if (g.push(m)) seen = m.at; }
        if (t < 8000) continue;
        const real = truth[t / 10], shown = how === 'old' ? last : g.look(t);
        out[how].push(Math.abs(shown - real) / Math.max(1, real) * 100);
        age[how].push(t - seen);
      }
    }
  }
  return [out, age];
}

/** Quatro aparelhos na mesma música: cada um larga com o seu atraso, tem o relógio do som num passo próprio, e um engasga no meio. Maior distância entre dois deles, a cada instante. */
function together(fix) {
  const gap = [], late = [];
  for (let k = 0; k < 60; k++) {
    const all = Array.from({ length: 4 }, (_, i) => ({ pos: -rnd() * 90 + 10, drift: 1 + (rnd() * 2 - 1) * 60e-6, pace: new Chase(), speed: 1, stall: i === 0 ? 60000 : -1 }));
    for (let t = 0; t < 120000; t += 16) {
      for (const a of all) {
        if (t < a.stall || t >= a.stall + 140) a.pos += 16 * a.drift * a.speed;
        const slip = a.pos - t + rnd() * 8 - 4;
        if (fix) a.speed = a.pace.step(t, slip);
      }
      const l = all.map(a => a.pos), d = Math.max(...l) - Math.min(...l);
      (t < 15000 || t >= 60000 && t < 75000 ? late : gap).push(d);
    }
  }
  return [gap, late];
}

const f = v => v.toFixed(1).padStart(6);
{
  const [a] = together(false), [b, late] = together(true);
  console.log(`quatro músicas juntas, maior distância, mediana e p95: era${f(pct(a, 0.5))} e${f(pct(a, 0.95))} ms; agora${f(pct(b, 0.5))} e${f(pct(b, 0.95))} ms (nos 15 s da largada e do engasgo, p95${f(pct(late, 0.95))})`);
  assert(pct(b, 0.95) < 25 && pct(b, 0.95) < pct(a, 0.5), 'as músicas não se juntam');
}
for (const [name, net] of Object.entries(NETS)) {
  for (const wait of [2000, 300000]) {
    const [o, n] = starts(net, wait);
    console.log(`rede ${name}, ${wait / 1000} s na sala: largada, mediana e p95: era${f(pct(o, 0.5))} e${f(pct(o, 0.95))} ms; agora${f(pct(n, 0.5))} e${f(pct(n, 0.95))} ms`);
    assert(pct(n, 0.95) <= pct(o, 0.95) * 1.05, 'largada pior que antes');
  }
  const [e, a] = scores(net);
  for (const [how, text] of [['old', 'era, pelo servidor'], ['ws', 'agora, só servidor'], ['now', 'agora, ligação direta']])
    console.log(`rede ${name}, placar ${text.padEnd(21)}: idade da informação ${f(pct(a[how], 0.5))} ms (p95 ${f(pct(a[how], 0.95))}); erro mostrado${(e[how].reduce((s, x) => s + x, 0) / e[how].length).toFixed(2).padStart(6)}% (p95 ${pct(e[how], 0.95).toFixed(2)}%)`);
  assert(pct(a.now, 0.95) < pct(a.old, 0.95), 'informação mais velha que antes');
  const mean = l => l.reduce((s, x) => s + x, 0) / l.length;
  assert(mean(e.now) < mean(e.ws) && mean(e.ws) < mean(e.old), 'placar mostrado pior que antes');
}
const c = new SyncClock();        // na partida a hora não salta nem volta
for (let i = 0; i < 6; i++) c.add(i * 100, 5000 + i * 100 + 20, i * 100 + 40);
let last = c.now(1000, false);
for (let i = 0; i < 20; i++) c.add(2000 + i, 5400 + 2000 + i + 1, 2002 + i);
for (let t = 1010; t < 60000; t += 10) { const v = c.now(t, true); assert(v > last && v - last < 10.06, 'salto no relógio'); last = v; }
console.log('  ok   sincronismo simulado');
