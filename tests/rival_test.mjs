// A esteira da outra pessoa da sala (web/js/rival.js): refeita com pequeno atraso, bate nota por nota com a que foi tocada, com rede boa, ruim, queda e volta,
// dificuldades e pistas diferentes e com ela ligada no meio; não muda nada na partida de quem vê; e cabe na tela sem encostar nos botões. Grava o roteiro para Rival.java.
import assert from 'node:assert';
import fs from 'node:fs';
import { Play } from '../web/js/game.js';
import { Tape, touchOf } from '../web/js/tape.js';
import { Rival, OFF, SIDE, place, words, small, rim, HY, FAR, TOP, TALL } from '../web/js/rival.js';
import { Log, feed } from '../server/crowd.js';

let seed = 92;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, int = n => Math.floor(rnd() * n);
const dir = new URL('songs/charts/', import.meta.url), load = f => JSON.parse(fs.readFileSync(new URL(f, dir)));
const col = { 2: 3, 3: 5, 4: 4, 5: 5, 6: 6 }, out = { games: [], places: [], words: [], small: [], paces: [] };

/** Toca sozinha, errando umas: o aperto de cada quadro. */
function player(chart, diff, lanes, touch, bad) {
  const p = new Play(chart, diff, lanes, { mode: 'dupla', touch }), late = p.notes.map(() => rnd() * (bad ? 260 : 120) - (bad ? 130 : 60));
  let i = 0, held = 0, up = [];
  return { p, step(t) {
    let down = 0;
    up = up.filter(u => u[0] > t || (held &= ~u[1], false));
    while (i < p.notes.length && p.notes[i].ms + late[i] <= t) { down |= p.notes[i].mask; up.push([t + 40 + p.notes[i].sus * rnd() * 1.3, p.notes[i].mask]); i++; }
    held |= down;
    p.step(t, held, down, 0);
    if (rnd() < 0.01) p.star();
  } };
}
const NETS = { wifi: () => 3 + rnd() * 15, internet: () => 70 + rnd() * 50, ruim: () => 120 + rnd() * 220 };      // cada perna, da pessoa à sala e da sala à outra
const seen = {};
for (const [name, leg] of Object.entries(NETS)) for (let turn = 0; turn < 4; turn++) {
  const chart = load(['coco-do-lobisomem.json', 'frevo-do-saci.json'][turn % 2]), lanes = [2, 4, 5, 6][turn], diff = [3, 0, 2, 1][turn], other = (diff + 2) % 4, off = turn === 2 ? 140 : 0;
  const touch = turn === 1 ? { split: true, easy: true, moons: true } : null;
  const mine = player(chart, diff, lanes, null, false), alone = player(chart, diff, lanes, null, false), her = player(chart, other, lanes, touch, true);
  const tape = her.p.tape = new Tape(0, touch), log = new Log({ score: 1e12, notes: her.p.notes.length }, lanes);
  // Quem vê tem outra gravação: o tempo e as notas daqui vêm deslocados
  const local = off ? { ...chart, notes: chart.notes.map(d => d.map(n => [n[0] + off, ...n.slice(1)])), beats: chart.beats.map(t => t + off) } : chart;
  const make = k => new Play(local, other, lanes, { mode: 'dupla', touch: touchOf(k) }), r = new Rival(make, lanes, off), script = { lanes, diff: other, off, touch, notes: chart.notes[other].map(n => [n[0], n[1], n[2], n[col[lanes]]]), beats: chart.beats, bars: chart.bars, steps: [] };
  const line = (l, t, m) => l.push([Math.max(l.at(-1)?.[0] ?? 0, t + leg()), m]);      // a ligação é uma fila só: nada passa na frente
  const up = [], down = [], q = {}, at = new Map(), conn = { free: () => true, send: m => line(down, now, JSON.parse(JSON.stringify(m))) };
  let now = -400, view = false, cut = 0, still = 0, frames = 0, worst = 0, sum = 0, sent = 0, calm = turn ? 3000 : 18000;      // calm: daqui em diante se mede o atraso; começo e volta de queda ficam fora
  const ask = () => line(up, now, { ...r.ask() });
  const cuts = turn === 3 ? [9000, 21000] : [], end = her.p.notes.at(-1).ms + 3000;
  assert(tape.step(0, her.p) === null, 'sem ninguém querendo ver, nada é mandado');
  if (turn !== 0) ask();                                    // na primeira, liga só no meio da música
  for (; now < end; now += 12 + rnd() * 10) {
    if (turn === 0 && !view && now > 12000 && !up.length) ask();
    if (cuts.length && now > cuts[0]) { cuts.shift(); cut = now + 2500; calm = cut + 6000; up.length = down.length = 0; }       // caiu: o que estava no caminho se perde
    if (cut && now > cut) { cut = 0; ask(); tape.back(false, log.next, view); }
    her.step(now); mine.step(now);
    const m = tape.step(now, her.p);
    if (m) { assert(view, 'mandou sem ninguém ver'); sent += JSON.stringify(m).length; if (!cut) line(up, now, m); }
    while (up.length && up[0][0] <= now) {
      const [, m] = up.shift();
      if (m.t === 'view') { view = m.on; at.set(q, m.n); tape.back(false, log.next, view); } else if (log.add(m, now) < 0) tape.back(false, log.next, view);
      q.log = log; q.who = 1;
      if (view) feed(conn, [q], 5, at);
    }
    const got = [];
    while (!cut && down.length && down[0][0] <= now) { const [, m] = down.shift(); got.push([m, now + off]); if (!r.hear(m, now + off)) ask(); }
    r.step(now + off);
    if (now > calm) {
      frames++; sum += now + off - r.at; worst = Math.max(worst, now + off - r.at);
      if (now + off - r.delay > r.feed.l.at(-3)) still++;      // chegou ao fim do que tem: a esteira parou neste quadro
    }
    script.steps.push([now + off, got, r.delay, r.at, r.play ? [r.play.hits, r.play.misses, r.play.combo, r.play.score, r.play.held] : null]);
  }
  for (let k = 0; k < 200; k++) { now += 16; for (const m of tape.end(her.p)) if (log.add(m, now) > 0) feed(conn, [q], 5, at); while (down.length) r.hear(down.shift()[1], now + off); r.step(now + off); }
  assert.deepStrictEqual(r.play.notes.map(n => n.st), her.p.notes.map(n => n.st), `${name} ${turn}: notas`);
  assert.deepStrictEqual([r.play.score, r.play.combo, r.play.best, r.play.hits], [her.p.score, her.p.combo, her.p.best, her.p.hits], `${name} ${turn}: placar`);
  assert(r.play.lanes === lanes && r.play.diff === other && other !== diff);
  assert(still / frames < (name === 'ruim' ? 0.1 : 0.02), `${name} ${turn}: parou em ${still} de ${frames} quadros`);
  const s = seen[name] ??= { sum: 0, n: 0, worst: 0, still: 0, bytes: 0, ms: 0 };
  s.sum += sum; s.n += frames; s.worst = Math.max(s.worst, worst); s.still += still; s.bytes += sent; s.ms += end;
  if (turn !== 1 || name === 'internet') out.games.push(script);
}
const mean = n => Math.round(seen[n].sum / seen[n].n);
assert(mean('wifi') <= 260 && mean('internet') < 460, `atraso: ${mean('wifi')} e ${mean('internet')} ms`);

{ // quem joga não sente: com e sem a outra esteira, a mesma partida
  const chart = load('coco-do-lobisomem.json'), l = [], run = watch => {
    seed = 4; const a = player(chart, 2, 4, null, true), b = player(chart, 3, 4, null, true), tape = b.p.tape = new Tape(), r = new Rival(() => new Play(chart, 3, 4), 4);
    tape.back(false, 0, watch);
    for (let t = -300; t < 40000; t += 16) { a.step(t); b.step(t); const m = tape.step(t, b.p); if (m) r.hear(m, t); r.step(t); }
    assert(r.on === watch);
    return JSON.stringify([a.p.notes.map(n => [n.st, n.off]), a.p.score, a.p.rock, a.p.best]);
  };
  assert.strictEqual(run(true), run(false));
}
{ // jogo antigo do outro lado: nada chega, nada aparece, e a esteira daqui não sai do lugar
  const r = new Rival(() => null, 4); r.mode = SIDE; r.step(1000);
  assert(!r.on && r.fit(800, 119, [], false) === 0 && !r.warn());
  r.feed.push(0, [0, 12, 0]); r.play = new Play(load('coco-do-lobisomem.json'), 1, 4);
  assert(r.fit(800, 119, []) <= 0 && r.spot); assert(r.fit(800, 119, [], true) === 0 && r.warn() && !r.warn(), 'em pé: compacta, com um aviso só');
  r.mode = OFF; assert(!r.on && !r.ask().on && r.fit(800, 119, []) === 0);
}

/* onde cabe: nem os botões nem uma esteira na outra, e a própria sempre maior */
const ARC = [[[70, 262, 56]], [[46, 226, 41], [112, 290, 41]], [[36, 216, 34], [94, 250, 34], [128, 311, 34]]], ROPE = 1.12;
const pads = (vw, n) => Array.from({ length: n }, (_, l) => { const left = n + 1 >> 1, r = l >= left, p = ARC[(r ? n - left : left) - 1][r ? n - 1 - l : l]; return [r ? vw - p[0] : p[0], p[1], p[2] * ROPE]; });
const wood = { 2: 74, 3: 62, 4: 54, 5: 47, 6: 42 }, forms = {};
for (const vw of [640, 711, 780, 800, 853, 960]) for (const n of [2, 3, 4, 5, 6]) for (const m of [2, 4, 6]) for (const touch of [true, false]) {
  const round = touch ? pads(vw, n) : [[30, 310, 58], [vw - 64, 310, 68]], own = wood[n] * n / 2 + 11, s = place(vw, own, m, round);
  out.places.push([vw, own, m, round, s && [s.s, s.cx, s.x, s.top]]);
  if (touch && n === m) (forms[vw] ??= []).push(s ? n : '-');
  if (!s) continue;
  assert(s.s <= 0.62 && s.cx <= vw / 2);
  for (let y = 140; y <= 354; y++) {
    const a = own * (y - HY) / FAR, b = y < s.top ? 0 : rim(m) * s.s * (TOP + (y - s.top) / s.s - HY) / FAR;
    assert(!b || s.cx + a + 5 < s.x - b, `${vw} ${n} ${m}: uma por cima da outra em ${y}`);
    for (const [x, cy, r] of round) if (Math.abs(y - cy) < r) { const d = Math.sqrt(r * r - (y - cy) ** 2); assert(x < vw / 2 ? x + d < s.cx - a : (b ? s.x + b : s.cx + a) < x - d, `${vw} ${n} ${m}: por cima de um botão em ${y}`); }
  }
}
assert(forms[800].includes(4) && !forms[640].includes(4), JSON.stringify(forms));
for (const cx of [240, 293, 320, 355, 390, 400, 480]) for (const [left, right] of [[160, 526], [68, 600]]) {
  const w = words(cx, left, right); out.words.push([cx, left, right, w.map(Number)]);
  assert(w[0] - (w[1] ? 14 : 55) >= left && w[2] - w[3] / 2 > w[0] + 53 && w[3] > 170, `${cx}: ${w}`);
}
for (const n of [2, 3, 4, 5, 6]) for (const tall of [64, 84]) { const s = small(n, tall); out.small.push([n, tall, s]); assert(2 * rim(n) * (360 - HY) / FAR * s <= 98.01 && TALL * s <= tall + 0.01); }

/* faltando quadros, a outra perde primeiro: 30, 15 e 8 por segundo */
for (const [dt, low, high] of [[16.7, 28, 31], [8.3, 28, 41], [22, 13, 16], [33.4, 6, 9]]) {
  const r = new Rival(() => null, 4), l = [];
  let n = 0;
  for (let t = 0; t < 12000; t += dt) { const d = r.due(t); l.push(+d); if (t >= 2000 && d) n++; }
  assert(n / 10 >= low && n / 10 <= high, `a cada ${dt} ms: ${n / 10} por segundo`);
  out.paces.push([dt, l.join('')]);
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out));
console.log(`  ok   esteira da outra pessoa: ${out.games.length + 2} partidas nota por nota; atraso médio ${Object.keys(NETS).map(n => `${n} ${mean(n)} ms (até ${Math.round(seen[n].worst)}, parada em ${(seen[n].still * 100 / seen[n].n).toFixed(1)}%)`).join(', ')}; ${Math.round(seen.internet.bytes * 1000 / seen.internet.ms)} bytes por segundo; lado a lado nos botões: ${Object.entries(forms).map(([w, l]) => `${w}: ${l.filter(x => x !== '-').join(' ') || 'nenhuma'}`).join('; ')}`);
