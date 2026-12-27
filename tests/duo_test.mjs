// Os dois músicos da sala de duas pessoas (web/js/duo.js e shared/cena/web.c): quem é quem, onde ficam, e o que se deduz do placar da outra pessoa.
// Uso: node tests/duo_test.mjs [roteiro.json]; o Android repete o roteiro em DuoCheck.java.
import fs from 'node:fs';
import assert from 'node:assert';
import { Play } from '../web/js/game.js';
import { Duo, MISS, STAR, DOWN, HIT, SCARED } from '../web/js/duo.js';

let seed = 5; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
const PARTS = ['guitarra', 'baixo', 'bateria', 'teclado', 'voz'], two = [{ name: 'Ana', part: 'guitarra' }, { name: 'Bia', part: 'baixo' }];

/* ------------------------------------------------ o placar que chega contra a partida de verdade */
let gaps = 0, same = 0, all = 0, blue = 0;
for (const mode of ['dupla', 'duelo']) for (const every of [50, 200]) {
  const chart = JSON.parse(fs.readFileSync('tests/songs/charts/coco-do-lobisomem.json')), p = new Play(chart, 2, 4, { mode });
  const far = new Duo(two, 0, mode), near = new Duo(two, 0, mode);
  let sent = -1e9, wrong = 0;
  for (let now = 0; now < chart.notes[2].at(-1)[0] + 1000; now += 16) {
    let down = 0, held = 0;
    for (const n of p.notes) if (n.st === 0 && n.ms <= now && n.ms > now - 100 && n.i % 23 !== 11) down |= n.mask;
    p.hold.forEach((n, l) => { if (n) held |= 1 << l; });
    p.step(now, held | down, down);
    if (mode === 'dupla' && p.sp >= 2048) p.star();
    near.play(1, p, now);
    if (now - sent >= every) { sent = now; far.heard({ combo: p.combo, mult: p.mult, rock: Math.round(p.rock) }, now); }
    const a = near.mood(1, now), b = far.mood(1, now);
    all++; blue += +!!(a & STAR); same += +((a & STAR) === (b & STAR)); if ((a & MISS) !== (b & MISS)) wrong++;
  }
  assert(p.misses > 3 && p.hits > 50, `partida sem graça: ${p.hits} ${p.misses}`);
  gaps = Math.max(gaps, wrong * 16 / p.misses);
}
assert(blue > 200, `faltou Fogo Assombrado: ${blue}`);
assert(same / all > 0.985, `o fogo da outra pessoa saiu errado em ${all - same} de ${all}`);
assert(gaps < 420, `o erro da outra pessoa chega tarde ou some: ${gaps} ms por erro`);

// O exato manda: com a partida refeita, o placar e o recado de feitiço não contam mais; cada feitiço sai uma vez
{
  const seen = [], stage = { pair: (...a) => seen.push(['pair', ...a]), mood: (k, b) => seen.push(['mood', k, b]), cast: (k, w) => seen.push(['cast', k, w]) };
  const d = new Duo([{ name: 'Ana' }, { name: 'Bia', part: 'voz' }], 1, 'duelo'), q = { combo: 0, misses: 0, powers: ['breu', 'susto'], spOn: false, failed: false, rock: 500 };
  assert.deepStrictEqual([d.who, d.hues[0]], [[{ name: 'Bia', part: 'voz' }, { name: 'Ana', part: 'guitarra' }], 'rgb(240,130,60)']);
  d.hurt('corda'); d.step(0, stage); assert.deepStrictEqual(seen, [['pair', 'voz', 'guitarra', 1, true], ['mood', 0, 0], ['mood', 1, 0], ['cast', 1, 1]]);
  d.play(1, q, 10); d.play(1, { ...q, powers: ['susto'], combo: 1 }, 20); d.hurt('corda'); d.heard({ combo: 0, mult: 1, rock: 0 }, 20); seen.length = 0;
  d.step(20, stage); assert.deepStrictEqual(seen.slice(1), [['mood', 0, 0], ['mood', 1, HIT], ['cast', 1, 0]]);
  seen.length = 0; d.step(21, stage, false); assert.deepStrictEqual(seen.slice(1), [['mood', 0, 0], ['mood', 1, DOWN]]);
  d.play(0, { ...q, failed: true, rock: 0 }, 30); assert.strictEqual(d.mood(0, 30), DOWN | SCARED);
}

/* ------------------------------------------------ a cena */
const code = fs.readFileSync('web/assets/cena.wasm'), MENU = 64, PLAY = 4;
async function yard(w) {
  const c = (await WebAssembly.instantiate(code)).instance.exports;
  let n = 0;
  c.width(w); c.init();
  return { c, step(k = 1, f = PLAY) { for (; k--; n++) c.draw(1, 3, n * 131 & 0xffffff, f, 0); }, box: i => [...new Float32Array(c.memory.buffer, c.box_at() + i * 16, 4)], tags: () => [...new Float32Array(c.memory.buffer, c.tag_at(), 4)] };
}
const who = [0, 1, 2, 3, 5];
for (const W of [683, 854]) for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) for (const seat of [0, 1]) {
  const y = await yard(W), other = p => (p === 1 ? 0 : 1), mine = who[a === b && seat ? other(a) : a], mate = who[a === b && !seat ? other(b) : b];
  y.step(30); y.c.pair(a, b, seat, 1); y.step(60, MENU);                    // no menu, a cena mede a caixa de cada um
  const l = y.box(mine), r = y.box(mate), what = `${PARTS[a]} e ${PARTS[b]}, lugar ${seat}`;
  assert(l[3] > 100 && r[3] > 100 && l[0] > 0 && r[0] + r[2] < W, `${what}: fora da frente: ${l} ${r}`);
  for (let i = 0; i < 8; i++) if (i !== mine && i !== mate) assert(y.box(i)[2] > 0 && y.box(i)[3] < l[3], `${what}: ${i} sumiu ou tapa a frente`);
  const [ax, ay, bx, by] = y.tags();
  for (const [mid, box] of [[W / 2 - ax, l], [bx - W / 2, r]]) {             // os pés, 45 pontos para cada lado, ficam fora da esteira de 4 trilhas com os trilhos (view.js)
    const half = 121 * ((box[1] + box[3]) * 1.5 - 85) / 215 * 683 / 640;
    assert(mid - 45 > half, `${what}: em cima da esteira: ${mid - 45} ${half}`);
  }
  assert(ax > l[0] && ax < l[0] + l[2] && bx > r[0] && bx < r[0] + r[2] && ay > 30 && by > 30, `${what}: nome fora do lugar: ${y.tags()}`);
}
// Cada um faz o seu, e a cena muda; ao voltar para o menu, os dois vão para casa aos pulinhos
{
  const y = await yard(854), z = await yard(854), list = q => Buffer.from(new Uint8Array(q.c.memory.buffer, q.c.vtx_at(), q.c.list() * 128));
  for (const q of [y, z]) { q.step(30); q.c.pair(0, 1, 0, 1); q.step(60); }
  assert(list(y).equals(list(z)));
  for (const bits of [MISS, STAR, DOWN, HIT, SCARED]) { y.c.mood(1, bits); y.step(30); z.step(30); assert(!list(y).equals(list(z)), `${bits} não aparece`); y.c.mood(1, 0); y.step(400); z.step(400); }
  const n = y.c.list(); y.c.cast(0, 2); y.step(20); assert(y.c.list() > n + 15, 'o feitiço não saiu'); y.step(80); assert(y.c.list() < n + 15, 'o feitiço ficou no ar');
  const home = await yard(854); home.step(400, MENU);
  y.c.lead(0, 0); y.step(500, MENU);
  for (const i of [0, 1]) assert(Math.abs(y.box(i)[0] - home.box(i)[0]) < 25, `${i} não voltou`);
  assert.deepStrictEqual(y.tags().filter((_, i) => i % 2 === 0), [0, 0]);
}

if (process.argv[2]) {
  const s = await yard(854), scene = [], moods = [];
  for (let k = 0; k < 80; k++) {
    const op = rnd(5), a = rnd(5), b = rnd(5), seat = rnd(2), duel = rnd(2), bits = rnd(32), n = 1 + rnd(50), menu = +(rnd(4) === 0);
    if (op < 2) s.c.pair(a, b, seat, duel); else if (op === 2) s.c.mood(seat, bits); else if (op === 3) s.c.cast(seat, a % 3); else s.c.lead(a, duel);
    for (let i = 0; i < n; i++) s.c.draw(1, 3, (k * 60 + i) * 131, menu ? MENU : PLAY, 0);
    scene.push([op, a, b, seat, duel, bits, n, menu, s.c.list(), s.tags().map(v => Math.round(v * 8)), Array.from({ length: 8 }, (_, i) => Math.round(s.box(i)[0] * 8))]);
  }
  for (const mode of ['duelo', 'dupla']) {
    const d = new Duo(two, 0, mode), l = [];
    for (let k = 0, combo = 0, t = 0, rock = 500; k < 600; k++) {
      t += 20 + rnd(200); combo = rnd(9) === 0 ? 0 : combo + rnd(4); rock = Math.max(0, Math.min(1000, rock + rnd(160) - 80));
      const mult = 2 ** rnd(6), look = t + rnd(600);
      d.heard({ combo, mult, rock }, t); l.push([combo, mult, rock, t, look, d.mood(1, look)]);
    }
    moods.push([mode, l]);
  }
  fs.writeFileSync(process.argv[2], JSON.stringify({ scene, moods }));
}
console.log(`  ok   duo: 100 pares, cada um do seu lado da esteira; o fogo da outra pessoa certo em ${(same / all * 100).toFixed(1)}% do tempo, só pelo placar`);
