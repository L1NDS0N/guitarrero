// A conversa no Quintal (web/js/roda.js e shared/cena/roda.c): lugares, balões e bonecos. Uso: node tests/roda_test.mjs [roteiro.json]; o Android repete o roteiro em Roda
import fs from 'node:fs';
import assert from 'node:assert';
import { Roda, SEATS, place, plates, stay, people } from '../web/js/roda.js';

const PICS = JSON.parse(fs.readFileSync('shared/nomes.json')).retratos.map(r => r[0]), who = i => ({ id: `p${i}`, name: `Pessoa ${i}`, pic: PICS[i % PICS.length] });
const state = (f, now) => ({ inside: f.inside, total: f.total, seats: f.seats.map(p => p?.id ?? ''), bits: f.seats.map((_, i) => f.bits(i, now)), balloons: f.balloons.map(([s, t]) => [s, t]) });
let seed = 7; const rnd = n => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) % n;

// O que mais importa, sem sorteio
const f = new Roda(), yard = (...l) => ({ t: 'yard', total: l.length, list: l.map(i => ({ ...who(i), ...i === 3 && { me: true } })) });
f.got(yard(1, 2, 3), 0); assert.deepStrictEqual(state(f, 0).seats.slice(0, 4), ['p3', 'p1', 'p2', ''], 'a pessoa fica no primeiro lugar');
f.got(yard(2, 3, 4), 0); assert.deepStrictEqual(state(f, 0).seats.slice(0, 4), ['p3', 'p4', 'p2', ''], 'quem fica não troca de lugar');
f.got({ t: 'yard-dots', id: 'p2', on: true }, 0); assert.deepStrictEqual([f.bits(2, 1), f.balloons], [2, [[2, '']]]);
f.got({ t: 'yard-said', id: 'p2', text: 'oi, gente' }, 100); assert.deepStrictEqual([f.bits(2, 200), f.bits(2, 3000), f.balloons], [1, 0, [[2, 'oi, gente']]]);
f.tick(100 + stay('oi, gente') - 1); assert.strictEqual(f.balloons.length, 1); f.tick(100 + stay('oi, gente')); assert.strictEqual(f.balloons.length, 0, 'o balão some');
f.got({ t: 'yard-said', id: 'p4', text: 'tchau' }, 0); f.got(yard(2, 3), 0); assert.strictEqual(f.balloons.length, 0, 'quem sai leva o balão');
assert.strictEqual(f.got({ t: 'yard-said', err: 'calma', text: 'Espere.' }, 0), 'Espere.'); assert.match(f.got({ t: 'yard-off' }, 0), /desligado/); assert(!f.inside);
assert.deepStrictEqual([people(1), people(5)], ['Só você por enquanto', '5 pessoas na conversa']);

// Roteiro sorteado, que o Android repete
const g = new Roda(), steps = [];
for (let k = 0, now = 0; k < 900; k++) {
  now += rnd(900);
  const p = who(rnd(14)), kind = rnd(20);
  const m = kind < 5 ? { t: 'yard', total: 9 + rnd(4), list: Array.from({ length: 14 }, (_, i) => i).filter(i => i === 3 || !rnd(2)).slice(0, SEATS).map(i => ({ ...who(i), ...i === 3 && { me: true } })) }
    : kind < 10 ? { t: 'yard-said', ...p, text: 'lá '.repeat(1 + rnd(40)).trim() } : kind < 17 ? { t: 'yard-dots', id: p.id, on: !!rnd(4) } : kind === 17 ? { t: 'yard-said', err: 'calma', text: 'Espere.' } : kind === 18 ? { t: 'yard-reported', id: p.id, name: p.name } : rnd(6) ? null : { t: 'yard-off' };
  const seated = g.seats.some(q => q?.id === p.id);
  const say = m && (seated || !['yard-dots'].includes(m.t) && (m.t !== 'yard-said' || m.err)) ? g.got(m, now) : null;
  g.tick(now);
  const s = state(g, now); assert(s.balloons.every(([i]) => i >= 0), 'balão sem dono');
  steps.push({ m: say === null ? null : m, now, say: say ?? '', want: s });
}
// Balões: dentro da tela, fora do Voltar, e nunca um por cima do outro, a não ser o que se rendeu
const places = [];
for (let k = 0; k < 400; k++) {
  const width = [360, 640, 844][k % 3], n = 1 + rnd(8), items = Array.from({ length: n }, (_, i) => ({ x: Math.round(width * (i * 2 + 1) / (n * 2)), top: 110 + rnd(40), w: 40 + rnd(150), h: 30 + rnd(70) })), put = place(items, width, 8, [110, 58]);
  put.forEach((b, i) => {
    assert(b.x >= 5 && b.x + b.w <= width - 5 && b.y >= 8, `fora da tela: ${JSON.stringify(b)}`); assert(b.x >= 110 || b.y >= 58, 'por cima do Voltar');
    put.slice(0, i).forEach(c => assert(b.under || c.under || b.x >= c.x + c.w || c.x >= b.x + b.w || b.y >= c.y + c.h || c.y >= b.y + b.h, 'um balão por cima do outro'));
  });
  assert(!put[0].under, 'o mais novo se vê sempre');
  const tags = items.map(({ x, top, w }) => ({ x, foot: top + 90, w: Math.min(120, w) })), low = plates(tags, width, 20);
  low.forEach(([x, y], i) => low.slice(0, i).forEach(([u, v], j) => assert(x >= u + tags[j].w || u >= x + tags[i].w || y >= v + 20 || v >= y + 20, 'um nome por cima do outro')));
  places.push({ width, items, want: put, tags, low });
}

// A cena: cada rosto tem um boneco, na tela, separado dos vizinhos; ninguém da turma sobra, e a roda fechada devolve o quintal
const code = fs.readFileSync('web/assets/cena.wasm'), MENU = 64;
async function scene(w) {
  const c = (await WebAssembly.instantiate(code)).instance.exports;
  let n = 0;
  c.width(w); c.init();
  return { c, step(k) { for (; k--; n++) c.draw(1, 3, n * 131 & 0xffffff, MENU, 0); }, box: i => [...new Float32Array(c.memory.buffer, c.box_at() + i * 16, 4)] };
}
let most = 0;
for (const w of [683, 854]) for (let at = 0; at < PICS.length; at++) {
  const { c, step, box } = await scene(w);
  c.ring(1); step(5);
  assert(Array.from({ length: 26 }, (_, i) => box(i)).every(b => !b[2]), 'sobrou alguém da turma na conversa vazia');
  for (let i = 0; i < SEATS; i++) c.guest(i, (at + i * 7) % PICS.length, i % 3, 0);
  step(20); assert(box(0)[2] === 0 || Math.abs(box(0)[0] + box(0)[2] / 2 - w * 0.4) > 40, 'chegou sem andar');
  step(200);
  for (let i = 0; i < SEATS; i++) {
    const [x, y, a, b] = box(i), face = PICS[(at + i * 7) % PICS.length];
    assert(a > 18 && b > 34, `${face} pequeno demais: ${a} por ${b}`); assert(y > 8 && y + b < 175, `${face} fora do lugar: ${y} a ${y + b}`);
    assert(x + a / 2 > 10 && x + a / 2 < w - 10, `${face} fora da tela`); assert.strictEqual(c.who_at(Math.round(x + a / 2), Math.round(y + b / 2)) >= 0, true, face);
  }
  most = Math.max(most, c.list());
  for (let i = 0; i < SEATS; i++) c.guest(i, -1, 0, 0);
  step(170); assert(!box(0)[2] && !box(7)[2], 'quem saiu ainda está na tela');
  c.ring(0); step(30); assert(box(0)[2] && box(7)[2], 'a turma não voltou');
}
assert(most < 2800, `figuras demais: ${most}`);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ steps, places }));
console.log(`  ok   conversa: ${steps.length} passos e ${places.length} arrumações de balões; os ${PICS.length} rostos em todos os lugares, com até ${most} figuras`);
