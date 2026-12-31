// Guitarrêro on-line: WebSocket para salas e ranking. Protocolo em server/README.md.
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Accounts, address } from './accounts.js';
import { Cups } from './cup.js';
import { openDb } from './db.js';
import { Ice } from './ice.js';
import { People } from './people.js';
import { Papo } from './papo.js';
import { Quintal } from './quintal.js';
import { Finder } from './memes.js';
import { RATE as SEAT_RATE } from './crowd.js';
import { Rooms } from './rooms.js';
import { MAX_SIGNAL, clean, fits } from './signal.js';
import { songs, board, validSong, validResult, LEAD } from './songs.js';
import { Week } from './week.js';

const PER_IP = 20, RATE = 40, MAX = 2048;             // conexões por endereço; mensagens por segundo; bytes de cada uma, fora a sinalização
export const cleanName = s => typeof s === 'string' ? s.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20).trim() : '';
const cleanPic = s => typeof s === 'string' && /^[a-z]{2,16}$/.test(s) ? s : undefined;      // chave de um rosto do jogo; quem recebe troca a desconhecida pelo primeiro
const cleanWear = l => { const k = Array.isArray(l) ? [...new Set(l.filter(cleanPic))].slice(0, 5) : []; return k.length ? k : undefined; };       // chaves dos adornos do rosto, um por lugar

export async function start({ port = process.env.PORT || 8787, db, beat = 20000, ice = new Ice(), limits, memes = new Finder(), cup, week, people: gente, quintal: lounge, ...room } = {}) {
  db ??= await openDb();
  const rooms = new Rooms({ ...room, saveScore: s => db.save(s), saveDare: (who, won) => people.score(who, won), apart: (a, b) => people.apart(a, b) }), ips = new Map(), accounts = new Accounts(db.raw, limits), cups = new Cups({ rooms, ...cup }), weeks = new Week({ db, ...week }), people = new People({ db: db.raw, accounts, rooms, ...gente });
  const papo = new Papo({ people }), quintal = new Quintal({ people, ...lounge });
  Object.assign(people, { left: c => quintal.drop(c), fresh: () => quintal.fresh(), near: (p, q) => quintal.has(p) && quintal.has(q) });
  people.heard = conn => papo.copy(conn);
  accounts.gone = id => people.gone(id).catch(e => console.error('gente:', e?.code ?? e?.name));       // a conta já saiu; o que sobrar, a limpeza leva
  await people.tidy().catch(e => console.error('gente:', e.message));
  await weeks.load().catch(e => console.error('semana:', e.message));
  const server = http.createServer({ requestTimeout: 30000, headersTimeout: 15000 }, (q, r) => {
    if (q.url.startsWith('/conta/')) return accounts.handle(q, r);
    if (q.url === '/denuncias') return people.desk(q, r);
    if (/^\/memes(\?|$)/.test(q.url)) return memes.handle(q, r);
    const ok = q.url === '/health' || q.url === '/';
    r.writeHead(ok ? 200 : 404, { 'Content-Type': 'application/json' });
    r.end(JSON.stringify(ok ? { ok: true, name: 'guitarrero', rooms: rooms.all.size, songs: songs.size } : { ok: false }));
  });
  const wss = new WebSocketServer({ server, maxPayload: MAX_SIGNAL, perMessageDeflate: false });

  wss.on('connection', (ws, req) => {
    const ip = address(req);
    const n = (ips.get(ip) ?? 0) + 1;
    ips.set(ip, n);
    const conn = {
      ip, room: null, player: null, bench: null, cup: null, seat: null, week: null, solo: null, me: null, gone: false, count: 0, since: Date.now(),      // bench: a sala a que assiste; seat: o lugar no torneio
      send: m => { if (ws.readyState === 1 && ws.bufferedAmount < 1e5) ws.send(JSON.stringify(m)); },
      free: () => ws.readyState === 1 && ws.bufferedAmount < 32e3,      // plateia: quem está lento espera a vez
      err: (code, text) => conn.send({ t: 'err', code, text }),
      close: () => ws.close(4000, 'outra conexão'),
    };
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    ws.on('close', () => { conn.gone = true; people.drop(conn); rooms.drop(conn); cups.drop(conn); weeks.unwatch(conn); const k = ips.get(ip) - 1; if (k > 0) ips.set(ip, k); else ips.delete(ip); });
    if (n > PER_IP) return ws.close(4008, 'conexões demais');
    ws.on('message', async raw => {
      const now = Date.now();
      if (now - conn.since > 1000) { conn.since = now; conn.count = 0; }
      if (++conn.count > (conn.bench ? SEAT_RATE : RATE)) return ws.close(4008, 'mensagens demais');
      let m;
      try { m = JSON.parse(raw); } catch { return ws.close(4007, 'mensagem inválida'); }
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return ws.close(4007, 'mensagem inválida');
      if (raw.length > MAX && m.t !== 'rtc' && m.t !== 'list') return ws.close(1009, 'mensagem grande demais');
      if (m.t === 'rtc') { const k = rooms.mates(conn), s = k && fits(conn, raw.length, now, k) && clean(m); if (s) { conn.count--; rooms.relay(conn, s, m.to); } return; }      // tem cota própria: a de mensagens é da partida
      try { await receive(conn, m, now); } catch (e) { console.error(m.t, e); conn.err('erro', 'O servidor tropeçou. Tente de novo.'); }
    });
  });

  async function receive(conn, m, now) {
    switch (m.t) {
      case 'ping': return conn.send({ t: 'pong', c: m.c, s: now });
      case 'create': case 'join': {
        const name = cleanName(m.name), pic = cleanPic(m.pic);
        if (name.length < 2) return conn.err('nome', 'O nome precisa ter de 2 a 20 letras.');
        const v = Number.isInteger(m.v) && m.v > 0 ? m.v : 1;         // 2: sabe de 3 trilhas e da lista de salas; 3: de sala com mais de duas pessoas
        rooms.leave(conn);
        conn.wear = cleanWear(m.wear);
        return m.t === 'create' ? rooms.create(conn, name, pic, v, m.open === true, m.part) : m.id !== undefined ? rooms.meet(conn, name, pic, v, m.id, m.part) : rooms.join(conn, name, m.room, m.key, pic, v, m.part);
      }
      case 'leave': return rooms.leave(conn);
      case 'rooms': if (now - (conn.listed ?? 0) >= 900) { conn.listed = now; conn.send({ t: 'rooms', list: rooms.waiting(conn), live: rooms.playing(conn) }); } return;
      case 'watch': rooms.leave(conn); return m.id !== undefined ? rooms.look(conn, m.id) : rooms.watch(conn, m.room);      // assistir: sem nome, só o código ou, da lista, o id
      case 'top': return validSong(m) ? conn.send({ t: 'top', song: m.song, diff: m.diff, lanes: m.lanes, part: m.part, list: await db.top(board(m), m.diff, m.lanes) }) : undefined;
      case 'begin':                                   // partida solo que quer entrar no ranking
        conn.solo = validSong(m) ? { song: m.song, diff: m.diff, lanes: m.lanes, part: m.part, at: now } : null;
        if (conn.solo?.part) conn.send({ t: 'begin', part: m.part });      // um servidor de antes disto não responde, e o aparelho não lhe manda o placar
        return;
      case 'score': {
        const s = conn.solo, name = cleanName(m.name);
        conn.solo = null;
        if (!s || name.length < 2 || m.failed || !validResult(m, s) || now - s.at < songs.get(s.song).length_ms - LEAD) return conn.err('placar', 'Esse placar não entrou no ranking.');
        return conn.send({ t: 'rank', place: await db.save({ song: board(s), diff: s.diff, lanes: s.lanes, name, score: m.score, hits: m.hits, best: m.best }) });
      }
      case 'ice': {                                   // uma credencial por sala, e só com alguém para se ligar: ela custa
        if (rooms.mates(conn)) conn.send({ t: 'ice', ...await ice.for(conn.room) });
        return;
      }
      case 'cup-new': case 'cup-enter': {
        const name = cleanName(m.name), pic = cleanPic(m.pic);
        if (name.length < 2) return conn.err('nome', 'O nome precisa ter de 2 a 20 letras.');
        return m.t === 'cup-new' ? cups.create(conn, name, pic) : cups.enter(conn, name, pic, m.code, m.key);
      }
      case 'cup-out': return cups.out(conn);
      case 'cup-set': case 'cup-go': case 'cup-again': return cups.handle(conn, m);
      case 'cup-top': return weeks.top(conn, m.ever === true);
      case 'week': return m.on === false ? weeks.unwatch(conn) : weeks.watch(conn, m.key);
      case 'week-go': {
        const name = cleanName(m.name);
        return name.length < 2 ? conn.err('nome', 'O nome precisa ter de 2 a 20 letras.') : weeks.go(conn, m, name, cleanPic(m.pic));
      }
      case 'week-end': return weeks.end(conn, m);
      default:
        for (const place of [papo, quintal]) { const own = place.handle(conn, m); if (own !== false) return own; }
        if (await people.handle(conn, m, cleanName(m.name), cleanPic(m.pic)) === false) rooms.handle(conn, m);
    }
  }

  const timer = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, beat);
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, ok); });
  return {
    port: server.address().port, rooms, cups, weeks, people, quintal, accounts,
    async close() { clearInterval(timer); accounts.close(); people.close(); rooms.close(); cups.close(); weeks.close(); for (const ws of wss.clients) ws.terminate(); wss.close(); await new Promise(ok => server.close(ok)); db.close(); },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const s = await start();
  console.log(`Guitarrêro on-line na porta ${s.port}, ranking em ${process.env.TURSO_DATABASE_URL ? 'Turso' : 'arquivo local'}`);
  process.on('SIGTERM', () => s.close().then(() => process.exit(0)));
}
