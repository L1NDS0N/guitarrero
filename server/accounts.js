// Conta sem senha: o aparelho sorteia uma chave de 256 bits e o servidor guarda só o resumo dela. Modelo de segurança em README.md.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { isIPv6 } from 'node:net';
import { MAX_PACK, check } from './pack.js';

const DAY = 864e5, MIN = 6e4, BODY = 49152;                                   // o Android escreve "/" como "\/": o texto que chega é maior que o guardado
export const KEEP = 400, DEVICES = 8, CODE_MS = 5 * MIN, WRONG = 5;           // dias sem uso; aparelhos por conta; validade do código e erros que ele aguenta
export const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';                  // sem I, L, O e U
const KEY = /^[A-Za-z0-9_-]{43}$/, RESCUE = /^[0-9A-HJKMNP-TV-Z]{28}$/, CODE = /^[0-9A-HJKMNP-TV-Z]{8}$/;
const SITE = ['https://guitarrero-web.vercel.app', 'https://play-guitarrero.vercel.app', ...(process.env.SITE_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean)];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/** O pedido vem do jogo? Página de outro endereço, não; aplicativo não manda origem. */
export const allowed = req => { const origin = req.headers.origin; return origin === undefined || SITE.includes(origin) || LOCAL.test(origin) && LOCAL.test(`http://${req.headers.host}`); };

const digest = s => createHash('sha256').update(s).digest('hex'), tag = h => h.slice(0, 16);
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Como a pessoa digita: minúsculas, traços, O por 0, I e L por 1, U por V. */
const typed = s => (typeof s === 'string' && s.length < 80 ? s.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').replace(/U/g, 'V') : '');

/** Tantas vezes por janela. Só na memória: reiniciar zera. */
export class Quota {
  constructor(max, ms, top = 20000) { Object.assign(this, { max, ms, top }); this.all = new Map(); }
  #at(k, now) { const x = this.all.get(k); return x && now - x.at < this.ms ? x : null; }
  full(k, now = Date.now()) { return (this.#at(k, now)?.n ?? 0) >= this.max; }
  add(k, now = Date.now()) {
    const x = this.#at(k, now);
    if (x) { x.n++; return; }
    this.all.delete(k);
    this.all.set(k, { n: 1, at: now });
    if (this.all.size > this.top) this.all.delete(this.all.keys().next().value);        // o mais velho sai: a memória não cresce sem fim
  }
  /** Conta uma e diz se cabia. */
  take(k, now = Date.now()) { if (this.full(k, now)) return false; this.add(k, now); return true; }
  prune(now = Date.now()) { for (const [k, x] of this.all) if (now - x.at >= this.ms) this.all.delete(k); }
}

/** Quem chama, só para os limites e só na memória. O Cloudflare na frente do Render escreve cf-connecting-ip; o começo de x-forwarded-for quem escreve é o cliente. */
export function address(req) {
  const h = req.headers, ip = String(h['cf-connecting-ip'] ?? '').trim() || String(h['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress || '';
  if (!isIPv6(ip) || ip.startsWith('::ffff:')) return ip.slice(0, 60);
  const [a, b = ''] = ip.split('::'), l = a.split(':').filter(Boolean), r = b.split(':').filter(Boolean);
  return [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r].slice(0, 4).join(':');       // uma casa tem um /64 inteiro
}

// 403 e não 401: em pedido com corpo, alguns HttpURLConnection respondem ao 401 com uma exceção, e o aplicativo não saberia o motivo
class Refusal extends Error { constructor(status, code, more) { super(code); Object.assign(this, { status, code, more }); } }
const no = (status, code, more) => { throw new Refusal(status, code, more); };

export class Accounts {
  constructor(db, limits = {}) {
    this.db = db;
    const l = { calls: 90, born: 5, bornDay: 300, writes: 40, codes: 10, tries: 10, wrong: 60, ...limits };
    this.bornDay = l.bornDay;
    this.calls = new Quota(l.calls, MIN); this.born = new Quota(l.born, 60 * MIN); this.writes = new Quota(l.writes, 60 * MIN);
    this.made = new Quota(l.codes, 60 * MIN); this.tries = new Quota(l.tries, 10 * MIN); this.wrong = new Quota(l.wrong, MIN);
    this.codes = new Map();                                                   // dois primeiros sinais -> { hash, id, until, bad }
    this.timer = setInterval(() => this.tidy().catch(() => console.error('contas: a limpeza falhou')), DAY);
    this.timer.unref();
    this.tidy().catch(() => console.error('contas: a limpeza falhou'));
  }
  close() { clearInterval(this.timer); }

  async tidy(now = Date.now()) {
    for (const q of [this.calls, this.born, this.writes, this.made, this.tries, this.wrong]) q.prune(now);
    this.#expire(now);
    const old = [Math.floor(now / DAY) - KEEP];
    await this.db.batch([{ sql: 'DELETE FROM chaves WHERE conta IN (SELECT id FROM contas WHERE seen < ?)', args: old }, { sql: 'DELETE FROM contas WHERE seen < ?', args: old }], 'write');
  }
  #expire(now) { for (const [k, c] of this.codes) if (c.until <= now) this.codes.delete(k); }

  /* ------------------------------------------------ pedidos */

  handle(req, res) {
    const origin = req.headers.origin, ok = allowed(req);
    const head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin', ...ok && origin && { 'Access-Control-Allow-Origin': origin } };
    const say = (status, body) => { if (!res.headersSent) { res.writeHead(status, head); res.end(JSON.stringify(body)); } };
    if (!ok) { req.resume(); return say(403, { err: 'origem' }); }
    if (req.method === 'OPTIONS') { res.writeHead(204, { ...head, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '86400' }); return res.end(); }
    this.#serve(req).then(b => say(200, b), e => {
      if (e instanceof Refusal) { if (e.status === 413) { head.Connection = 'close'; req.resume(); res.on('finish', () => setTimeout(() => req.destroy(), 200).unref()); } return say(e.status, { err: e.code, ...e.more }); }
      console.error('conta:', String(e?.code ?? e?.name ?? 'erro').slice(0, 40));       // nunca o pedido, nem a mensagem do banco
      say(500, { err: 'erro' });
    });
  }

  async #serve(req) {
    const what = req.url.slice('/conta/'.length), go = Object.hasOwn(ACTIONS, what) ? ACTIONS[what] : null, ip = address(req), now = Date.now();
    if (!go || req.method !== 'POST') no(404, 'pedido');
    if (!this.calls.take(ip, now)) no(429, 'calma');
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) no(415, 'pedido');
    const key = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
    if (!KEY.test(key)) no(403, 'chave');
    const body = await read(req);
    return go.call(this, { hash: digest(key), body, ip, now });
  }

  async #find(hash, kind = 0) {
    const r = await this.db.execute({ sql: 'SELECT k.hash, c.id, c.rev, c.pack, c.seen FROM chaves k JOIN contas c ON c.id = k.conta WHERE k.tag = ? AND k.kind = ?', args: [tag(hash), kind] }), x = r.rows[0];
    return x && same(x.hash, hash) ? { id: x.id, rev: Number(x.rev), pack: x.pack, seen: Number(x.seen) } : null;
  }
  /** A conta de uma chave de aparelho, para people.js; nulo se a chave não vale. */
  async who(hash) { return (await this.#find(hash))?.id ?? null; }
  async #mine(hash) { return await this.#find(hash) ?? no(403, 'chave'); }
  async #state(a, rev) {
    const r = await this.db.execute({ sql: 'SELECT kind, COUNT(*) AS n FROM chaves WHERE conta = ? GROUP BY kind', args: [a.id] }), n = k => Number(r.rows.find(x => Number(x.kind) === k)?.n ?? 0);
    return { rev: a.rev, now: Date.now(), devices: n(0), rescue: n(1) > 0, ...a.rev !== rev && { pack: JSON.parse(a.pack) } };
  }

  async create({ hash, body, ip, now }) {
    const old = await this.#find(hash);
    if (old) return this.#state(old);                                         // a resposta se perdeu no caminho: é a mesma conta
    const pack = this.#pack(body.pack, now), day = Math.floor(now / DAY), id = randomBytes(16).toString('hex');
    if (!this.born.take(ip, now)) no(429, 'calma');
    if (Number((await this.db.execute({ sql: 'SELECT COUNT(*) AS n FROM contas WHERE born = ?', args: [day] })).rows[0].n) >= this.bornDay) no(503, 'cheio');
    await this.db.batch([{ sql: 'INSERT INTO contas (id, rev, pack, born, seen) VALUES (?, 1, ?, ?, ?)', args: [id, pack, day, day] }, { sql: 'INSERT INTO chaves (tag, hash, conta, kind) VALUES (?, ?, ?, 0)', args: [tag(hash), hash, id] }], 'write');
    return { rev: 1, now, devices: 1, rescue: false };
  }
  #pack(p, now) {
    const s = check(p, now);
    if (!s) no(400, 'pacote');
    if (Buffer.byteLength(s) > MAX_PACK) no(413, 'grande');
    return s;
  }
  async read({ hash, body, now }) {
    const a = await this.#mine(hash), day = Math.floor(now / DAY);
    if (a.seen !== day) await this.db.execute({ sql: 'UPDATE contas SET seen = ? WHERE id = ?', args: [day, a.id] });
    return this.#state(a, body.rev);
  }
  /** Só grava em cima do que foi lido. Se a revisão andou, devolve a atual, e o aparelho junta e tenta de novo. */
  async write({ hash, body, now }) {
    const a = await this.#mine(hash), pack = this.#pack(body.pack, now);
    if (!Number.isSafeInteger(body.rev)) no(400, 'pedido');
    if (body.rev !== a.rev) no(409, 'revisao', { rev: a.rev, now, pack: JSON.parse(a.pack) });
    if (pack === a.pack) return { rev: a.rev, now };
    if (!this.writes.take(a.id, now)) no(429, 'calma');
    const r = await this.db.execute({ sql: 'UPDATE contas SET pack = ?, rev = rev + 1, seen = ? WHERE id = ? AND rev = ?', args: [pack, Math.floor(now / DAY), a.id, a.rev] });
    if (r.rowsAffected === 1) return { rev: a.rev + 1, now };
    const b = await this.#mine(hash);                                         // outro aparelho gravou neste instante, ou apagaram a conta
    no(409, 'revisao', { rev: b.rev, now, pack: JSON.parse(b.pack) });
  }
  async code({ hash, now }) {
    const a = await this.#mine(hash);
    if (!this.made.take(a.id, now)) no(429, 'calma');
    this.#expire(now);
    for (const [k, c] of this.codes) if (c.id === a.id) this.codes.delete(k);           // um por conta: o novo derruba o velho
    if (this.codes.size >= ALPHABET.length ** 2 / 2) no(503, 'cheio');
    const pick = n => Array.from({ length: n }, () => ALPHABET[randomInt(32)]).join('');
    let place;
    do place = pick(2); while (this.codes.has(place));
    const code = place + pick(6);
    this.codes.set(place, { hash: digest(code), id: a.id, until: now + CODE_MS, bad: 0 });
    return { code: `${code.slice(0, 4)}-${code.slice(4)}`, ms: CODE_MS };
  }
  /** A chave nova deste aparelho entra na conta de um código curto ou de uma chave de recuperação. */
  async link({ hash, body, ip, now }) {
    const old = await this.#find(hash);
    if (old) return this.#state(old);
    if (!this.tries.take(ip, now)) no(429, 'calma');
    const s = typed(body.code);
    let id;
    if (RESCUE.test(s)) id = (await this.#find(digest(s), 1))?.id;
    else if (CODE.test(s)) {
      if (this.wrong.full('', now)) no(429, 'calma');                         // de todo mundo junto: quem chuta de mil endereços também para aqui
      const c = this.codes.get(s.slice(0, 2)), live = c && c.until > now, hit = live && same(c.hash, digest(s));
      if (hit) { id = c.id; this.codes.delete(s.slice(0, 2)); }               // uso único: sai antes de qualquer espera
      else { this.wrong.add('', now); if (live && ++c.bad >= WRONG) this.codes.delete(s.slice(0, 2)); }
    }
    if (!id) no(404, 'codigo');
    const r = await this.db.execute({
      sql: 'INSERT INTO chaves (tag, hash, conta, kind) SELECT ?, ?, id, 0 FROM contas WHERE id = ? AND (SELECT COUNT(*) FROM chaves WHERE conta = ? AND kind = 0) < ?',
      args: [tag(hash), hash, id, id, DEVICES],
    });
    if (r.rowsAffected !== 1) no(409, 'aparelhos');
    return this.#state(await this.#mine(hash));
  }
  /** Chave de recuperação nova, sorteada no aparelho; a de antes para de valer. */
  async rescue({ hash, body, now }) {
    const a = await this.#mine(hash), s = typed(body.key), h = digest(s);
    if (!RESCUE.test(s)) no(400, 'pedido');
    if (!this.made.take(a.id, now)) no(429, 'calma');
    await this.db.batch([{ sql: 'DELETE FROM chaves WHERE conta = ? AND kind = 1', args: [a.id] },
      { sql: 'INSERT INTO chaves (tag, hash, conta, kind) SELECT ?, ?, id, 1 FROM contas WHERE id = ?', args: [tag(h), h, a.id] }], 'write');
    return { ok: true };
  }
  /** Este aparelho sai. Sem nenhuma chave, ninguém mais entra na conta: ela some junto. */
  async leave({ hash }) {
    const a = await this.#mine(hash);
    await this.db.batch([{ sql: 'DELETE FROM chaves WHERE tag = ? AND conta = ?', args: [tag(hash), a.id] },
      { sql: 'DELETE FROM contas WHERE id = ? AND NOT EXISTS (SELECT 1 FROM chaves WHERE conta = ?)', args: [a.id, a.id] }], 'write');
    await this.gone?.(a.id);
    return { ok: true };
  }
  /** Fica só este aparelho: os outros, a chave de recuperação e o código em aberto param de valer. */
  async alone({ hash }) {
    const a = await this.#mine(hash);
    this.#uncode(a.id);
    await this.db.execute({ sql: 'DELETE FROM chaves WHERE conta = ? AND tag <> ?', args: [a.id, tag(hash)] });
    await this.gone?.(a.id);
    return { ok: true };
  }
  async erase({ hash }) {
    const a = await this.#mine(hash);
    this.#uncode(a.id);
    await this.db.batch([{ sql: 'DELETE FROM chaves WHERE conta = ?', args: [a.id] }, { sql: 'DELETE FROM contas WHERE id = ?', args: [a.id] }], 'write');
    await this.gone?.(a.id);
    return { ok: true };
  }
  #uncode(id) { for (const [k, c] of this.codes) if (c.id === id) this.codes.delete(k); }
}
const P = Accounts.prototype, ACTIONS = { nova: P.create, ler: P.read, gravar: P.write, codigo: P.code, ligar: P.link, recuperacao: P.rescue, desligar: P.leave, outros: P.alone, apagar: P.erase };

function read(req) {
  return new Promise((ok, bad) => {
    let size = 0;
    const parts = [], big = () => bad(new Refusal(413, 'grande'));
    if (Number(req.headers['content-length']) > BODY) return big();
    req.on('data', d => { if ((size += d.length) > BODY) { parts.length = 0; return big(); } parts.push(d); });
    req.on('error', () => bad(new Refusal(400, 'pedido'))); req.on('aborted', () => bad(new Refusal(400, 'pedido')));
    req.on('end', () => {
      try { const o = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}'); if (o && typeof o === 'object' && !Array.isArray(o)) return ok(o); } catch { /* cai na recusa */ }
      bad(new Refusal(400, 'pedido'));
    });
  });
}
