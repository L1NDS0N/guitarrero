// A turma no menu: quem está onde, silhueta acesa, reação e câmera (shared/cena/web.c). Uso: node tests/folk_test.mjs [roteiro.json]; o Android repete o roteiro em FolkCheck.java.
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

// Bichos e lendas também têm nome: numa noite comprida, quase todos aparecem e são achados
const n = await yard(), seen = new Set();
for (let k = 0; k < 60000 && seen.size < 18; k++) {
  n.step(1, MENU, 2);
  if (k % 30) continue;
  for (let w = 8; w < 26; w++) { const m = n.box(w); if (m[2] > 4 && m[0] > 0 && m[0] + m[2] < W && n.c.who_at(...mid(m)) === w) seen.add(w); }
}
assert(seen.size >= 16 && seen.has(25) && seen.has(22), `só apareceram ${[...seen].map(w => names[w])}`);

// Roteiro para o Android: a mesma cena convertida tem de dar as mesmas caixas e os mesmos achados
if (process.argv[2]) {
  const s = await yard(), out = [];
  let seed = 5;
  const rnd = m => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % m;
  for (let k = 0; k < 400; k++) {
    const op = rnd(3), who = rnd(27) - 1, near = rnd(3), steps = 1 + rnd(40), x = rnd(W), y = rnd(240);
    if (op === 1) s.c.glow(who); if (op === 2) s.c.poke(who, near);
    for (let i = 0; i < steps; i++) s.c.draw(2, 3, (k * 40 + i) * 200, MENU, 0);
    out.push([op, who, near, steps, x, y, s.c.who_at(x, y), s.c.list(), Array.from({ length: 26 }, (_, w) => s.box(w)[2] > 0 ? s.box(w).map(v => Math.round(v * 8)) : 0)]);
  }
  fs.writeFileSync(process.argv[2], JSON.stringify(out));
}
console.log(`  ok   quintal: os 8 da banda e ${seen.size} dos 18 bichos e lendas achados, acesos e cutucados; na partida, nada muda`);
