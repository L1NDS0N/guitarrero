// A história da carreira (#168): as cenas têm texto, gente e desenho para tudo, cabem no tempo, e o roteiro que Causo.java repete. node tests/causo_test.mjs [saida.json]
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Causo, DROP, PART, before, lasts, open, place, seen, sway, tidy, watched, won } from '../web/js/causo.js';

const read = f => JSON.parse(fs.readFileSync(new URL(`../shared/${f}`, import.meta.url))), T = read('causo.json'), dolls = read('causo-bonecos.json'), files = read('causo-arquivos.json'), N = T.scenes.length;
const text = s => s.say ?? s.note ?? s.verse.join('\n');

assert.strictEqual(N, PART * T.chapters.length); assert.strictEqual(new Set(T.scenes.map(s => s.id)).size, N);
// O nome de cada desenho traz a soma dele: trocar um muda o endereço, e o aplicativo instalado e a página em cache seguem com o de antes
assert(files.bonecos);
for (const [k, { file, size, sha }] of Object.entries(files)) {
  const b = fs.readFileSync(new URL(`../web/assets/causo/${file}`, import.meta.url)), sum = crypto.createHash('sha256').update(b).digest('hex');
  assert.deepStrictEqual([file, size, sha], [`${k}-${sum.slice(0, 8)}.webp`, b.length, sum], `${k}: causo-arquivos.json não é deste desenho; rode palcos.files()`);
}
for (const s of T.scenes) {
  assert(files[s.place], `${s.id}: falta o palco ${s.place}`);
  assert(s.steps[0].verse, `${s.id}: começa com o cordel de Pitoco`);
  const ms = lasts(s);
  assert(ms >= 30000 && ms <= 110000, `${s.id}: ${Math.round(ms / 1000)} s, fora de 30 s a 1 min 50 s`);
  let on = {};
  for (const [i, x] of s.steps.entries()) {
    const at = `${s.id} ${i}`;
    assert.strictEqual(['say', 'note', 'verse'].filter(k => k in x).length, 1, `${at}: uma coisa por vez`);
    assert(!/[—–]/.test(text(x)) && text(x).length <= (x.verse ? 170 : 150), `${at}: curto e sem travessão`);
    if (x.verse) { assert.strictEqual(x.verse.length, 6, `${at}: sextilha`); on = {}; }
    if (x.on) on = x.on;
    for (const [k, [px, pose]] of Object.entries(on)) { assert(T.cast[k] && dolls[pose ? `${k}_${pose}` : k], `${at}: falta o boneco ${k}`); assert(Math.abs(px) <= 200); }
    const xs = Object.values(on).map(v => v[0]).sort((a, b) => a - b);
    assert(xs.every((v, j) => !j || v - xs[j - 1] >= 180), `${at}: bonecos encostados`);
    if ('say' in x) { assert(on[x.who], `${at}: ${x.who} fala fora do palco`); const p = `${x.who}_${on[x.who][1] ?? 'fala'}`; assert(dolls[p] && dolls[`${p}_boca`], `${at}: ${p} sem boca`); }
  }
}
// A rima vai da vogal tônica em diante: em dó e paletó ela é a última letra, com o acento; nas outras bastam as duas últimas
const rhyme = l => { const s = l.replace(/[^\p{L} ]/gu, '').trim().toLowerCase(); return /[áéíóúâêô]$/.test(s) ? s.slice(-1) : s.normalize('NFD').replace(/[^a-z ]/g, '').slice(-2); };
for (const s of T.scenes) for (const { verse: v } of s.steps) if (v) assert(rhyme(v[1]) === rhyme(v[3]) && rhyme(v[3]) === rhyme(v[5]), `rima: ${v[1]} / ${v[3]} / ${v[5]}`);
for (const [k, [x, y, w, h, dx, dy]] of Object.entries(dolls)) if (k.endsWith('_boca')) { const [, , bw, bh] = dolls[k.slice(0, -5)]; assert(w > 0 && h > 0 && dx >= 0 && dy >= 0 && dx + w <= bw && dy + h <= bh, `${k} fora do boneco`); }

// O progresso: ver, vencer, ver
let step = tidy(undefined, N);
assert.strictEqual(won(step, N), 0, 'vencer antes de ver a primeira não adianta a história');
for (let k = 0; k < N; k++) {
  assert(open(step, k) && !seen(step, k) && !open(step, k + 1), `cena ${k} espera`);
  assert.strictEqual(won(step, N), step, 'uma cena por vez');
  step = watched(step, k); assert(seen(step, k)); assert.strictEqual(watched(step, k), step, 'rever não muda nada');
  const w = won(step, N); assert.strictEqual(w, k < N - 1 ? step + 1 : step); step = w;
}
assert.deepStrictEqual([tidy(99, N), tidy(-3, N), tidy('x', N), tidy(2.5, N)], [2 * N - 1, 0, 0, 0]);

// Na campanha (#167): cada capítulo se espalha pela lista, da primeira música ao fim, sem duas cenas no mesmo lugar; quem chega sem ver nenhuma vê o capítulo inteiro, na ordem
const tour = [];
for (let n = 4; n <= 60; n++) {
  const at = [...Array(PART).keys()].map(k => place(k, n)); for (let k = PART; k < N; k++) assert.strictEqual(place(k, n), at[k % PART], 'todo capítulo se espalha igual'); assert(at[0] === 0 && at[PART - 1] === n && at.every((v, k) => !k || v > at[k - 1]), `${n} músicas: ${at}`);
  let s = 0; const seenAt = [];
  for (let i = 0; i <= n; i++) {
    if (i) s = won(s, N, n, i);
    const k = before(s, n, i); if (k >= 0) { seenAt.push(i); s = watched(s, k); }
    assert.strictEqual(before(s, n, i), -1, 'perder e tentar de novo não repete nem adianta a história');
  }
  assert.deepStrictEqual(seenAt, at, `${n} músicas`);
  const more = [];                                           // e outra campanha, começada depois, traz o capítulo seguinte
  for (let i = 1; i <= n; i++) { s = won(s, N, n, i); const k = before(s, n, i); if (k >= 0) { more.push(k); s = watched(s, k); } }
  assert.deepStrictEqual(more, [5, 6, 7, 8, 9].slice(0, n === 4 ? 4 : 5), `${n} músicas, capítulo 2`);
  for (let s = 0; s < 2 * N; s++) for (let i = 0; i <= n; i++) tour.push([n, s, i, won(s, N, n, i), before(s, n, i)]);
}
assert.deepStrictEqual([4, 5, 7, 12].map(n => [0, 1, 2, 3, 4].map(k => place(k, n))), [[0, 1, 2, 3, 4], [0, 1, 3, 4, 5], [0, 2, 4, 5, 7], [0, 3, 6, 9, 12]]);
assert.deepStrictEqual([won(1, N, 12, 1), won(1, N), before(2, 12, 1), before(0, 4, 3)], [1, 2, -1, 0], 'cedo demais espera o lugar dela; atrasada, passa na primeira vez');

// Avançar completa a fala e só depois passa; voltar mostra a de antes, com o palco dela
{
  const c = new Causo(T.scenes[0]);
  c.tick(200); assert(c.typing && c.shown > 0 && c.shown < c.text.length); assert(!c.next()); assert.strictEqual(c.shown, c.text.length); assert.strictEqual(c.at, 0);
  c.next(); c.next(); c.next(); assert.strictEqual(c.at, 2); assert.deepStrictEqual(c.cast.map(x => x[2]), ['fala', '']);
  let flaps = 0, was = false; while (c.typing) { c.tick(16); if (c.mouth !== was) { flaps++; was = c.mouth; } } assert(flaps > 10, 'a boca mexe'); assert(!c.mouth, 'e fecha no fim');
  while (c.at < 8) c.next();
  c.before(); assert.strictEqual(c.at, 7); assert.strictEqual(c.cast.length, 3); assert(!c.typing);
  while (!c.next()); assert(c.over);
}
for (let t = 0; t < 20000; t += 37) { const [dx, dy, r] = sway(t, t % 5, true, DROP); assert(Math.abs(dx) <= 2 && dy <= 0 && dy >= -6 && Math.abs(r) < 0.04); }

if (process.argv[2]) {                                       // o roteiro para o Java: aparelho lento e rápido, com avanços e voltas no meio
  const out = [];
  let x = 7; const rnd = () => (x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const [k, s] of T.scenes.entries()) {
    const c = new Causo(s), acts = [], want = [];
    for (let i = 0; i < 700 && !c.over; i++) {
      const ms = 8 + Math.round(rnd() * 120), r = rnd(), act = r < 0.10 ? 1 : r < 0.115 ? 2 : 0;
      c.tick(ms); if (act === 1) c.next(); else if (act === 2) c.before();
      acts.push([ms, act]); want.push([c.at, c.t, c.shown, +c.typing, +c.mouth, +c.over, c.text, c.cast.map(([a, b, p, age]) => [a, b, p, age]), sway(c.t, i % 5, c.mouth, c.t)]);
    }
    out.push({ k, acts, want, lasts: lasts(s) });
  }
  fs.writeFileSync(process.argv[2], JSON.stringify({ scenes: out, tour, steps: [...Array(2 * N + 2).keys()].map(i => [i - 1, tidy(i - 1, N), won(tidy(i - 1, N), N), watched(tidy(i - 1, N), 2)]) }));
}
console.log(`  ok   história: ${N} cenas, ${T.scenes.map(s => `${Math.round(lasts(s) / 1000)} s`).join(', ')}`);
