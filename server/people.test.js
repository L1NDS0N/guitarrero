import assert from 'node:assert';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import { openDb } from './db.js';

process.env.GUITARRERO_SONGS = '../tests/songs/';
const { Ice } = await import('./ice.js'), { start } = await import('./index.js'), { songs, limit } = await import('./songs.js'), { RULES, cleanText } = await import('./people.js');
const SONG = 'coco-do-lobisomem', DOOR = 'chave-de-teste-bem-comprida', DAY = 864e5;
let srv, db, skew = 0;
before(async () => { db = await openDb('file::memory:'); srv = await start({ port: 0, db, grace: 300, countdown: 40, loadMs: 500, ice: new Ice({ env: {} }), limits: { calls: 1e4, born: 1e4, bornDay: 1e4 }, people: { key: DOOR, now: () => Date.now() + skew } }); });
after(() => srv.close());

const conta = async (what, key, body = {}) => { const r = await fetch(`http://127.0.0.1:${srv.port}/conta/${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(body) }); return { status: r.status, ...await r.json() }; };
async function socket() {
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`), box = [], wait = [];
  ws.on('message', d => { const m = JSON.parse(d), i = wait.findIndex(w => w.ok(m)); if (i >= 0) wait.splice(i, 1)[0].go(m); else box.push(m); });
  await new Promise(ok => ws.once('open', ok));
  return {
    ws, box, say: m => ws.send(JSON.stringify(m)),
    get(t, ok = () => true) {
      const f = m => m.t === t && ok(m), i = box.findIndex(f);
      if (i >= 0) return Promise.resolve(box.splice(i, 1)[0]);
      return new Promise((go, no) => { wait.push({ ok: f, go }); setTimeout(() => no(new Error(`não veio ${t}: ${JSON.stringify(box)}`)), 2500); });
    },
    /** Tudo o que foi mandado antes já foi tratado. */
    async calm() { const c = Math.random(); await new Promise(ok => setTimeout(ok, 40)); this.say({ t: 'ping', c }); await this.get('pong', m => m.c === c); },
  };
}
async function person(name, pack = {}, key = randomBytes(32).toString('base64url')) {
  if (pack) assert.strictEqual((await conta('nova', key, { pack: { v: 1, ...pack } })).status, 200);
  const s = await socket();
  s.say({ t: 'me', key, name, pic: 'zabumba' });
  const { id } = await s.get('me');
  await s.get('friends');
  return Object.assign(s, { key, id, name });
}
const bye = async (...l) => { for (const s of l) s.ws.close(); await new Promise(ok => setTimeout(ok, 40)); };
const list = async s => { await new Promise(ok => setTimeout(ok, 720)); s.say({ t: 'people' }); return (await s.get('people')).list.map(p => p.name); };
async function befriend(a, b) {
  a.say({ t: 'friend', id: b.id, on: true });
  await b.get('friends', m => m.list.some(p => p.id === a.id && p.state === 'asks'));
  b.say({ t: 'friend', id: a.id, on: true });
  await Promise.all([a.get('friends', m => m.list.some(p => p.id === b.id && p.state === 'yes')), b.get('friends', m => m.list.some(p => p.id === a.id && p.state === 'yes'))]);
}
const DARE = { song: SONG, diff: 1, lanes: 4 }, N = limit(SONG, 1, 4).notes;
async function duel(a, b) {
  a.say({ t: 'dare', id: b.id, ...DARE });
  await a.get('daring'); await b.get('dared', m => m.id === a.id && m.song === SONG);
  b.say({ t: 'dare-back', id: a.id, on: true });
  const [r] = await Promise.all([a.get('room', m => m.players.length === 2), a.get('load'), b.get('load')]);
  a.say({ t: 'loaded' }); b.say({ t: 'loaded' });
  await Promise.all([a.get('go'), b.get('go')]);
  return r;
}

test('sem conta ou com chave errada: não entra, e o resto do jogo segue', async () => {
  const s = await socket();
  s.say({ t: 'people' });
  assert.strictEqual((await s.get('err')).code, 'conta');
  for (const key of ['curta', randomBytes(32).toString('base64url')]) { s.say({ t: 'me', key, name: 'Zé' }); assert.strictEqual((await s.get('me')).id, null); }
  s.say({ t: 'create', name: 'Zé' });
  assert.strictEqual((await s.get('room')).players[0].id, undefined);
  await bye(s);
});

test('lista: aparece quem tem conta, some quem se esconde, e nada da conta sai', async () => {
  const a = await person('Ana'), b = await person('Bento'), c = await person('Cida');
  assert.deepStrictEqual(await list(a), ['Bento', 'Cida']);
  b.say({ t: 'me-set', show: false });
  assert.strictEqual((await b.get('me')).show, false);
  assert.deepStrictEqual(await list(a), ['Cida']);
  a.say({ t: 'who', id: b.id });
  assert.strictEqual((await a.get('who')).gone, true);
  c.say({ t: 'busy', on: true });
  await c.calm();
  await new Promise(ok => setTimeout(ok, 720));
  a.say({ t: 'people' });
  const m = await a.get('people');
  assert.deepStrictEqual(Object.keys(m.list[0]).sort(), ['busy', 'friend', 'id', 'name', 'pic']);
  assert.strictEqual(m.list[0].busy, true);
  const { rows } = await db.raw.execute('SELECT id FROM contas');
  for (const s of [a, b, c]) assert.ok(!rows.some(r => JSON.stringify(s.box).includes(r.id) || r.id === s.id));
  await bye(a, b, c);
});

test('escondida continua escondida ao voltar, e dois aparelhos são uma pessoa só', async () => {
  const a = await person('Ana'), b = await person('Bento'), b2 = await person('Bento', null, b.key);
  assert.strictEqual(b.id, b2.id);
  assert.deepStrictEqual(await list(a), ['Bento']);
  await bye(b);
  assert.deepStrictEqual(await list(a), ['Bento']);
  b2.say({ t: 'me-set', show: false }); await b2.get('me');
  await bye(b2);
  const s = await socket(); s.say({ t: 'me', key: b.key, name: 'Bento Novo' });
  assert.strictEqual((await s.get('me')).show, false);
  assert.deepStrictEqual(await list(a), []);
  await bye(a, s);
});

test('perfil: conquistas e recordes da casa, sem as músicas da pessoa', async () => {
  const a = await person('Ana'), b = await person('Bento', { got: { estreia: 5 }, best: { [`${SONG}/1/4`]: [900, 4, 97], 'meu-abc/1/4': [5000, 5, 100] } });
  a.say({ t: 'who', id: b.id });
  const w = await a.get('who');
  assert.deepStrictEqual(w.got, ['estreia']);
  assert.deepStrictEqual(w.best, [{ song: SONG, diff: 1, lanes: 4, score: 900, stars: 4, pct: 97 }]);
  assert.ok(!JSON.stringify(w).includes('meu-'));
  assert.strictEqual(w.friend, 'no'); assert.strictEqual(w.online, true);
  await bye(a, b);
});

test('desafio: sem feitiço, quem deixou o fogo apagar fica com os pontos, e a vitória conta', async () => {
  const a = await person('Ana'), b = await person('Bento'), r = await duel(a, b);
  assert.strictEqual(r.mode, 'desafio'); assert.strictEqual(r.met, true); assert.strictEqual(r.same, true);
  assert.deepStrictEqual(r.players.map(p => p.id), [a.id, b.id]);
  a.say({ t: 'cast', power: 'breu' });
  a.say({ t: 'end', score: 400, hits: 4, misses: 8, best: 4, failed: true });
  await a.calm();
  assert.ok(!b.box.some(m => m.t === 'hurt' || m.t === 'result'), 'o outro continua tocando');
  srv.rooms.all.get(r.room).at -= songs.get(SONG).length_ms;
  b.say({ t: 'end', score: 100, hits: 2, misses: N - 2, best: 2 });
  assert.strictEqual((await a.get('result')).won, true); assert.strictEqual((await b.get('result')).won, false);
  a.say({ t: 'set', mode: 'duelo' });
  assert.strictEqual((await a.get('room', m => m.phase === 'sala')).mode, 'desafio');
  await a.calm();
  a.say({ t: 'who', id: b.id }); b.say({ t: 'who', id: a.id });
  const [wb, wa] = await Promise.all([a.get('who'), b.get('who')]);
  assert.deepStrictEqual([wa.wins, wa.games, wb.wins, wb.games], [1, 1, 0, 1]);
  await bye(a, b);
});

test('convite: recusar, desistir, vencer, sala ocupada e os dois ao mesmo tempo', async () => {
  const a = await person('Ana'), b = await person('Bento'), c = await person('Cida');
  a.say({ t: 'dare', id: b.id, ...DARE }); await b.get('dared');
  b.say({ t: 'dare-back', id: a.id, on: false });
  assert.strictEqual((await a.get('dare-end')).why, 'recusou');
  a.say({ t: 'dare', id: b.id, ...DARE });
  assert.strictEqual((await a.get('err')).code, 'calma');
  a.say({ t: 'dare', id: c.id, ...DARE }); await c.get('dared');
  a.say({ t: 'dare-off' });
  assert.strictEqual((await c.get('dare-end')).why, 'desistiu');
  c.say({ t: 'dare-back', id: a.id, on: true });
  assert.strictEqual((await c.get('dare-end')).why, 'demora');
  c.say({ t: 'busy', on: true }); await c.calm();
  a.say({ t: 'dare', id: c.id, ...DARE });
  assert.strictEqual((await a.get('err')).code, 'ocupado');
  c.say({ t: 'busy', on: false }); await c.calm();
  c.say({ t: 'dare', id: b.id, ...DARE }); await b.get('dared', m => m.id === c.id);
  b.say({ t: 'dare', id: c.id, ...DARE });
  await Promise.all([b.get('load'), c.get('load')]);
  assert.strictEqual(srv.people.dares.size, 0);
  await bye(a, b, c);
});

test('quem fecha a tela do torneio da semana volta a poder ser chamado', async () => {
  const a = await person('Ana'), b = await person('Bento');
  b.say({ t: 'week', key: 'a'.repeat(32) }); await b.get('week');
  a.say({ t: 'dare', id: b.id, ...DARE }); assert.strictEqual((await a.get('err')).code, 'ocupado');
  b.say({ t: 'week', on: false }); await b.calm();
  a.say({ t: 'dare', id: b.id, ...DARE }); await b.get('dared');
  await bye(a, b);
});

test('convite cai se quem chamou sai', async () => {
  const a = await person('Ana'), b = await person('Bento');
  a.say({ t: 'dare', id: b.id, ...DARE }); await b.get('dared');
  await bye(a);
  assert.strictEqual((await b.get('dare-end')).why, 'saiu');
  await bye(b);
});

test('amigos: pedir, aceitar, ver quem chegou, desfazer; os dois pedindo juntos', async () => {
  const a = await person('Ana'), b = await person('Bento'), c = await person('Cida');
  await befriend(a, b);
  await bye(b);
  assert.strictEqual((await a.get('friend', m => m.id === b.id && !m.online)).online, false);
  const b2 = await person('Bento', null, b.key);
  await a.get('friend', m => m.id === b.id && m.online);
  a.say({ t: 'friend', id: b.id, on: false });
  await b2.get('friends', m => m.list.length === 0);
  a.say({ t: 'friend', id: c.id, on: true }); c.say({ t: 'friend', id: a.id, on: true });
  await Promise.all([a.get('friends', m => m.list[0]?.state === 'yes'), c.get('friends', m => m.list[0]?.state === 'yes')]);
  await bye(a, b2, c);
});

test('chat: só entre amigos, guarda para quem está fora, conta as novas e chega limpo', async () => {
  const a = await person('Ana'), b = await person('Bento');
  a.say({ t: 'say', id: b.id, text: 'oi', c: 1 });
  assert.strictEqual((await a.get('said')).err, 'amigo');
  a.say({ t: 'chat', id: b.id });
  assert.strictEqual((await a.get('err')).code, 'amigo');
  await befriend(a, b);
  a.say({ t: 'say', id: b.id, text: '  bora\n\u202Etocar?\u0000 ', c: 2 });
  assert.strictEqual((await a.get('said')).c, 2);
  assert.strictEqual((await b.get('said')).text, 'bora tocar?');
  await bye(b);
  a.say({ t: 'say', id: b.id, text: 'cadê você', c: 3 }); await a.get('said');
  const s = await socket(); s.say({ t: 'me', key: b.key, name: 'Bento' });
  assert.strictEqual((await s.get('friends')).list[0].news, 2);
  s.say({ t: 'chat', id: a.id });
  assert.deepStrictEqual((await s.get('chat')).list.map(m => [m.me, m.text]), [[false, 'bora tocar?'], [false, 'cadê você']]);
  await s.calm();
  s.say({ t: 'friends' });
  assert.strictEqual((await s.get('friends')).list[0].news, 0);
  s.say({ t: 'me-set', chat: false }); await s.get('me', m => m.chat === false);
  a.say({ t: 'say', id: b.id, text: 'oi?', c: 4 });
  assert.strictEqual((await a.get('said')).err, 'chat');
  await bye(a, s);
});

test('mensagem de 7 dias e um minuto não aparece nem fica no banco; limite por conversa', async () => {
  const a = await person('Ana'), b = await person('Bento');
  await befriend(a, b);
  a.say({ t: 'say', id: b.id, text: 'velha', c: 1 }); await a.get('said');
  skew = RULES.keep - 60000;
  a.say({ t: 'chat', id: b.id }); assert.strictEqual((await a.get('chat')).list.length, 1);
  skew = RULES.keep + 60000;
  a.say({ t: 'chat', id: b.id }); assert.strictEqual((await a.get('chat')).list.length, 0);
  await srv.people.tidy();
  assert.strictEqual((await db.raw.execute("SELECT 1 FROM mensagens WHERE text = 'velha'")).rows.length, 0);
  skew = 0;
  await bye(a, b);
});

test('bloquear: some da lista, do perfil, do convite e da conversa, dos dois lados', async () => {
  const a = await person('Ana'), b = await person('Bento');
  await befriend(a, b);
  a.say({ t: 'block', id: b.id, on: true });
  assert.deepStrictEqual((await a.get('friends', m => m.blocked.length === 1)).blocked.map(p => p.name), ['Bento']);
  assert.deepStrictEqual([await list(a), await list(b)], [[], []]);
  for (const [m, t, ok] of [[{ t: 'who', id: a.id }, 'who', x => x.gone], [{ t: 'dare', id: a.id, ...DARE }, 'err', x => x.code === 'sumiu'], [{ t: 'friend', id: a.id, on: true }, 'err', x => x.code === 'sumiu'], [{ t: 'say', id: a.id, text: 'oi' }, 'said', x => x.err === 'amigo']]) { b.say(m); assert.ok(ok(await b.get(t)), m.t); }
  a.say({ t: 'create', name: 'Ana', v: 2, open: true }); await a.get('room');
  b.say({ t: 'rooms' }); assert.deepStrictEqual((await b.get('rooms')).list, []);
  b.say({ t: 'join', name: 'Bento', v: 2, id: [...srv.rooms.all.values()].at(-1).id }); assert.strictEqual((await b.get('err')).code, 'foi');
  b.say({ t: 'watch', room: [...srv.rooms.all.values()].at(-1).code }); assert.strictEqual((await b.get('err')).code, 'sala');       // nem assiste
  a.say({ t: 'block', id: b.id, on: false }); await a.get('friends', m => m.blocked.length === 0);
  assert.deepStrictEqual(await list(b), ['Ana']);
  await bye(a, b);
});

test('denúncia: bloqueia, guarda cópia 30 dias, e só abre com a chave do dono', async () => {
  const a = await person('Ana'), b = await person('Bento'), desk = key => fetch(`http://127.0.0.1:${srv.port}/denuncias`, { method: 'POST', headers: { Authorization: `Bearer ${key}` } });
  await befriend(a, b);
  b.say({ t: 'say', id: a.id, text: 'coisa feia', c: 1 }); await a.get('said');
  a.say({ t: 'report', id: b.id }); await a.get('reported');
  assert.deepStrictEqual(await list(a), []);
  assert.strictEqual((await desk('errada-errada-errada')).status, 403);
  const [d] = (await (await desk(DOOR)).json()).list;
  assert.strictEqual(d.name, 'Bento'); assert.strictEqual(d.about, b.id); assert.deepStrictEqual(d.talk.map(t => [t.by, t.text]), [['denunciada', 'coisa feia']]);
  const page = await fetch(`http://127.0.0.1:${srv.port}/denuncias`);
  assert.ok(!(await page.text()).includes('coisa feia'));
  skew = 8 * DAY; await srv.people.tidy();
  assert.strictEqual((await (await desk(DOOR)).json()).list.length, 1);
  skew = 31 * DAY; await srv.people.tidy();
  assert.strictEqual((await db.raw.execute('SELECT 1 FROM denuncias')).rows.length, 0);
  skew = 0;
  await bye(a, b);
});

test('apagar a conta leva amigos, bloqueios e mensagens, e tira da lista na hora', async () => {
  const a = await person('Ana'), b = await person('Bento');
  await befriend(a, b);
  a.say({ t: 'say', id: b.id, text: 'tchau', c: 1 }); await b.get('said');
  assert.strictEqual((await conta('apagar', a.key)).status, 200);
  assert.strictEqual((await a.get('me')).id, null);
  await b.get('friends', m => m.list.length === 0);
  for (const t of ['mensagens', 'amigos']) assert.strictEqual((await db.raw.execute(`SELECT 1 FROM ${t} WHERE a IN (SELECT id FROM contas) AND b NOT IN (SELECT id FROM contas)`)).rows.length, 0);
  assert.strictEqual((await db.raw.execute({ sql: 'SELECT 1 FROM gente WHERE id = ?', args: [a.id] })).rows.length, 0);
  assert.strictEqual((await db.raw.execute("SELECT 1 FROM mensagens WHERE text = 'tchau'")).rows.length, 0);
  assert.deepStrictEqual(await list(b), []);
  await bye(a, b);
});

test('texto: tamanho em letras, emoji inteiro e sem pilha de acento', () => {
  assert.strictEqual([...cleanText('😀'.repeat(400))].length, RULES.letters);
  assert.strictEqual(cleanText('a\u0301\u0301\u0301\u0301\u0301\u0301b').length, 5);
  assert.strictEqual(cleanText('👨‍👩‍👧'), '👨‍👩‍👧');
  assert.strictEqual(cleanText(5), '');
});

test('chat da sala: só quem sabe recebe, passa do limite, some com a sala, e a denúncia cala os dois', async () => {
  const [a, b, old] = [await socket(), await person('Bento'), await socket()];
  a.say({ t: 'create', v: 2, name: 'Ana', pic: 'saci' });
  const { room } = await a.get('room');
  a.say({ t: 'papo', text: 'antes de ligar' }); a.say({ t: 'papo-on', on: true });
  assert.deepStrictEqual(await a.get('papo-on'), { t: 'papo-on', on: true, others: 0 });
  old.say({ t: 'join', name: 'Velho', room }); await old.get('room', m => m.players.length === 2);
  a.say({ t: 'papo', text: 'tem alguém?', c: 1 }); assert.strictEqual((await a.get('papo')).c, 1);
  await old.calm(); assert(!old.box.some(m => m.t.startsWith('papo')), 'jogo antigo não recebe');
  old.say({ t: 'leave' }); await a.get('left');
  b.say({ t: 'join', v: 2, name: 'Bento', room }); await b.get('room', m => m.players.length === 2); b.say({ t: 'papo-on', on: true });
  assert.strictEqual((await b.get('papo-on')).others, 1); assert.strictEqual((await a.get('papo-on', m => m.others === 1)).on, true);
  b.say({ t: 'papo', text: ' boa\u202E  noite\n' });
  const m = await a.get('papo'); assert.deepStrictEqual([m.me, m.name, m.text, m.key, m.from], [false, 'Bento', 'boa noite', undefined, undefined]);
  await b.calm(); assert(!b.box.some(x => x.t === 'papo' && x.text === 'tem alguém?'), 'quem chega não lê o que veio antes');
  a.say({ t: 'papo-on', on: false }); assert.strictEqual((await b.get('papo-on', x => x.others === 0)).on, true); a.say({ t: 'papo-on', on: true }); await b.get('papo-on', x => x.others === 1);
  for (let i = 0; i < 12; i++) a.say({ t: 'papo', text: `m${i}`, c: 10 + i });
  assert.strictEqual((await a.get('papo', x => x.err)).err, 'calma');
  // quem não tem conta também pode ser denunciada: fica a cópia, e os dois deixam de se ler
  await b.get('papo', x => x.text === 'm0'); b.say({ t: 'papo-report', n: 999 }); b.say({ t: 'papo-report', n: 2 });      // a própria e a que não existe não valem
  b.say({ t: 'papo-report', n: 3 }); assert.strictEqual((await b.get('papo-reported')).name, 'Ana');
  assert.strictEqual((await a.get('papo-on', x => x.others === 0)).on, true, 'ela só vê que ninguém ouve');
  const r = await (await fetch(`http://127.0.0.1:${srv.port}/denuncias`, { method: 'POST', headers: { Authorization: `Bearer ${DOOR}` } })).json(), d = r.list.find(x => x.place === 'sala');
  assert.deepStrictEqual([d.name, d.about, d.sender, d.talk[0]], ['Ana', null, b.id, { by: 'quem denunciou', text: 'boa noite', at: d.talk[0].at }]);
  assert(d.talk.some(x => x.by === 'Ana' && x.text === 'm0') && !d.talk.some(x => x.text === 'tem alguém?'));
  await bye(a, b, old);
});

test('chat da sala entre contas: a denúncia bloqueia, e o perfil denunciado leva a conversa da sala', async () => {
  const a = await person('Ana'), b = await person('Bento');
  const { room } = await duel(a, b); assert(room);
  for (const s of [a, b]) s.say({ t: 'papo-on', on: true }); await b.get('papo-on', x => x.others === 1);
  b.say({ t: 'papo', text: 'durante a música' }); await a.get('papo');
  a.say({ t: 'report', id: b.id }); await a.get('reported'); await a.get('friends', x => x.blocked.some(p => p.id === b.id));
  const r = await (await fetch(`http://127.0.0.1:${srv.port}/denuncias`, { method: 'POST', headers: { Authorization: `Bearer ${DOOR}` } })).json();
  assert(r.list.some(x => x.place === 'sala' && x.about === b.id && x.talk[0].text === 'durante a música'));
  b.say({ t: 'papo', text: 'ainda me ouve?' }); await a.calm(); assert(!a.box.some(x => x.t === 'papo'), 'bloqueado não chega');
  await bye(a, b);
});

test('sala de mais gente: quem se bloqueou não a vê na lista nem entra por ela; a conversa vai para todos, e o desafio continua de dois', async () => {
  const a = await person('Ana'), b = await person('Bento'), c = await person('Cida');
  a.say({ t: 'create', v: 3, name: 'Ana', open: true }); await a.get('room'); a.say({ t: 'set', size: 4 }); await a.get('room', m => m.size === 4);
  c.say({ t: 'rooms' }); const [{ id }] = (await c.get('rooms')).list;
  b.say({ t: 'join', v: 3, name: 'Bento', id }); await b.get('room', m => m.players.length === 2);
  c.say({ t: 'block', id: b.id, on: true }); await c.get('friends', m => m.blocked.length === 1);
  await new Promise(ok => setTimeout(ok, 940)); c.say({ t: 'rooms' }); assert.deepStrictEqual((await c.get('rooms')).list, [], 'basta uma das pessoas de dentro');
  c.say({ t: 'join', v: 3, name: 'Cida', id }); assert.strictEqual((await c.get('err')).code, 'foi');
  c.say({ t: 'block', id: b.id, on: false }); await c.get('friends', m => m.blocked.length === 0);
  c.say({ t: 'join', v: 3, name: 'Cida', id }); await c.get('room', m => m.players.length === 3);
  for (const s of [a, b, c]) s.say({ t: 'papo-on', on: true }); await a.get('papo-on', m => m.others === 2);
  a.say({ t: 'papo', text: 'oi, turma' }); for (const s of [b, c]) assert.strictEqual((await s.get('papo', m => !m.me)).text, 'oi, turma');
  for (const s of [a, b, c]) s.say({ t: 'leave' }); await b.calm();
  await duel(a, b); a.say({ t: 'end', score: 0, hits: 0, misses: 9, best: 0, failed: true }); b.say({ t: 'end', score: 0, hits: 0, misses: 9, best: 0, failed: true });
  assert.deepStrictEqual((await a.get('room', m => m.phase === 'sala' && m.mode === 'desafio')).sizes, [2]); a.say({ t: 'set', size: 4 }); await a.calm(); assert.strictEqual([...srv.rooms.all.values()].find(r => r.mode === 'desafio').size, 2);
  await bye(a, b, c);
});
