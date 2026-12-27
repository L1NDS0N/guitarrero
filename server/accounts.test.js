import assert from 'node:assert';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { openDb } from './db.js';

process.env.GUITARRERO_SONGS = '../tests/songs/';
const { start } = await import('./index.js'), { ALPHABET, KEEP, Quota, address } = await import('./accounts.js'), { MAX_PACK, SETTINGS, check } = await import('./pack.js'), { clean, merge } = await import('../web/js/pack.js');
const dir = mkdtempSync(join(tmpdir(), 'conta-')), file = join(dir, 'teste.db'), SONG = 'coco-do-lobisomem/1/5', logs = [];
let srv, db, base, ip = 0;
const log = console.error;
before(async () => {
  console.error = (...a) => logs.push(a.join(' '));
  db = await openDb(`file:${file}`);
  srv = await start({ port: 0, db });
  base = `http://127.0.0.1:${srv.port}/conta/`;
});
after(async () => { console.error = log; await srv.close(); rmSync(dir, { recursive: true }); });

const fresh = () => randomBytes(32).toString('base64url'), where = () => `10.0.${ip >> 8}.${ip++ & 255}`;
/** Um aparelho: chave e endereço próprios. */
function device(key = fresh(), from = where()) {
  const go = async (what, body = {}, head = {}) => {
    const r = await fetch(base + what, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}`, 'cf-connecting-ip': from, ...head }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    return { s: r.status, h: r.headers, ...await r.json() };
  };
  go.key = key;
  return go;
}
const best = (n, k = SONG) => ({ v: 1, best: { [k]: [n, 4, 80] } });
const rows = async t => Number((await db.raw.execute(`SELECT COUNT(*) AS n FROM ${t}`)).rows[0].n);
const account = async (pack = best(100)) => { const a = device(), r = await a('nova', { pack }); assert.strictEqual(r.s, 200, JSON.stringify(r)); return a; };

test('nasce, grava no lugar, lê, e o banco guarda uma linha e só o resumo da chave', async () => {
  const a = await account(), n = await rows('contas');
  assert.strictEqual((await a('nova', { pack: best(5) })).rev, 1, 'resposta perdida: pedir de novo não cria outra');
  for (let i = 1; i < 6; i++) assert.strictEqual((await a('gravar', { rev: i, pack: best(100 + i) })).rev, i + 1);
  assert.strictEqual((await a('gravar', { rev: 6, pack: best(105) })).rev, 6, 'igual ao guardado: nem escreve');
  const r = await a('ler');
  assert.deepStrictEqual([r.rev, r.pack, r.devices, r.rescue], [6, best(105), 1, false]);
  assert.strictEqual((await a('ler', { rev: 6 })).pack, undefined, 'nada mudou: não manda de novo');
  assert.strictEqual(await rows('contas'), n);
  const raw = readFileSync(file), wal = (() => { try { return readFileSync(`${file}-wal`); } catch { return Buffer.alloc(0); } })();
  assert(!raw.includes(a.key) && !wal.includes(a.key), 'a chave foi para o banco');
  assert.deepStrictEqual((await db.raw.execute('SELECT * FROM contas LIMIT 1')).columns, ['id', 'rev', 'pack', 'born', 'seen']);
});

test('duas gravações ao mesmo tempo: uma vale, a outra recebe a atual, junta e nada se perde', async () => {
  const a = await account({ v: 1 }), l = ['0/4', '1/4', '2/4', '3/4', '0/5', '1/5'].map(k => best(7, `coco-do-lobisomem/${k}`));
  const send = async p => { for (let rev = 1, n = 0; n < 20; n++) { const r = await a('gravar', { rev, pack: p }); if (r.s === 200) return n; assert.strictEqual(r.s, 409); assert.strictEqual(r.err, 'revisao'); p = merge(p, r.pack); rev = r.rev; } throw new Error('não entrou'); };
  const tries = await Promise.all(l.map(send));
  assert(tries.some(n => n > 0));
  assert.strictEqual(Object.keys((await a('ler')).pack.best).length, 6);
});

test('código curto: liga outro aparelho uma vez só, e o velho cai quando sai um novo', async () => {
  const a = await account(), b = device(), c = device(), { code, ms } = await a('codigo');
  assert.match(code, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/); assert.strictEqual(ms, 300000);
  const r = await b('ligar', { code: ` ${code.toLowerCase().replaceAll('0', 'o').replaceAll('1', 'l').replaceAll('v', 'u')} ` });
  assert.deepStrictEqual([r.s, r.pack, r.devices], [200, best(100), 2]);
  assert.strictEqual((await c('ligar', { code })).err, 'codigo', 'usado de novo');
  assert.strictEqual((await c('ler')).s, 403);
  const x = (await a('codigo')).code, y = (await a('codigo')).code;
  assert.strictEqual((await c('ligar', { code: x })).s, 404);
  const [p, q] = await Promise.all([c('ligar', { code: y }), device()('ligar', { code: y })]);
  assert.deepStrictEqual([p.s, q.s].sort(), [200, 404], 'dois ao mesmo tempo: só um entra');
  // Vencido
  const z = (await a('codigo')).code;
  srv.accounts.codes.get(z.slice(0, 2)).until = Date.now() - 1;
  assert.strictEqual((await device()('ligar', { code: z })).s, 404);
});

test('código adivinhado: morre no quinto erro, e há limite por endereço e de todos juntos', async () => {
  const a = await account(), { code } = await a('codigo'), miss = i => code.slice(0, 2) + ALPHABET[i] + (code[3] === '0' ? '1' : '0') + code.slice(5);
  for (let i = 0; i < 5; i++) assert.strictEqual((await device()('ligar', { code: miss(i) })).s, 404);
  assert.strictEqual((await device()('ligar', { code })).s, 404, 'o certo já não vale');
  const thief = device();
  let last;
  for (let i = 0; i < 11; i++) last = await thief('ligar', { code: 'ZZZZ-ZZZZ' });
  assert.strictEqual(last.s, 429);
  // De muitos endereços, o limite de todos juntos para a varredura; a chave de recuperação continua servindo
  const rescue = 'ABCDEFGHJKMNPQRSTVWXYZ012345';
  assert.strictEqual((await a('recuperacao', { key: rescue })).s, 200);
  let stop = 0;
  for (let i = 0; i < 70 && !stop; i++) stop = (await device()('ligar', { code: 'ZZZZ-ZZZZ' })).s === 429 ? i : 0;
  assert(stop > 30 && stop < 60, `parou em ${stop}`);
  const good = (await a('codigo')).code;
  assert.strictEqual((await device()('ligar', { code: good })).s, 429);
  assert.strictEqual((await device()('ligar', { code: rescue })).s, 200);
  srv.accounts.wrong.all.clear();
  assert.strictEqual((await device()('ligar', { code: good })).s, 200, 'e o código não foi gasto na espera');
});

test('chave de recuperação: entra, não serve de chave de aparelho, e a nova derruba a velha', async () => {
  const a = await account(), one = 'VBCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345', two = one.replace('VBCD', 'DCBV');
  assert.strictEqual((await a('recuperacao', { key: 'curta' })).s, 400);
  assert.strictEqual((await a('recuperacao', { key: one })).s, 200);
  assert.strictEqual((await device()('ligar', { code: one.toLowerCase() })).pack.best[SONG][0], 100);
  assert.strictEqual((await a('ler')).rescue, true);
  await a('recuperacao', { key: two });
  assert.strictEqual((await device()('ligar', { code: one })).s, 404);
  assert.strictEqual((await device(one)('ler')).s, 403);
  await a('desligar');
  assert.strictEqual((await device()('ligar', { code: two })).s, 200, 'desligou todos, mas tinha a recuperação');
});

test('chave errada, malformada ou ausente não entra em nada, e não aparece em registro nem resposta', async () => {
  const a = await account(), near = a.key.slice(0, -2) + (a.key.at(-2) === 'A' ? 'B' : 'A') + a.key.at(-1);
  for (const k of [near, fresh(), a.key.slice(1), `${a.key}A`, "' OR 1=1 --", '%00', 'x'.repeat(5000)]) for (const what of ['ler', 'gravar', 'codigo', 'recuperacao', 'desligar', 'outros', 'apagar']) {
    const r = await device(k)(what, { rev: 1, pack: best(1), key: 'ABCDEFGHJKMNPQRSTVWXYZ012345' });
    assert(r.s === 403 && r.err === 'chave', `${what}: ${JSON.stringify(r)}`);
    assert(!JSON.stringify(r).includes(k));
  }
  assert.strictEqual((await a('ler', {}, { authorization: '' })).s, 403);
  assert.strictEqual((await fetch(`${base}ler?chave=${a.key}`, { method: 'POST' })).status, 404, 'nunca pelo endereço');
  assert.strictEqual((await a('ler')).pack.best[SONG][0], 100);
  // Mesmo começo de resumo, resumo diferente: quem decide é a comparação inteira
  const { createHash } = await import('node:crypto'), other = fresh(), t = createHash('sha256').update(other).digest('hex').slice(0, 16);
  await db.raw.execute({ sql: 'INSERT INTO chaves (tag, hash, conta, kind) SELECT ?, ?, id, 0 FROM contas LIMIT 1', args: [t, t.padEnd(64, '0')] });
  assert.strictEqual((await device(other)('ler')).s, 403);
  await db.raw.execute({ sql: 'DELETE FROM chaves WHERE tag = ?', args: [t] });
});

test('pacote conferido campo a campo: o estranho some, o malformado e o enorme são recusados', async () => {
  const a = await account(), put = async pack => { const r = await a('gravar', { rev: (await a('ler')).rev, pack }); return r.s === 200 ? (await a('ler')).pack : r.s; };
  const got = await put(JSON.parse(`{"v":1,"x":1,"__proto__":{"y":1},"constructor":{"prototype":{"z":1}},
    "set":{"name":["Zé","1"],"diff":[9,1],"lanes":[7,1],"bar":["sim",1],"offset":[50,1],"vlevel":[1,1],"__proto__":[true,1],"toString":[true,1],"pic":["<b>",1],"tint":[true,99999999999999],"speed":[1,5]},
    "best":{"coco-do-lobisomem/1/5":[1,5,100],"coco-do-lobisomem~0.baixo/1/5":[7,4,90],"coco-do-lobisomem~0.voz/1/5":[7,4,90],"meu-abc123~2.voz/1/5":[8,4,90],"minha-musica-famosa/1/5":[1,1,1],"meu-abc123/0/4":[5,1,1],"coco-do-lobisomem/9/5":[1,1,1],"coco-do-lobisomem/1/4":[-1,1,1],"coco-do-lobisomem/2/4":[1,9,1],"coco-do-lobisomem/3/4":[1e99,1,1]},
    "sum":{"tocou":{"abc123":[1,2]},"s/nome-de-musica":{"abc123":[1]},"d/20261226":{"a":[1]},"frag":{"abc123":["1"]}},
    "car":{"palco1":3,"palco2":"3"},"got":{"saci":0},"seen":{"intro":1}}`));
  assert(got.set.tint[1] < Date.now() + 1000, 'relógio adiantado não vence para sempre');
  got.set.tint[1] = 0;
  assert.deepStrictEqual(got, { v: 1, set: { speed: [1, 5], tint: [true, 0] }, best: { [SONG]: [1, 5, 100], 'coco-do-lobisomem~0.baixo/1/5': [7, 4, 90], 'meu-abc123/0/4': [5, 1, 1], 'meu-abc123~2.voz/1/5': [8, 4, 90] }, car: { palco1: 3 }, seen: { intro: 1 }, sum: { tocou: { abc123: [1, 2] } } });
  assert.strictEqual({}.y, undefined);
  for (const bad of [null, 1, 'x', [], {}, { v: 2 }, { v: 1, set: [] }, { v: 1, best: 'x' }, { v: 1, best: Object.fromEntries(Array.from({ length: 601 }, (_, i) => [`meu-${i}/0/4`, [1, 1, 1]])) }]) assert.strictEqual(await put(bad), 400, JSON.stringify(bad)?.slice(0, 40));
  const wide = { v: 1, best: Object.fromEntries(Array.from({ length: 599 }, (_, i) => [`meu-${'a'.repeat(19)}${i}~1234/0/4`, [1e12, 5, 100]])) };
  assert(Buffer.byteLength(check(wide)) > MAX_PACK - 8000);
  wide.sum = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`x${i}`, { abc123: Array(8).fill(1e12) }]));
  assert.strictEqual(await put(wide), 413);
  for (const [body, s] of [['{', 400], ['[]', 400], ['"x"', 400], ['x'.repeat(49153), 413], [`{"rev":1,"pack":${'['.repeat(20000)}${']'.repeat(20000)}}`, 400]]) assert.strictEqual((await a('gravar', body)).s, s);
  assert.strictEqual((await a('gravar', { rev: '1', pack: best(1) })).s, 400);
  // O que o jogo monta, mesmo cheio, passa inteiro
  const full = clean({ v: 1, set: { name: ['Zé', 1] }, best: Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`meu-abc${i}/3/5`, [90000 + i, 5, 100]])), sum: Object.fromEntries(Array.from({ length: 90 }, (_, i) => [`d/${20260000 + i}`, { abc123: [9, 9, 9, 9, 9], bcd123: [9, 9, 9, 9, 9] }])) });
  assert.deepStrictEqual(await put(full), full);
});

test('corpo enviado em pedaços sem tamanho declarado também tem limite', async () => {
  const a = await account(), s = net.connect(srv.port, '127.0.0.1');
  let said = '';
  s.on('data', d => { said += d; }); s.on('error', () => {});
  s.write(`POST /conta/gravar HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nAuthorization: Bearer ${a.key}\r\nTransfer-Encoding: chunked\r\n\r\n`);
  const piece = `1000\r\n${'x'.repeat(4096)}\r\n`, closed = new Promise(ok => s.on('close', ok)), t = setInterval(() => s.write(piece.repeat(4)), 5);
  await closed; clearInterval(t);
  assert.match(said, /^HTTP\/1\.1 413/);
});

test('desligar um não mexe no outro; apagar some com a linha e com todas as chaves', async () => {
  const a = await account(), b = device(), c = device();
  await b('ligar', { code: (await a('codigo')).code }); await c('ligar', { code: (await a('codigo')).code });
  assert.strictEqual((await b('desligar')).s, 200);
  assert.strictEqual((await b('ler')).s, 403); assert.strictEqual((await c('ler')).devices, 2);
  const open = (await a('codigo')).code;
  await a('recuperacao', { key: '0'.repeat(28) });
  assert.strictEqual((await a('outros')).s, 200);
  assert.strictEqual((await c('ler')).s, 403); assert.strictEqual((await c('ligar', { code: open })).s, 404); assert.strictEqual((await c('ligar', { code: '0'.repeat(28) })).s, 404);
  await b('ligar', { code: (await a('codigo')).code });
  const late = (await a('codigo')).code, n = await rows('contas');
  assert.strictEqual((await b('apagar')).s, 200);
  assert.strictEqual(await rows('contas'), n - 1);
  assert.strictEqual(Number((await db.raw.execute('SELECT COUNT(*) AS n FROM chaves WHERE conta NOT IN (SELECT id FROM contas)')).rows[0].n), 0);
  for (const what of ['ler', 'codigo']) assert.strictEqual((await a(what)).s, 403);
  assert.strictEqual((await a('gravar', { rev: 1, pack: best(1) })).s, 403, 'gravar não ressuscita a conta');
  assert.strictEqual((await device()('ligar', { code: late })).s, 404);
  const alone = await account(), m = await rows('contas');
  await alone('desligar');
  assert.strictEqual(await rows('contas'), m - 1, 'o último saiu sem chave de recuperação: ninguém mais entraria');
});

test('limites: contas por endereço e por dia, gravações, aparelhos e conta parada', async () => {
  const from = where(), l = [];
  for (let i = 0; i < 6; i++) l.push((await device(fresh(), from)('nova', { pack: best(1) })).s);
  assert.deepStrictEqual(l, [200, 200, 200, 200, 200, 429]);
  const a = await account();
  await db.raw.execute({ sql: 'UPDATE contas SET born = ?', args: [Math.floor(Date.now() / 864e5)] });      // as de antes podem ter nascido ontem, se os testes passam pela meia-noite
  srv.accounts.bornDay = await rows('contas');
  assert.deepStrictEqual([(await device()('nova', { pack: best(1) })).s], [503]);
  srv.accounts.bornDay = 300;
  for (let i = 0; i < 7; i++) assert.strictEqual((await device()('ligar', { code: (await a('codigo')).code })).s, 200);
  assert.strictEqual((await device()('ligar', { code: (await a('codigo')).code })).err, 'aparelhos');
  let s, rev = 1;
  for (let i = 0; i < 41; i++) { s = await a('gravar', { rev, pack: best(500 + i) }); rev = s.rev; }
  assert.strictEqual(s.s, 429);
  const day = Math.floor(Date.now() / 864e5), all = await rows('contas');
  const old = await account();
  await db.raw.execute({ sql: "UPDATE contas SET seen = ? WHERE id = (SELECT conta FROM chaves ORDER BY rowid DESC LIMIT 1)", args: [day - KEEP - 1] });
  await srv.accounts.tidy();
  assert.strictEqual((await old('ler')).s, 403); assert.strictEqual(await rows('contas'), all);
  assert.strictEqual((await a('ler')).s, 200);
  const q = new Quota(1, 1000, 3);
  for (let i = 0; i < 50; i++) q.take(i, 0);
  assert(q.all.size <= 3 && !q.take(49, 10) && q.take(49, 1001));
});

test('origem: só o site do jogo; o endereço é o que o Cloudflare diz; o resto do servidor segue igual', async () => {
  const a = await account(), site = 'https://guitarrero-web.vercel.app';
  const r = await a('ler', {}, { origin: site });
  assert.strictEqual(r.h.get('access-control-allow-origin'), site); assert.strictEqual(r.h.get('cache-control'), 'no-store');
  for (const origin of ['https://mau.example', 'null', 'https://guitarrero-web.vercel.app.mau.example', 'http://localhost.mau.example']) { const x = await a('ler', {}, { origin }); assert.strictEqual(x.s, 403); assert.strictEqual(x.h.get('access-control-allow-origin'), null); }
  const pre = await fetch(`${base}ler`, { method: 'OPTIONS', headers: { origin: site, 'access-control-request-method': 'POST' } });
  assert.strictEqual(pre.status, 204); assert.match(pre.headers.get('access-control-allow-headers'), /authorization/);
  assert.strictEqual((await a('ler', {}, { 'content-type': 'text/plain' })).s, 415);
  assert.strictEqual((await fetch(`${base}ler`)).status, 404);
  for (const w of ['constructor', '__proto__', 'ler/', '']) assert.strictEqual((await a(w)).s, 404);
  assert.strictEqual((await fetch(base.replace('conta/', 'health'))).status, 200);
  const at = (h, remoteAddress = '9.9.9.9') => address({ headers: h, socket: { remoteAddress } });
  assert.strictEqual(at({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '6.6.6.6, 1.1.1.1' }), '1.1.1.1');
  assert.strictEqual(at({}), '9.9.9.9');
  assert.strictEqual(at({ 'cf-connecting-ip': '2001:db8:1:2::9' }), at({ 'cf-connecting-ip': '2001:db8:1:2:ffff:1:2:3' }));
});

test('banco fora do ar: responde erro sem contar o pedido no registro', async () => {
  const a = await account(), was = srv.accounts.db, secret = 'segredo-do-banco';
  srv.accounts.db = { execute: async () => { throw Object.assign(new Error(`falhou ${secret} ${a.key}`), { code: 'SQLITE_IOERR' }); } };
  const r = await a('ler');
  srv.accounts.db = was;
  assert.deepStrictEqual([r.s, r.err], [500, 'erro']);
  assert.deepStrictEqual(logs, ['conta: SQLITE_IOERR']);
});

test('a tabela de ajustes é a mesma nos três', async () => {
  const js = readFileSync(new URL('../web/js/cloud.js', import.meta.url), 'utf8'), java = readFileSync(new URL('../android/src/br/guitarrero/Cloud.java', import.meta.url), 'utf8');
  const pick = (s, re) => re.exec(s)[1].match(/\w+/g).sort();
  assert.deepStrictEqual(pick(js, /SETTINGS = '([^']+)'/), [...SETTINGS.keys()].sort());
  assert.deepStrictEqual([...pick(java, /WORDS = "([^"]+)"/), ...pick(java, /NUMBERS = "([^"]+)"/), ...pick(java, /SWITCHES = "([^"]+)"/)].sort(), [...SETTINGS.keys()].sort());
});
