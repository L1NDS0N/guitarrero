// Salas de duas pessoas. Cada aparelho julga os próprios toques; aqui passam o placar, os feitiços e a largada.
import { randomBytes, randomInt } from 'node:crypto';
import { songs, validResult, limit, card, cardLimit, LANES, LIST, int } from './songs.js';

const WORDS = ('FOGO SACI LOBO MULA LUAR BOTO IARA CUCA FOLE BODE GALO COCO XOTE ONCA TATU SAPO CIPO MATA RODA ' +
  'BRSA CAJU MILH PIPA REDE BICA VOVO FEBE LAJE JUCA ZECA CHAO POTE MITO GIBI CEIA TOCO FITA CORO SINO TREM').split(' ').filter(w => !['BRSA', 'MILH', 'FEBE'].includes(w));
const LETTERS = 'ABCDEFGHJKLMNPRSTUVXZ', MODES = ['dupla', 'duelo'], POWERS = ['breu', 'corda', 'susto'];
const MAX_ROOMS = 500, SHOWN = 30;

/** Quatro letras que ainda não estão em uso no mapa. */
export function newCode(taken) {
  const free = WORDS.filter(w => !taken.has(w));
  if (free.length) return free[randomInt(free.length)];
  for (;;) {
    const c = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    if (!taken.has(c)) return c;
  }
}

export class Rooms {
  constructor({ grace = 20000, loadMs = 60000, countdown = 3500, saveScore = async () => null, saveDare = async () => {}, apart = () => false } = {}) {
    Object.assign(this, { grace, loadMs, countdown, saveScore, saveDare, apart, all: new Map() });
  }

  create(conn, name, pic, v = 1, open = false) {
    if (this.all.size >= MAX_ROOMS) return conn.err('cheio', 'O quintal está lotado. Tente daqui a pouco.');
    const r = { code: newCode(this.all), id: randomBytes(6).toString('hex'), open, met: false, phase: 'sala', list: [{ id: songs.keys().next().value }], pos: 0, mode: 'dupla', lanes: 4, same: false, players: [], timer: null };
    this.all.set(r.code, r);
    this.#enter(r, conn, name, pic, v);
  }

  /** Salas esperando gente, para a lista. A privada aparece com cadeado e sem o código; a de versão antiga não sabe da lista e fica fora. */
  waiting(conn) {
    return [...this.all.values()].filter(r => r.phase === 'sala' && r.players.length === 1 && r.players[0].conn && r.players[0].v > 1 && !this.apart(conn, r.players[0].conn)).reverse()
      .sort((a, b) => b.open - a.open).slice(0, SHOWN)
      .map(r => ({ ...r.open && { id: r.id }, open: r.open, name: r.players[0].name, pic: r.players[0].pic, song: songs.has(r.list[r.pos].id) ? r.list[r.pos].id : null, mode: r.mode, lanes: r.lanes, players: 1, max: 2 }));
  }
  /** Entra por um toque na lista: só sala pública. As duas pessoas podem não se conhecer, e a ligação direta espera o sim das duas. */
  meet(conn, name, pic, v, id) {
    const r = [...this.all.values()].find(q => q.id === id);
    if (!r?.open || r.phase !== 'sala' || r.players.length !== 1 || this.apart(conn, r.players[0].conn)) return conn.err('foi', 'Essa sala já encheu ou fechou. Escolha outra.');
    r.met = true;
    this.#enter(r, conn, name, pic, v);
  }
  /** A ligação direta mostra o endereço de internet de cada um: entre desconhecidos, só com o sim dos dois. */
  linked(r) { return !r.met || r.players.every(p => p.near); }

  join(conn, name, code, key, pic, v = 1) {
    const r = this.all.get(String(code).toUpperCase());
    if (!r) return conn.err('sala', 'Não achei essa sala. Confira as quatro letras.');
    const old = key && r.players.find(p => p.key === key);
    if (old) {                                        // voltou depois de cair
      clearTimeout(old.gone);
      if (old.conn && old.conn !== conn) { old.conn.room = old.conn.player = null; old.conn.close(); }
      old.conn = conn;
      conn.room = r; conn.player = old;
      this.#update(r);
      if (r.cup && r.phase === 'carregando' && !old.loaded) this.#send(r, old);      // caiu antes de receber a partida
      return;
    }
    if (r.players.length >= 2) return conn.err('cheia', 'Essa sala já tem duas pessoas.');
    if (r.phase !== 'sala') return conn.err('tocando', 'A música já começou. Espere terminar.');
    this.#enter(r, conn, name, pic, v);
  }

  #enter(r, conn, name, pic, v) {
    this.#seat(r, conn, name, pic, v);
    if (r.lanes === 3 && !this.#three(r)) r.lanes = 4;
    this.#update(r);
  }
  #seat(r, conn, name, pic, v, key = randomBytes(12).toString('hex')) {
    const p = { name, pic, v, conta: conn?.me?.conta, id: conn?.me?.show ? conn.me.id : undefined, near: false, key, conn, diff: 1, ready: false, loaded: false, state: null, result: null, casts: 0, lastCast: 0, gone: null, have: [], total: 0 };
    r.players.push(p);
    if (conn) { conn.room = r; conn.player = p; }
    return p;
  }

  /**
   * Partida de torneio (cup.js): duelo que já começa carregando, sem sala de espera, sem voz e sem ligação direta.
   * seats: [{ key, name, pic, conn }], conn nulo se a pessoa caiu. cup.loaded(): os dois carregaram; cup.done(key de quem venceu, { key: pontos }).
   */
  match(code, seats, { song, diff, lanes }, cup) {
    const r = { code, phase: 'sala', list: [{ id: song }], pos: 0, mode: 'duelo', lanes, same: false, players: [], timer: null, cup };
    this.all.set(code, r);
    for (const { conn, name, pic, key } of seats) {
      if (conn) this.leave(conn);
      const p = this.#seat(r, conn, name, pic, 2, key);
      p.diff = diff;
      if (!conn) p.gone = setTimeout(() => this.#remove(r, p), this.grace);
    }
    this.#load(r);
    return r;
  }
  /** Desafio por pontos (people.js): os dois já disseram sim, então a sala nasce carregando. Depois, é uma sala comum, em que o modo não muda. */
  dare(seats, { song, diff, lanes }, met) {
    const r = { code: newCode(this.all), id: randomBytes(6).toString('hex'), open: false, met, phase: 'sala', list: [{ id: song }], pos: 0, mode: 'desafio', lanes, same: true, players: [], timer: null };
    this.all.set(r.code, r);
    for (const { conn, name, pic } of seats) this.#seat(r, conn, name, pic, 2).diff = diff;
    this.#load(r);
  }
  /** Largada de uma partida de torneio, quando todas as da fase estão prontas. */
  go(r) { this.#go(r); }

  #three(r) { return r.players.every(p => p.v > 1); }         // versão antiga não sabe desenhar 3 trilhas

  #update(r) {
    if (r.same) for (const p of r.players) p.diff = r.players[0].diff;      // mesma dificuldade: vale a de quem manda na sala
    r.players.forEach((p, i) => p.conn?.send({ t: 'room', room: r.code, you: i, key: p.key, phase: r.phase, song: r.list[r.pos].id, list: r.list, pos: r.pos, mode: r.mode, lanes: r.lanes, same: r.same, open: r.open, met: r.met, three: this.#three(r), ...(r.cup && { cup: true }),
      players: r.players.map(q => ({ id: q.id, name: q.name, pic: q.pic, diff: q.diff, ready: q.ready, near: q.near, online: !!q.conn, have: q.have, total: q.total })) }));
  }
  /** A música da vez: do projeto, ou a ficha de uma do Estúdio. */
  #now(r, p) {
    const c = r.list[r.pos], own = !!c.file;
    return { id: c.id, own, ms: own ? c.ms : songs.get(c.id).length_ms, top: p && (own ? cardLimit(c, p.diff, r.lanes) : limit(c.id, p.diff, r.lanes)) };
  }
  #list(r, list, pos = 0) {
    r.list = list; r.pos = pos;
    for (const p of r.players) { p.have = p.have.filter(id => list.some(c => c.id === id)); p.total = 0; }
  }
  #other(r, p) { return r.players.find(q => q !== p); }

  drop(conn) {                                        // conexão caiu: guarda o lugar por um tempo
    const { room: r, player: p } = conn;
    if (!r || p.conn !== conn) return;
    p.conn = null;
    p.ready = false;
    p.gone = setTimeout(() => this.#remove(r, p), this.grace);
    this.#update(r);
  }
  leave(conn) {
    const { room: r, player: p } = conn;
    if (r) this.#remove(r, p);
  }
  #remove(r, p) {
    clearTimeout(p.gone);
    if (p.conn) p.conn.room = p.conn.player = null;
    r.players = r.players.filter(q => q !== p);
    if (r.cup) { r.left = p; return this.#finish(r); }
    if (!r.players.length) { clearTimeout(r.timer); this.all.delete(r.code); return; }
    r.met = false; r.players[0].near = false;
    r.players[0].conn?.send({ t: 'left', name: p.name });
    if (r.phase === 'carregando') this.#lobby(r);
    else if (r.phase === 'tocando') { r.left = p; this.#finish(r); }
    this.#update(r);
  }

  #lobby(r) {
    clearTimeout(r.timer);
    r.phase = 'sala';
    for (const p of r.players) p.ready = p.loaded = false;
  }

  /** Sinalização já conferida, só para a outra pessoa da sala. */
  relay(conn, m) { if (this.linked(conn.room)) this.#other(conn.room, conn.player)?.conn?.send(m); }

  handle(conn, m) {
    const { room: r, player: p } = conn;
    if (!r) return conn.err('fora', 'Você não está em uma sala.');
    switch (m.t) {
      case 'set':
        if (r.phase !== 'sala' || r.players[0] !== p) return;
        if (songs.has(m.song) && m.song !== r.list[r.pos].id) this.#list(r, [{ id: m.song }]);
        if (int(m.pos, 0, r.list.length - 1)) r.pos = m.pos;
        if (MODES.includes(m.mode) && r.mode !== 'desafio') r.mode = m.mode;
        if (LANES.includes(m.lanes) && (m.lanes !== 3 || this.#three(r))) r.lanes = m.lanes;
        if (typeof m.same === 'boolean' && r.mode !== 'desafio') r.same = m.same;
        if (typeof m.open === 'boolean' && r.mode !== 'desafio') {              // não muda a partida: ninguém precisa confirmar de novo
          r.open = m.open;
          if (Object.keys(m).length === 2) return this.#update(r);
        }
        for (const q of r.players) q.ready = false;   // mudou o combinado: todo mundo confirma de novo
        return this.#update(r);
      case 'list': {                                   // o bloco: até LIST músicas, na ordem de tocar
        if (r.phase !== 'sala' || r.players[0] !== p || !Array.isArray(m.list) || !int(m.list.length, 1, LIST)) return;
        const list = m.list.map(card);
        if (list.includes(null) || new Set(list.map(c => c.id)).size !== list.length) return conn.err('bloco', 'Essa música não pode entrar no bloco.');
        this.#list(r, list, r.list.length > 1 ? Math.max(0, list.findIndex(c => c.id === r.list[r.pos].id)) : 0);
        for (const q of r.players) q.ready = false;
        return this.#update(r);
      }
      case 'suggest': {
        const c = card(m.song), other = this.#other(r, p);
        if (r.phase !== 'sala' || !c || r.players[0] === p || Date.now() - (p.asked ?? 0) < 1000) return;
        p.asked = Date.now();
        return other?.conn?.send({ t: 'suggest', song: c, name: p.name });
      }
      case 'have':                                     // o que já está no aparelho, para o envio e a largada; vale também durante a partida
        if (!Array.isArray(m.ids) || m.ids.length > LIST) return;
        p.have = r.list.filter(c => c.file && m.ids.includes(c.id)).map(c => c.id);
        return this.#update(r);
      case 'near':                                     // aceita a ligação direta com quem entrou pela lista
        p.near = m.on === true;
        return this.#update(r);
      case 'diff':
        if (r.phase !== 'sala' || !int(m.diff, 0, 3) || r.same && r.players[0] !== p) return;
        p.diff = m.diff; p.ready = false;
        if (r.same) for (const q of r.players) q.ready = false;
        return this.#update(r);
      case 'ready':
        if (r.phase !== 'sala') return;
        if (m.on === true && this.#now(r).own && !r.players.every(q => q.have.includes(r.list[r.pos].id))) return conn.err('falta', 'A música ainda não está nos dois aparelhos.');
        p.ready = m.on === true;
        this.#update(r);
        if (r.players.length === 2 && r.players.every(q => q.ready && q.conn)) this.#load(r);
        return;
      case 'loaded':
        if (r.phase !== 'carregando') return;
        p.loaded = true;
        if (!r.players.every(q => q.loaded)) return;
        if (!r.cup) return this.#go(r);
        clearTimeout(r.timer);
        return r.cup.loaded();
      case 'state': return this.#state(r, p, m);
      case 'cast': return this.#cast(r, p, m);
      case 'end': return this.#end(r, p, m);
    }
  }

  #send(r, p) { p.conn?.send({ t: 'load', song: r.list[r.pos].id, diff: p.diff, lanes: r.lanes, mode: r.mode }); }
  #load(r) {
    r.phase = 'carregando';
    r.left = null;
    r.team = 500;
    for (const p of r.players) Object.assign(p, { loaded: false, state: null, result: null, casts: 0, lastCast: 0, swing: 0 });
    this.#update(r);
    for (const p of r.players) this.#send(r, p);
    r.timer = setTimeout(() => {
      if (r.cup) return this.#remove(r, r.players.find(p => !p.loaded));       // quem não carregou a tempo perde a vez
      this.#lobby(r);
      for (const p of r.players) p.conn?.err('demora', 'A música demorou demais para carregar em um dos aparelhos.');
      this.#update(r);
    }, this.loadMs);
  }
  #go(r) {
    clearTimeout(r.timer);
    r.phase = 'tocando';
    r.at = Date.now() + this.countdown;
    this.#update(r);
    for (const p of r.players) p.conn?.send({ t: 'go', at: r.at });
    r.timer = setTimeout(() => this.#finish(r), this.countdown + this.#now(r).ms + 15000);
  }

  #state(r, p, m) {
    if (r.phase !== 'tocando' || p.result) return;
    const { top } = this.#now(r, p);
    if (!int(m.score, 0, top.score) || !int(m.combo, 0, top.notes) || !int(m.mult, 1, top.mult) || !int(m.rock, 0, 1000) || !Number.isFinite(m.swing)) return;
    p.state = { score: m.score, combo: m.combo, mult: m.mult, rock: m.rock };
    const mark = int(m.n, 0, 1e6) && int(m.at, -10000, 1e7) ? { n: m.n, at: m.at } : {};      // ordem e tempo da música, iguais aos da ligação direta
    if (r.mode === 'dupla') {                         // um ponteiro só para a dupla
      r.team = Math.min(1000, Math.max(0, r.team + Math.min(500, Math.max(-500, m.swing - p.swing))));
      p.swing = m.swing;
      p.conn?.send({ t: 'team', rock: Math.round(r.team) });
    }
    this.#other(r, p)?.conn?.send({ t: 'state', ...p.state, ...mark, ...(r.mode === 'dupla' && { team: Math.round(r.team) }) });
    if (r.mode === 'dupla' && r.team <= 0) this.#finish(r, true);
  }

  #cast(r, p, m) {
    if (r.phase !== 'tocando' || r.mode !== 'duelo' || p.result || !POWERS.includes(m.power)) return;
    const now = Date.now();
    if (now - p.lastCast < 400 || ++p.casts > 40) return;
    p.lastCast = now;
    this.#other(r, p)?.conn?.send({ t: 'hurt', power: m.power });
  }

  #end(r, p, m) {
    if (r.phase !== 'tocando' || p.result) return;
    const { id, own, ms, top } = this.#now(r, p), where = { song: id, diff: p.diff, lanes: r.lanes }, failed = m.failed === true;
    if (!validResult(m, where, top) || (!failed && Date.now() < r.at + ms - 2500)) return p.conn?.err('placar', 'O placar não bate com a música.');
    p.result = { score: m.score, hits: m.hits, best: m.best, pct: Math.floor(m.hits * 100 / top.notes), failed };
    if (!own && !failed && r.mode === 'dupla') this.saveScore({ ...where, name: p.name, score: m.score, hits: m.hits, best: m.best }).catch(e => console.error('ranking:', e.message));
    if (r.mode === 'duelo' && failed) return this.#finish(r);
    if (r.players.every(q => q.result)) this.#finish(r);
  }

  #finish(r, teamFailed = false) {
    if (r.phase !== 'tocando' && !r.cup) return;
    const all = [...r.players, ...(r.left ? [r.left] : [])];
    const list = all.map(p => ({ name: p.name, pic: p.pic, left: p === r.left, ...(p.result ?? { score: p.state?.score ?? 0, hits: null, best: null, pct: null, failed: false }) }));
    let winner = null;
    if (r.mode !== 'dupla' && all.length === 2) {          // no desafio quem deixou o fogo apagar fica com os pontos que fez
      const lost = list.findIndex(p => p.left || p.failed && r.mode === 'duelo');
      winner = lost >= 0 ? 1 - lost : list[0].score === list[1].score ? null : +(list[1].score > list[0].score);
    }
    if (r.cup) return this.#close(r, all, list, winner);
    if (r.mode === 'desafio' && all.length === 2 && !this.#now(r).own) this.saveDare(all.map(p => p.conta), winner === null ? null : all[winner].conta).catch(e => console.error('desafio:', e.message));
    this.#lobby(r);
    all.forEach((p, i) => { p.total += list[i].score; });
    const more = !r.left && r.pos + 1 < r.list.length;     // saiu gente: a próxima fica para quem entrar
    if (more) r.pos++;
    for (const p of r.players) p.conn?.send({ t: 'result', more, total: r.list.length > 1 ? r.players.reduce((s, q) => s + q.total, 0) : null, mode: r.mode, players: list, winner: winner === null ? null : list[winner].name, you: all.indexOf(p), won: winner === null ? null : all[winner] === p, failed: teamFailed, team: list.reduce((s, q) => s + q.score, 0) });
    this.#update(r);
  }

  /** Fim da partida de torneio: alguém tem de passar. No empate, quem errou menos; depois, a maior sequência; depois, sorteio. */
  #close(r, all, list, winner) {
    const tie = winner === null;
    winner ??= +((list[1].hits ?? 0) - (list[0].hits ?? 0) || (list[1].best ?? 0) - (list[0].best ?? 0) || randomInt(2) - 0.5) > 0 ? 1 : 0;
    clearTimeout(r.timer);
    this.all.delete(r.code);
    for (const p of all) { clearTimeout(p.gone); if (p.conn) p.conn.room = p.conn.player = null; }
    all.forEach((p, i) => p.conn?.send({ t: 'result', cup: true, tie, more: false, total: null, mode: r.mode, players: list, winner: list[winner].name, you: i, won: i === winner, failed: false, team: 0 }));
    r.cup.done(all[winner].key, Object.fromEntries(all.map((p, i) => [p.key, list[i].score])));
  }

  close() { for (const r of this.all.values()) { clearTimeout(r.timer); for (const p of r.players) clearTimeout(p.gone); } }
}
