import assert from 'node:assert';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { after, test } from 'node:test';
import { WebSocket } from 'ws';
import { openDb } from './db.js';

process.env.GUITARRERO_SONGS = '../tests/songs/';
const { start } = await import('./index.js'), { draw, monthOf, timesOf, RULES } = await import('./cup.js'), { songs, limit } = await import('./songs.js');
const wait = ms => new Promise(ok => setTimeout(ok, ms)), real = Date.now;

/** Servidor com um torneio marcado para daqui a `soon` ms, e tudo o mais bem curto. */
async function stage({ soon = 400, db, at = Date.now() + soon, rules, ...o } = {}) {
  db ??= await openDb('file::memory:');
  const srv = await start({ port: 0, db, grace: 250, loadMs: 400, countdown: 30, cup: { beat: 20, times: () => [at], rules: { open: 60000, rest: 80, back: 300, sameIp: 99, ...rules } }, ...o });
  const shut = srv.close;
  up.add(srv);
  Object.assign(srv, { db, at, close: async () => { if (up.delete(srv)) await shut(); } });
  if (at - Date.now() < 60000 && rules?.open === undefined) while (!srv.cups.cup) await wait(5);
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
  me.see = async (ok, ms = 4000) => { for (const t = real(); !ok(me); await wait(5)) if (real() - t > ms) throw new Error(`${name} não viu ${ok}: ${JSON.stringify(me.cup)}`); return me.cup; };
  await new Promise(ok => ws.once('open', ok));
  return me;
}
player.n = 0;
const enter = (p, o) => { p.say({ t: 'cup-enter', name: p.name, pic: 'saci', ...o }); return p.see(x => x.cup?.you >= 0); };
const over = p => p.see(x => x.cup?.phase === 'fim', 8000);

test('agenda: 12h, 18h e 21h de Brasília, hoje e amanhã; mês vira à meia-noite de lá', () => {
  const t = Date.UTC(2026, 11, 27, 1, 30);                          // 26/12, 22h30 em Brasília
  assert.deepStrictEqual(timesOf(t).map(x => new Date(x).toISOString().slice(5, 16)), ['12-26T15:00', '12-26T21:00', '12-27T00:00', '12-27T15:00', '12-27T21:00', '12-28T00:00']);
  assert.strictEqual(monthOf(Date.UTC(2027, 0, 1, 2, 59)), Date.UTC(2026, 11, 1, 3));
  assert.strictEqual(monthOf(Date.UTC(2027, 0, 1, 3)), Date.UTC(2027, 0, 1, 3));
});

test('sorteio: de 2 a 32 pessoas, todo mundo uma vez, e ninguém passa direto contra ninguém', () => {
  for (let n = 2; n <= 32; n++) for (let k = 0; k < 20; k++) {
    const r = draw(n), all = r.flat().filter(x => x !== null);
    assert.deepStrictEqual(all.sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));
    assert(Number.isInteger(Math.log2(r.length)) && r.every(([a]) => Number.isInteger(a)) && r.length < n && r.length * 2 >= n, `${n}: ${JSON.stringify(r)}`);
  }
});

for (const n of [2, 3, 5, 8, 16, 32]) test(`torneio com ${n}: vence quem toca melhor, lugares, pontos e ranking`, async () => {
  const srv = await stage({ soon: 400 + n * 25 }), all = [];
  for (let i = 0; i < n; i++) { all.push(await player(srv, `Gente ${i}`, () => i + 1)); await enter(all[i]); }
  const c = await over(all[0]), rounds = Math.ceil(Math.log2(n)), best = c.people[n - 1];
  await Promise.all(all.map(over));
  assert.strictEqual(c.rounds.length, rounds);
  assert.strictEqual(best.place, 1, JSON.stringify(c));
  assert.strictEqual(c.people.filter(p => p.place === 2).length, 1);
  assert(c.people.every(p => p.place >= 1 && p.points === 1 + 3 * c.rounds.flat().filter(m => m.b !== null && m.w === c.people.indexOf(p)).length));
  for (const r of c.rounds) for (const m of r) if (m.b !== null) assert(m.w === Math.max(m.a, m.b) && m.s[0] === (m.a + 1) * 50 && m.s[1] === (m.b + 1) * 50);
  assert(all.every((p, i) => p.loads === p.results.length && p.cup.you === i && p.cup.prize === (i === n - 1 && n >= RULES.star ? 'campeao' : 'torneio')));
  assert.strictEqual(new Set(all.filter(p => p.loads).map(p => p.box.find(m => m.t === 'go').at)).size <= 3, true, 'a primeira fase larga junta');
  assert.strictEqual(srv.rooms.all.size, 0);
  await srv.cups.saving;
  all[0].say({ t: 'cup-top' });
  await all[0].see(p => p.box.some(m => m.t === 'cup-top'));
  const top = all[0].box.find(m => m.t === 'cup-top').list;
  assert.strictEqual(top.length, Math.min(10, n));
  assert(top[0].points >= top.at(-1).points && top.find(p => p.name === `Gente ${n - 1}`).stars === (n >= RULES.star ? 1 : 0), JSON.stringify(top));
  assert.strictEqual(await srv.db.openCup(), null);
  await srv.close();
});

test('pouca gente: não acontece, e nada entra no ranking', async () => {
  const srv = await stage(), a = await player(srv, 'Zé');
  await enter(a);
  const c = await over(a);
  assert(c.few && !c.prize && c.rounds.length === 0);
  assert.deepStrictEqual(await srv.db.cupTop(0), []);
  await srv.close();
});

test('inscrição: antes da hora, nome repetido, cheio, mesma internet, desistir e entrar de novo', async () => {
  const far = await stage({ soon: 1e6, rules: { open: 1000 } }), x = await player(far, 'Zé');
  x.say({ t: 'cups' }); await x.see(p => p.box.some(m => m.t === 'cups'));
  assert.deepStrictEqual(x.box.find(m => m.t === 'cups').list, [far.at]);
  x.say({ t: 'cup-enter', name: 'Zé' }); await x.see(p => p.box.some(m => m.t === 'err' && /ainda não abriu/.test(m.text)));
  await far.close();
  const srv = await stage({ soon: 5000, rules: { max: 3, sameIp: 2 } }), said = (p, re) => p.see(q => q.box.some(m => m.t === 'err' && re.test(m.text)));
  const [a, b, c, d, e] = await Promise.all(['Zé', 'ze', 'Bia', 'Ana', 'Léo'].map((n, i) => player(srv, n, null, i < 4 ? '10.9.9.9' : undefined)));
  await enter(a);
  b.say({ t: 'cup-enter', name: 'ze' }); await said(b, /esse nome/);
  b.say({ t: 'cup-enter', name: 'x' }); await said(b, /2 a 20/);
  await enter(c);
  d.say({ t: 'cup-enter', name: 'Ana' }); await said(d, /mesma internet/);
  a.say({ t: 'cup-enter', name: 'Outro' });                       // já está dentro: nada muda
  await enter(e);
  const f = await player(srv, 'Rui'); f.say({ t: 'cup-enter', name: 'Rui' }); await said(f, /cheio/);
  assert.deepStrictEqual(srv.cups.cup.people.map(p => p.name), ['Zé', 'Bia', 'Léo']);
  c.say({ t: 'cup-out' }); await a.see(p => p.cup.people.length === 2);
  await enter(f); assert.strictEqual(f.cup.you, 2);
  assert(!JSON.stringify(a.cup).includes(f.key), 'a chave é só de quem entrou');
  await srv.close();
});

test('queda: na espera volta para o mesmo lugar; no meio da partida, também; quem some perde', async () => {
  const srv = await stage({ soon: 700 });
  const a = await player(srv, 'Zé', () => null), b = await player(srv, 'Maria', () => null);
  await enter(a); await enter(b);
  a.ws.terminate(); await b.see(p => p.cup.people[0].on === false);
  const a2 = await player(srv, 'Zé', () => null); await enter(a2, { key: a.key });
  assert.strictEqual(a2.cup.you, 0);
  await a2.see(p => p.go);
  a2.ws.terminate(); await wait(60);
  const a3 = await player(srv, 'Zé', () => null); a3.stop = true; await enter(a3, { key: a.key });      // volta com a partida andando
  await a3.see(p => p.room?.phase === 'tocando'); a3.load = a2.load;
  a3.say({ t: 'state', score: 100, combo: 2, mult: 1, rock: 500, swing: 0 });
  await b.see(p => p.box.some(m => m.t === 'state' && m.score === 100));
  b.ws.terminate();
  const c = await over(a3);
  assert.strictEqual(c.people[0].place, 1); assert.strictEqual(a3.results[0].won, true);
  await srv.close();
});

test('caiu antes de receber a partida: volta e ainda carrega; não carregou a tempo: passa o outro', async () => {
  const srv = await stage({ soon: 600 }), a = await player(srv, 'Zé', () => 5), b = await player(srv, 'Maria', () => 9);
  await enter(a); await enter(b);
  await wait(srv.at - Date.now() - 100);
  a.ws.terminate();
  await b.see(p => p.loads === 1, 2000);
  const a2 = await player(srv, 'Zé', () => 5); await enter(a2, { key: a.key });
  await a2.see(p => p.loads === 1);
  assert.strictEqual((await over(b)).people[1].place, 1);
  assert.strictEqual(a2.results[0].won, false);
  await srv.close();
  const two = await stage(), c = await player(two, 'Rui'), d = await player(two, 'Bia');
  c.stop = true; await enter(c); await enter(d);
  assert.strictEqual((await over(d)).people[1].place, 1);
  await c.see(p => p.results.length === 1); assert.strictEqual(c.results[0].won, false);
  await two.close();
});

test('desistência: na partida, no descanso e de quem ia passar direto', async () => {
  const srv = await stage({ soon: 400, rules: { rest: 250 } }), all = [];
  for (let i = 0; i < 4; i++) { all.push(await player(srv, `G${i}`, p => (i === 0 ? null : i))); await enter(all[i]); }
  await all[0].see(p => p.go); all[0].say({ t: 'cup-out' });
  await all[1].see(p => p.cup.rounds.length === 2);
  const c = all[1].cup, fin = c.rounds[1][0], quits = Math.max(fin.a, fin.b), stays = Math.min(fin.a, fin.b);
  all[quits].say({ t: 'cup-out' });
  const end = await over(all[stays]);
  assert.strictEqual(end.people[stays].place, 1); assert.strictEqual(end.people[quits].place, 2); assert(end.people[0].place === 3);
  await srv.close();
});

test('empate: passa quem errou menos, e a partida sempre tem vencedor', async () => {
  const srv = await stage(), a = await player(srv, 'Zé', () => null), b = await player(srv, 'Maria', () => null);
  await enter(a); await enter(b); await Promise.all([a, b].map(p => p.see(q => q.go)));
  a.end(10, { score: 800 }); b.end(12, { score: 800 });
  const c = await over(a);
  assert.strictEqual(c.people[1].place, 1); assert(a.results[0].tie && b.results[0].won);
  await srv.close();
});

test('plateia: quem não joga recebe os placares, e quem joga, não', async () => {
  const srv = await stage({ soon: 300 }), a = await player(srv, 'Zé', () => null), b = await player(srv, 'Maria', () => null), c = await player(srv, 'Vó');
  c.say({ t: 'cups' }); await enter(a); await enter(b); await a.see(p => p.go);
  a.say({ t: 'state', score: 150, combo: 3, mult: 2, rock: 700, swing: 0 });
  await c.see(p => p.box.some(m => m.t === 'cup-live' && m.s[0].flat().includes(150)));
  assert(c.cup.you === -1 && !a.box.some(m => m.t === 'cup-live'));
  c.say({ t: 'cup-enter', name: 'Vó' }); await c.see(p => p.box.some(m => m.t === 'err' && /já começou/.test(m.text)));
  for (const p of [a, b]) p.say({ t: 'rtc', k: 'oi', id: 'x', on: true });
  a.say({ t: 'ice' }); a.say({ t: 'ping', c: 1 }); await a.see(p => p.box.some(m => m.t === 'pong'));
  assert(![...a.box, ...b.box].some(m => m.t === 'rtc' || m.t === 'ice'), 'sem ligação direta entre desconhecidos');
  a.end(3); b.end(2); await over(c);
  await srv.close();
});

test('servidor reiniciado no meio: a chave segue de onde estava', async () => {
  const file = `${tmpdir()}/torneio-${process.pid}.db`, at = Date.now() + 500;
  let srv = await stage({ at, db: await openDb(`file:${file}`) });
  const old = [];
  for (let i = 0; i < 4; i++) { old.push(await player(srv, `G${i}`, () => i + 1)); await enter(old[i]); }
  await old[0].see(p => p.cup.rounds.length === 2, 4000);         // semifinais jogadas
  await srv.close();
  srv = await stage({ at, db: await openDb(`file:${file}`) });
  const now = [];
  for (let i = 0; i < 4; i++) { now.push(await player(srv, `G${i}`, () => i + 1)); await enter(now[i], { key: old[i].key }); }
  const c = await over(now[0]);
  assert.strictEqual(c.people[3].place, 1); assert.strictEqual(c.people[3].points, 7);
  assert.strictEqual(now.filter(p => p.loads === 1).length, 2, 'só a final foi tocada de novo');
  await srv.close();
  rmSync(file, { force: true });
});
