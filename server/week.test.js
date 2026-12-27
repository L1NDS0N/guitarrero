import assert from 'node:assert';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { after, test } from 'node:test';
import { WebSocket } from 'ws';
import { openDb } from './db.js';

process.env.GUITARRERO_SONGS = '../tests/songs/';
const { start } = await import('./index.js'), { RULES, monthOf, order, weekOf } = await import('./week.js'), { songs, limit } = await import('./songs.js');
const HOUR = 36e5, DAY = 24 * HOUR, wait = ms => new Promise(ok => setTimeout(ok, ms));
const at = (d, h, m = 0) => Date.UTC(2027, 0, 4 + d, h + 3, m);         // semana de segunda, 4/1/2027, na hora de Brasília

const up = new Set();
after(() => Promise.all([...up].map(s => s.close())));
/** Servidor com o relógio na mão: srv.time. */
async function stage({ time = at(0, 9), db, rules } = {}) {
  const srv = { time }, real = await start({ port: 0, db: db ?? await openDb('file::memory:'), week: { beat: 10, clock: () => srv.time, rules } });
  up.add(srv);
  return Object.assign(srv, { port: real.port, weeks: real.weeks, close: async () => { if (up.delete(srv)) await real.close(); } });
}
let ips = 0;
async function player(srv, name, key = String(++ips).padStart(32, '0'), ip = `10.1.${ips >> 8}.${ips & 255}`) {
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`, { headers: { 'x-forwarded-for': ip } }), me = { ws, name, key, box: [], week: null, say: m => ws.send(JSON.stringify(m)) };
  ws.on('message', d => { const m = JSON.parse(d); me.box.push(m); if (m.t === 'week') me.week = m; });
  me.see = async (ok, ms = 3000) => { for (const t = Date.now(); !ok(me); await wait(3)) if (Date.now() - t > ms) throw new Error(`${name} não viu ${ok}: ${JSON.stringify(me.week)}`); return me.week; };
  me.ask = async (m, ...kinds) => { const n = me.box.length; me.say(m); await me.see(() => me.box.slice(n).some(x => kinds.includes(x.t) || x.t === 'err')); return me.box.slice(n).find(x => kinds.includes(x.t) || x.t === 'err'); };
  me.go = k => me.ask({ t: 'week-go', key, name, pic: 'saci', k }, 'week-play');
  me.end = (g, hits, o = {}) => me.ask({ t: 'week-end', id: g.id, key, score: hits * 50, hits, misses: limit(g.song, g.diff, g.lanes).notes - hits, best: hits, ...o }, 'week-done');
  /** Uma tentativa inteira, com a hora andando o tempo da música. */
  me.play = async (hits, k, o) => { const g = await me.go(k); assert.strictEqual(g.t, 'week-play', g.text); srv.time += songs.get(g.song).length_ms + 3000; return me.end(g, hits, o); };
  await new Promise(ok => ws.once('open', ok));
  me.say({ t: 'week', key }); await me.see(p => p.week);
  return me;
}

test('semana de Brasília: vira na segunda à meia-noite, e o placar sai no domingo às 17h; o mês, à meia-noite de lá', () => {
  for (const t of [at(0, 0), at(3, 12), at(6, 16, 59), at(6, 23, 59)]) assert.deepStrictEqual(weekOf(t), { id: at(6, 17), start: at(0, 0), sunday: at(6, 0), next: at(7, 0) });
  assert.strictEqual(weekOf(at(0, 0) - 1).id, at(-1, 17)); assert.strictEqual(weekOf(at(7, 0)).id, at(13, 17));
  assert.strictEqual(monthOf(Date.UTC(2027, 0, 1, 2, 59)), Date.UTC(2026, 11, 1, 3)); assert.strictEqual(monthOf(Date.UTC(2027, 0, 1, 3)), Date.UTC(2027, 0, 1, 3));
  assert.strictEqual(new Intl.DateTimeFormat('en', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hour12: false }).format(at(6, 17)), '17', 'o fuso fixo é o de São Paulo');
});

test('um dia: três torneios, três tentativas, vale a melhor, e o prazo é a meia-noite', async () => {
  const srv = await stage(), a = await player(srv, 'Zé'), b = await player(srv, 'Bia');
  assert.deepStrictEqual(a.week.list.map(x => [x.diff, x.lanes, x.left, x.many]), [[0, 4, 3, 0], [1, 4, 3, 0], [2, 4, 3, 0]]);
  assert.strictEqual(a.week.until, at(1, 0));
  assert.deepStrictEqual((({ ok, top, best, left, place }) => ({ ok, top, best, left, place }))(await a.play(10, 1)), { ok: true, top: 500, best: true, left: 2, place: 1 });
  await b.play(12, 1);
  const worse = await a.play(4, 1);
  assert(worse.ok && !worse.best && worse.top === 500 && worse.place === 2 && worse.left === 1);
  assert.strictEqual((await a.play(20, 1)).place, 1);
  assert.match((await a.go(1)).text, /já usou as 3/);
  await b.see(p => p.week.list[1].top[0]?.name === 'Zé');
  assert.deepStrictEqual(b.week.list[1].top.map(x => [x.name, x.score]), [['Zé', 1000], ['Bia', 600]]);
  assert.deepStrictEqual([b.week.list[1].place, b.week.list[1].score, b.week.list[1].left, b.week.list[0].left], [2, 600, 2, 3]);
  const { close } = b.week.list[1];
  assert.strictEqual(close, at(1, 0) - RULES.spare - songs.get(b.week.list[1].song).length_ms);
  srv.time = close + 1; assert.match((await b.go(1)).text, /tempo de terminar/);
  srv.time -= 1; assert.strictEqual((await b.go(1)).t, 'week-play');
  await srv.close();
});

test('o que o servidor confere: duração, teto, chave, prazo, repetição, nome e internet', async () => {
  const srv = await stage(), a = await player(srv, 'Zé'), b = await player(srv, 'ze'), g = await a.go(0), len = songs.get(g.song).length_ms, N = limit(g.song, 0, 4).notes;
  srv.time += 5000; assert.match((await a.end(g, 9)).text, /não bate/);
  srv.time += len;
  assert.match((await a.end(g, 9, { score: 1e12 })).text, /não bate/);
  assert.match((await a.end(g, 9, { misses: 0 })).text, /não bate/);
  assert.match((await b.end(g, 9)).text, /não vale/);
  assert((await a.end(g, 9)).ok); assert.strictEqual((await a.end(g, N)).score, 450, 'o que entrou não muda');
  assert.match((await b.go(0)).text, /esse nome/);
  const h = await a.go(0); srv.time += len + RULES.spare + 1; assert.match((await a.end(h, 9)).text, /depois do prazo/);
  const f = await a.go(0); assert.match((await a.end(f, 9, { failed: true, misses: 3 })).text, /apagou/);
  assert.match((await a.go(0)).text, /já usou/);
  assert.match((await a.ask({ t: 'week-go', key: 'curta', name: 'Rui', k: 0 }, 'week-play')).text, /identificar/);
  a.say({ t: 'week-go', key: a.key, name: 'Zé', k: 7 }); a.say({ t: 'week-end' }); await a.ask({ t: 'ping', c: 1 }, 'pong');
  await srv.close();
  const two = await stage({ rules: { sameIp: 2 } }), l = [];
  for (let i = 0; i < 3; i++) l.push(await player(two, `G${i}`, undefined, '10.7.7.7'));
  assert.deepStrictEqual([(await l[0].go(0)).t, (await l[1].go(0)).t, (await l[0].go(0)).t], ['week-play', 'week-play', 'week-play']); assert.match((await l[2].go(0)).text, /mesma internet/);
  await two.close();
});

test('vagas: o primeiro de cada torneio do dia; quem já tem vaga passa a sua para o seguinte', async () => {
  const srv = await stage(), [a, b, c, d] = await Promise.all(['Zé', 'Bia', 'Rui', 'Ana'].map(n => player(srv, n)));
  for (const k of [0, 1, 2]) await a.play(30, k);
  await b.play(20, 1); await c.play(10, 1); await d.play(5, 0);
  srv.time = at(1, 8); const w = await a.see(p => p.week.day === 1 && p.week.people.length === 3);
  assert.deepStrictEqual(w.people.map(p => [p.name, p.day, p.k]), [['Zé', 0, 0], ['Bia', 0, 1], ['Ana', 0, 0]]);
  assert.strictEqual(w.you, 0); await c.see(p => p.week.day === 1 && p.week.you === -1);
  await a.play(30, 0); await c.play(8, 0);
  srv.time = at(2, 0); assert.deepStrictEqual((await c.see(p => p.week.day === 2 && p.week.you === 3)).people.map(p => p.name), ['Zé', 'Bia', 'Ana', 'Rui']);
  await srv.close();
});

/** Classifica n pessoas, três por dia, e para no domingo de manhã. */
async function sunday(srv, n) {
  const all = [];
  for (let i = 0; i < n; i++) {
    srv.time = Math.max(srv.time, at(Math.floor(i / 3), 10));
    all.push(await player(srv, `G${i}`)); await all[i].play(10, i % 3);
  }
  srv.time = at(6, 0, 1);
  await all[0].see(p => p.week.phase === 'final');
  await Promise.all(all.map(p => p.see(q => q.week.phase === 'final')));
  return all;
}

for (const n of [2, 3, 6, 13, 18]) test(`final com ${n}: prazos até as 17h, chave certa, coroa e ranking`, async () => {
  const srv = await stage(), all = await sunday(srv, n), R = Math.ceil(Math.log2(n)), w = all[0].week;
  assert.strictEqual(w.rounds.length, R);
  assert.deepStrictEqual(w.limits, Array.from({ length: R }, (_, r) => at(6, 17 - 2 * (R - 1 - r))));
  assert.deepStrictEqual(all.map(p => p.week.you), all.map((_, i) => i));
  for (let r = 0; r < R; r++) {
    srv.time = Math.max(srv.time, w.limits[r] - HOUR);
    const now = (await all[0].see(p => p.week.now >= srv.time - 60e3 && p.week.rounds[r].every(m => m.b !== null || m.direct))).rounds[r].filter(m => !m.direct);
    for (const m of now) for (const i of [m.a, m.b]) { await all[i].see(p => p.week.turn?.round === r); assert((await all[i].play(20 + i, 0)).final); }
    srv.time = w.limits[r];
    await all[0].see(p => p.week.rounds[r].every(m => m.w !== null));
    for (const m of all[0].week.rounds[r]) if (!m.direct) assert(m.w === Math.max(m.a, m.b), JSON.stringify(m));
  }
  const end = await all[n - 1].see(p => p.week.phase === 'fim' && p.week.last?.end === w.end);
  assert.strictEqual(end.champion, n - 1); assert.strictEqual(end.last.top[0].name, `G${n - 1}`);
  assert.strictEqual(!!end.crown, n >= RULES.star); await all[0].see(p => p.week.phase === 'fim'); assert(!all[0].week.crown);
  const top = await all[0].ask({ t: 'cup-top', ever: false }, 'cup-top'), wins = end.rounds.flat().filter(m => !m.direct && m.w === n - 1).length;
  assert.deepStrictEqual(top.list[0], { name: `G${n - 1}`, points: 1 + 3 + 3 * wins, stars: +(n >= RULES.star) });
  assert.match((await all[0].go(0)).text, /já terminou/);
  await srv.close();
});

test('final: quem não toca perde; sem ninguém tocar, passa quem se classificou antes; dupla que gastou tudo não espera o prazo', async () => {
  const srv = await stage(), all = await sunday(srv, 4), m = all[0].week.rounds[0][0], k = all[0].week.rounds[0][1];
  const out = await player(srv, 'Fora'); assert.match((await out.go(0)).text, /chave da final/);
  for (let i = 0; i < 3; i++) for (const q of [m.a, m.b]) await all[q].play(q === m.a ? 9 : 5, 0);
  let w = await all[m.a].see(p => p.week.turn?.round === 1);                 // já pode tocar a final, antes das 15h
  assert(w.rounds[0][0].w === m.a && w.rounds[1][0].b === null && w.now < w.limits[0]);
  await all[m.a].play(3, 0);
  srv.time = w.limits[0]; w = await all[0].see(p => p.week.rounds[0][1].w !== null);
  assert.strictEqual(w.rounds[0][1].w, Math.min(k.a, k.b));
  srv.time = w.end; w = await all[0].see(p => p.week.phase === 'fim');
  assert.strictEqual(w.champion, m.a, 'o outro finalista não apareceu');
  await srv.close();
});

test('empate: mais acertos, maior sequência, quem fez primeiro', () => {
  const x = { score: 9, hits: 5, best: 3, at: 2 };
  for (const y of [{ ...x, score: 10, hits: 1 }, { ...x, hits: 6 }, { ...x, best: 4 }, { ...x, at: 1 }]) assert(order(y, x) < 0 && order(x, y) > 0);
});

test('servidor dorme ou reinicia: tentativas, vagas e chave continuam, e a semana fecha quando ele acorda', async () => {
  const file = `${tmpdir()}/semana-${process.pid}.db`, db = () => openDb(`file:${file}`);
  let srv = await stage({ db: await db() });
  const a = await player(srv, 'Zé'), g = await a.go(0); srv.time += songs.get(g.song).length_ms + 2000; const { time } = srv;
  await srv.close(); srv = await stage({ db: await db(), time });
  const a2 = await player(srv, 'Zé', a.key); assert.strictEqual(a2.week.list[0].left, 2);
  assert((await a2.end(g, 9)).ok, 'o fim da partida vale depois do reinício');
  const all = await sunday(srv, 4), rounds = JSON.stringify(all[0].week.rounds);
  await srv.close(); srv = await stage({ db: await db(), time: at(6, 1) });
  assert.strictEqual(JSON.stringify((await player(srv, 'Zé', a.key)).week.rounds), rounds, 'o mesmo sorteio');
  await srv.close(); srv = await stage({ db: await db(), time: at(16, 12) });           // ninguém abriu por mais de uma semana
  const b = await player(srv, 'Zé', a.key);
  assert.strictEqual(b.week.last.end, at(6, 17)); assert.strictEqual(b.week.last.top.length, b.week.last.top.filter(p => p.place <= 3).length);
  assert((await b.ask({ t: 'cup-top', ever: true }, 'cup-top')).list.length === 5);
  await srv.close(); srv = await stage({ db: await db(), time: at(16, 13) });
  assert.strictEqual((await (await player(srv, 'Zé', a.key)).ask({ t: 'cup-top', ever: true }, 'cup-top')).list.reduce((s, p) => s + p.points, 0), (await b.box.find(m => m.t === 'cup-top')).list.reduce((s, p) => s + p.points, 0), 'fechar de novo não soma outra vez');
  await srv.close(); rmSync(file, { force: true });
});

test('banco fora do ar ao ligar: ninguém joga nem perde placar até a leitura dar certo', async () => {
  const real = await openDb('file::memory:'), read = real.weekTries, key = 'a'.repeat(32), T = at(0, 9);
  let down = 3;                                            // ao ligar, na primeira batida e no minuto seguinte
  await real.weekGo(weekOf(T).id, { id: 'velha', stage: 'd0.0', person: (await import('node:crypto')).createHash('sha256').update(key).digest('hex').slice(0, 32), name: 'Zé', pic: null, start: T - 1000 });
  real.weekTries = async w => { if (down-- > 0) throw new Error('banco fora'); return read(w); };
  const srv = await stage({ time: T, db: real }), joining = player(srv, 'Zé', key);
  await wait(60);
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`), box = []; ws.on('message', d => box.push(JSON.parse(d))); await new Promise(ok => ws.once('open', ok));
  ws.send(JSON.stringify({ t: 'week-go', key, name: 'Zé', k: 0 })); ws.send(JSON.stringify({ t: 'week-end', id: 'velha', key }));
  await wait(60); assert.deepStrictEqual(box.map(m => m.t), ['err']); assert.match(box[0].text, /ainda estão abrindo/);
  srv.time += 6e4; await wait(60); srv.time += 6e4;
  assert.strictEqual((await joining).week.list[0].left, 2, 'a tentativa gasta continua gasta, contada uma vez');
  await new Promise(ok => { ws.once('close', ok); ws.close(); }); await srv.close();
});
