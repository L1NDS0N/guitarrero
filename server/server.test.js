import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { test, before, after } from 'node:test';
import { WebSocket } from 'ws';
import { openDb } from './db.js';

process.env.GUITARRERO_SONGS = '../tests/songs/';
const { Ice } = await import('./ice.js'), { start, cleanName } = await import('./index.js'), { LANES, songs, limit } = await import('./songs.js'), { newCode } = await import('./rooms.js');
let srv;
const SONG = 'coco-do-lobisomem', real = songs.get(SONG).length_ms;
before(async () => { srv = await start({ port: 0, db: await openDb('file::memory:'), grace: 400, countdown: 50, loadMs: 500, ice: new Ice({ env: {} }) }); });
after(() => srv.close());

async function client(ip) {
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`, ip ? { headers: { 'x-forwarded-for': ip } } : {}), box = [], wait = [];
  ws.on('message', d => { const m = JSON.parse(d); const i = wait.findIndex(w => w.ok(m)); if (i >= 0) wait.splice(i, 1)[0].go(m); else box.push(m); });
  await new Promise(ok => ws.once('open', ok));
  return {
    ws, box, say: m => ws.send(JSON.stringify(m)),
    get(t, ok = () => true) {
      const f = m => m.t === t && ok(m), i = box.findIndex(f);
      if (i >= 0) return Promise.resolve(box.splice(i, 1)[0]);
      return new Promise((go, no) => { wait.push({ ok: f, go }); setTimeout(() => no(new Error(`não veio ${t}`)), 2500); });
    },
  };
}
async function pair(mode, go = true) {
  const a = await client(), b = await client();
  a.say({ t: 'create', name: 'Zé' });
  const { room } = await a.get('room');
  assert.match(room, /^[A-Z]{4}$/);
  b.say({ t: 'join', name: 'Maria', room: room.toLowerCase() });
  const mine = await b.get('room');
  a.say({ t: 'set', song: SONG, mode, lanes: 4 });
  await a.get('room', m => m.mode === mode && m.lanes === 4 && m.song === SONG);
  if (!go) return { a, b, room, key: mine.key };
  a.say({ t: 'ready', on: true }); b.say({ t: 'ready', on: true });
  await Promise.all([a.get('load'), b.get('load')]);
  return { a, b, room, key: mine.key };
}
async function playing(mode) {
  const p = await pair(mode);
  p.a.say({ t: 'loaded' }); p.b.say({ t: 'loaded' });
  const [x, y] = await Promise.all([p.a.get('go'), p.b.get('go')]);
  assert.strictEqual(x.at, y.at);
  return p;
}
const N = limit(SONG, 1, 4).notes, st = (o = {}) => ({ t: 'state', score: 100, combo: 2, mult: 1, rock: 500, swing: 0, ...o });
const past = p => { srv.rooms.all.get(p.room).at -= real; };      // como se a música já tivesse acabado

test('dupla: ponteiro dividido, placar e resultado no ranking', async () => {
  const p = await playing('dupla'), { a, b } = p;
  a.say(st({ swing: -200 }));
  assert.strictEqual((await b.get('state')).team, 300);
  b.say(st({ swing: 100 }));
  assert.strictEqual((await a.get('state')).team, 400);
  past(p);
  for (const c of [a, b]) c.say({ t: 'end', score: N * 50, hits: N, misses: 0, best: N });
  const r = await a.get('result');
  assert.strictEqual(r.team, N * 100); assert.strictEqual(r.winner, null); assert.strictEqual(r.failed, false);
  await new Promise(ok => setTimeout(ok, 60));
  a.say({ t: 'top', song: SONG, diff: 1, lanes: 4 });
  assert.deepStrictEqual((await a.get('top')).list.map(x => x.name).sort(), ['Maria', 'Zé']);
  a.ws.close(); b.ws.close();
});

test('mesma dificuldade: só quem criou a sala liga e escolhe, e quem chega depois entra igual', async () => {
  const { a, b, room } = await pair('duelo', false), both = d => m => m.players.length === 2 && m.players.every(p => p.diff === d);
  b.say({ t: 'set', same: true }); b.say({ t: 'diff', diff: 3 });
  assert.strictEqual((await b.get('room', m => m.players[1].diff === 3)).same, false);
  a.say({ t: 'set', same: 'sim' }); a.say({ t: 'set', same: true });
  await b.get('room', m => m.same && both(1)(m));
  b.say({ t: 'ready', on: true }); await a.get('room', m => m.players[1]?.ready);
  b.say({ t: 'diff', diff: 0 }); a.say({ t: 'diff', diff: 2 });
  const now = await b.get('room', both(2));
  assert(now.players.every(p => !p.ready), 'mudou a dificuldade: confirma de novo');
  b.say({ t: 'leave' }); await a.get('room', m => m.players.length === 1);
  const c = await client(); c.say({ t: 'join', name: 'Bia', room });
  assert(both(2)(await c.get('room')));
  a.say({ t: 'set', same: false }); await c.get('room', m => m.same === false);
  c.say({ t: 'diff', diff: 0 }); assert.strictEqual((await a.get('room', m => m.players[1]?.diff === 0)).players[0].diff, 2);
  for (const x of [a, b, c]) x.ws.close();
});

test('dupla cai junto quando o ponteiro zera', async () => {
  const { a, b } = await playing('dupla');
  a.say(st({ swing: -300 })); b.say(st({ swing: -300 }));
  assert.strictEqual((await a.get('result')).failed, true);
  a.ws.close(); b.ws.close();
});

test('duelo: feitiço chega só no outro e quem apaga a fogueira perde', async () => {
  const { a, b } = await playing('duelo');
  a.say({ t: 'cast', power: 'breu' }); a.say({ t: 'cast', power: 'corda' }); a.say({ t: 'cast', power: 'bomba' });
  assert.strictEqual((await b.get('hurt')).power, 'breu');
  b.say({ t: 'end', score: 500, hits: 10, misses: 30, best: 5, failed: true });
  const [x, y] = await Promise.all([a.get('result'), b.get('result')]);
  assert.strictEqual(x.winner, 'Zé'); assert.strictEqual(x.won, true); assert.strictEqual(y.won, false);
  assert(!b.box.some(m => m.t === 'hurt') && !a.box.some(m => m.t === 'hurt'));
  a.ws.close(); b.ws.close();
});

test('quem cai volta para o mesmo lugar; quem some perde', async () => {
  const { a, b, room, key } = await playing('duelo');
  b.ws.terminate();
  await a.get('room', m => m.players[1]?.online === false);
  const c = await client();
  c.say({ t: 'join', name: 'Maria', room, key });
  assert.strictEqual((await c.get('room')).you, 1);
  a.say(st({ score: 700 }));
  assert.strictEqual((await c.get('state')).score, 700);
  c.ws.terminate();
  assert.strictEqual((await a.get('result')).won, true);
  a.ws.close();
});

test('bloco: fichas conferidas, largada só com a música nos dois, avanço e fora do ranking', async () => {
  const { a, b, room } = await pair('dupla', false), x = 'ab'.repeat(32), y = 'cd'.repeat(32);
  const own = { id: `x${x.slice(0, 12)}${y.slice(0, 12)}`, title: 'Minha\u0007 música', artist: '', ms: 60000, size: 1e6, notes: [10, 20, 30, 40], file: x, chart: y, extra: 1 };
  for (const bad of [{ size: 5e7 }, { notes: [1, 2, 3] }, { ms: 1e7 }, { chart: x }, { title: ' ' }, { file: '../x' }]) { a.say({ t: 'list', list: [{ ...own, ...bad }] }); assert.strictEqual((await a.get('err')).code, 'bloco', JSON.stringify(bad)); }
  a.say({ t: 'list', list: [own, own] }); assert.strictEqual((await a.get('err')).code, 'bloco');
  b.say({ t: 'list', list: [{ id: SONG }] });
  b.say({ t: 'suggest', song: own });
  const s = await a.get('suggest');
  assert(s.name === 'Maria' && s.song.title === 'Minha música' && !('extra' in s.song), JSON.stringify(s));
  a.say({ t: 'list', list: [own, { id: SONG }] });
  assert.strictEqual((await b.get('room', m => m.list.length === 2)).song, own.id);
  b.say({ t: 'have', ids: [own.id, 'outra', SONG] });
  assert.deepStrictEqual((await a.get('room', m => m.players[1].have.length)).players[1].have, [own.id]);
  a.say({ t: 'ready', on: true }); assert.strictEqual((await a.get('err')).code, 'falta');
  a.say({ t: 'have', ids: [own.id] });
  a.say({ t: 'ready', on: true }); b.say({ t: 'ready', on: true });
  assert.strictEqual((await a.get('load')).song, own.id); await b.get('load');
  a.say({ t: 'loaded' }); b.say({ t: 'loaded' }); await a.get('go');
  a.say(st({ score: 1e9 })); a.say(st({ score: 900, combo: 20 }));
  assert.strictEqual((await b.get('state')).score, 900);
  a.say({ t: 'end', score: 2000, hits: 20, misses: 0, best: 20 }); assert.strictEqual((await a.get('err')).code, 'placar');       // cedo demais
  srv.rooms.all.get(room).at -= 60000;
  a.say({ t: 'end', score: 2000, hits: 21, misses: 0, best: 20 }); assert.strictEqual((await a.get('err')).code, 'placar');
  for (const c of [a, b]) c.say({ t: 'end', score: 2000, hits: 20, misses: 0, best: 20 });
  const r = await a.get('result');
  assert(r.more && r.total === 4000 && r.players[0].pct === 100, JSON.stringify(r));
  const next = await a.get('room', m => m.pos === 1);
  assert(next.song === SONG && next.phase === 'sala' && next.players[0].total === 2000);
  a.say({ t: 'set', song: SONG === 'x' ? '' : [...songs.keys()].find(k => k !== SONG) });
  assert.strictEqual((await b.get('room', m => m.list.length === 1)).players[0].total, 0);
  a.ws.close(); b.ws.close();
});
test('códigos errados têm limite, e quem está certo entra: chave, sala aberta e outro endereço', async () => {
  const wrong = async (c, t, k, n) => { for (let i = 0; i < n; i++) { c.say({ t, name: 'Ana', [k]: 'QQQQ' }); assert.match((await c.get('err')).text, /Não achei/); } };
  const { a, b, room, key } = await pair('dupla', false), c = await client('9.1.1.1'), d = await client('9.1.1.2');
  await wrong(c, 'join', 'room', 10); await wrong(c, 'cup-enter', 'code', 5);
  for (const m of [{ t: 'join', name: 'Ana', room: 'QQQQ' }, { t: 'join', name: 'Ana', room }, { t: 'watch', room }, { t: 'cup-enter', name: 'Ana', code: 'QQQQ' }]) { c.say(m); assert.strictEqual((await c.get('err')).code, 'calma', JSON.stringify(m)); }
  for (const x of ['QQQQ', room]) { c.say({ t: 'join', name: 'Ana', room: x, key: 'velha' }); assert.strictEqual((await c.get('err')).code, 'sala'); c.say({ t: 'cup-enter', name: 'Ana', code: x, key: 'velha' }); assert.strictEqual((await c.get('err')).code, 'torneio-sumiu'); }      // quem volta para uma sala que acabou sabe disso, e sai da partida
  d.say({ t: 'join', name: 'Ana', room }); assert.strictEqual((await d.get('err')).code, 'cheia');
  b.ws.terminate(); await a.get('room', m => !m.players[1].on);
  c.say({ t: 'join', name: 'Maria', room, key }); await c.get('room');                  // a chave vale mesmo com o limite estourado
  const e = await client('9.1.1.1'); srv.rooms.all.get(room).open = true; e.say({ t: 'join', name: 'Ana', room }); assert.strictEqual((await e.get('err')).code, 'cheia');
  srv.rooms.wrongAll.all.clear(); const f = await client('9.1.1.3'); await wrong(f, 'join', 'room', 14);
  const g = await client('9.1.1.4'); await wrong(g, 'join', 'room', 14); const h = await client('9.1.1.5'); await wrong(h, 'join', 'room', 2);
  h.say({ t: 'join', name: 'Ana', room: 'QQQQ' }); assert.strictEqual((await h.get('err')).code, 'calma');
  srv.rooms.wrongAll.all.clear(); srv.rooms.wrong.all.clear();
  for (const x of [a, c, d, e, f, g, h]) x.ws.close();
});
test('código de sala: quatro letras sorteadas, sem repetir', () => {
  const seen = new Set(); for (let i = 0; i < 5000; i++) { const c = newCode(seen); assert.match(c, /^[A-HJ-NPR-VXZ]{4}$/); seen.add(c); }
  assert.strictEqual(seen.size, 5000);
});
test('entradas recusadas: sala, terceira pessoa, apelido, quem não criou', async () => {
  const a = await client(), b = await client(), c = await client();
  c.say({ t: 'join', name: 'Ana', room: 'QQQQ' }); assert.strictEqual((await c.get('err')).code, 'sala');
  c.say({ t: 'create', name: '<>' }); assert.strictEqual((await c.get('err')).code, 'nome');
  a.say({ t: 'create', name: 'Zé <script>alert' });
  const r = await a.get('room');
  assert.strictEqual(r.players[0].name, 'Zé scriptalert');
  b.say({ t: 'join', name: 'Maria', room: r.room }); await b.get('room');
  c.say({ t: 'join', name: 'Ana', room: r.room }); assert.strictEqual((await c.get('err')).code, 'cheia');
  b.say({ t: 'set', mode: 'duelo' }); b.say({ t: 'diff', diff: 3 });
  const u = await b.get('room', m => m.players[1].diff === 3);
  assert.strictEqual(u.mode, 'dupla');
  for (const x of [a, b, c]) x.ws.close();
});

test('nome de até 20 letras, rosto e adornos: chegam à outra pessoa, na sala e no resultado; rosto inválido some e quem não manda joga igual', async () => {
  const a = await client(), b = await client(), c = await client();
  a.say({ t: 'create', name: 'Guitarrista Arretado da Silva', pic: 'saci', wear: ['palha', 'palha', '../x', 7, 'lua', 'a', 'argola', 'contas', 'escuros', 'brasa'] });
  const { room } = await a.get('room');
  b.say({ t: 'join', name: 'Maria', room });
  const [x, y] = (await b.get('room')).players;
  assert.deepStrictEqual([x.name, x.pic, x.wear], ['Guitarrista Arretado', 'saci', ['palha', 'lua', 'argola', 'contas', 'escuros']]);
  assert(!('pic' in y) && !('wear' in y));
  b.say({ t: 'leave' }); await a.get('left');
  for (const pic of ['../saci', 'S', 'a'.repeat(17), 7, ['saci'], { a: 1 }, null]) {
    c.say({ t: 'join', name: 'Bia', room, pic });
    assert(!('pic' in (await c.get('room', m => m.players.length === 2)).players[1]), JSON.stringify(pic));
    c.say({ t: 'leave' }); await a.get('left');
  }
  for (const wear of ['palha', [], [1], { 0: 'palha' }, null]) {
    c.say({ t: 'join', name: 'Bia', room, wear });
    assert(!('wear' in (await c.get('room', m => m.players.length === 2)).players[1]), JSON.stringify(wear));
    c.say({ t: 'leave' }); await a.get('left');
  }
  b.say({ t: 'join', name: 'Maria', room, pic: 'mula', wear: ['couro'] }); await b.get('room', m => m.players.length === 2);
  a.say({ t: 'ready', on: true }); b.say({ t: 'ready', on: true }); await a.get('load');
  a.say({ t: 'loaded' }); b.say({ t: 'loaded' }); await a.get('go');
  for (const p of [a, b]) p.say({ t: 'end', score: 0, hits: 0, misses: 5, best: 0, failed: true });
  assert.deepStrictEqual((await a.get('result')).players.map(p => [p.pic, p.wear.at(-1)]), [['saci', 'escuros'], ['mula', 'couro']]);
  for (const p of [a, b, c]) p.ws.close();
});

test('todo nome sorteado passa inteiro pelo servidor', async () => {
  const perfil = await import('../web/js/perfil.js'), a = await client();
  perfil.setNames(JSON.parse(readFileSync(new URL('../shared/nomes.json', import.meta.url))));
  for (let i = 0; i < 500; i++) {
    const { name, pic } = perfil.draw();
    assert(name.length >= 2 && name.length <= 20 && perfil.clean(name) === name && cleanName(name) === name, name);
    assert(perfil.faces().includes(pic) && /^[a-z]{2,16}$/.test(pic), pic);
  }
  const { name } = perfil.draw();
  a.say({ t: 'create', name }); assert.strictEqual((await a.get('room')).players[0].name, name);
  a.ws.close();
});

test('carga que não termina devolve os dois para a sala', async () => {
  const { a, b } = await pair('dupla');
  a.say({ t: 'loaded' });
  assert.strictEqual((await a.get('err')).code, 'demora');
  await a.get('room', m => m.phase === 'sala');
  a.ws.close(); b.ws.close();
});

test('ranking recusa placar impossível, apressado ou sem partida', async () => {
  const a = await client(), good = { t: 'score', name: 'Pilantra', score: N * 50, hits: N, misses: 0, best: N };
  a.say(good); assert.strictEqual((await a.get('err')).code, 'placar');
  a.say({ t: 'begin', song: SONG, diff: 1, lanes: 4 }); a.say(good); assert.strictEqual((await a.get('err')).code, 'placar');
  const real = Date.now;
  for (const bad of [{ score: 1e9 }, { hits: N + 1 }, { hits: 1 }, { best: N + 5 }, { score: -1 }, { score: '9' }, null]) {
    a.say({ t: 'begin', song: SONG, diff: 1, lanes: 4 }); a.say({ t: 'ping', c: 1 }); await a.get('pong');
    Date.now = () => real() + 60000;
    a.say({ ...good, ...bad });
    if (bad) assert.strictEqual((await a.get('err')).code, 'placar', JSON.stringify(bad)); else assert((await a.get('rank')).place >= 1);
    Date.now = real;
  }
  a.ws.close();
});

test('mensagem inválida ou em excesso derruba a conexão', async () => {
  const a = await client(), b = await client();
  a.ws.send('lixo'); assert.strictEqual((await new Promise(ok => a.ws.once('close', ok))), 4007);
  for (let i = 0; i < 60; i++) b.say({ t: 'ping', c: i });
  assert.strictEqual((await new Promise(ok => b.ws.once('close', ok))), 4008);
});

test('cantar na sala: só com melodia, placar com o teto de quem canta, sem plateia, e quem ouve sabe o atraso', async () => {
  const x = 'd'.repeat(64), y = 'e'.repeat(64), own = { id: `x${x.slice(0, 12)}${y.slice(0, 12)}`, title: 'Minha', artist: '', ms: 60000, size: 1e6, notes: [10, 20, 30, 40], voz: 12, file: x, chart: y };
  const a = await client(), b = await client(), room = (p, ok) => p.get('room', ok);
  a.say({ t: 'create', name: 'Ana', v: 3 }); const code = (await a.get('room')).room; b.say({ t: 'join', name: 'Bia', room: code, v: 3 }); await room(b, m => m.players.length === 2);
  b.say({ t: 'part', part: 'voz' }); a.say({ t: 'set', hear: true });
  assert.strictEqual((await room(a, m => m.hear)).players[1].part, 'guitarra', 'as músicas de teste não têm melodia');
  for (const voz of [0, 1.5, '3', 1e5]) { a.say({ t: 'list', list: [{ ...own, voz }] }); assert.strictEqual((await room(a, m => m.song === own.id)).list[0].voz, undefined); }
  a.say({ t: 'list', list: [own] }); assert.strictEqual((await room(a, m => m.list[0].voz === 12)).players[1].part, 'voz');
  b.say({ t: 'set', hear: false }); for (const p of [a, b]) { p.say({ t: 'stands', on: true }); p.say({ t: 'have', ids: [own.id] }); }
  await room(a, m => m.players.every(p => p.have.length)); b.say({ t: 'ready', on: true, lag: 230 }); a.say({ t: 'ready', on: true, lag: 5000 });
  const la = await a.get('load'), lb = await b.get('load'); assert.deepStrictEqual([la.part, lb.part, la.hear, lb.hear], ['guitarra', 'voz', true, true], 'só quem abriu a sala muda quem ouve');
  const now = await room(a, m => m.phase !== 'sala'); assert.deepStrictEqual(now.players.map(p => p.lag), [undefined, 230]);
  a.say({ t: 'loaded' }); b.say({ t: 'loaded' }); await a.get('go');
  b.say({ t: 'state', score: 50, combo: 13, mult: 1, rock: 500, swing: 0 }); b.say({ t: 'state', score: 60, combo: 12, mult: 1, rock: 500, swing: 0 });
  assert.strictEqual((await a.get('state')).score, 60, 'sequência maior que a melodia não passa');
  a.ws.close(); b.ws.close();
});

test('ligação direta em sala grande: de duas em duas, pelo número de cada pessoa, e na sala pública só entre quem aceitou', async () => {
  const people = [], enter = async m => { const p = await client(); people.push(p); p.say({ name: `Pessoa ${people.length}`, v: 3, ...m }); p.room = await p.get('room'); return p; };
  const a = await enter({ t: 'create' });
  a.say({ t: 'set', size: 8 }); await a.get('room');
  const b = await enter({ t: 'join', room: a.room.room }), c = await enter({ t: 'join', room: a.room.room });
  const list = c.room.players.map(p => p.n);
  assert.strictEqual(new Set(list).size, 3);
  c.say({ t: 'ice' }); assert.deepStrictEqual((await c.get('ice')).turn, false);
  c.say({ t: 'rtc', k: 'oi', id: 'c1', on: true, to: list[0] });
  assert.deepStrictEqual(await a.get('rtc'), { t: 'rtc', k: 'oi', id: 'c1', on: true, from: list[2] });
  c.say({ t: 'rtc', k: 'oi', id: 'c1', on: true }); c.say({ t: 'rtc', k: 'oi', id: 'c1', on: true, to: list[2] }); c.say({ t: 'rtc', k: 'oi', id: 'c1', on: true, to: 99 });      // sem número, para si ou para ninguém
  a.say({ t: 'leave' }); await b.get('left');
  const now = await c.get('room', m => m.players.length === 2); assert.deepStrictEqual(now.players.map(p => p.n), list.slice(1), 'o número não muda quando alguém sai');
  for (let i = 0; i < 90; i++) c.say({ t: 'rtc', k: 'oi', id: 'c1', on: true, to: list[1] });      // a cota da sinalização não derruba a partida
  c.say({ t: 'ping', c: 1 }); await c.get('pong');
  assert(b.box.filter(m => m.t === 'rtc').length <= 60);
  const d = await enter({ t: 'create', open: true });
  d.say({ t: 'set', size: 4 }); await d.get('room');
  const id = await (async () => { b.say({ t: 'rooms' }); return (await b.get('rooms')).list.find(r => r.name === d.room.players[0].name).id; })();
  const e = await enter({ t: 'join', id }), f = await enter({ t: 'join', id }), ns = f.room.players.map(p => p.n);
  e.say({ t: 'near', on: true }); await e.get('room', m => m.players[1].near);
  e.say({ t: 'rtc', k: 'oi', id: 'e1', on: true, to: ns[0] }); e.say({ t: 'ice' });
  f.say({ t: 'near', on: true }); await e.get('room', m => m.players[2]?.near);
  e.say({ t: 'rtc', k: 'oi', id: 'e2', on: true, to: ns[2] });
  assert.strictEqual((await f.get('rtc')).id, 'e2');
  assert(!d.box.some(m => m.t === 'rtc') && !e.box.some(m => m.t === 'ice'), 'quem não aceitou não recebe nada');
  for (const p of people) p.ws.close();
});

test('ligação direta: sinal passa limpo, só para a outra pessoa, com teto de tamanho e de taxa', async () => {
  const { a, b } = await playing('duelo'), c = await client(), sdp = 'v=0\r\n' + 'a'.repeat(9000);
  a.say({ t: 'rtc', k: 'offer', id: 'x1', sdp, extra: 1 });
  assert.deepStrictEqual(await b.get('rtc'), { t: 'rtc', k: 'offer', id: 'x1', sdp });
  a.say({ t: 'rtc', k: 'ice', id: 'x1', c: [{ candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0, z: 1 }, { candidate: 5 }, null] });
  assert.deepStrictEqual((await b.get('rtc')).c, [{ candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0 }]);
  for (const bad of [{ k: 'offer', sdp: 'x' }, { k: 'offer', sdp: 'v=0' + 'a'.repeat(12500) }, { k: 'answer' }, { k: 'ice', c: 'x' }, { k: 'ice', c: Array(25).fill({}) }, { k: 'outro' }, { k: 'oi', id: 'x'.repeat(17) }, { k: 'oi', id: 3 }]) a.say({ t: 'rtc', id: 'x1', ...bad });
  for (const [f, want] of [[4, { f: 4 }], ['4', {}], [-1, {}], [32, {}], [1.5, {}]]) {      // filtro de voz: vai junto do oi, se for um número da lista
    a.say({ t: 'rtc', k: 'oi', id: 'x1', on: true, f });
    assert.deepStrictEqual(await b.get('rtc'), { t: 'rtc', k: 'oi', id: 'x1', on: true, ...want });
  }
  c.say({ t: 'rtc', k: 'oi', id: 'fora' });                     // quem não está na sala
  a.say(st({ n: 7, at: 1234 }));
  const s = await b.get('state');
  assert.deepStrictEqual([s.n, s.at], [7, 1234]);
  assert(![...a.box, ...b.box, ...c.box].some(m => m.t === 'rtc'), 'sinal que não devia passar');
  for (let i = 0; i < 12; i++) a.say({ t: 'rtc', k: 'offer', id: 'x1', sdp });
  a.say({ t: 'ping', c: 1 }); await a.get('pong'); await new Promise(ok => setTimeout(ok, 50));
  const passed = b.box.filter(m => m.t === 'rtc').length;
  assert(passed >= 6 && passed < 10, `passaram ${passed}`);
  assert.strictEqual(a.ws.readyState, 1);                         // o excesso some, a partida segue
  c.say({ t: 'top', lixo: 'a'.repeat(3000) });
  assert.strictEqual((await new Promise(ok => c.ws.once('close', ok))), 1009);
  a.ws.close(); b.ws.close();
});

test('STUN e TURN: credencial só para sala com duas pessoas; sem chave ou com defeito, só STUN', async () => {
  const a = await client();
  a.say({ t: 'create', name: 'Zé' }); const { room } = await a.get('room');
  a.say({ t: 'ice' }); a.say({ t: 'ping', c: 1 }); await a.get('pong');
  assert(!a.box.some(m => m.t === 'ice'));
  const b = await client(); b.say({ t: 'join', name: 'Maria', room }); await b.get('room');
  a.say({ t: 'ice' });
  assert.deepStrictEqual(await a.get('ice'), { t: 'ice', turn: false, servers: [{ urls: ['stun:stun.cloudflare.com:3478'] }] });
  a.ws.close(); b.ws.close();
  let calls = 0, ok = true;
  const env = { CLOUDFLARE_TURN_KEY_ID: 'id', CLOUDFLARE_TURN_API_TOKEN: 'segredo' };
  const i = new Ice({ env, get: async (url, o) => {
    calls++;
    assert.strictEqual(url, 'https://rtc.live.cloudflare.com/v1/turn/keys/id/credentials/generate-ice-servers');
    assert.strictEqual(o.headers.Authorization, 'Bearer segredo');
    return { ok, status: 500, json: async () => ({ iceServers: [{ urls: ['stun:s:3478', 'stun:s:53'] }, { urls: ['turn:t:3478?transport=udp', 'turn:t:53?transport=udp'], username: 'u', credential: 'c' }] }) };
  } });
  const r = {}, want = { turn: true, servers: [{ urls: ['stun:s:3478'] }, { urls: ['turn:t:3478?transport=udp'], username: 'u', credential: 'c' }] };
  assert.deepStrictEqual(await Promise.all([i.for(r), i.for(r)]), [want, want]);
  assert.strictEqual(calls, 1);
  assert(!JSON.stringify(want).includes('segredo'));
  ok = false;
  assert.strictEqual((await i.for({})).turn, false);
});

/** Dupla que sabe da plateia, tocando ou ainda na sala, e alguém assistindo. */
async function staged(mode = 'dupla', go = true) {
  const p = await pair(mode, false);
  for (const c of [p.a, p.b]) c.say({ t: 'stands', on: true });
  await p.a.get('stands', m => m.open);
  if (go) {
    p.a.say({ t: 'ready', on: true }); p.b.say({ t: 'ready', on: true });
    await Promise.all([p.a.get('load'), p.b.get('load')]);
    p.a.say({ t: 'loaded' }); p.b.say({ t: 'loaded' });
    p.at = (await p.a.get('go')).at;
  }
  return p;
}
const quiet = async (c, t) => { await new Promise(ok => setTimeout(ok, 600)); assert(!c.box.some(m => m.t === t), `${t}: não era para chegar`); };
const seat = async (room, ip) => { const c = await client(ip); c.say({ t: 'watch', room }); return c; };
const ev = (n, ...e) => ({ t: 'ev', n, k: 0, e });

test('plateia: vê a sala sem código nem chave, recebe os eventos na ordem, entra no meio, e no fim vê o resultado', async () => {
  const p = await staged(), { a, b, room } = p, c = await seat(room);
  const s = await c.get('seat');
  assert.deepStrictEqual(Object.keys(s).sort(), ['at', 'cheer', 'lanes', 'mode', 'n', 'phase', 'players', 'song', 't']);
  assert(s.at === p.at && s.n === 1 && s.phase === 'tocando' && !JSON.stringify(s).includes(room), JSON.stringify(s));
  assert.deepStrictEqual(s.players.map(q => Object.keys(q).filter(k => k !== 'pic').sort()), Array(2).fill(['diff', 'name', 'online', 'part']));
  assert.deepStrictEqual([(await a.get('stands', m => m.n === 1)).next, (await b.get('stands', m => m.n === 1)).next], [0, 0]);
  b.say(ev(0, -50, 13, 500, 10, 0, 0)); b.say(ev(1, 10, 0, 0, 20, 1, 1));      // o segundo lote repete o fim do primeiro
  const got = [];
  while (got.length < 9) got.push(...(await c.get('tape', m => m.who === 1 && m.n * 3 === got.length)).e);
  assert.deepStrictEqual(got, [-50, 13, 500, 10, 0, 0, 20, 1, 1]);
  b.say(ev(9, 30, 0, 2));                                         // perdeu-se um pedaço: a sala pede de novo a partir do que tem
  assert.strictEqual((await b.get('stands', m => m.next === 3)).n, 1);
  for (const bad of [[25, 0, 1], [25, 0, N], [5, 0, 3], [9e6, 0, 3], [25, 99, 0]]) b.say(ev(3, ...bad));
  a.say(ev(0, 0, 13, 510));
  assert.deepStrictEqual((await c.get('tape', m => m.who === 0)).e, [0, 13, 510]);
  const d = await seat(room.toLowerCase(), '2.2.2.2');               // entrou no meio: vem tudo desde o começo
  assert.deepStrictEqual((await d.get('tape', m => m.who === 1)).e, got);
  assert.strictEqual((await c.get('seat', m => m.n === 2)).n, 2);
  // da plateia não sai nada: nem placar, nem feitiço, nem sinal da voz
  for (const m of [st({ score: 999 }), { t: 'cast', power: 'breu' }, { t: 'rtc', k: 'oi', id: 'x' }, { t: 'set', mode: 'duelo' }, { t: 'stands', on: false }, ev(0, 0, 13, 1)]) c.say(m);
  a.say(st({ score: 700 }));
  assert.strictEqual((await b.get('state')).score, 700);
  past(p);
  for (const x of [a, b]) x.say({ t: 'end', score: N * 50, hits: N, misses: 0, best: N });
  const f = await c.get('final');
  assert(f.players.length === 2 && f.players[0].pct === 100 && f.win === null && !('you' in f), JSON.stringify(f));
  assert.strictEqual((await c.get('seat', m => m.phase === 'sala')).n, 2);
  c.ws.close();
  assert.strictEqual((await a.get('stands', m => m.n === 1)).open, true);
  a.say({ t: 'leave' }); b.say({ t: 'leave' });
  assert.strictEqual((await d.get('out')).why, 'fim');
  assert.strictEqual(srv.rooms.seats, 0);
  for (const x of [a, b, d]) x.ws.close();
});

test('plateia: qualquer um dos dois fecha, versão antiga não tem, código errado cansa e a sala enche', async () => {
  const { a, b, room } = await staged('duelo', false), c = await seat(room);
  assert.strictEqual((await c.get('seat')).phase, 'sala');
  b.say({ t: 'stands', on: false });
  assert.strictEqual((await c.get('out')).why, 'fechada');
  const now = await a.get('stands', m => !m.open);
  assert(now.on && now.n === 0);
  c.say({ t: 'watch', room }); assert.strictEqual((await c.get('err')).code, 'plateia');
  b.say({ t: 'stands', on: true }); await a.get('stands', m => m.open);
  c.say({ t: 'watch', room }); await c.get('seat');
  // saiu gente e entrou alguém com aplicativo antigo: quem assistia sai antes de a música começar, e a partida segue como sempre
  b.say({ t: 'leave' }); await a.get('left');
  const old = await client(); old.say({ t: 'join', name: 'Bia', room }); await old.get('room');
  const e = await seat(room, '3.3.3.3'); assert.match((await e.get('err')).text, /versão antiga/);
  a.say({ t: 'ready', on: true }); old.say({ t: 'ready', on: true });
  assert.strictEqual((await c.get('out')).why, 'fechada');
  await old.get('load'); a.say({ t: 'loaded' }); old.say({ t: 'loaded' }); await old.get('go');
  assert(!old.box.some(m => m.t === 'stands'), 'aplicativo antigo não recebe recado que não conhece');
  for (let i = 0; i < 4; i++) { e.say({ t: 'watch', room: 'QQQQ' }); assert.strictEqual((await e.get('err')).code, 'sala'); }
  e.say({ t: 'watch', room: 'QQQQ' }); assert.strictEqual((await new Promise(ok => e.ws.once('close', ok))), 4000);
  for (const x of [a, b, c, old]) x.ws.close();

  const p = await staged('dupla'), all = [];
  for (let i = 0; i < 20; i++) { all.push(await seat(p.room, `4.4.4.${i}`)); await all[i].get('seat'); }
  const late = await seat(p.room, '5.5.5.5'); assert.strictEqual((await late.get('err')).code, 'lotada');
  const third = await client(); third.say({ t: 'join', name: 'Ana', room: p.room }); assert.strictEqual((await third.get('err')).code, 'cheia');
  // com a plateia cheia, o placar entre quem joga não espera
  p.a.say(ev(0, 0, 13, 500)); const t0 = performance.now();
  p.b.say(st({ score: 300 })); await p.a.get('state', m => m.score === 300);
  assert(performance.now() - t0 < 150, `placar em ${performance.now() - t0} ms`);
  await Promise.all(all.map(c => c.get('tape')));
  for (let i = 0; i < 20; i++) all[0].say({ t: 'ping', c: i });
  assert.strictEqual((await new Promise(ok => all[0].ws.once('close', ok))), 4008);       // cota própria, menor que a de quem joga
  for (const x of [p.a, p.b, late, third, ...all]) x.ws.close();
});

test('plateia pela lista: só a sala pública, em jogo e com a plateia aberta pelos dois, sem código; reações somadas, com limite', async () => {
  const { a, b, room } = await staged('duelo', false), c = await client('6.6.6.1'), d = await client('6.6.6.2');
  const live = async who => { who.say({ t: 'rooms' }); const m = await who.get('rooms'); await new Promise(ok => setTimeout(ok, 950)); return m.live; };
  const play = async () => { a.say({ t: 'ready', on: true }); b.say({ t: 'ready', on: true }); await Promise.all([a.get('load'), b.get('load')]); a.say({ t: 'loaded' }); b.say({ t: 'loaded' }); await a.get('go'); };
  a.say({ t: 'set', open: true }); await a.get('room', m => m.open);
  assert.deepStrictEqual(await live(c), [], 'na sala, ainda não está em jogo');
  await play();
  const [r, ...rest] = await live(c);
  assert.strictEqual(rest.length, 0);
  assert.deepStrictEqual(Object.keys(r).sort(), ['id', 'lanes', 'mode', 'n', 'players', 'song']); assert(!JSON.stringify(r).includes(room));
  assert(r.players.every(p => Object.keys(p).every(k => ['name', 'pic'].includes(k))) && r.players.length === 2);
  c.say({ t: 'watch', id: r.id }); assert.strictEqual((await c.get('seat')).cheer, true);
  d.say({ t: 'watch', id: r.id }); await d.get('seat');
  assert.strictEqual((await live(await client('6.6.6.3')))[0].n, 2);
  // uma conta só para todos; a segunda da mesma pessoa, logo em seguida, não conta, e a que não existe também não
  c.say({ t: 'cheer', k: 'palma' }); c.say({ t: 'cheer', k: 'fogo' }); d.say({ t: 'cheer', k: 'vaia' }); d.say({ t: 'cheer', k: 'palma' });
  for (const x of [a, b, c, d]) assert.deepStrictEqual((await x.get('cheer')).n, [2, 0, 0]);
  await quiet(a, 'cheer');
  a.say({ t: 'cheer', k: 'palma' }); await quiet(c, 'cheer');      // quem joga não reage
  // fechou a plateia, ou deixou de ser pública: sai da lista e não se entra por ela
  b.say({ t: 'stands', on: false }); await c.get('out'); assert.deepStrictEqual(await live(c), []);
  c.say({ t: 'watch', id: r.id }); assert.strictEqual((await c.get('err')).code, 'foi');
  b.say({ t: 'stands', on: true }); await a.get('stands', m => m.open); assert.strictEqual((await live(c)).length, 1);
  c.say({ t: 'cheer', k: 'palma' }); assert.strictEqual((await c.get('err')).code, 'fora');
  for (const id of ['', null, 'QQQQ', room, 7]) { c.say({ t: 'watch', id }); assert.strictEqual((await c.get('err')).code, 'foi'); }
  for (const x of [a, b, c, d]) x.ws.close();

  const p = await staged('dupla'), e = await client('6.6.6.4'); assert.deepStrictEqual(await live(e), [], 'privada não aparece');
  for (const x of [p.a, p.b, e]) x.ws.close();
});

test('plateia: quem joga cai e volta, e a sala diz de onde continuar; partida refeita com o jogo de verdade', async () => {
  const { a, b, room, key } = await staged('duelo'), c = await seat(room);
  await b.get('stands', m => m.n === 1);
  b.say(ev(0, 0, 13, 500, 5, 0, 0)); await c.get('tape');
  b.ws.terminate();
  await c.get('seat', m => !m.players[1].online);
  const back = await client(); back.say({ t: 'join', name: 'Maria', room, key });
  const m = await back.get('stands');
  assert(m.next === 2 && m.on && m.n === 1, JSON.stringify(m));
  back.say(ev(2, 10, 0, 1)); assert.deepStrictEqual((await c.get('tape', x => x.n === 2)).e, [10, 0, 1]);
  for (const x of [a, back, c]) x.ws.close();
  await import('../tests/tape_test.mjs');
});

test('esteira da outra pessoa: só anda quando alguém quer ver, na hora, com queda e volta, plateia fechada, versão antiga e sala grande', async () => {
  const { a, b, room, key } = await staged('duelo');
  a.say({ t: 'stands', on: false }); await b.get('stands', m => !m.open);      // plateia fechada: quem joga junto vê do mesmo jeito
  b.say(ev(0, 0, 13, 500)); await quiet(a, 'tape');            // ninguém quer ver: a sala nem guarda
  a.say({ t: 'view', on: true, n: 0 });
  assert.strictEqual((await b.get('stands', m => m.view)).next, 0);
  const t0 = performance.now();
  b.say(ev(0, -50, 13, 500, 10, 0, 0));
  const m = await a.get('tape'), late = performance.now() - t0;
  assert(late < 150, `entrega em ${late} ms`);
  assert.deepStrictEqual([m.who, m.n, m.e], [1, 0, [-50, 13, 500, 10, 0, 0]]); assert.strictEqual(m.at, srv.rooms.all.get(room).at);
  await quiet(b, 'tape');
  b.say(ev(1, 10, 0, 0, 20, 1, 1)); assert.strictEqual((await a.get('tape')).n, 2);
  b.say(ev(9, 30, 0, 2)); assert.strictEqual((await b.get('stands', m => m.next === 3)).view, true);
  b.ws.terminate(); await a.get('room', m => !m.players[1].online);
  const back = await client(); back.say({ t: 'join', name: 'Maria', room, key }); back.say({ t: 'stands', on: true });
  const s = await back.get('stands'); assert(s.view && s.next === 3, JSON.stringify(s));
  back.say(ev(3, 40, 0, 3)); assert.strictEqual((await a.get('tape')).n, 3);
  a.say({ t: 'view', on: true, n: 1 }); assert.strictEqual((await a.get('tape')).e.length, 9, 'continuar de onde parou');
  for (const n of [-1, 1.5, '0', 16001, undefined]) a.say({ t: 'view', on: false, n });
  a.say({ t: 'view', on: false, n: 4 }); await back.get('stands', m => !m.view);
  back.say(ev(4, 50, 0, 4)); await quiet(a, 'tape');
  for (const x of [a, back]) x.ws.close();

  const p = await pair('dupla', false);                         // Bia tem um jogo antigo: nunca diz que sabe dos eventos
  p.a.say({ t: 'stands', on: true }); p.a.say({ t: 'view', on: true, n: 0 });
  p.a.say({ t: 'ready', on: true }); p.b.say({ t: 'ready', on: true });
  await Promise.all([p.a.get('load'), p.b.get('load')]); p.a.say({ t: 'loaded' }); p.b.say({ t: 'loaded' }); await p.a.get('go');
  p.a.say({ t: 'view', on: true, n: 0 }); p.b.say(st({ score: 700 })); assert.strictEqual((await p.a.get('state')).score, 700);
  await quiet(p.b, 'stands'); await quiet(p.a, 'tape');
  for (const x of [p.a, p.b]) x.ws.close();
  const { all } = await crowd(3, 'duelo');                      // sala grande: só o placar
  all[0].say({ t: 'view', on: true, n: 0 }); all[1].say(ev(0, 0, 13, 500)); await quiet(all[0], 'tape');
  for (const x of all) x.ws.close();
  await import('../tests/rival_test.mjs');
});

test('atraso, variação e perda simulados: largada e placar melhores que antes', () => import('../tests/net_sim.mjs'));

test('envio de músicas: defeito, queda, pausa, limites, notas falsas e outra gravação', () => import('../tests/share_test.mjs'));

test('multiplicador: cada dobra pede o dobro de notas, e o teto aceita a partida perfeita de toda música', async () => {
  const { Play, need } = await import('../web/js/game.js');
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(need), [0, 10, 30, 70, 150, 310, 630]);
  for (const s of songs.values()) for (let diff = 0; diff < 4; diff++) for (const lanes of LANES) {
    const p = new Play(JSON.parse(readFileSync(new URL(`../tests/songs/${s.chart}`, import.meta.url))), diff, lanes, { auto: true });
    let top = 1;
    for (let t = 0; t < s.length_ms; t += 16) { p.step(t, 0, 0); top = Math.max(top, p.mult); }
    const max = limit(s.id, diff, lanes);
    assert.equal(p.misses, 0);
    assert.ok(p.score <= max.score && top <= max.mult, `${s.id} ${diff} ${lanes}: ${p.score} de ${max.score}, ${top}x de ${max.mult}x`);
  }
});

test('as músicas publicadas são as do catálogo, e o servidor as conhece', async () => {
  const cat = JSON.parse(readFileSync(new URL('../shared/catalog.json', import.meta.url)));
  assert.deepEqual(cat.songs.map(s => s.id), ['na-gruta-do-rei-da-montanha']);
  delete process.env.GUITARRERO_SONGS;
  const own = await import('./songs.js?publicadas');
  assert.deepEqual([...own.songs.keys()], cat.songs.map(s => s.id));
  for (let diff = 0; diff < 4; diff++) assert.ok(own.limit(cat.songs[0].id, diff, 5).score > 0);
});

test('lista de salas: a pública abre com um toque, a privada não entrega o código, e a ligação direta espera o sim dos dois', async () => {
  const a = await client(), b = await client(), c = await client(), old = await client();
  const look = async who => { who.say({ t: 'rooms' }); const { list } = await who.get('rooms'); await new Promise(ok => setTimeout(ok, 950)); return list; };
  a.say({ t: 'create', v: 2, name: 'Ana', pic: 'saci' }); const first = await a.get('room');
  assert.deepStrictEqual([first.open, first.three, first.lanes, first.met], [false, true, 4, false]);
  old.say({ t: 'create', name: 'Velho' }); assert.deepStrictEqual([(await old.get('room')).lanes, (await look(c)).some(r => r.name === 'Velho')], [4, false], 'versão antiga não sabe da lista');
  let mine = (await look(c)).find(r => r.name === 'Ana');
  assert.deepStrictEqual(mine, { open: false, name: 'Ana', pic: 'saci', song: first.song, mode: 'dupla', lanes: 4, players: 1, max: 2 }, 'nem código nem número da sala');
  assert(!JSON.stringify(await look(c)).includes(first.room));
  const id = srv.rooms.all.get(first.room).id;
  c.say({ t: 'join', v: 2, name: 'Caio', id }); assert.strictEqual((await c.get('err')).code, 'foi', 'privada só com o código');
  for (const bad of [null, '', 7, {}]) { c.say({ t: 'join', v: 2, name: 'Caio', id: bad }); assert.strictEqual((await c.get('err')).code, 'foi'); }
  a.say({ t: 'set', open: 'sim' }); a.say({ t: 'set', open: true }); await a.get('room', m => m.open === true);
  mine = (await look(c))[0]; assert.strictEqual(mine.id, id, 'a pública vem primeiro');
  c.say({ t: 'join', v: 2, name: 'Caio', id }); const got = await c.get('room');
  assert.deepStrictEqual([got.met, got.you, got.three, got.players.map(p => p.near)], [true, 1, true, [false, false]]);
  assert(!(await look(b)).some(r => r.name === 'Ana'), 'cheia sai da lista');
  b.say({ t: 'join', v: 2, name: 'Bia', id }); assert.strictEqual((await b.get('err')).code, 'foi');
  const oi = { t: 'rtc', k: 'oi', id: 'abc', on: true };
  a.say(oi); a.say({ t: 'ice' }); a.say({ t: 'near', on: true }); await c.get('room', m => m.players[0].near);
  a.say(oi); a.say({ t: 'ping', c: 1 }); await a.get('pong');
  assert(!c.box.some(m => m.t === 'rtc') && !a.box.some(m => m.t === 'ice'), 'um só não basta');
  c.say({ t: 'near', on: true }); await a.get('room', m => m.players[1]?.near); a.say(oi); await c.get('rtc'); a.say({ t: 'ice' }); await a.get('ice');
  // Saiu: a sala volta à lista e o sim de antes não vale para quem vier
  a.say({ t: 'set', lanes: 3 }); await c.get('room', m => m.lanes === 3);
  c.say({ t: 'leave' }); await a.get('room', m => m.players.length === 1 && !m.met && !m.players[0].near);
  assert((await look(c)).some(r => r.id === id));
  // Versão antiga entra com o código: as 3 trilhas dão lugar às 4, e ninguém escolhe 3
  b.say({ t: 'join', name: 'Bia', room: first.room }); const four = await b.get('room'); assert.deepStrictEqual([four.lanes, four.three, four.met], [4, false, false]);
  a.say({ t: 'set', lanes: 3 }); a.say({ t: 'set', lanes: 6 }); assert.strictEqual((await a.get('room', m => m.lanes === 6)).three, false);
  assert(!a.box.some(m => m.t === 'room' && m.players.length === 2 && m.players[1].name === 'Bia' && m.lanes === 3), '3 recusado');
  a.ws.close(); b.ws.close(); await new Promise(ok => setTimeout(ok, 600));
  old.ws.close(); c.ws.close();
});

test('3 trilhas: a conta do servidor é a do jogo, usa as três e cabe no aro', async () => {
  const { masks } = await import('../web/js/game.js'), { masks: here } = await import('./songs.js');
  for (const s of songs.values()) JSON.parse(readFileSync(new URL(`../tests/songs/${s.chart}`, import.meta.url))).notes.forEach((d, i) => {
    const m = masks(d, 3), used = m.reduce((a, b) => a | b, 0);
    assert.deepStrictEqual(m, here(d, 3)); assert.ok(m.every(x => x > 0 && x < 8));
    if (d.some(n => n[5] > 3)) assert.strictEqual(used, 7, `${s.id} ${i}: pista sem uso`);      // há Fácil escrito só com duas
    for (const l of [2, 4, 5, 6]) assert.deepStrictEqual(masks(d, l), here(d, l));
  });
});

test('ranking antigo passa inteiro para a tabela que aceita 3 trilhas, uma vez só', async () => {
  const { rm } = await import('node:fs/promises'), { tmpdir } = await import('node:os'), file = `${tmpdir()}/guitarrero-${process.pid}.db`;
  const { createClient } = await import('@libsql/client'), was = createClient({ url: `file:${file}` });
  await was.executeMultiple(`CREATE TABLE scores2 (song TEXT NOT NULL, diff INTEGER NOT NULL CHECK (diff BETWEEN 0 AND 3), lanes INTEGER NOT NULL CHECK (lanes IN (2, 4, 5, 6)), name_key TEXT NOT NULL, name TEXT NOT NULL,
    score INTEGER NOT NULL, hits INTEGER NOT NULL, best INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (song, diff, lanes, name_key));
    INSERT INTO scores2 VALUES ('x', 1, 5, 'ana', 'Ana', 900, 9, 9, 1), ('x', 1, 5, 'bia', 'Bia', 700, 7, 7, 2);`);
  was.close();
  try {
    let db = await openDb(`file:${file}`);
    assert.deepStrictEqual((await db.top('x', 1, 5)).map(r => r.score), [900, 700]);
    await db.save({ song: 'x', diff: 1, lanes: 5, name: 'Bia', score: 950, hits: 9, best: 9 });
    assert.strictEqual(await db.save({ song: 'x', diff: 1, lanes: 3, name: 'Bia', score: 10, hits: 1, best: 1 }), 1);
    db.close(); db = await openDb(`file:${file}`);          // o servidor liga de novo: o placar novo fica
    assert.deepStrictEqual((await db.top('x', 1, 5)).map(r => [r.name, r.score]), [['Bia', 950], ['Ana', 900]]);
    db.close();
  } finally { await rm(file, { force: true }); }
});

/** Uma sala com n pessoas, todas na versão que conhece sala grande. */
async function crowd(n, mode) {
  const all = [];
  let room;
  for (let i = 0; i < n; i++) {
    const c = await client();
    all.push(c);
    c.say(i ? { t: 'join', name: `Pessoa ${i}`, room, v: 3 } : { t: 'create', name: 'Dona', v: 3 });
    ({ room } = await c.get('room'));
    if (!i) { c.say({ t: 'set', size: n, song: SONG, mode, lanes: 4 }); await c.get('room', m => m.size === n); }
  }
  for (const c of all) c.say({ t: 'ready', on: true });
  const loads = await Promise.all(all.map(c => c.get('load')));
  assert.deepStrictEqual(loads.map(m => m.you), all.map((_, i) => i)); assert.strictEqual(loads[0].players.length, n);
  for (const c of all) c.say({ t: 'loaded' });
  assert.strictEqual(new Set((await Promise.all(all.map(c => c.get('go')))).map(m => m.at)).size, 1, 'largada junta');
  return { all, room };
}
const bye = l => { for (const c of l) c.ws.close(); };

test('sala grande: tamanho, vaga na lista, versão antiga de fora e sinal só com o número de quem recebe', async () => {
  const [a, b, c, d, old] = await Promise.all(Array.from({ length: 5 }, client));
  a.say({ t: 'create', name: 'Dona', open: true, v: 3 });
  const { room, sizes, size } = await a.get('room');
  assert.deepStrictEqual([size, sizes], [2, [2, 3, 4, 6, 8]]);
  a.say({ t: 'set', size: 5 }); a.say({ t: 'set', size: 3 }); await a.get('room', m => m.size === 3);
  old.say({ t: 'join', name: 'Velho', room, v: 2 }); assert.strictEqual((await old.get('err')).code, 'versao');
  b.say({ t: 'join', name: 'Maria', room, v: 3 }); assert.deepStrictEqual((await b.get('room')).sizes, [2, 3, 4, 6, 8]);
  old.say({ t: 'rooms' });
  const seen = (await old.get('rooms')).list.find(r => r.name === 'Dona');
  assert.deepStrictEqual([seen.players, seen.max], [2, 3]);
  a.say({ t: 'rtc', k: 'oi', id: 'a'.repeat(8), on: true }); a.say({ t: 'ice' });
  c.say({ t: 'join', name: 'Bia', id: seen.id, v: 3 }); assert.deepStrictEqual((await c.get('room')).sizes, [3, 4, 6, 8]);
  d.say({ t: 'join', name: 'Rui', room, v: 3 }); assert.strictEqual((await d.get('err')).code, 'cheia');
  a.say({ t: 'set', size: 2 }); b.say({ t: 'set', size: 8 }); a.say({ t: 'set', size: 4 });
  assert.strictEqual((await c.get('room', m => m.size !== 3)).size, 4);
  assert(![a, b, c].some(x => x.box.some(m => m.t === 'rtc')), 'sinal sem destino em sala grande');
  a.say({ t: 'ready', on: true }); b.say({ t: 'ready', on: true }); await a.get('room', m => m.players[1]?.ready);
  assert(!a.box.some(m => m.t === 'load'), 'começou sem todos prontos');
  c.say({ t: 'ready', on: true }); assert.strictEqual((await c.get('load')).players.length, 3);       // três prontos numa sala de quatro: pode começar
  bye([a, b, c, d, old]);
});

test('duelo de oito: placar numa mensagem só, feitiço no da frente, quem cai fora não para a partida, e colocação', async () => {
  const { all } = await crowd(8, 'duelo'), [a, b, c, d] = all;
  for (let k = 0; k < 5; k++) { all.forEach((x, i) => x.say(st({ score: 100 * (i + 1) }))); await new Promise(ok => setTimeout(ok, 60)); }
  await new Promise(ok => setTimeout(ok, 200)); a.say(st({ score: 150 }));
  const now = await a.get('crowd', m => m.list[0][0] === 150);
  assert.deepStrictEqual(now.list.map(p => p[0]), [150, 200, 300, 400, 500, 600, 700, 800]); assert(!('team' in now));
  assert(b.box.filter(m => m.t === 'crowd').length <= 4 && !b.box.some(m => m.t === 'state'), 'mensagens demais');
  a.say({ t: 'cast', power: 'breu' });
  assert.deepStrictEqual([(await all[7].get('hurt')).name, (await a.get('aimed')).name], ['Dona', 'Pessoa 7']);
  assert(!all.slice(1, 7).some(x => x.box.some(m => m.t === 'hurt')));
  const lost = { t: 'end', score: 500, hits: 10, misses: 30, best: 5, failed: true };
  all[7].say(lost); await a.get('crowd', m => m.list[7][3] === 2);
  d.say({ t: 'leave' }); await a.get('crowd', m => m.list[3][3] === 4);
  assert(!a.box.some(m => m.t === 'result'), 'parou cedo');
  for (const x of all.slice(4, 7)) x.say(lost);
  c.say(lost); await a.get('crowd', m => m.list[2][3] === 2); b.say(lost);
  const r = await a.get('result');
  assert.deepStrictEqual([r.won, r.winner, r.players.length, r.players[r.you].place], [true, 'Dona', 8, 1]);
  assert.strictEqual(r.players.find(p => p.left).place, 8);
  bye(all);
});

test('turma de três: um ponteiro de todos, a queda de uma pessoa não acaba, e o resultado soma', async () => {
  const { all, room } = await crowd(3, 'dupla'), [a, b, c] = all;
  a.say(st({ swing: -300 })); assert.strictEqual((await a.get('team')).rock, 300);      // 500 - 300 * 2 / 3
  c.ws.terminate(); await a.get('room', m => m.players.length === 2);
  srv.rooms.all.get(room).at -= real;
  const end = { t: 'end', score: N * 50, hits: N, misses: 0, best: N };
  a.say(end); b.say(end);
  const r = await b.get('result');
  assert.deepStrictEqual([r.team, r.failed, r.players.map(p => p.place)], [N * 100, false, [1, 1, 3]]);
  bye(all);
});

/* ---------------------------------------------- guitarra e baixo (#41) */

const BASS = limit(SONG, 1, 4, 'baixo').notes, parts = m => m.players.map(p => p.part).join();
/** Os dois numa sala; first e second: o que cada um manda em part (undefined é quem ainda não atualizou). */
async function room2(first, second) {
  const a = await client(), b = await client();
  a.say({ t: 'create', name: 'Zé', part: first });
  const { room } = await a.get('room');
  b.say({ t: 'join', name: 'Maria', room, part: second });
  const m = await b.get('room');
  return { a, b, room, m, bye() { a.ws.close(); b.ws.close(); } };
}

test('partes: guitarra para quem abre e baixo para quem entra; aparelho antigo fica sempre com a guitarra', async () => {
  for (const [first, second, want] of [['auto', 'auto', 'guitarra,baixo'], [undefined, 'auto', 'guitarra,baixo'], ['auto', undefined, 'guitarra,guitarra'], [undefined, undefined, 'guitarra,guitarra'], ['baixo', 'auto', 'baixo,guitarra'], ['baixo', 'baixo', 'baixo,baixo'], ['voz', 'auto', 'guitarra,baixo'], ['x', 5, 'guitarra,guitarra']]) {
    const r = await room2(first, second);
    assert.strictEqual(parts(r.m), want, `${first} e ${second}`);
    r.bye();
  }
  // A pessoa troca a dela, e só a dela; a outra não precisa confirmar de novo; valor estranho não muda nada
  const { a, b, bye } = await room2('auto', 'auto');
  a.say({ t: 'ready', on: true }); await a.get('room', m => m.players.length === 2 && m.players[0].ready);
  b.say({ t: 'part', part: 'tuba' }); b.say({ t: 'part' }); b.say({ t: 'part', part: 'guitarra' });
  const m = await b.get('room', m => parts(m) === 'guitarra,guitarra');
  assert.strictEqual(m.players[0].ready, true);
  a.say({ t: 'part', part: 'baixo' });
  assert.strictEqual((await b.get('room', m => parts(m) === 'baixo,guitarra')).players[0].ready, false);
  // Música sem baixo: os dois na guitarra; na próxima que tiver, volta o que cada um escolheu
  const { parts: _, ...plain } = songs.get(SONG);
  songs.set('sem-baixo', plain);
  try {
    a.say({ t: 'set', song: 'sem-baixo' });
    assert.strictEqual(parts(await b.get('room', m => m.song === 'sem-baixo')), 'guitarra,guitarra');
    a.say({ t: 'top', song: 'sem-baixo', diff: 1, lanes: 4, part: 'baixo' }); a.say({ t: 'top', song: 'sem-baixo', diff: 1, lanes: 4 });
    assert.strictEqual((await a.get('top')).part, undefined, 'ranking de baixo de música sem baixo não existe');
    a.say({ t: 'set', song: SONG });
    assert.strictEqual(parts(await b.get('room', m => m.song === SONG)), 'baixo,guitarra');
  } finally { songs.delete('sem-baixo'); }
  bye();
});

test('partes: cada placar é conferido pela parte da pessoa, e cada parte tem o seu ranking', async () => {
  assert(BASS < N && limit(SONG, 1, 4, 'baixo').score < limit(SONG, 1, 4).score, 'nesta música o baixo tem menos notas');
  const { a, b, room, bye } = await room2('auto', 'auto');
  a.say({ t: 'set', song: SONG, mode: 'dupla', lanes: 4 });
  await a.get('room', m => m.lanes === 4 && m.song === SONG);
  a.say({ t: 'ready', on: true }); b.say({ t: 'ready', on: true });
  assert.deepStrictEqual([(await a.get('load')).part, (await b.get('load')).part], ['guitarra', 'baixo']);
  a.say({ t: 'loaded' }); b.say({ t: 'loaded' });
  await Promise.all([a.get('go'), b.get('go')]);
  // no meio: o que passa do teto do baixo não chega à outra pessoa
  b.say(st({ score: limit(SONG, 1, 4, 'baixo').score + 1 })); b.say(st({ combo: BASS + 1 })); b.say(st({ score: 77 }));
  assert.strictEqual((await a.get('state')).score, 77);
  past({ room });
  b.say({ t: 'end', score: N * 50, hits: N, misses: 0, best: N });
  assert.strictEqual((await b.get('err')).code, 'placar', 'placar de baixo com teto de guitarra passou');
  a.say({ t: 'end', score: BASS * 50, hits: BASS, misses: 0, best: BASS });
  assert.strictEqual((await a.get('err')).code, 'placar', 'placar de guitarra com a conta do baixo passou');
  a.say({ t: 'end', score: N * 50 + 1, hits: N, misses: 0, best: N }); b.say({ t: 'end', score: BASS * 50 + 2, hits: BASS, misses: 0, best: BASS });
  const r = await a.get('result');
  assert.deepStrictEqual(r.players.map(p => [p.part, p.pct]), [['guitarra', 100], ['baixo', 100]]);
  await new Promise(ok => setTimeout(ok, 60));
  const top = async part => { a.say({ t: 'top', song: SONG, diff: 1, lanes: 4, part }); const m = await a.get('top'); return [m.part, m.list.filter(x => [N * 50 + 1, BASS * 50 + 2].includes(x.score)).map(x => x.name)]; };
  assert.deepStrictEqual([await top(), await top('guitarra'), await top('baixo')], [[undefined, ['Zé']], ['guitarra', ['Zé']], ['baixo', ['Maria']]]);
  bye();
});

test('partes: solo no baixo entra no ranking do baixo, com o teto dele', async () => {
  const c = await client(), real2 = Date.now;
  const play = async (part, n, want) => {
    c.say({ t: 'begin', song: SONG, diff: 1, lanes: 4, part }); if (part === 'baixo') assert.strictEqual((await c.get('begin')).part, 'baixo'); c.say({ t: 'ping', c: 1 }); await c.get('pong');
    Date.now = () => real2() + real;
    try { c.say({ t: 'score', name: 'Solista', score: n * 50, hits: n, misses: 0, best: n }); return await c.get(want); } finally { Date.now = real2; }
  };
  assert.strictEqual((await play('baixo', N, 'err')).code, 'placar');
  assert((await play('baixo', BASS, 'rank')).place >= 1);
  assert.strictEqual((await play('tuba', N, 'err')).code, 'placar', 'parte que não existe não vale como guitarra');
  c.ws.close();
});

test('memes: páginas, recados, fila e busca, com o site imitado', () => import('../tests/memes_test.mjs'));

test('memes na sala: só nome de arquivo, com o nome de quem mandou, um a cada 5 s por pessoa, e para todos', async () => {
  const p = await pair('duelo', false), { a, b } = p, good = { t: 'meme', f: 'galo.mp3', title: ' Galo\n doido ', name: 'Outro' };
  for (const f of ['https://outro.example/x.mp3', 'https://www.myinstants.com/media/sounds/x.mp3', '../x.mp3', 'x.wav', 7]) a.say({ ...good, f });
  a.say({ ...good, title: '\u200b' });
  a.say(good); a.say({ ...good, f: 'outro.mp3' });
  assert.deepStrictEqual(await b.get('meme'), { t: 'meme', f: 'galo.mp3', title: 'Galo doido', name: 'Zé' });
  b.say(good);
  assert.strictEqual((await a.get('meme')).name, 'Maria');
  const me = srv.rooms.all.get(p.room).players[0];
  me.joked -= 4600; a.say({ ...good, f: 'depois.mp3' });
  assert.strictEqual((await b.get('meme')).f, 'depois.mp3', 'o segundo, cedo demais, não passou');
  a.say({ t: 'leave' }); await b.get('left');
  // três na sala
  const l = [await client(), await client(), await client()];
  l[0].say({ t: 'create', name: 'Ana', v: 3 }); const { room } = await l[0].get('room');
  l[0].say({ t: 'set', size: 3 }); await l[0].get('room', m => m.size === 3);
  for (const c of l.slice(1)) { c.say({ t: 'join', name: 'Bia', room, v: 3 }); await c.get('room'); }
  l[1].say(good);
  for (const c of [l[0], l[2]]) assert.strictEqual((await c.get('meme')).name, 'Bia');
  assert(!l[1].box.some(m => m.t === 'meme'), 'não volta para quem mandou');
  for (const c of [a, b, ...l]) c.ws.close();
});

test('busca de memes: só título e nome do arquivo, só para o jogo, com teto por endereço, e aviso com o site fora do ar', async () => {
  const { Finder } = await import('./memes.js'), { site } = await import('../tests/memes_test.mjs');
  let down = false, asked = 0;
  const s = await start({ port: 0, db: await openDb('file::memory:'), memes: new Finder({ calls: 6, get: async () => { asked++; return down ? new Response('', { status: 503 }) : new Response(site([['/media/sounds/galo.mp3', 'Galo']])); } }) });
  const ask = (q, headers = {}, method = 'GET') => fetch(`http://127.0.0.1:${s.port}/memes${q}`, { method, headers });
  try {
    const r = await ask('?q=galo', { origin: 'https://play-guitarrero.vercel.app' });
    assert.deepStrictEqual([r.status, r.headers.get('access-control-allow-origin'), await r.json()], [200, 'https://play-guitarrero.vercel.app', { list: [{ f: 'galo.mp3', title: 'Galo' }] }]);
    assert.strictEqual((await ask('?q=galo', { origin: 'https://outro.example' })).status, 403); assert.strictEqual((await ask('', {}, 'POST')).status, 403);
    down = true;
    assert.deepStrictEqual(await (await ask('')).json(), { err: 'fora' }); assert.strictEqual((await ask('?q=GALO')).status, 200, 'o que está guardado continua');
    assert.strictEqual(asked, 2);
    for (let i = 0; i < 3; i++) await ask('?q=galo');
    assert.deepStrictEqual([(await ask('?q=galo')).status, (await ask('?q=galo', { 'x-forwarded-for': '9.9.9.9' })).status], [429, 200]);
  } finally { await s.close(); }
});

test('setas da sala: só quem criou escolhe, cada um diz com o que toca, e a largada leva o combinado', async () => {
  const { a, b } = await pair('duelo', false);
  b.say({ t: 'set', arrows: 'sem' }); a.say({ t: 'set', arrows: 'muitas' }); a.say({ t: 'set', arrows: 'com' });
  assert.strictEqual((await b.get('room', m => m.arrows !== 'cada')).arrows, 'com');
  a.say({ t: 'way', way: 'manche' }); b.say({ t: 'way', way: 'pinça' }); b.say({ t: 'way', way: 'outro' });
  assert.deepStrictEqual((await a.get('room', m => m.players[1].way)).players.map(p => p.way), ['manche', 'outro']);
  a.say({ t: 'ready', on: true }); await b.get('room', m => m.players[0].ready); b.say({ t: 'way', way: 'toque' });
  assert((await b.get('room', m => m.players[1].way === 'toque')).players[0].ready, 'trocar de aparelho não desfaz o Pronto dos outros');
  b.say({ t: 'ready', on: true });
  assert.deepStrictEqual([(await a.get('load')).arrows, (await b.get('load')).arrows], ['com', 'com']);
  a.ws.close(); b.ws.close();
});

test('no celular, polegares ou a mão: só quem criou escolhe, e a largada leva o combinado', async () => {
  const { a, b } = await pair('dupla', false);
  b.say({ t: 'set', hands: 'dedos' }); a.say({ t: 'set', hands: 'pé' }); a.say({ t: 'set', hands: 'mao' });
  assert.strictEqual((await b.get('room', m => m.hands !== 'cada')).hands, 'mao');
  a.say({ t: 'way', way: 'mao' }); await b.get('room', m => m.players[0].way === 'mao');
  a.say({ t: 'ready', on: true }); b.say({ t: 'ready', on: true });
  assert.deepStrictEqual([(await a.get('load')).hands, (await b.get('load')).hands], ['mao', 'mao']);
  a.ws.close(); b.ws.close();
});
