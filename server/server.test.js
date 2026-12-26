import { readFileSync } from 'node:fs';
import assert from 'node:assert';
import { test, before, after } from 'node:test';
import { WebSocket } from 'ws';
import { openDb } from './db.js';

process.env.GUITARRERO_SONGS = '../tests/songs/';
const { Ice } = await import('./ice.js'), { start, cleanName } = await import('./index.js'), { LANES, songs, limit } = await import('./songs.js');
let srv;
const SONG = 'coco-do-lobisomem', real = songs.get(SONG).length_ms;
before(async () => { srv = await start({ port: 0, db: await openDb('file::memory:'), grace: 400, countdown: 50, loadMs: 500, ice: new Ice({ env: {} }) }); });
after(() => srv.close());

async function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`), box = [], wait = [];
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
async function pair(mode) {
  const a = await client(), b = await client();
  a.say({ t: 'create', name: 'Zé' });
  const { room } = await a.get('room');
  assert.match(room, /^[A-Z]{4}$/);
  b.say({ t: 'join', name: 'Maria', room: room.toLowerCase() });
  const mine = await b.get('room');
  a.say({ t: 'set', song: SONG, mode, lanes: 4 });
  await a.get('room', m => m.mode === mode && m.lanes === 4 && m.song === SONG);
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

test('nome de até 20 letras e rosto: chegam à outra pessoa, na sala e no resultado; rosto inválido some e quem não manda joga igual', async () => {
  const a = await client(), b = await client(), c = await client();
  a.say({ t: 'create', name: 'Guitarrista Arretado da Silva', pic: 'saci' });
  const { room } = await a.get('room');
  b.say({ t: 'join', name: 'Maria', room });
  const [x, y] = (await b.get('room')).players;
  assert.deepStrictEqual([x.name, x.pic], ['Guitarrista Arretado', 'saci']);
  assert(!('pic' in y));
  b.say({ t: 'leave' }); await a.get('left');
  for (const pic of ['../saci', 'S', 'a'.repeat(17), 7, ['saci'], { a: 1 }, null]) {
    c.say({ t: 'join', name: 'Bia', room, pic });
    assert(!('pic' in (await c.get('room', m => m.players.length === 2)).players[1]), JSON.stringify(pic));
    c.say({ t: 'leave' }); await a.get('left');
  }
  b.say({ t: 'join', name: 'Maria', room, pic: 'mula' }); await b.get('room', m => m.players.length === 2);
  a.say({ t: 'ready', on: true }); b.say({ t: 'ready', on: true }); await a.get('load');
  a.say({ t: 'loaded' }); b.say({ t: 'loaded' }); await a.get('go');
  for (const p of [a, b]) p.say({ t: 'end', score: 0, hits: 0, misses: 5, best: 0, failed: true });
  assert.deepStrictEqual((await a.get('result')).players.map(p => p.pic), ['saci', 'mula']);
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

const CASES = JSON.parse(readFileSync(new URL('../tests/memes/casos.json', import.meta.url))), PAGE = readFileSync(new URL('../tests/memes/pagina.html', import.meta.url), 'utf8');
test('memes: nome de arquivo, título e página, aqui e na web', async () => {
  for (const M of [await import('./memes.js'), await import('../web/js/memes.js')]) {
    for (const [f, ok] of CASES.files) {
      assert.strictEqual(M.file(f), !!ok, JSON.stringify(f));
      assert.deepStrictEqual(M.clean({ t: 'meme', f, n: 'x', extra: 1 }), ok ? { t: 'meme', f, n: 'x' } : null, JSON.stringify(f));
    }
    for (const f of [7, null, undefined, ['a.mp3'], { a: 1 }]) assert(!M.file(f));
    for (const [n, want] of CASES.titles) assert.strictEqual(M.title(n), want, JSON.stringify(n));
    for (const n of [7, null, undefined, ['x']]) assert.strictEqual(M.clean({ f: 'a.mp3', n }), null);
    assert.strictEqual(M.clean({ f: 'bode.mp3', n: '\u202e' }).n, 'bode');
  }
  const { parse } = await import('./memes.js');
  assert.deepStrictEqual(parse(PAGE), CASES.list);
  assert.strictEqual(parse('<html>Um momento...</html>'), null);
  assert.strictEqual(parse(PAGE.replace('<div class="instants', Array.from({ length: 90 }, (_, i) => `<div class="instant"><button onclick="play('/media/sounds/s${i}.mp3', 'x')"></button><a class="instant-link">S</a></div>`).join('') + '<div class="instants')).length, 40);
});

test('memes: chega limpo só na outra pessoa, um a cada 5 s, em qualquer fase, e não volta no mesmo lugar por sair e entrar', async () => {
  const real = Date.now, a = await client(), b = await client(), c = await client(), meme = (o = {}) => ({ t: 'meme', f: 'bode.mp3', n: 'Bode', ...o });
  const sync = async x => { x.say({ t: 'ping', c: 9 }); await x.get('pong'); await new Promise(ok => setTimeout(ok, 40)); };
  try {
    a.say(meme()); assert.strictEqual((await a.get('err')).code, 'fora');
    a.say({ t: 'create', name: 'Zé' }); const r = await a.get('room');
    assert.strictEqual(r.memes, true);
    a.say(meme()); await sync(a);                             // sozinho: não gasta a vez
    b.say({ t: 'join', name: 'Maria', room: r.room }); const mine = await b.get('room');
    for (const f of CASES.files.filter(x => !x[1]).map(x => x[0]).concat([7, null])) a.say(meme({ f }));
    a.say(meme({ n: 5 })); a.say(meme({ n: 'Bo\u202ede  <b>', x: 'segredo' }));
    assert.deepStrictEqual(await b.get('meme'), { t: 'meme', f: 'bode.mp3', n: 'Bode <b>' });
    a.say(meme({ n: 'cedo' })); b.say(meme({ n: 'da Maria' }));
    assert.strictEqual((await a.get('meme')).n, 'da Maria');      // cada pessoa tem a sua vez
    a.say({ t: 'leave' }); await b.get('left');
    a.say({ t: 'join', name: 'Zé', room: r.room }); await b.get('room', m => m.players.length === 2);
    a.say(meme({ n: 'saiu e voltou' }));
    b.ws.terminate(); await a.get('room', m => m.players.some(p => !p.online));
    c.say({ t: 'join', name: 'Maria', room: r.room, key: mine.key }); await c.get('room');
    c.say(meme({ n: 'caiu e voltou' }));
    await sync(a); await sync(c);
    assert(![...a.box, ...b.box, ...c.box].some(m => m.t === 'meme'), 'passou antes dos 5 s');
    Date.now = () => real() + 4500; a.say(meme({ n: 'ainda cedo' })); await sync(a);
    Date.now = () => real() + 5100; a.say(meme({ n: 'agora sim' }));
    assert.strictEqual((await c.get('meme')).n, 'agora sim');
    assert.strictEqual(a.ws.readyState, 1);
  } finally { Date.now = real; for (const x of [a, b, c]) x.ws.close(); }
  const p = await playing('duelo');
  p.a.say(meme()); assert.strictEqual((await p.b.get('meme')).f, 'bode.mp3');       // com a música tocando
  p.a.ws.close(); p.b.ws.close();
});

test('memes: a busca só vai aos dois endereços, sem seguir desvio, com memória e tetos', async () => {
  const { Memes } = await import('./memes.js'), asked = [], body = s => new Response(s).body;
  let answer = () => ({ status: 200, body: body(PAGE) });
  const get = async (url, o) => { asked.push(url); assert.strictEqual(o.redirect, 'error'); assert(o.signal instanceof AbortSignal); assert.strictEqual(o.headers['User-Agent'], 'rhythm-game/1.0'); return answer(url, o); };
  const quiet = console.error; console.error = () => {};
  try {
    let m = new Memes({ get });
    assert.deepStrictEqual(await m.find('1', '', 0), { t: 'memes', q: '', list: CASES.list });
    assert.deepStrictEqual((await m.find('1', '  Bode &name=/../?x#', 0)).q, 'Bode &name=/../?x#');
    assert.deepStrictEqual(asked, ['https://www.myinstants.com/pt/index/br/', 'https://www.myinstants.com/en/search/?name=bode%20%26name%3D%2F..%2F%3Fx%23']);
    await Promise.all([m.find('1', 'BODE &name=/../?x#', 1000), m.find('2', '', 1000), m.find('3', 'vó', 1000), m.find('4', 'VÓ', 1000)]);
    assert.strictEqual(asked.length, 3, 'pediu de novo o que já tinha');
    await m.find('2', '', 700000); assert.strictEqual(asked.length, 4);
    for (const q of [5, null, {}, 'x'.repeat(900)]) assert((await m.find('9', q, 0)).q.length <= 40);
    // por pessoa, e somando todo mundo
    m = new Memes({ get, each: 3, all: 5 }); asked.length = 0;
    for (let i = 0; i < 3; i++) assert((await m.find('a', `q${i}`, 100000)).list);
    assert.strictEqual((await m.find('a', 'q0', 100000)).err, 'muitas');
    for (let i = 0; i < 9; i++) await m.find(`p${i}`, `z${i}`, 100000);
    assert.strictEqual(asked.length, 5);
    assert((await m.find('a', 'outra', 161000)).list);
    m = new Memes({ get, size: 3, all: 99 }); for (let i = 0; i < 9; i++) await m.find('a', `q${i}`, 0);
    assert.strictEqual(m.pages.size, 3);
    // sem resultado, fora do ar, bloqueado, mudado, grande demais, desvio
    m = new Memes({ get, bytes: 20000 });
    answer = () => ({ status: 404, body: body('<div id="instants_container"><h2>No results</h2></div>') }); assert.deepStrictEqual((await m.find('b', 'nada', 0)).list, []);
    let n = 0;
    for (const f of [() => ({ status: 403, body: body('bloqueado') }), () => ({ status: 200, body: body('<html>outra coisa</html>') }), () => ({ status: 200, body: body(PAGE + 'x'.repeat(30000)) }), () => { throw new TypeError('unexpected redirect'); }]) {
      answer = f; assert.strictEqual((await m.find('b', `mal${++n}`, 0)).err, 'fora');
    }
    const k = asked.length; await m.find('b', 'mal1', 10000); assert.strictEqual(asked.length, k, 'insistiu no site fora do ar');
    answer = () => ({ status: 200, body: body(PAGE) }); assert((await m.find('b', 'mal1', 40000)).list, 'não voltou');
    // de verdade: um servidor que desvia e outro que não responde
    const http = await import('node:http'), slow = http.createServer((q, r) => { if (q.url === '/desvio') { r.writeHead(302, { Location: 'http://127.0.0.1:1/' }); r.end(); } });
    await new Promise(ok => slow.listen(0, '127.0.0.1', ok));
    for (const at of ['/desvio', '/calado']) {
      const t = Date.now(); m = new Memes({ get: (u, o) => fetch(`http://127.0.0.1:${slow.address().port}${at}`, o), wait: 300 });
      assert.strictEqual((await m.find('c', 'x')).err, 'fora'); assert(Date.now() - t < 2000);
    }
    slow.closeAllConnections(); slow.close();
  } finally { console.error = quiet; }
});

test('memes: a busca pelo WebSocket, sem abrir rota nova', async () => {
  const { Memes } = await import('./memes.js'), other = await start({ port: 0, db: await openDb('file::memory:'), memes: new Memes({ get: async () => new Response(PAGE) }) }), ws = new WebSocket(`ws://127.0.0.1:${other.port}`);
  await new Promise(ok => ws.once('open', ok));
  ws.send(JSON.stringify({ t: 'memes', q: 'bode' }));
  assert.deepStrictEqual(JSON.parse(await new Promise(ok => ws.once('message', ok))), { t: 'memes', q: 'bode', list: CASES.list });
  ws.close(); await other.close();
});

test('atraso, variação e perda simulados: largada e placar melhores que antes', () => import('../tests/net_sim.mjs'));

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
