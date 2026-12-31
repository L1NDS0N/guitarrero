import assert from 'node:assert';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import { openDb } from './db.js';

process.env.GUITARRERO_SONGS = '../tests/songs/';
const { Ice } = await import('./ice.js'), { start } = await import('./index.js');
let srv, db;
before(async () => { db = await openDb('file::memory:'); srv = await start({ port: 0, db, ice: new Ice({ env: {} }), limits: { calls: 1e4, born: 1e4, bornDay: 1e4 }, quintal: { rules: { seats: 3, crowd: 6, dots: 60 } } }); });
after(() => srv.close());

async function person(name, pic = 'saci', key = randomBytes(32).toString('base64url')) {
  await fetch(`http://127.0.0.1:${srv.port}/conta/nova`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ pack: { v: 1 } }) });
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`), box = [], s = {
    ws, key, name, box, say: m => ws.send(JSON.stringify(m)),
    async get(t, ok = () => true) { for (let i = 0; i < 250; i++) { const k = box.findIndex(m => m.t === t && ok(m)); if (k >= 0) return box.splice(k, 1)[0]; await new Promise(r => setTimeout(r, 10)); } throw new Error(`${name}: não veio ${t}: ${JSON.stringify(box)}`); },
    async calm() { const c = Math.random(); await new Promise(r => setTimeout(r, 40)); s.say({ t: 'ping', c }); await s.get('pong', m => m.c === c); },
  };
  ws.on('message', d => box.push(JSON.parse(d)));
  await new Promise(ok => ws.once('open', ok));
  s.say({ t: 'me', key, name, pic });
  s.id = (await s.get('me')).id;
  return s;
}
const names = m => m.list.map(p => p.name), sees = (s, l, total = l.length) => s.get('yard', m => names(m).join() === l.join() && m.total === total);
const bye = async (...l) => { for (const s of l) s.ws.close(); await new Promise(ok => setTimeout(ok, 60)); assert.strictEqual(srv.people.on.size, 0); };

test('entra, vê quem está, fala, e a fala só passa: nem no banco, nem para quem chega depois', async () => {
  const a = await person('Ana', 'cantora'), b = await person('Bento', 'et');
  a.say({ t: 'yard-in' });
  assert.deepStrictEqual((await sees(a, ['Ana'])).list, [{ id: a.id, name: 'Ana', pic: 'cantora', me: true }]);
  b.say({ t: 'yard-in' });
  await sees(b, ['Ana', 'Bento']); await sees(a, ['Ana', 'Bento']);
  b.say({ t: 'yard-dots', on: true });
  assert.deepStrictEqual(await a.get('yard-dots'), { t: 'yard-dots', id: b.id, on: true });
  b.say({ t: 'yard-say', text: '  segredo\u202e do   quintal ', c: 7 });
  assert.deepStrictEqual(await a.get('yard-said'), { t: 'yard-said', id: b.id, name: 'Bento', pic: 'et', text: 'segredo do quintal' });
  assert.strictEqual((await b.get('yard-said')).c, 7);
  const c = await person('Cida');
  c.say({ t: 'yard-in' });
  await sees(c, ['Ana', 'Bento', 'Cida']); await c.calm();
  assert(!c.box.some(m => m.t === 'yard-said'), 'quem chega não lê o que veio antes');
  const tables = (await db.raw.execute("SELECT name FROM sqlite_master WHERE type = 'table'")).rows.map(r => r.name);
  for (const t of tables) assert(!JSON.stringify((await db.raw.execute(`SELECT * FROM "${t}"`)).rows, (k, v) => (typeof v === 'bigint' ? String(v) : v)).includes('segredo'), `ficou em ${t}`);
  await bye(a, b, c);
});

test('três na tela: quem fala toma o lugar de quem está calado, e cada um sempre se vê', async () => {
  const l = [];
  for (const n of ['Ana', 'Bento', 'Cida', 'Davi']) { const s = await person(n); s.say({ t: 'yard-in' }); await s.get('yard'); l.push(s); }
  const [a, b, c, d] = l;
  await sees(a, ['Ana', 'Bento', 'Cida'], 4);
  d.say({ t: 'yard-say', text: 'oi' });
  await sees(a, ['Ana', 'Bento', 'Davi'], 4);
  const at = a.box.findIndex(m => m.t === 'yard-said');
  assert(at >= 0 || await a.get('yard-said'), 'a fala vem depois de quem fala entrar na tela');
  c.say({ t: 'yard-say', text: 'eu também' });
  await sees(a, ['Ana', 'Cida', 'Davi'], 4); await sees(b, ['Bento', 'Cida', 'Davi'], 4);
  d.say({ t: 'yard-out' });
  await sees(a, ['Ana', 'Bento', 'Cida'], 3);
  c.ws.close();
  await sees(a, ['Ana', 'Bento'], 2);
  await bye(a, b, d);
});

test('bloqueio, denúncia sem texto, chat desligado, sem conta e lotação', async () => {
  const a = await person('Ana'), b = await person('Bento'), c = await person('Cida');
  for (const s of [a, b, c]) { s.say({ t: 'yard-in' }); await s.get('yard'); }
  b.say({ t: 'yard-say', text: 'coisa feia' }); await a.get('yard-said');
  a.say({ t: 'yard-report', id: b.id });
  assert.strictEqual((await a.get('yard-reported')).name, 'Bento');
  await sees(a, ['Ana', 'Cida']); await sees(b, ['Bento', 'Cida']);
  const r = (await db.raw.execute('SELECT about, place, text FROM denuncias')).rows;
  assert.deepStrictEqual(r.map(x => [x.about, x.place, x.text]), [[b.id, 'quintal', '[]']]);
  a.box.length = 0;
  b.say({ t: 'yard-say', text: 'ainda aqui' }); b.say({ t: 'yard-dots', on: true }); await c.get('yard-said', m => m.text === 'ainda aqui'); await a.calm();
  assert(!a.box.some(m => /^yard/.test(m.t)), JSON.stringify(a.box));
  a.say({ t: 'who', id: c.id }); assert.strictEqual((await a.get('who')).name, 'Cida');
  c.say({ t: 'me-set', chat: false }); await c.get('yard-off'); await sees(a, ['Ana']);
  c.say({ t: 'yard-in' }); assert.strictEqual((await c.get('err')).code, 'chat');
  const x = new WebSocket(`ws://127.0.0.1:${srv.port}`); await new Promise(ok => x.once('open', ok));
  const got = new Promise(ok => x.once('message', d => ok(JSON.parse(d)))); x.send(JSON.stringify({ t: 'yard-in' }));
  assert.strictEqual((await got).code, 'conta'); x.close();
  const more = []; for (let i = 0; i < 5; i++) { const s = await person(`P${i}x`); s.say({ t: 'yard-in' }); more.push(s); await (i < 4 ? s.get('yard') : s.get('err', m => m.code === 'cheio')); }
  await bye(a, b, c, ...more);
});

test('fala demais espera; "escrevendo" tem folga entre dois; dois aparelhos da mesma conta são um boneco só', async () => {
  const a = await person('Ana'), b = await person('Bento'), a2 = await person('Ana', 'saci', a.key);
  assert.strictEqual(a.id, a2.id);
  for (const s of [a, b, a2]) { s.say({ t: 'yard-in' }); await s.get('yard'); }
  assert.strictEqual(srv.quintal.in.size, 2);
  for (let i = 0; i < 9; i++) a.say({ t: 'yard-say', text: `fala ${i}`, c: i });
  assert.strictEqual((await a.get('yard-said', m => m.err)).c, 8); await b.calm();
  assert.strictEqual(b.box.filter(m => m.t === 'yard-said').length, 8);
  b.box.length = 0;
  for (let i = 0; i < 5; i++) a.say({ t: 'yard-dots', on: true });
  a.say({ t: 'yard-dots', on: false }); await b.calm();
  assert.deepStrictEqual(b.box.filter(m => m.t === 'yard-dots').map(m => m.on), [true, false]);
  a.ws.close(); await new Promise(ok => setTimeout(ok, 60));
  assert.strictEqual(srv.quintal.in.size, 2, 'o outro aparelho segue lá');
  await bye(a2, b);
});
