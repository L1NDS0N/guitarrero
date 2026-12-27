// Memes (web/js/memes.js e server/memes.js) com o site imitado: nada aqui vai à internet. Só passa nome de arquivo da pasta de sons, a busca tem
// cache e teto, e a fila toca um de cada vez. Grava o roteiro que o Android refaz (tests/android_test.sh).
import assert from 'node:assert';
import fs from 'node:fs';
import * as web from '../web/js/memes.js';
import * as server from '../server/memes.js';

/** Uma página no formato do MyInstants, com títulos inventados. */
export const site = l => `<html><title>MyInstants</title><div id="instants_container">${l.map(([f, t]) => `<div class="instant"><div class="circle small-button-background" style="background-color:#F00;"></div>
<button class="small-button" onclick="play('${f}', 'loader-1', 'x-1')" title="Play ${t} sound" type="button"></button><a href="/pt/instant/x-1/" class="instant-link link-secondary">${t}</a></div>`).join('\n')}</div></html>`;
const S = '/media/sounds/', pages = [
  site([[`${S}galo-doido.mp3`, 'Galo doido'], [`${S}sanfona_1.mp3`, 'Sanfona &amp; zabumba'], [`${S}n%C3%A3o%20(2).mp3`, ' N&atilde;o &#39;agora&#39; \n '], [`${S}a+b&amp;c.mp3`, '&#x1F525; Fogo &#233;'], [`${S}galo-doido.mp3`, 'Repetido']]),
  site([['https://outro.example/x.mp3', 'De fora'], [`${S}../../x.mp3`, 'Sobe'], [`${S}pasta/x.mp3`, 'Pasta'], [`${S}%2e%2e%2fx.mp3`, 'Sobe escondido'], [`${S}%E0%A4%A.mp3`, 'Torto'], [`${S}%FF.mp3`, 'Torto também'], [`${S}x.wav`, 'Outro tipo'], [`${S}vazio.mp3`, ' &#8203; '], [`${S}bom.mp3`, 'Bom'], [`${S}nul&#0;&#55357;.mp3`, 'Letra que não existe']]),
  site(Array.from({ length: 45 }, (_, i) => [`${S}m${i}.mp3`, `Meme ${i}`])), 'página de outra coisa', '',
  '<div class="instant"><a class="instant-link">sem botão</a></div><div class="instant"><button onclick="play(\'/media/sounds/so.mp3\')"></button></div>',
];
const parsed = pages.map(server.parse);
assert.deepStrictEqual(parsed[0], [{ f: 'galo-doido.mp3', title: 'Galo doido' }, { f: 'sanfona_1.mp3', title: 'Sanfona & zabumba' }, { f: 'não (2).mp3', title: "N&atilde;o 'agora'" }, { f: 'a+b&c.mp3', title: '🔥 Fogo é' }]);
assert.deepStrictEqual(parsed[1].map(m => m.f), ['bom.mp3', 'nul.mp3']);
assert.deepStrictEqual(parsed.slice(2).map(l => l.length), [30, 0, 0, 0]);

// O que veio de outra pessoa, ou de quem finge ser o jogo
const recados = [['galo.mp3', 'Galo'], ['galo.mp3', `  ${'á🔥 '.repeat(40)}`], ['galo.mp3', 'uma\n\tlinha\u200b\u202e só\ud83d'], ['galo.mp3', ''], ['galo.mp3', '\u200b'], ['galo.mp3', 7], [7, 'x'], [null, 'x'], ['', 'x'], ['.mp3', 'x'], ['galo.MP3', 'x'], ['galo.mp3 ', 'x'],
  ['https://www.myinstants.com/media/sounds/galo.mp3', 'x'], ['//outro.example/galo.mp3', 'x'], ['http://outro.example/galo.mp3', 'x'], ['javascript:alert(1).mp3', 'x'], ['../galo.mp3', 'x'], ['a/b.mp3', 'x'], ['a\\b.mp3', 'x'], ['a..mp3', 'x'],
  ['a%2fb.mp3', 'x'], ['a?b.mp3', 'x'], ['a#b.mp3', 'x'], ['a@b.mp3', 'x'], ["a'b.mp3", 'x'], ['a\nb.mp3', 'x'], [`${'g'.repeat(116)}.mp3`, 'x'], [`${'g'.repeat(117)}.mp3`, 'x'], ['ção é (1)+~!.mp3', 'x']];
const cleaned = recados.map(([f, title]) => {
  const m = web.clean({ f, title });
  assert.deepStrictEqual(server.clean({ f, title }), m, `servidor e web discordam de ${f}`);
  if (m) { const u = new URL(web.url(m.f)); assert(u.origin === web.SITE && /^\/media\/sounds\/[^/]+\.mp3$/.test(u.pathname) && !u.search && !u.hash, u.href); }
  return m && [m.f, m.title, web.url(m.f)];
});
assert.deepStrictEqual(cleaned.map((m, i) => m && i).filter(i => i !== null && i !== false), [0, 1, 2, 23, 26, 28]);
assert.strictEqual([...cleaned[1][1]].length, 60 - 1, 'corta em 60 letras, sem o espaço do fim'); assert.strictEqual(cleaned[2][1], 'uma linha só');
for (const m of [null, 1, 'x', [], {}]) assert(web.clean(m) === null && server.clean(m) === null);

// A vez de tocar: um de cada vez, até 8 s, e três esperando
let seed = 23;
const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, line = new web.Line(), pace = new web.Pace(), steps = [];
let since = null, was = null;
for (let i = 0, t = 1000; i < 3000; i++, t += rnd(900)) {
  const what = rnd(20), m = { f: `m${i}.mp3`, title: 't' }, who = ['', 'Ana', 'Bia'][rnd(3)];
  let ok = 0;
  if (what < 6) { const w = pace.wait(who, t); ok = pace.pass(who, t, who ? 500 : 0) ? 1 : 0; assert.strictEqual(!!ok, w <= (who ? 500 : 0)); if (ok) ok += +line.push(m, t); }
  else if (what < 9) line.live(t); else if (what === 9) line.next(t); else if (what === 10 && !rnd(4)) line.stop(); else line.step(t);
  if (line.now !== was) { was = line.now; since = t; }
  assert(line.wait.length <= web.WAITING && (line.now || !line.wait.length));
  steps.push([t, what, who, m.f, ok, line.now?.f ?? '', line.wait.length, pace.wait(who, t)]);
}
assert(since > 0);
{
  const l = new web.Line();
  for (let i = 0; i < 5; i++) assert.strictEqual(l.push({ f: `${i}` }, 0), i < 4);
  l.live(500); l.live(900); l.step(8499); assert.strictEqual(l.now.f, '0'); l.step(8500); assert.strictEqual(l.now.f, '1', '8 s de som');
  l.step(18499); assert.strictEqual(l.now.f, '1'); l.step(18500); assert.strictEqual(l.now.f, '2', '10 s sem o site responder');
  l.stop(); assert(!l.now && !l.wait.length);
}
let list = [];
for (let i = 0; i < 40; i++) list = web.put(list, { f: `${i % 35}.mp3`, title: 't' });
assert(list.length === 30 && list[0].f === '4.mp3' && new Set(list.map(m => m.f)).size === 30);
assert.deepStrictEqual(web.quick([list[0]], [list[0], list[1]], [list[2], list[3]]).map(m => m.f), [0, 1, 2].map(i => list[i].f));
assert.deepStrictEqual(web.kept([{ f: 'a.mp3', title: 'A' }, null, { f: 'http://x/a.mp3', title: 'A' }, 3]), [{ f: 'a.mp3', title: 'A' }]); assert.deepStrictEqual(web.kept('x'), []);

// A busca: cache, teto, junção de pedidos iguais, site fora do ar e site mudado
{
  let now = 1e6, down = false, asked = [], body = site([[`${S}galo.mp3`, 'Galo']]);
  const f = new server.Finder({ now: () => now, get: async u => { asked.push(u); if (down) throw new Error('rede'); return new Response(body); } });
  const [a, b] = await Promise.all([f.search('  Galo   DOIDO '), f.search('galo doido')]);
  assert.deepStrictEqual(a, [{ f: 'galo.mp3', title: 'Galo' }]); assert.strictEqual(a, b); assert.deepStrictEqual(asked, ['https://www.myinstants.com/pt/search/?name=galo%20doido']);
  await f.search(''); assert.strictEqual(asked[1], 'https://www.myinstants.com/pt/index/br/');
  now += 599999; await f.search('GALO doido'); assert.strictEqual(asked.length, 2, 'cache de 10 minutos');
  now += 2; down = true; assert.strictEqual((await f.search('galo doido'))[0].f, 'galo.mp3', 'fora do ar, vale o guardado'); assert.strictEqual(asked.length, 3);
  await assert.rejects(f.search('nova')); down = false; body = '<html>Manutenção</html>'; await assert.rejects(f.search('nova'), /mudou/);
  body = '<title>MyInstants</title>'; assert.deepStrictEqual(await f.search('nova'), []);
  for (let i = 0; i < 6; i++) await f.search(`p${i}`);
  await assert.rejects(f.search('mais uma'), /calma/); assert.strictEqual(asked.length, 12, 'dez idas ao site por minuto');
  now += 60001; await f.search('mais uma');
  const big = new server.Finder({ get: async () => new Response('MyInstants'.repeat(4e5)) }); assert.deepStrictEqual(await big.search('x'), []);
}

if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ pages, parsed, recados, cleaned, steps, list: list.map(m => m.f), norm: ['  Galo   DOIDO ', '', 'É\n\u200bÃ', 'x'.repeat(80)].map(q => [q, server.norm(q)]) }));
console.log(`  ok   memes: ${pages.length} páginas lidas, ${recados.length} recados conferidos, ${steps.length} passos da fila, cache e teto da busca`);
