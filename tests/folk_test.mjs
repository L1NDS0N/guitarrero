// A turma no menu: quem está onde, silhueta acesa, reação, câmera e quem vai para o microfone (shared/cena/web.c). Uso: node tests/folk_test.mjs [roteiro.json]; o Android repete o roteiro em FolkCheck.java.
import fs from 'node:fs';
import assert from 'node:assert';

const code = fs.readFileSync('web/assets/cena.wasm'), { names } = JSON.parse(fs.readFileSync('shared/quintal.json')), W = 854, MENU = 64, PLAY = 4;
async function yard() {
  const c = (await WebAssembly.instantiate(code)).instance.exports;
  let n = 0;
  c.width(W); c.init();
  return {
    c, step(k = 1, f = MENU, dt = 1) { for (; k--; n += dt) c.draw(dt, 3, Math.round(n * 131) & 0xffffff, f, 0); },
    box: w => [...new Float32Array(c.memory.buffer, c.box_at() + w * 16, 4)],
    list() { const q = c.list(); return Buffer.from(new Uint8Array(c.memory.buffer, c.vtx_at(), q * 128)); },
  };
}
const mid = ([x, y, w, h]) => [Math.round(x + w / 2), Math.round(y + h / 2)];

// Todos os da banda têm nome, lugar e são achados no próprio lugar
const a = await yard();
assert.strictEqual(a.c.who_at(100, 100), -1, 'antes do primeiro quadro');
a.step(60);
assert.strictEqual(names.length, 26);
for (let w = 0; w < 8; w++) { const b = a.box(w); assert(b[2] > 15 && b[3] > 20 && b[0] > 0 && b[0] + b[2] < W && b[1] > 0 && b[1] + b[3] < 240, `${names[w]} fora da tela: ${b}`); assert.strictEqual(a.c.who_at(...mid(b)), w, names[w]); }
assert.strictEqual(a.c.who_at(W / 2, 230), -1, 'chão'); assert.strictEqual(a.c.who_at(W / 2, 5), -1, 'céu');

// Acender não mexe em ninguém, e apagar devolve o quadro igual
const b = await yard(), c = await yard();
b.step(60); c.step(60); b.c.glow(3); b.step(20); c.step(20);
assert(b.list().length > c.list().length, 'silhueta apagada'); assert.deepStrictEqual(b.box(3), c.box(3), 'acender mudou a pessoa de lugar');
b.c.glow(-1); b.step(60); c.step(60);
assert(b.list().equals(c.list()), 'sobrou luz');

// Cada um reage, a câmera chega perto e volta; nunca passa da beira do que está desenhado
for (let w = 0; w < 8; w++) for (const near of [0, 1, 2]) {
  const p = await yard(), q = await yard();
  p.step(60); q.step(60); p.c.poke(w, near);
  let moved = 0, big = 0;
  for (let k = 0; k < 400; k++) {
    p.step(); q.step();
    const m = p.box(w), o = q.box(w);
    if (near === 0 && Math.abs(m[0] - o[0]) + Math.abs(m[1] - o[1]) + Math.abs(m[2] - o[2]) + Math.abs(m[3] - o[3]) > 1) moved++;
    if (near) { const f = p.box(w === 0 ? 1 : 0)[3] / q.box(w === 0 ? 1 : 0)[3]; big = Math.max(big, f); assert(f < 1.6, `perto demais: ${f}`); }
    const v = new Float32Array(p.c.memory.buffer, p.c.vtx_at(), p.c.list() * 32);
    let l = 1e9, r = -1e9, t = 1e9, u = -1e9;
    for (let i = 0; i < v.length; i += 8) { l = Math.min(l, v[i]); r = Math.max(r, v[i]); t = Math.min(t, v[i + 1]); u = Math.max(u, v[i + 1]); }
    assert(l <= 0.01 && r >= W - 0.01 && t <= 0.01 && u >= 239.9, `${names[w]}: a câmera mostrou vazio: ${[l, r, t, u]}`);
  }
  if (near === 0) assert(moved > 15, `${names[w]} não reagiu: ${moved}`); else assert(big > 1.2, `${names[w]}: a câmera não chegou perto: ${big}`);
  p.step(500); q.step(500);
  assert.deepStrictEqual(p.box(w).map(Math.round), q.box(w).map(Math.round), `${names[w]} não voltou ao normal`);
}

// Na partida nada disto vale: nem acende, nem mexe, e a cena sai igual, ponto por ponto
const g = await yard(), h = await yard();
g.step(60); h.step(60); g.step(1, PLAY); h.step(1, PLAY);
g.c.glow(0); g.c.poke(0, 2);
for (let k = 0; k < 300; k++) { g.step(1, PLAY); h.step(1, PLAY); assert(g.list().equals(h.list()), `a partida mudou no quadro ${k}`); }

// Quem toca vai para o microfone, o cantor fica no lugar dele, e ninguém some de um quadro para o outro
const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
for (const [part, w] of [[1, 1], [2, 2], [3, 3], [4, 5]]) {
  const p = await yard(), q = await yard(), sit = (o, w) => { let x = 0, y = 0, h = 0; for (let k = 0; k < 120; k++) { o.step(); const b = o.box(w); x += (b[0] + b[2] / 2) / 120; y += (b[1] + b[3]) / 120; h += b[3] / 120; } return [x, y, h]; };
  p.step(60); q.step(60);
  const mic = sit(p, 0), seat = sit(p, w);
  sit(q, 0); sit(q, 0);
  p.c.lead(part, 0);
  let last = [0, w].map(i => mid(p.box(i))), most = 0;
  for (let k = 0; k < 200; k++) { p.step(); q.step(); const is = [0, w].map(i => mid(p.box(i))); most = Math.max(most, far(is[0], last[0]), far(is[1], last[1])); last = is; }
  assert(most < 22, `${names[w]}: salto de ${most} pontos na troca`);
  const front = sit(p, w), back = sit(p, 0);
  assert(far(front, mic) < 30 && far(back, seat) < 30, `${names[w]} em ${front}, microfone em ${mic}; cantor em ${back}, lugar em ${seat}`);
  assert(front[2] > back[2] * 1.15, `${names[w]} não ficou maior que o cantor`);
  p.c.lead(0, 0); p.step(200);
  assert(far(sit(p, 0), mic) < 30 && far(sit(p, w), seat) < 30, `${names[w]} e o cantor não voltaram`);
  p.c.lead(part, 1); p.step();                               // menos movimento: já no lugar, num quadro só
  assert(far(mid(p.box(w)), [mic[0], 0]) < 200 && Math.abs(mid(p.box(w))[0] - mic[0]) < 40, `${names[w]} foi aos pulinhos em Menos movimento`);
}
{                                                             // na partida: guitarra é a cena de sempre, e a troca não pesa mais
  const p = await yard(), q = await yard(), sum = [0, 0, 0, 0, 0];
  p.c.lead(0, 1); for (let k = 0; k < 600; k++) { p.step(1, PLAY); q.step(1, PLAY); assert(p.list().equals(q.list()), 'guitarra mudou a cena'); }
  for (let part = 0; part < 5; part++) { const o = await yard(); o.c.lead(part, 0); for (let k = 0; k < 3000; k++) { o.step(1, PLAY); sum[part] += o.c.list() / 3000; } }
  assert(Math.max(...sum) < sum[0] * 1.05, `figuras por quadro: ${sum}`);
}

// Bichos e lendas também têm nome: numa noite comprida, quase todos aparecem e são achados
const n = await yard(), seen = new Set();
for (let k = 0; k < 60000 && seen.size < 18; k++) {
  n.step(1, MENU, 2);
  if (k % 30) continue;
  for (let w = 8; w < 26; w++) { const m = n.box(w); if (m[2] > 4 && m[0] > 0 && m[0] + m[2] < W && n.c.who_at(...mid(m)) === w) seen.add(w); }
}
assert(seen.size >= 16 && seen.has(25) && seen.has(22), `só apareceram ${[...seen].map(w => names[w])}`);

// Os números da turma (shared/cena/numeros.c): na virada do compasso, sem tranco, um de cada vez, e só com a música tocando
const head = (o, w) => new Int16Array(o.c.memory.buffer, o.c.crowns() + w * 6, 3).slice(), step3 = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
const SHOWS = ['fole', 'palmas', 'par'], BPM = 80, beatAt = k => k * 4096 * BPM / 3600;
const play = (o, k, f = PLAY, mult = 4) => { o.c.draw(1, mult, Math.round(beatAt(k)) & 0xffffff, f, 0); return o.c.showing(); };
{
  const o = await yard(), count = { fole: 0, palmas: 0, par: 0, virada: 0 }, order = [];
  let was = 0, last = null, most = 0;
  for (let k = 0; k < 3600 * 12; k++) {
    const s = play(o, k), bar = beatAt(k) / 16384, b = [2, 3, 5, 6, 7].map(w => head(o, w));
    for (const [on, name] of [[(s & 3) && (s & 3) !== (was & 3), SHOWS[(s & 3) - 1]], [s & 4 && !(was & 4), 'virada']]) if (on) {
      assert(bar % 1 < 0.02, `${name} começou no meio do compasso: ${bar}`);
      count[name]++; if (name !== 'virada') order.push(name); else assert.strictEqual(Math.floor(bar) % 8, 7, 'a virada fecha a frase');
    }
    assert(!((s & 3) && (was & 3) && (s & 3) !== (was & 3)), 'um número emendou no outro');
    if (last && (s | was)) most = Math.max(most, ...b.map((p, i) => step3(p, last[i])));
    was = s; last = b;
  }
  assert(Object.values(count).every(n => n > 4) && order.every((n, i) => n !== order[i - 1]), `números em 12 min: ${JSON.stringify(count)} ${order}`);
  assert(most > 5 && most < 30, `tranco de ${most} pontos num quadro`);
  // O susto, o solo e o fim cortam o que estiver acontecendo, e a pessoa volta para o lugar dela sem salto
  for (const [f, name] of [[PLAY | 2, 'susto'], [PLAY | 16, 'solo'], [PLAY | 128, 'solo vocal'], [8, 'fim'], [0, 'parada']]) for (const kind of [1, 2, 3]) {
    const p = await yard();
    let k = 0; while ((play(p, k++) & 3) !== kind) assert(k < 3600 * 12, 'não veio');
    for (const end = k + 170; k < end; k++) play(p, k);
    let left = 0, was = [3, 5, 6, 7].map(w => head(p, w)), jump = 0;
    while (play(p, f & PLAY ? k++ : k, f, f === 8 ? 0 : 4) & 3) { const is = [3, 5, 6, 7].map(w => head(p, w)); jump = Math.max(jump, ...is.map((b, i) => step3(b, was[i]))); was = is; assert(++left < 420, `${name}: ${SHOWS[kind - 1]} não acabou`); }
    assert(jump < 60, `${name}: ${SHOWS[kind - 1]} deu um salto de ${jump}`);
  }
  // Quem está no microfone não sai de lá para dançar nem larga o instrumento, e no menu não há número nenhum
  const v = await yard(), n = await yard(); v.c.lead(4, 1);
  for (let k = 0; k < 3600 * 4; k++) { const s = play(v, k) & 3; assert(s < 2, `a cantora está no microfone e veio ${SHOWS[s - 1]}`); assert.strictEqual(play(n, k, MENU), 0, 'número no menu'); }
  console.log(`  ok   números da turma: em 12 min, ${Object.entries(count).map(([n, k]) => `${n} ${k}`).join(', ')}; a cabeça anda no máximo ${Math.round(most)} por quadro`);
}

// Roteiro para o Android: a mesma cena convertida tem de dar as mesmas caixas e os mesmos achados
if (process.argv[2]) {
  const s = await yard(), out = [];
  let seed = 5;
  const rnd = m => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % m;
  for (let k = 0; k < 400; k++) {
    const op = rnd(4), who = rnd(27) - 1, near = rnd(3), steps = 1 + rnd(40), x = rnd(W), y = rnd(240);
    if (op === 1) s.c.glow(who); if (op === 2) s.c.poke(who, near); if (op === 3) s.c.lead(who, near & 1);
    for (let i = 0; i < steps; i++) s.c.draw(2, 3, (k * 40 + i) * 200, MENU, 0);
    out.push([op, who, near, steps, x, y, s.c.who_at(x, y), s.c.list(), Array.from({ length: 26 }, (_, w) => s.box(w)[2] > 0 ? s.box(w).map(v => Math.round(v * 8)) : 0)]);
  }
  s.c.lead(0, 1);
  for (let k = 0, all = 0; k < 120; k++) {                    // e quatro minutos de música, com os números da turma
    for (let i = 0; i < 60; i++) { s.c.draw(2, 4, (k * 60 + i) * 182, PLAY, 0); all |= 1 << (s.c.showing() & 3); }
    out.push([4, -1, 0, 60, 0, 0, s.c.who_at(0, 0), s.c.list(), Array.from({ length: 8 }, (_, w) => [...head(s, w)])]);
    if (k === 119) assert((all & 14) === 14, `o roteiro não passou por todos: ${all}`);
  }
  fs.writeFileSync(process.argv[2], JSON.stringify(out));
}
console.log(`  ok   quintal: os 8 da banda e ${seen.size} dos 18 bichos e lendas achados, acesos e cutucados; quem toca vai para o microfone; na partida, nada mais muda`);
