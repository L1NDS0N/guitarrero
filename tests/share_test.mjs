// Envio de músicas (web/js/share.js) com dois lados de verdade e um canal de mentira, que corrompe, cai e some com recados.
import assert from 'node:assert';
import fs from 'node:fs';
import { Share, PIECE, sha, stamp, cleanChart, align, shift } from '../web/js/share.js';

const real = setInterval; globalThis.setInterval = (...a) => { const t = real(...a); t.unref(); return t; };
const wait = ms => new Promise(ok => setTimeout(ok, ms)), until = async (f, what) => { for (let i = 0; i < 1000; i++) { if (f()) return; await wait(5); } throw new Error(`não veio: ${what}`); };
function wire(spoil = b => b) {
  const mk = () => ({ readyState: 'open', bufferedAmount: 0, sent: 0, send(d) { this.sent++; const m = typeof d === 'string' ? d : spoil(d.slice().buffer); setTimeout(() => this.peer.readyState === 'open' && m && this.peer.onmessage?.({ data: m })); } });
  const a = mk(), b = mk(); a.peer = b; b.peer = a;
  return [a, b];
}
const audio = new Uint8Array(PIECE * 5 + 1234).map((_, i) => i * 7 + (i >> 9)), f = `a${await sha(audio)}`;
function pair() {
  const got = [], log = [];
  const from = new Share({ store: { size: () => audio.length, read: (_, i) => audio.slice(i * PIECE, (i + 1) * PIECE).buffer }, on() {} });
  const to = new Share({ store: { write: (_, i, b) => { got[i] = new Uint8Array(b); }, finish: async () => await sha(Buffer.concat(got)) === f.slice(1) }, on: (t, m) => log.push([t, m]) });
  from.offer([f]);
  return { from, to, got, log, last: t => log.filter(l => l[0] === t).at(-1)?.[1] };
}
const join = (p, spoil) => { const [x, y] = wire(spoil); p.from.open(x); p.to.open(y); return [x, y]; };

{ const p = pair(); join(p); p.to.want([{ f, size: audio.length }]); await until(() => p.last('got'), 'arquivo inteiro'); assert.strictEqual(Buffer.compare(Buffer.concat(p.got), audio), 0); }
{ // um quadro estragado: aquele pedaço vem de novo; sempre estragado: desiste
  const p = pair(); let n = 0; join(p, b => { if (++n === 30) new Uint8Array(b)[500] ^= 1; return b; });
  p.to.want([{ f, size: audio.length }]); await until(() => p.last('got'), 'pedaço repetido'); assert(n > 100);
  const q = pair(); join(q, b => { new Uint8Array(b)[500] ^= 1; return b; }); q.to.want([{ f, size: audio.length }]); await until(() => q.last('bad'), 'desistir'); assert(!q.last('got')); }
{ // pausa e queda: continua de onde parou
  const p = pair(), on = p.to.on;                             // para no aviso do primeiro pedaço: olhando de fora, o arquivo podia já ter chegado inteiro
  p.to.on = (t, m) => { on(t, m); if (t === 'part') { p.to.on = on; p.to.pause(true); } };
  const [x, y] = join(p); p.to.want([{ f, size: audio.length }]);
  await until(() => p.last('part')?.done >= PIECE, 'primeiro pedaço'); await wait(80);
  const n = p.log.length, had = p.got.filter(Boolean).length; await wait(80); assert.strictEqual(p.log.length, n, 'andou parado'); assert(had < 6);
  x.readyState = y.readyState = 'closed'; p.from.close(); p.to.close();
  const [x2] = join(p); p.to.pause(false); await until(() => p.last('got'), 'retomada'); assert(x2.sent <= 1 + (6 - had) * 17, `mandou de novo o que já tinha: ${x2.sent}`); }
{ // só o que foi oferecido, do tamanho combinado
  const p = pair(); p.from.offer([]); join(p); p.to.want([{ f, size: audio.length }]); await until(() => /não tem mais/.test(p.last('bad')?.text), 'recusa');
  const q = pair(); join(q); q.to.want([{ f, size: audio.length - 1 }]); await until(() => /combinado/.test(q.last('bad')?.text), 'tamanho'); assert.strictEqual(q.got.length, 0); }
{ // durante a partida: um quadro a cada 100 ms, e só com a fila vazia
  const p = pair(); p.from.slow = p.to.slow = true; const [x] = join(p); p.to.want([{ f, size: audio.length }]); await wait(1000); assert(x.sent >= 5 && x.sent <= 12, `ritmo: ${x.sent}`); p.from.drop(); p.to.drop(); }

const dir = new URL('songs/charts/', import.meta.url), charts = fs.readdirSync(dir).map(n => JSON.parse(fs.readFileSync(new URL(n, dir)))).map(c => ({ ...c, chords: [] }));
const card = c => ({ id: 'x', ms: 72000, notes: c.notes.map(d => d.length) }), copy = c => structuredClone(c);
for (const c of charts) { const k = cleanChart(copy(c), card(c)); assert(k, 'nota boa recusada'); assert.strictEqual(await stamp(k), await stamp(c)); }
for (const spoil of [c => { c.notes[3][5][3] = 99; }, c => { c.notes[3].pop(); }, c => { c.notes[2][0][0] = '0'; }, c => { c.notes[1][3][0] = 1e9; }, c => { c.notes[0].reverse(); }, c => { c.bars[0] = -1; }, c => { c.beats = {}; }, c => { c.notes[3][0].push(1); }, c => { c.notes = null; }]) {
  const c = copy(charts[0]), k = card(c); spoil(c); assert.strictEqual(cleanChart(c, k), null, spoil.toString()); }
assert.strictEqual(cleanChart(null, card(charts[0])), null);
{ const c = copy(charts[0]); c.chords = [[0, '<img onerror=x>']]; c.lyrics = [['x']]; const k = cleanChart(c, card(c)); assert(k.chords.length === 0 && !('lyrics' in k)); }
for (const c of charts) for (const off of [-1250, 0, 730]) {       // a mesma música, com começo diferente e um tanto de notas a mais e a menos
  const other = copy(c); let i = 0;
  other.notes[3] = other.notes[3].filter(() => ++i % 9).map(n => [n[0] + off + (i++ % 5) * 6 - 12, ...n.slice(1)]);
  const got = align(c, other); assert(got !== null && Math.abs(got - off) <= 12, `alinhar: ${off} deu ${got}`); }
for (const c of charts) for (const o of charts) if (c !== o) assert.strictEqual(align(c, o), null, 'músicas diferentes casaram');
{ const c = copy(charts[0]), good = [[c.notes[3][0][0], c.notes[3][1][0], 1, -2]];             // as marcas dos gestos vão junto e andam com as notas; torta, não vai nenhuma
  c.moves = good; const k = cleanChart(c, card(c)); assert.deepStrictEqual(k.moves, good); assert.deepStrictEqual(shift(k, 100, 72000).moves, [[good[0][0] + 100, good[0][1] + 100, 1, -2]]);
  for (const bad of [[[5, 1, 1, 2]], [[1, 5, 9, 2]], [[1, 5, 1, '2']], 'x']) assert(!('moves' in cleanChart({ ...c, moves: bad }, card(c)))); }
{ const k = cleanChart(copy(charts[0]), card(charts[0])), t = k.notes[3][0][0]; assert.strictEqual(shift(k, 100, 72000).notes[3][0][0], t + 100); assert.strictEqual(shift(k, -t - 1, 72000), null); assert.strictEqual(shift(k, 0, 9000), null); }
{ // marcas da turma: vão quando o canal abre, só com o campo combinado, e recado desconhecido não derruba nada
  const p = pair(), l = [['0123456789abcdef01234567', 900, 80, 3, 0, 0]]; p.from.on = t => { if (t === 'open') p.from.tell([l, l]); };
  const [x] = join(p); x.send(JSON.stringify({ k: 'turma', l: 7, t: 'send' })); x.send(JSON.stringify({ k: 'novidade' }));
  await until(() => p.log.filter(m => m[0] === 'turma').length === 3, 'marcas'); assert.deepStrictEqual(p.log.filter(m => m[0] === 'turma').map(m => m[1]), [{ l }, { l }, { l: 7 }]); }
{ // meme: só com o canal aberto, e só título e nome do arquivo
  const p = pair(); assert.strictEqual(p.from.meme({ f: 'galo.mp3', title: 'Galo' }), false); join(p);
  assert.strictEqual(p.from.meme({ f: 'galo.mp3', title: 'Galo', som: 'x' }), true); await until(() => p.log.some(m => m[0] === 'meme'), 'meme'); assert.deepStrictEqual(p.log.find(m => m[0] === 'meme')[1], { f: 'galo.mp3', title: 'Galo' }); }
console.log('  ok   envio: defeito, pausa, queda, limites, notas falsas e outra gravação');
