// Sons de navegação (#189): um gesto dá um som só, o de mais peso; os que se repetem revezam e não viram metralhadora; tocando música, silêncio. O roteiro serve ao Java.
import assert from 'node:assert/strict';
import { existsSync, statSync, writeFileSync } from 'node:fs';
import { Clicks, FILES, GAP, ORDER } from '../web/js/clicks.js';

const gesture = (c, t, kinds, still) => { for (const k of kinds) c.say(k); return c.take(t, still); };
const c = new Clicks();
assert.equal(gesture(c, 0, ['entra', 'abre']), 'abre', 'o botão que abre uma janela toca só o da janela');
assert.equal(gesture(c, 500, ['volta', 'fecha']), 'fecha');
assert.equal(gesture(c, 1000, ['fecha', 'entra', 'pergunta']), 'pergunta');
assert.equal(gesture(c, 1500, []), '');
assert.equal(gesture(c, 2000, ['entra', 'largada'], true), 'largada', 'a largada emenda na partida');
assert.equal(gesture(c, 2500, ['entra'], true), '', 'tocando música, nada');
assert.equal(gesture(c, 3000, []), '', 'e o que se calou não sai depois');
const run = Array.from({ length: 100 }, (_, i) => gesture(c, 4000 + i * 16, ['passa'])).filter(Boolean);
assert.ok(run.length <= 1600 / GAP + 1 && run.length > 12, `rolando depressa: ${run.length} em 1,6 s`);
assert.ok(run.every((n, i) => !i || n !== run[i - 1]), 'o mesmo duas vezes seguidas');
c.level = 0; assert.equal(gesture(c, 9000, ['liga']), '');
let size = 0;
for (const f of FILES) { const p = new URL(`../web/assets/nav/${f}.mp3`, import.meta.url); assert.ok(existsSync(p), `sem o som ${f}`); size += statSync(p).size; }
assert.ok(size < 100e3, `${size} bytes`);

let seed = 189;
const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
for (const v of [1, 2, 3]) { c.level = v; const was = c.volume; c.level = v - 1; assert.ok(c.volume < was, 'cada nível abaixo é mais baixo'); }
const d = new Clicks(), script = [];
for (let i = 0, t = 0; i < 2000; i++) {
  t += rnd(4) ? rnd(60) : 200 + rnd(900);
  const kinds = Array.from({ length: rnd(4) }, () => ORDER[rnd(ORDER.length)]), still = !rnd(6);
  if (!rnd(40)) d.level = rnd(4);
  script.push([t, kinds, still, d.level, gesture(d, t, kinds, still)]);
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ order: ORDER, files: FILES, script }));
console.log(`  ok   sons do menu: ${FILES.length} sons, ${Math.round(size / 1024)} KB, um por gesto; rolando a lista, ${run.length} em 1,6 s`);
