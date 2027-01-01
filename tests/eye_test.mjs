// Câmera dos gestos (#242): os perfis, o ritmo da leitura, a espera que a acompanha e as pistas de cada mão. Sai o roteiro que Eye, Air e Hands repetem no Android (EyeCheck),
// e as imagens que a câmera de mentira dele manda.  node tests/eye_test.mjs [roteiro.json] [imagens]
import assert from 'node:assert';
import fs from 'node:fs';
import { FPS, SIZES, ROOMS, NAMES, TITLES, HELP, parse, spot, Gate, rest } from '../web/js/eye.js';
import { search } from '../web/js/olho.js';
import { Air, lagOf, fixOf } from '../web/js/air.js';
import { Hands } from '../web/js/hands.js';

let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
[FPS, SIZES, ROOMS].forEach((l, i) => { assert.strictEqual(l.length, NAMES[i].length); assert(HELP[i].length === (i ? l.length : 2)); });

// O guardado: o que não existe, ou não é número, volta ao começo
const kept = ['', '0 0 1', '4 2 3', '6 0 0', '7 0 0', '0 3 0', '0 0 4', 'x y z', '1', '-1 1 1', '12 1 1', '3 1 2 9'].map(s => [s, parse(s)]);
assert.deepStrictEqual(parse(null), [0, 0, 1]); assert.deepStrictEqual(parse('7 1 9'), [0, 1, 1]);
const spots = [false, true].flatMap(up => ROOMS.map((_, r) => [up, r, spot(up, r)]));
for (const [up, r, s] of spots) assert(ROOMS[r] ? Math.abs(s[2] / s[3] - 16 / 9) < 0.06 : s === null, `forma da imagem, tamanho ${r}${up ? ', em pé' : ''}`);

// O ritmo: de uma câmera que treme uns ms, passa o que se pediu, sem buraco; nunca mais que isso
const gates = [];
for (const cam of [15, 24, 30, 60]) for (const fps of FPS) {
  const g = new Gate(fps), took = [], steps = [];
  for (let i = 0; i < cam * 6; i++) { const t = 5000 + i * 1000 / cam + (rnd() - 0.5) * 6, ok = g.take(t); if (ok) took.push(t); steps.push([t, ok]); }
  const got = took.length / 6, want = Math.min(cam, fps || cam);
  assert(got <= want * 1.03 && got >= want * 0.92, `câmera a ${cam}, pedido ${fps}: passaram ${got.toFixed(1)} por segundo`);
  if (fps) assert(took.slice(1).every((t, i) => t - took[i] < Math.max(1000 / fps, 1000 / cam) + 1000 / cam + 8), `câmera a ${cam}, pedido ${fps}: buraco`);
  gates.push([fps, steps]);
}
assert(rest(0, 100, 50) > 150 && rest(15, 100, 50) === 100, 'só o automático descansa');

// A busca, sem mão na imagem: no começo em toda imagem, depois cada vez mais espaçada
const hunts = [], count = (from, to) => { let tried = -1e9, n = 0; for (let t = 0; t < to; t += 33) if (search(t, 0, tried)) { hunts.push([t, 0, tried, true]); tried = t; if (t >= from) n++; } else hunts.push([t, 0, tried, false]); return n * 1000 / (to - from); };
assert(count(0, 1000) > 28 && count(1500, 4000) < 4.2 && count(5000, 12000) < 1.6, 'buscas por segundo');

// A espera acompanha a leitura: sobe quando ela fica lenta, desce quando volta, e o relógio das regras nunca anda para trás nem salta
const airs = [];
{
  const a = new Air(60, 0), steps = [];
  let was = -1e9, held = 0;
  for (let t = 0; t < 24000; t += 8 + rnd() * 20) {
    if (t > 2000 && t < 2030) a.want = 300; if (t > 10000 && t < 10030) a.want = 90;
    const put = rnd() < 0.08 ? [t - rnd() * a.lag, held ^= 1 << Math.floor(rnd() * 5)] : null;
    if (put) a.put(...put);
    const { held: h, down } = a.read(t), at = t - a.lag;
    assert(at > was, 'o relógio das regras andou para trás'); was = at;
    steps.push([t, a.want, put, h, down, a.lag]);
    if (t > 9000 && t < 10000) assert.strictEqual(a.lag, 300); if (t > 23900) assert.strictEqual(Math.round(a.lag), 90);
  }
  airs.push(...steps);
}
const lags = Array.from({ length: 30 }, (_, i) => { const ages = Array.from({ length: i * 3 }, () => 20 + rnd() * i * 20), fix = Math.round(rnd() * 100 - 30); return [ages, fix, lagOf(ages, fix)]; });
assert(lags.some(l => l[2] > 260), 'leitura lenta pede mais que a espera antiga');

// As pistas: gestos das duas mãos, com imagens perdidas e mãos que saem
const read = f => JSON.parse(fs.readFileSync(new URL(`maos/${f}.json`, import.meta.url))), moves = read('gestos'), wides = read('poses').filter(p => p.pose === 'aberta'), hands = [];
for (let lanes = 2; lanes <= 6; lanes++) {
  const h = new Hands(lanes), steps = [];
  let t = 0;
  for (let i = 0; i < 40; i++) {
    const pair = [0, 1].map(k => { const l = i % 8 === 7 ? wides.filter(p => p.side === k).map(p => ({ side: k, frames: Array(12).fill(p.points.map(([x, y]) => [x, y - 0.15])) })) : moves.filter(m => m.side === k); return l[Math.floor(rnd() * l.length)]; });
    for (let f = 0; f < 12; f++) for (const k of rnd() < 0.5 ? [0, 1] : [1, 0]) {
      t += 8 + rnd() * 14;
      const p = rnd() < 0.06 ? null : pair[k].frames[f].map(([x, y]) => [x / 2 + k / 2, y]), all = []; all[k] = p;
      const { events, star } = h.see(t, all, 1.5);
      steps.push([t, k, p?.map(q => q.map(v => +v.toFixed(6))) ?? null, events.map(e => [e.t, e.held]), star]);
    }
  }
  // de novo com os pontos arredondados, que são os que vão para o roteiro
  const again = new Hands(lanes); let stars = 0, all = 0;
  for (const s of steps) { const a = []; a[s[1]] = s[2]; const r = again.see(s[0], a, 1.5); s[3] = r.events.map(e => [e.t, e.held]); s[4] = r.star; stars += r.star; all += r.events.length; }
  assert(stars && all > 40, `${lanes} cordas: ${all} mudanças, ${stars} mãos no alto`);
  hands.push([lanes, steps]);
}
// Acertar o tempo: o quanto a pessoa saiu do compasso
const fixes = Array.from({ length: 60 }, (_, i) => { const l = Array.from({ length: i % 11 }, () => Math.round((rnd() * (i % 3 ? 80 : 400) + i * 5 - 90) * 100) / 100); return [l, fixOf(l)]; });
assert(fixes.filter(f => f[1] !== null).length > 15 && fixes.some(f => f[1] === null && f[0].length > 5) && fixes.some(f => f[1] < 0), 'compasso');
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ fps: FPS, sizes: SIZES, rooms: ROOMS, names: NAMES, titles: TITLES, help: HELP, kept, spots, gates, rests: [[0, 100, 50, rest(0, 100, 50)], [15, 100, 50, rest(15, 100, 50)]], hunts, airs, lags, fixes, hands }));
if (process.argv[3]) {                                       // sem mão; as duas abertas; belisca uma, a outra e as duas; só uma; e as da guitarra no braço
  const { scene, lap, letter, frame } = await import('./maos/cenas.mjs'), out = [];
  const put = pic => { const s = frame(pic, 'NV12', 270), [y, u] = s.planes; out.push(Buffer.from(Int32Array.of(0, s.bytes.length, s.w, s.h, s.turn, y[1], u[1], 2, u[0], u[0] + 1).buffer), Buffer.from(s.bytes)); };
  for (const [rows, cols] of [[[null, null], [0, 0]], [[0, 3], [0, 0]], [[0, 3], [7, 0]], [[0, 3], [0, 7]], [[0, 3], [7, 7]], [[0, null], [0, 0]]]) put(scene(rows, cols));
  for (const col of [null, 0, 7]) put(lap(col));               // no braço: só ele, os dedos pousados e o indicador longe
  for (let l = 0; l < 6; l++) put(letter(l));                  // as letras de Libras
  put(lap('ar'));                                             // e os quatro dedos fora do braço, para a aula
  fs.writeFileSync(process.argv[3], Buffer.concat(out));
}
console.log(`  ok   câmera dos gestos: ${gates.length} ritmos, busca que se espaça, espera que acompanha a leitura e ${hands.reduce((n, h) => n + h[1].length, 0)} leituras em 2 a 6 cordas`);
