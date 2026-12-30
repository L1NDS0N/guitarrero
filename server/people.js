// Quem joga pela internet (#111): lista, perfil, desafio, amigos, chat entre amigos e denúncias. Só com a conta sem senha (accounts.js).
// Para fora vai um número público, sorteado, e nunca o da conta. Presença, convites e limites ficam só na memória.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Quota, address } from './accounts.js';
import { LANES, int, songs } from './songs.js';

const DAY = 864e5, MIN = 6e4, HOUR = 36e5;
/** Tudo o que é escolha do dono está aqui. */
export const RULES = {
  keep: 7 * DAY,          // cada mensagem some este tempo depois de enviada
  proof: 30 * DAY,        // cópia de uma denúncia
  letters: 300, talk: 200, // letras por mensagem; mensagens guardadas por conversa
  friends: 100, page: 40, // amigos por pessoa; pessoas por página da lista
  dare: 60000,            // o convite de desafio vence
};
const ID = /^[0-9a-f]{16}$/, KEY = /^[A-Za-z0-9_-]{43}$/;
const digest = s => createHash('sha256').update(s).digest('hex');
/** Texto de conversa: sem caractere de controle, sem invisível que troca a direção, sem pilha de acentos, numa linha só. */
export const cleanText = (s, max = RULES.letters) => typeof s === 'string'
  ? [...s.normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').replace(/[\p{Cs}\p{Co}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/gu, '').replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim() : '';
const duo = (a, b) => (a < b ? [a, b] : [b, a]);

export class People {
  constructor({ db, accounts, rooms, now = () => Date.now(), limits = {}, key = process.env.DENUNCIAS_KEY ?? '' }) {
    Object.assign(this, { db, accounts, rooms, now, key, heard: () => [], left: () => {}, fresh: () => {}, near: () => false });       // heard: o que a conexão leu no chat da sala (papo.js)
    this.on = new Map();                                 // conta -> pessoa ligada agora, com as conexões dela
    this.ids = new Map();                                // número público -> pessoa ligada
    this.dares = new Map();                              // conta de quem chamou -> convite em aberto
    this.no = new Quota(limits.no ?? 1, 2 * MIN);        // recusou: esta pessoa não chama a mesma de novo tão cedo
    this.quota = { dare: new Quota(limits.dare ?? 10, MIN), ask: new Quota(limits.ask ?? 20, HOUR), say: new Quota(limits.say ?? 30, MIN), tell: new Quota(limits.tell ?? 5, HOUR), look: new Quota(limits.look ?? 90, MIN), door: new Quota(limits.door ?? 10, 10 * MIN) };
    this.timer = setInterval(() => this.tidy().catch(e => console.error('gente:', e?.code ?? e?.name)), HOUR);
    this.timer.unref();
  }
  close() { clearInterval(this.timer); for (const d of this.dares.values()) clearTimeout(d.timer); }
  #run(sql, ...args) { return this.db.execute({ sql, args }); }

  /** Mensagem e denúncia vencidas, e o que sobrou de conta apagada. */
  async tidy() {
    const now = this.now();
    for (const q of [this.no, ...Object.values(this.quota)]) q.prune(now);
    await this.db.batch([
      { sql: 'DELETE FROM mensagens WHERE at < ?', args: [now - RULES.keep] },
      { sql: 'DELETE FROM denuncias WHERE at < ?', args: [now - RULES.proof] },
      { sql: 'DELETE FROM mensagens WHERE a NOT IN (SELECT id FROM contas) OR b NOT IN (SELECT id FROM contas)', args: [] },
      { sql: 'DELETE FROM amigos WHERE a NOT IN (SELECT id FROM contas) OR b NOT IN (SELECT id FROM contas)', args: [] },
      { sql: 'DELETE FROM bloqueios WHERE conta NOT IN (SELECT id FROM contas) OR other NOT IN (SELECT id FROM contas)', args: [] },
      { sql: 'DELETE FROM gente WHERE conta NOT IN (SELECT id FROM contas)', args: [] },
    ], 'write');
  }
  /** As chaves da conta mudaram: todo aparelho dela se apresenta de novo. Conta apagada leva junto o que é dela aqui. */
  async gone(conta) {
    const p = this.on.get(conta);
    if (p) for (const c of [...p.conns]) { this.drop(c); c.send({ t: 'me', id: null }); }
    if ((await this.#run('SELECT 1 AS n FROM contas WHERE id = ?', conta)).rows.length) return;
    const pals = (await this.#run('SELECT a, b FROM amigos WHERE a = ? OR b = ?', conta, conta)).rows.map(r => (r.a === conta ? r.b : r.a));
    await this.db.batch(['DELETE FROM mensagens WHERE a = ?1 OR b = ?1', 'DELETE FROM amigos WHERE a = ?1 OR b = ?1', 'DELETE FROM bloqueios WHERE conta = ?1 OR other = ?1', 'DELETE FROM gente WHERE conta = ?1'].map(sql => ({ sql, args: [conta] })), 'write');
    for (const q of this.on.values()) { q.friends.delete(conta); q.blocks.delete(conta); q.shut.delete(conta); }
    for (const q of pals) await this.#pals(this.on.get(q));
  }

  /* ------------------------------------------------ entrar e sair */

  async #enter(conn, m, name, pic) {
    if (!KEY.test(m.key ?? '')) { this.drop(conn); return conn.send({ t: 'me', id: null }); }       // sem chave: saiu da conta
    if (!this.quota.look.take(conn.ip, this.now())) return conn.err('calma', 'Muitos pedidos seguidos. Espere um pouco.');
    const a = await this.accounts.who(digest(m.key));
    if (conn.gone) return;
    this.drop(conn);
    if (!a) return conn.send({ t: 'me', id: null });
    let p = this.on.get(a);
    if (!p) {
      await this.#run('INSERT INTO gente (conta, id, name, pic, show, chat) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', a, randomBytes(8).toString('hex'), name, pic ?? null, +(m.show !== false), +(m.chat !== false));       // na primeira vez vale o que a pessoa escolheu no aviso
      const [g, f, b] = await this.db.batch([
        { sql: 'SELECT id, name, pic, show, chat FROM gente WHERE conta = ?', args: [a] },
        { sql: 'SELECT a, b, who, ok FROM amigos WHERE a = ? OR b = ?', args: [a, a] },
        { sql: 'SELECT conta, other FROM bloqueios WHERE conta = ? OR other = ?', args: [a, a] }], 'read');
      if (conn.gone) return;
      p = this.on.get(a);                                // outro aparelho da mesma conta pode ter chegado durante a leitura
      if (!p) {
        const x = g.rows[0];
        p = { conta: a, id: x.id, name: x.name, pic: x.pic ?? undefined, show: !!Number(x.show), chat: !!Number(x.chat), conns: new Set(), friends: new Map(), blocks: new Set(), shut: new Set() };
        for (const r of f.rows) p.friends.set(r.a === a ? r.b : r.a, Number(r.ok) ? 'yes' : r.who === a ? 'asked' : 'asks');
        for (const r of b.rows) if (r.conta === a) p.blocks.add(r.other); else p.shut.add(r.conta);
        this.on.set(a, p); this.ids.set(p.id, p);
      }
    }
    p.conns.add(conn); conn.me = p; conn.busy = false;
    if (name !== p.name || (pic ?? undefined) !== p.pic) {
      p.name = name; p.pic = pic;
      await this.#run('UPDATE gente SET name = ?, pic = ? WHERE conta = ?', name, pic ?? null, a);
    }
    conn.send({ t: 'me', id: p.id, show: p.show, chat: p.chat });
    await this.#pals(p, conn);
    if (p.conns.size === 1) this.#news(p);
  }
  drop(conn) {
    const p = conn.me;
    if (!p) return;
    this.left(conn);                                     // o Quintal (quintal.js)
    conn.me = null;
    p.conns.delete(conn);
    if (p.conns.size) return;
    this.on.delete(p.conta); this.ids.delete(p.id);
    this.#cancel(p);
    for (const d of this.dares.values()) if (d.to === p) this.#close(d, 'saiu');
    this.#news(p);
  }
  #tell(p, m) { for (const c of p?.conns ?? []) c.send(m); }
  /** Ocupada: em sala ou torneio, ou avisou que está com uma música em andamento. */
  #free(c) { return !c.busy && !c.room && !c.cup && !c.week; }
  #busy(p) { return ![...p.conns].some(c => this.#free(c)); }
  #apart(p, q) { return p.blocks.has(q.conta) || p.shut.has(q.conta); }
  #card(q, p) { return { id: q.id, name: q.name, pic: q.pic, busy: this.#busy(q), friend: p.friends.get(q.conta) ?? 'no' }; }
  /** Estas duas conexões não devem se encontrar: um lado bloqueou o outro. */
  apart(a, b) { return !!a?.me && !!b?.me && this.#apart(a.me, b.me); }

  /** Acha pelo número público, também quem está fora. Bloqueado, dos dois lados, é como não existir. */
  async #find(p, id) {
    if (!ID.test(id ?? '') || id === p.id) return null;
    let q = this.ids.get(id);
    if (!q) {
      const r = (await this.#run('SELECT conta, id, name, pic, show, chat FROM gente WHERE id = ?', id)).rows[0];
      if (!r) return null;
      q = this.on.get(r.conta) ?? { conta: r.conta, id: r.id, name: r.name, pic: r.pic ?? undefined, show: !!Number(r.show), chat: !!Number(r.chat), conns: new Set() };
    }
    return p.shut.has(q.conta) ? null : q;
  }

  /* ------------------------------------------------ mensagens do jogo */

  /** Devolve falso se a mensagem não é daqui. name e pic já vêm limpos. */
  async handle(conn, m, name, pic) {
    if (m.t === 'me') { if (name.length < 2) return conn.err('nome', 'O nome precisa ter de 2 a 20 letras.'); return this.#enter(conn, m, name, pic); }
    const act = Object.hasOwn(ACTS, m.t) ? ACTS[m.t] : null, p = conn.me;
    if (!act) return false;
    if (!p) return conn.err('conta', 'Para isto é preciso guardar o progresso numa conta. Não pede e-mail nem senha.');
    return act.call(this, p, m, conn);
  }

  async set(p, m) {
    if (typeof m.show === 'boolean') p.show = m.show;
    if (typeof m.chat === 'boolean') p.chat = m.chat;
    await this.#run('UPDATE gente SET show = ?, chat = ? WHERE conta = ?', +p.show, +p.chat, p.conta);
    this.#tell(p, { t: 'me', id: p.id, show: p.show, chat: p.chat });
    this.#news(p); this.fresh();
  }
  busy(p, m, conn) {
    conn.busy = m.on === true;
    if (conn.busy && this.#busy(p)) for (const d of this.dares.values()) if (d.to === p) this.#close(d, 'tocando');
  }
  people(p, m, conn) {
    const now = this.now();
    if (now - (conn.asked ?? 0) < 700) return;
    conn.asked = now;
    const at = int(m.at, 0, 1e5) ? m.at : 0, all = [...this.on.values()].filter(q => q !== p && q.show && !this.#apart(p, q)).map(q => this.#card(q, p));
    all.sort((a, b) => a.busy - b.busy || a.name.localeCompare(b.name, 'pt'));
    conn.send({ t: 'people', at, total: all.length, list: all.slice(at, at + RULES.page) });
  }
  async who(p, m, conn) {
    if (!this.quota.look.take(p.conta, this.now())) return conn.err('calma', 'Muitos pedidos seguidos. Espere um pouco.');
    const q = await this.#find(p, m.id), f = q && p.friends.get(q.conta), near = q && (conn.room?.players.some(x => x.conn?.me === q) || this.near(p, q));
    if (!q || !q.show && !near && !f && !p.blocks.has(q.conta)) return conn.send({ t: 'who', id: String(m.id ?? '').slice(0, 16), gone: true });
    const r = (await this.#run('SELECT g.wins, g.games, c.pack FROM gente g JOIN contas c ON c.id = g.conta WHERE g.conta = ?', q.conta)).rows[0], pack = r ? JSON.parse(r.pack) : {};
    const seen = q.conns.size > 0 && (q.show || near);       // escondido parece fora do ar, também para amigo
    const best = Object.entries(pack.best ?? {}).map(([k, [score, stars, pct]]) => ({ song: k.slice(0, -4), diff: +k.at(-3), lanes: +k.at(-1), score, stars, pct })).filter(b => songs.has(b.song) && b.score > 0);
    conn.send({ t: 'who', ...this.#card(q, p), busy: seen && this.#busy(q), online: seen, blocked: p.blocks.has(q.conta), wins: Number(r?.wins ?? 0), games: Number(r?.games ?? 0), got: Object.keys(pack.got ?? {}), best: best.sort((a, b) => b.score - a.score).slice(0, 6) });
  }

  /* ------------------------------------------------ amigos e bloqueio */

  async #pals(p, only) {
    if (!p) return;
    const ids = [...p.friends.keys(), ...p.blocks];
    const rows = ids.length ? (await this.#run(`SELECT conta, id, name, pic FROM gente WHERE conta IN (${ids.map(() => '?').join(',')})`, ...ids)).rows : [];
    const news = new Map((await this.#run('SELECT CASE WHEN m.a = ?1 THEN m.b ELSE m.a END AS other, COUNT(*) AS n FROM mensagens m JOIN amigos f ON f.a = m.a AND f.b = m.b WHERE (m.a = ?1 OR m.b = ?1) AND m.who <> ?1 AND m.at > ?2 AND m.n > CASE WHEN f.a = ?1 THEN f.read_a ELSE f.read_b END GROUP BY other', p.conta, this.now() - RULES.keep)).rows.map(r => [r.other, Number(r.n)]));
    const list = [], blocked = [];
    for (const r of rows) {
      const x = { id: r.id, name: r.name, pic: r.pic ?? undefined };
      if (p.blocks.has(r.conta)) { blocked.push(x); continue; }
      const q = this.on.get(r.conta), state = p.friends.get(r.conta), seen = state === 'yes' && !!q?.show;
      list.push({ ...x, state, online: seen, busy: seen && this.#busy(q), news: state === 'yes' ? news.get(r.conta) ?? 0 : 0 });
    }
    const m = { t: 'friends', list, blocked };
    if (only) only.send(m); else this.#tell(p, m);
  }
  /** Chegou, saiu, se escondeu: os amigos ligados ficam sabendo. */
  #news(p) { for (const [k, s] of p.friends) if (s === 'yes') for (const c of this.on.get(k)?.conns ?? []) c.send({ t: 'friend', id: p.id, online: p.show && p.conns.size > 0 }); }
  friends(p, m, conn) { if (this.quota.look.take(p.conta, this.now())) return this.#pals(p, conn); }

  async friend(p, m, conn) {
    const q = await this.#find(p, m.id), live = q && this.on.get(q.conta);
    if (!q || p.blocks.has(q.conta)) return conn.err('sumiu', 'Essa pessoa não está mais aqui.');
    const [a, b] = duo(p.conta, q.conta), was = p.friends.get(q.conta);
    if (m.on === true) {
      if (was === 'yes' || was === 'asked') return this.#pals(p, conn);
      if (was !== 'asks') {
        if (!this.quota.ask.take(p.conta, this.now())) return conn.err('calma', 'Muitos pedidos de amizade seguidos. Espere um pouco.');
        const n = Number((await this.#run('SELECT COUNT(*) AS n FROM amigos WHERE a = ?1 OR b = ?1', q.conta)).rows[0].n);
        if (p.friends.size >= RULES.friends || n >= RULES.friends) return conn.err('cheia', `A lista de amigos vai até ${RULES.friends}, e uma das duas está cheia.`);
        await this.#run('INSERT INTO amigos (a, b, who, ok, at) VALUES (?, ?, ?, 0, ?) ON CONFLICT (a, b) DO UPDATE SET ok = 1 WHERE amigos.who <> excluded.who', a, b, p.conta, this.now());
      } else await this.#run('UPDATE amigos SET ok = 1, at = ? WHERE a = ? AND b = ?', this.now(), a, b);
      const r = (await this.#run('SELECT who, ok FROM amigos WHERE a = ? AND b = ?', a, b)).rows[0];       // os dois podem ter pedido juntos
      if (!r) return;
      p.friends.set(q.conta, Number(r.ok) ? 'yes' : 'asked');
      live?.friends.set(p.conta, Number(r.ok) ? 'yes' : 'asks');
    } else {
      if (!was) return;
      await this.#run('DELETE FROM amigos WHERE a = ? AND b = ?', a, b);
      p.friends.delete(q.conta); live?.friends.delete(p.conta);
    }
    await this.#pals(p); await this.#pals(live);
  }
  async #block(p, q) {
    const [a, b] = duo(p.conta, q.conta), live = this.on.get(q.conta);
    await this.db.batch([{ sql: 'INSERT INTO bloqueios (conta, other, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', args: [p.conta, q.conta, this.now()] }, { sql: 'DELETE FROM amigos WHERE a = ? AND b = ?', args: [a, b] }], 'write');
    p.blocks.add(q.conta); p.friends.delete(q.conta);
    live?.shut.add(p.conta); live?.friends.delete(p.conta);
    for (const d of this.dares.values()) if (d.from === p && d.to === live || d.from === live && d.to === p) this.#close(d, 'saiu');
    this.fresh();
    await this.#pals(p); await this.#pals(live);
  }
  async block(p, m, conn) {
    const q = await this.#find(p, m.id);
    if (!q) return conn.err('sumiu', 'Essa pessoa não está mais aqui.');
    if (m.on === true) return this.#block(p, q);
    await this.#run('DELETE FROM bloqueios WHERE conta = ? AND other = ?', p.conta, q.conta);
    p.blocks.delete(q.conta); this.on.get(q.conta)?.shut.delete(p.conta); this.fresh();
    await this.#pals(p);
  }

  /* ------------------------------------------------ chat entre amigos */

  async chat(p, m, conn) {
    const q = await this.#find(p, m.id);
    if (!q || p.friends.get(q.conta) !== 'yes') return conn.err('amigo', 'A conversa particular é só entre amigos.');
    const [a, b] = duo(p.conta, q.conta), r = await this.#run('SELECT n, who, text, at FROM mensagens WHERE a = ? AND b = ? AND at > ? ORDER BY n DESC LIMIT ?', a, b, this.now() - RULES.keep, RULES.talk);
    conn.send({ t: 'chat', id: q.id, name: q.name, pic: q.pic, off: !q.chat, list: r.rows.reverse().map(x => ({ n: Number(x.n), me: x.who === p.conta, text: x.text, at: Number(x.at) })) });
    if (r.rows.length) await this.#read(p, q, Number(r.rows.at(-1).n));
  }
  #read(p, q, n) { const [a, b] = duo(p.conta, q.conta), side = a === p.conta ? 'read_a' : 'read_b'; return this.#run(`UPDATE amigos SET ${side} = ? WHERE a = ? AND b = ? AND ${side} < ?`, n, a, b, n); }
  async read(p, m) {
    const q = await this.#find(p, m.id);
    if (q && int(m.n, 1, Number.MAX_SAFE_INTEGER) && this.quota.look.take(p.conta, this.now())) await this.#read(p, q, m.n);
  }
  async say(p, m, conn) {
    const text = cleanText(m.text), now = this.now(), c = int(m.c, 0, 1e9) ? m.c : undefined, no = (code, why) => conn.send({ t: 'said', id: m.id, c, err: code, text: why });
    if (!text) return;
    const q = await this.#find(p, m.id);
    if (!q || p.friends.get(q.conta) !== 'yes') return no('amigo', 'A conversa particular é só entre amigos.');
    if (!p.chat) return no('chat', 'Seu chat está desligado.');
    if (!q.chat) return no('chat', `${q.name} desligou o chat.`);
    if (!this.quota.say.take(p.conta, now)) return no('calma', 'Muitas mensagens seguidas. Espere um pouco.');
    const [a, b] = duo(p.conta, q.conta), r = await this.#run('INSERT INTO mensagens (a, b, who, text, at) SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM amigos WHERE a = ? AND b = ? AND ok = 1)', a, b, p.conta, text, now, a, b);
    if (r.rowsAffected !== 1) return no('amigo', 'A conversa particular é só entre amigos.');
    const n = Number(r.lastInsertRowid);
    for (const x of p.conns) x.send({ t: 'said', id: q.id, n, me: true, text, at: now, ...x === conn && { c } });
    this.#tell(this.on.get(q.conta), { t: 'said', id: p.id, name: p.name, pic: p.pic, n, me: false, text, at: now });
    if (n % 10 === 0) await this.#run('DELETE FROM mensagens WHERE a = ?1 AND b = ?2 AND n <= (SELECT n FROM mensagens WHERE a = ?1 AND b = ?2 ORDER BY n DESC LIMIT 1 OFFSET ?3)', a, b, RULES.talk);
  }
  /** Denunciar bloqueia na hora e guarda uma cópia do que foi dito, para o dono ler. */
  async report(p, m, conn) {
    const q = await this.#find(p, m.id);
    if (!q) return conn.err('sumiu', 'Essa pessoa não está mais aqui.');
    if (this.quota.tell.take(p.conta, this.now())) {
      const [a, b] = duo(p.conta, q.conta), r = await this.#run('SELECT who, text, at FROM mensagens WHERE a = ? AND b = ? AND at > ? ORDER BY n DESC LIMIT 50', a, b, this.now() - RULES.keep);
      await this.#proof(p, q, 'conversa', r.rows.reverse().map(x => ({ by: x.who === p.conta ? 'quem denunciou' : 'denunciada', text: x.text, at: Number(x.at) })));
      const said = this.heard(conn);                     // na sala com essa pessoa: vai junto o que foi dito nela
      if (said.length && conn.room.players.some(x => x.conta === q.conta)) await this.#proof(p, q, 'sala', said);
    }
    await this.#block(p, q);
    conn.send({ t: 'reported', id: q.id });
  }
  /** Denúncia do que foi dito numa sala (papo.js) ou no Quintal, onde não há cópia do que se disse. q: o lugar da pessoa na sala, que pode não ter conta: aí fica só a cópia. */
  async told(conn, q, list, place = 'sala') {
    const p = conn.me, keep = this.quota.tell.take(p?.conta ?? conn.ip, this.now());
    if (keep) await this.#proof(p, q, place, list);
    if (p && q.conta && q.conta !== p.conta) await this.#block(p, q);
    return keep;
  }
  #proof(p, q, place, list) { return this.#run('INSERT INTO denuncias (at, sender, about, name, place, text) VALUES (?, ?, ?, ?, ?, ?)', this.now(), p?.id ?? null, q.id ?? null, q.name, place, JSON.stringify(list)); }

  /* ------------------------------------------------ desafio por pontos */

  #cancel(p) { const d = this.dares.get(p.conta); if (d) this.#close(d, 'saiu'); }
  #close(d, why) {
    clearTimeout(d.timer);
    if (this.dares.get(d.from.conta) === d) this.dares.delete(d.from.conta);
    d.conn.send({ t: 'dare-end', id: d.to.id, name: d.to.name, why });
    this.#tell(d.to, { t: 'dare-end', id: d.from.id, name: d.from.name, why });
  }
  async dare(p, m, conn) {
    const now = this.now();
    if (!songs.has(m.song) || !int(m.diff, 0, 3) || !LANES.includes(m.lanes)) return;
    if (conn.room || conn.cup || conn.week) return conn.err('ocupado', 'Saia da sala ou do torneio antes de desafiar alguém.');
    const q = await this.#find(p, m.id), f = q && p.friends.get(q.conta) === 'yes';
    if (!q || p.blocks.has(q.conta) || !q.conns.size || !q.show) return conn.err('sumiu', 'Essa pessoa não está mais ligada.');
    if (this.#busy(q)) return conn.err('ocupado', `${q.name} está tocando agora. Chame daqui a pouco.`);
    if (this.no.full(`${p.conta}/${q.conta}`, now)) return conn.err('calma', `${q.name} acabou de recusar. Espere uns minutos.`);
    if (!this.quota.dare.take(p.conta, now)) return conn.err('calma', 'Muitos desafios seguidos. Espere um pouco.');
    const back = this.dares.get(q.conta);
    if (back?.to === p && !back.conn.room) return this.#start(back, conn);       // os dois se chamaram: vale o de quem chamou primeiro
    this.#cancel(p);
    const d = { from: p, to: q, conn, set: { song: m.song, diff: m.diff, lanes: m.lanes } };
    d.timer = setTimeout(() => this.#close(d, 'demora'), RULES.dare);
    d.timer.unref();
    this.dares.set(p.conta, d);
    conn.send({ t: 'daring', id: q.id, name: q.name, ms: RULES.dare });
    for (const c of q.conns) if (this.#free(c)) c.send({ t: 'dared', id: p.id, name: p.name, pic: p.pic, friend: f, ...d.set, ms: RULES.dare });
  }
  async answer(p, m, conn) {
    const from = this.ids.get(m.id), d = from && this.dares.get(from.conta);
    if (!d || d.to !== p) return conn.send({ t: 'dare-end', id: String(m.id ?? '').slice(0, 16), why: 'demora' });
    if (m.on !== true) { this.no.add(`${from.conta}/${p.conta}`, this.now()); return this.#close(d, 'recusou'); }
    if (conn.room || conn.cup || conn.week) return conn.err('ocupado', 'Saia da sala ou do torneio antes de aceitar.');
    if (d.conn.me !== from || d.conn.room || d.conn.cup || d.conn.week) return this.#close(d, 'tocando');
    this.#start(d, conn);
  }
  undare(p) { const d = this.dares.get(p.conta); if (d) this.#close(d, 'desistiu'); }
  #start(d, conn) {
    clearTimeout(d.timer);
    this.dares.delete(d.from.conta);
    for (const c of d.to.conns) if (c !== conn) c.send({ t: 'dare-end', id: d.from.id, why: 'aceito' });
    this.#cancel(d.to);
    this.rooms.dare([d.conn, conn].map(c => ({ conn: c, name: c.me.name, pic: c.me.pic })), d.set, d.from.friends.get(d.to.conta) !== 'yes');
  }
  /** Fim de um desafio com música da casa, em que o servidor confere o placar. won: a conta de quem venceu, ou nulo no empate. */
  async score(contas, won) {
    if (contas.length !== 2 || contas.includes(undefined) || contas[0] === contas[1]) return;
    await this.db.batch(contas.map(c => ({ sql: 'UPDATE gente SET games = games + 1, wins = wins + ? WHERE conta = ?', args: [+(c === won), c] })), 'write');
  }

  /* ------------------------------------------------ a página das denúncias, só do dono */

  async desk(req, res) {
    const head = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' };
    if (req.method !== 'POST') { res.writeHead(200, { ...head, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'" }); return res.end(PAGE); }
    req.resume();
    const say = (n, o) => { res.writeHead(n, { ...head, 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (this.key.length < 16) return say(503, { err: 'Falta a chave DENUNCIAS_KEY no painel do Render.' });
    const ip = address(req);
    if (this.quota.door.full(ip, this.now())) return say(429, { err: 'Muitas tentativas. Espere uns minutos.' });
    const got = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
    if (!timingSafeEqual(Buffer.from(digest(got)), Buffer.from(digest(this.key)))) { this.quota.door.add(ip, this.now()); return say(403, { err: 'Essa chave não é a do painel.' }); }
    try {
      const r = await this.#run('SELECT at, sender, about, name, place, text FROM denuncias WHERE at > ? ORDER BY at DESC LIMIT 200', this.now() - RULES.proof);
      say(200, { list: r.rows.map(x => ({ at: Number(x.at), sender: x.sender, about: x.about, name: x.name, place: x.place, talk: JSON.parse(x.text) })) });
    } catch (e) { console.error('denúncias:', e?.code ?? e?.name); say(500, { err: 'O banco não respondeu. Tente de novo.' }); }
  }
}
const P = People.prototype, ACTS = { 'me-set': P.set, busy: P.busy, people: P.people, who: P.who, friends: P.friends, friend: P.friend, block: P.block, chat: P.chat, read: P.read, say: P.say, report: P.report, dare: P.dare, 'dare-back': P.answer, 'dare-off': P.undare };

const PAGE = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Denúncias do Guitarrêro</title>
<style>body{font:16px/1.5 system-ui;max-width:42rem;margin:0 auto;padding:1rem;background:#1b120c;color:#f3e6cf}input,button{font:inherit;padding:.6rem;border-radius:.4rem;border:1px solid #8a6a45;background:#2b1d13;color:inherit}article{border-top:1px solid #8a6a45;margin-top:1rem;padding-top:.5rem}p{margin:.2rem 0;overflow-wrap:anywhere}.d{color:#ffb36b}small{opacity:.75}</style>
<h1>Denúncias</h1><form><label>Chave (DENUNCIAS_KEY, no painel do Render)<br><input type="password" autocomplete="off" required></label> <button>Ver</button></form><p role="status"></p><main></main>
<script>const $=s=>document.querySelector(s),el=(t,x,c)=>{const e=document.createElement(t);e.textContent=x;if(c)e.className=c;return e},h=t=>new Date(t).toLocaleString('pt-BR');
$('form').onsubmit=async e=>{e.preventDefault();const s=$('[role=status]');s.textContent='Buscando...';$('main').replaceChildren();
try{const r=await fetch('/denuncias',{method:'POST',headers:{Authorization:'Bearer '+$('input').value.trim()}}),m=await r.json();if(!r.ok)throw Error(m.err);
s.textContent=m.list.length?m.list.length+' nos últimos 30 dias':'Nenhuma denúncia nos últimos 30 dias.';
$('main').append(...m.list.map(d=>{const a=el('article','');a.append(el('h2',d.name),el('small',h(d.at)+', '+d.place+(d.about?', número '+d.about:', sem conta')));if(!d.talk.length)a.append(el('p','Sem mensagens guardadas.'));
for(const t of d.talk){const own=t.by==='denunciada'||t.by===d.name;a.append(el('p',(own?d.name:t.by==='quem denunciou'?'Quem denunciou':t.by)+': '+t.text,own?'d':''))};return a}))}catch(x){s.textContent=x.message}}</script></html>`;
