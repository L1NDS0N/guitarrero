import assert from 'node:assert';
import { after, test } from 'node:test';
import { WebSocket } from 'ws';
import { openDb } from './db.js';

process.env.GUITARRERO_SONGS = '../tests/songs/';
const { start } = await import('./index.js'), { draw } = await import('./cup.js'), { songs, limit } = await import('./songs.js');
const wait = ms => new Promise(ok => setTimeout(ok, ms));

/** Servidor com tempos bem curtos. */
async function stage({ rules, ...o } = {}) {
  const srv = await start({ port: 0, db: await openDb('file::memory:'), grace: 250, loadMs: 400, countdown: 30, cup: { beat: 20, rules: { rest: 80, ...rules } }, ...o }), shut = srv.close;
  up.add(srv);
  srv.close = async () => { if (up.delete(srv)) await shut(); };
  return srv;
}
const up = new Set();
after(() => Promise.all([...up].map(s => s.close())));
/** Um aparelho: joga sozinho toda partida que recebe. play(room): o que mandar no fim, ou nulo para não terminar. */
async function player(srv, name, play = () => 10, ip) {
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`, { headers: { 'x-forwarded-for': ip ?? `10.0.${Math.floor(player.n / 200)}.${player.n++ % 200}` } });
  const me = { ws, name, cup: null, box: [], results: [], loads: 0, stop: false, say: m => ws.send(JSON.stringify(m)) };
  ws.on('message', d => {
    const m = JSON.parse(d);
    me.box.push(m);
    if (m.t === 'cup') { me.cup = m; if (m.key) me.key = m.key; }
    if (m.t === 'room') me.room = m;
    if (m.t === 'result') me.results.push(m);
    if (me.stop) return;
    if (m.t === 'load') { me.loads++; me.load = m; me.say({ t: 'loaded' }); }
    if (m.t === 'go') { me.go = m.at; const hits = play(me); if (hits !== null) setTimeout(() => me.end(hits), 15); }
  });
  me.end = (hits, o = {}) => {
    const r = srv.rooms.all.get(me.room.room), N = limit(me.load.song, me.load.diff, me.load.lanes).notes;
    if (r) r.at = Date.now() - songs.get(me.load.song).length_ms;          // como se a música já tivesse acabado
    me.say({ t: 'end', score: hits * 50, hits, misses: N - hits, best: hits, ...o });
  };
  me.see = async (ok, ms = 4000) => { for (const t = Date.now(); !ok(me); await wait(5)) if (Date.now() - t > ms) throw new Error(`${name} não viu ${ok}: ${JSON.stringify(me.cup)}`); return me.cup; };
  await new Promise(ok => ws.once('open', ok));
  return me;
}
player.n = 0;
/** O primeiro abre, os outros entram com o código. */
const open = (p, o) => { p.say({ t: 'cup-new', name: p.name, pic: 'saci', ...o }); return p.see(x => x.cup?.you === 0); };
const enter = (p, code, o) => { p.say({ t: 'cup-enter', name: p.name, pic: 'saci', code, ...o }); return p.see(x => x.cup?.you >= 0); };
const over = p => p.see(x => x.cup?.phase === 'fim', 8000);
const said = (p, re) => p.see(q => q.box.some(m => m.t === 'err' && re.test(m.text)));
/** Uma roda pronta para começar: play(i) dá o que cada pessoa toca. */
async function circle(srv, n, play) {
  const all = [];
  for (let i = 0; i < n; i++) { all.push(await player(srv, `G${i}`, p => play(i, p))); await (i ? enter(all[i], all[0].cup.code) : open(all[0])); }
  await all[0].see(p => p.cup.people.length === n);
  return all;
}

test('sorteio: de 2 a 32 pessoas, todo mundo uma vez, e ninguém passa direto contra ninguém', () => {
  for (let n = 2; n <= 32; n++) for (let k = 0; k < 20; k++) {
    const r = draw(n), all = r.flat().filter(x => x !== null);
    assert.deepStrictEqual(all.sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));
    assert(Number.isInteger(Math.log2(r.length)) && r.every(([a]) => Number.isInteger(a)) && r.length < n && r.length * 2 >= n, `${n}: ${JSON.stringify(r)}`);
  }
});

for (const n of [2, 3, 5, 8, 16]) test(`torneio com ${n}: vence quem toca melhor, e os lugares fecham`, async () => {
  const srv = await stage(), all = await circle(srv, n, i => i + 1);
  all[0].say({ t: 'cup-go' });
  const c = await over(all[0]);
  await Promise.all(all.map(over));
  assert.strictEqual(c.rounds.length, Math.ceil(Math.log2(n)));
  assert.strictEqual(c.people[n - 1].place, 1, JSON.stringify(c));
  assert.strictEqual(c.people.filter(p => p.place === 2).length, 1);
  assert(c.people.every(p => p.place >= 1));
  for (const r of c.rounds) for (const m of r) if (m.b !== null) assert(m.w === Math.max(m.a, m.b) && m.s[0] === (m.a + 1) * 50 && m.s[1] === (m.b + 1) * 50);
  await srv.close();
});

test('quem abriu manda: música, dificuldade, notas e a largada; nome repetido, cheio, código errado e sair', async () => {
  const srv = await stage({ rules: { max: 3 } }), [a, b, c, d, e] = await Promise.all(['Zé', 'ze', 'Bia', 'Léo', 'Rui'].map(n => player(srv, n)));
  b.say({ t: 'cup-enter', name: 'ze', code: 'NADA' }); await said(b, /Não achei/);
  a.say({ t: 'cup-new', name: 'x' }); await said(a, /2 a 20/);
  const { code } = await open(a);
  assert.match(code, /^[A-Z]{4}$/);
  a.say({ t: 'cup-go' }); await said(a, /Falta gente/);
  b.say({ t: 'cup-enter', name: 'ze', code }); await said(b, /esse nome/);
  await enter(c, code.toLowerCase());
  const other = [...songs.keys()][1];
  c.say({ t: 'cup-set', diff: 3 }); c.say({ t: 'cup-go' });            // não manda
  a.say({ t: 'cup-set', diff: 2, lanes: 5, song: other }); a.say({ t: 'cup-set', diff: 9, lanes: 7, song: 'nada' });
  await c.see(p => p.cup.lanes === 5);
  assert.deepStrictEqual([c.cup.diff, c.cup.song, c.cup.phase, c.cup.boss], [2, other, 'aberto', 0]);
  await enter(d, code);
  e.say({ t: 'cup-enter', name: 'Rui', code }); await said(e, /cheio/);
  assert(!JSON.stringify(a.cup).includes(c.key), 'a chave é só de quem entrou');
  a.say({ t: 'cup-out' }); await c.see(p => p.cup.people.length === 2);
  assert.deepStrictEqual(c.cup.people.map(p => p.name), ['Bia', 'Léo']);      // agora quem manda é a Bia
  c.say({ t: 'cup-go' });
  await c.see(p => p.load); assert.deepStrictEqual([c.load.song, c.load.diff, c.load.lanes, c.load.mode], [other, 2, 5, 'duelo']);
  await srv.close();
});

test('de novo: a mesma roda joga outra vez, sem quem saiu', async () => {
  const srv = await stage(), all = await circle(srv, 3, i => i + 1);
  all[0].say({ t: 'cup-go' }); await Promise.all(all.map(over));
  all[2].say({ t: 'cup-out' });
  all[0].say({ t: 'cup-again' });
  await all[1].see(p => p.cup.phase === 'aberto' && p.cup.people.length === 2);
  assert(all[1].cup.rounds.length === 0 && all[1].cup.people.every(p => p.place === 0));
  all[0].say({ t: 'cup-go' });
  assert.strictEqual((await over(all[1])).people[1].place, 1);
  await srv.close();
});

test('dois torneios ao mesmo tempo não se misturam, e o vazio some', async () => {
  const srv = await stage({ rules: { empty: 150 } }), x = await circle(srv, 2, i => i + 1), y = await circle(srv, 3, i => 9 - i);
  assert.notStrictEqual(x[0].cup.code, y[0].cup.code);
  x[0].say({ t: 'cup-go' }); y[0].say({ t: 'cup-go' });
  const [c, d] = [await over(x[0]), await over(y[0])];
  assert(c.people[1].place === 1 && d.people[0].place === 1 && c.people.length === 2 && d.people.length === 3);
  for (const p of x) p.ws.terminate();
  for (const t = Date.now(); srv.cups.all.size > 1; await wait(20)) assert(Date.now() - t < 3000, 'o torneio vazio ficou');
  await srv.close();
});

test('queda: na espera volta para o mesmo lugar; no meio da partida, também; quem some perde', async () => {
  const srv = await stage(), [a, b] = await circle(srv, 2, () => null), { code } = a.cup;
  a.ws.terminate(); await b.see(p => p.cup.people[0].on === false);
  assert.strictEqual(b.cup.boss, 1);
  const a2 = await player(srv, 'G0', () => null); await enter(a2, code, { key: a.key });
  assert.strictEqual(a2.cup.you, 0);
  a2.say({ t: 'cup-go' }); await a2.see(p => p.go);
  a2.ws.terminate(); await wait(60);
  const a3 = await player(srv, 'G0', () => null); a3.stop = true; await enter(a3, code, { key: a.key });      // volta com a partida andando
  await a3.see(p => p.room?.phase === 'tocando'); a3.load = a2.load;
  a3.say({ t: 'state', score: 100, combo: 2, mult: 1, rock: 500, swing: 0 });
  await b.see(p => p.box.some(m => m.t === 'state' && m.score === 100));
  b.ws.terminate();
  const c = await over(a3);
  assert.strictEqual(c.people[0].place, 1); assert.strictEqual(a3.results[0].won, true);
  await srv.close();
});

test('não carregou a tempo: passa o outro', async () => {
  const srv = await stage(), [a, b] = await circle(srv, 2, () => 5);
  a.stop = true; b.say({ t: 'cup-go' }); a.say({ t: 'cup-go' });
  assert.strictEqual((await over(b)).people[1].place, 1);
  await a.see(p => p.results.length === 1); assert.strictEqual(a.results[0].won, false);
  await srv.close();
});

test('desistência: na partida e no descanso', async () => {
  const srv = await stage({ rules: { rest: 250 } }), all = await circle(srv, 4, i => (i === 0 ? null : i));
  all[0].say({ t: 'cup-go' });
  await all[0].see(p => p.go); all[0].say({ t: 'cup-out' });
  await all[1].see(p => p.cup.rounds.length === 2);
  const c = all[1].cup, fin = c.rounds[1][0], quits = Math.max(fin.a, fin.b), stays = Math.min(fin.a, fin.b);
  all[quits].say({ t: 'cup-out' });
  const end = await over(all[stays]);
  assert.strictEqual(end.people[stays].place, 1); assert.strictEqual(end.people[quits].place, 2); assert(end.people[0].place === 3);
  await srv.close();
});

test('empate: passa quem errou menos, e a partida sempre tem vencedor', async () => {
  const srv = await stage(), [a, b] = await circle(srv, 2, () => null);
  a.say({ t: 'cup-go' }); await Promise.all([a, b].map(p => p.see(q => q.go)));
  a.end(10, { score: 800 }); b.end(12, { score: 800 });
  const c = await over(a);
  assert.strictEqual(c.people[1].place, 1); assert(a.results[0].tie && b.results[0].won);
  await srv.close();
});

test('plateia: quem chega depois assiste, recebe os placares, e quem joga, não', async () => {
  const srv = await stage(), [a, b] = await circle(srv, 2, () => null), c = await player(srv, 'Vó');
  a.say({ t: 'cup-go' }); await a.see(p => p.go);
  c.say({ t: 'cup-enter', name: 'Vó', code: a.cup.code }); await c.see(p => p.cup);
  a.say({ t: 'state', score: 150, combo: 3, mult: 2, rock: 700, swing: 0 });
  await c.see(p => p.box.some(m => m.t === 'cup-live' && m.s[0].flat().includes(150)));
  assert(c.cup.you === -1 && !c.cup.key && !a.box.some(m => m.t === 'cup-live'));
  for (const p of [a, b]) p.say({ t: 'rtc', k: 'oi', id: 'x', on: true });
  a.say({ t: 'ice' }); a.say({ t: 'ping', c: 1 }); await a.see(p => p.box.some(m => m.t === 'pong'));
  assert(![...a.box, ...b.box].some(m => m.t === 'rtc' || m.t === 'ice'), 'sem ligação direta na chave');
  a.end(3); b.end(2); await over(c);
  a.say({ t: 'cup-again' }); await c.see(p => p.cup.phase === 'aberto'); await enter(c, a.cup.code); assert.strictEqual(c.cup.you, 2);
  await srv.close();
});

test('partida de torneio: a esteira da outra pessoa vale em toda fase, e a plateia das salas e os memes, não', async () => {
  const srv = await stage(), all = await circle(srv, 4, () => null), next = p => p.see(q => q.go && !q.done);
  all[0].say({ t: 'cup-go' });
  for (const phase of [0, 1]) {
    const on = []; for (const p of all) if (!p.out) { await next(p); on.push(p); }
    const a = on[0], b = on.find(p => p !== a && p.room.room === a.room.room);
    for (const p of [a, b]) p.say({ t: 'stands', on: true });
    a.say({ t: 'view', on: true, n: 0 });
    await b.see(q => q.box.some(m => m.t === 'stands' && m.view === true && m.open === false));
    const spy = await player(srv, 'Curioso'); spy.say({ t: 'watch', room: a.room.room }); await said(spy, /plateia/i);
    a.say({ t: 'meme', f: 'galo.mp3', title: 'Galo' }); await wait(30); assert(!b.box.some(m => m.t === 'meme'), `meme na fase ${phase}`);
    for (const p of on) { p.box.length = 0; p.go = 0; p.end(p.name === 'G0' ? 9 : p.name === 'G1' ? 8 : p.name === 'G2' ? 7 : 6); }
    if (!phase) for (const p of on) { await p.see(q => q.results.length); p.out = !p.results.at(-1).won; }
  }
  await over(all[0]);
  await srv.close();
});
