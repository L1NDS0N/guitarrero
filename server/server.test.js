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

test('sala grande: tamanho, vaga na lista, versão antiga de fora e sem ligação direta', async () => {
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
  assert(![a, b, c].some(x => x.box.some(m => m.t === 'rtc' || m.t === 'ice')), 'ligação direta em sala grande');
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
