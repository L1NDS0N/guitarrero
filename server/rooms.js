// Salas de duas pessoas. Cada aparelho julga os próprios toques; aqui passam o placar, os feitiços e a largada.
import { randomBytes, randomInt } from 'node:crypto';
import { SEATS, ALL, PACE, Log, feed } from './crowd.js';
import { songs, board, has, validResult, limit, card, cardLimit, LANES, LIST, int } from './songs.js';

const WORDS = ('FOGO SACI LOBO MULA LUAR BOTO IARA CUCA FOLE BODE GALO COCO XOTE ONCA TATU SAPO CIPO MATA RODA ' +
  'BRSA CAJU MILH PIPA REDE BICA VOVO FEBE LAJE JUCA ZECA CHAO POTE MITO GIBI CEIA TOCO FITA CORO SINO TREM').split(' ').filter(w => !['BRSA', 'MILH', 'FEBE'].includes(w));
const LETTERS = 'ABCDEFGHJKLMNPRSTUVXZ', MODES = ['dupla', 'duelo'], POWERS = ['breu', 'corda', 'susto'];
const PARTS = ['guitarra', 'baixo', 'bateria', 'teclado', 'voz'];      // os de web/js/band.js
const MAX_ROOMS = 500, SHOWN = 30;

export class Rooms {
  constructor({ grace = 20000, loadMs = 60000, countdown = 3500, saveScore = async () => null } = {}) {
    Object.assign(this, { grace, loadMs, countdown, saveScore, all: new Map(), seats: 0 });
  }

  #code() {
    const free = WORDS.filter(w => !this.all.has(w));
    if (free.length) return free[randomInt(free.length)];
    for (;;) {
      const c = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
      if (!this.all.has(c)) return c;
    }
  }

  create(conn, name, pic, v = 1, open = false, part) {
    if (this.all.size >= MAX_ROOMS) return conn.err('cheio', 'O quintal está lotado. Tente daqui a pouco.');
    const r = { code: this.#code(), id: randomBytes(6).toString('hex'), open, met: false, phase: 'sala', list: [{ id: songs.keys().next().value }], pos: 0, mode: 'dupla', lanes: 4, same: false, players: [], timer: null, seats: [], pump: null };
    this.all.set(r.code, r);
    this.#enter(r, conn, name, pic, v, part);
  }

  /** Salas esperando gente, para a lista. A privada aparece com cadeado e sem o código; a de versão antiga não sabe da lista e fica fora. */
  waiting() {
    return [...this.all.values()].filter(r => r.phase === 'sala' && r.players.length === 1 && r.players[0].conn && r.players[0].v > 1).reverse()
      .sort((a, b) => b.open - a.open).slice(0, SHOWN)
      .map(r => ({ ...r.open && { id: r.id }, open: r.open, name: r.players[0].name, pic: r.players[0].pic, song: songs.has(r.list[r.pos].id) ? r.list[r.pos].id : null, mode: r.mode, lanes: r.lanes, players: 1, max: 2 }));
  }
  /** Entra por um toque na lista: só sala pública. As duas pessoas podem não se conhecer, e a ligação direta espera o sim das duas. */
  meet(conn, name, pic, v, id, part) {
    const r = [...this.all.values()].find(q => q.id === id);
    if (!r?.open || r.phase !== 'sala' || r.players.length !== 1) return conn.err('foi', 'Essa sala já encheu ou fechou. Escolha outra.');
    r.met = true;
    this.#enter(r, conn, name, pic, v, part);
  }
  /** A ligação direta mostra o endereço de internet de cada um: entre desconhecidos, só com o sim dos dois. */
  linked(r) { return !r.met || r.players.every(p => p.near); }

  join(conn, name, code, key, pic, v = 1, part) {
    const r = this.all.get(String(code).toUpperCase());
    if (!r) return conn.err('sala', 'Não achei essa sala. Confira as quatro letras.');
    const old = key && r.players.find(p => p.key === key);
    if (old) {                                        // voltou depois de cair
      clearTimeout(old.gone);
      if (old.conn && old.conn !== conn) { old.conn.room = old.conn.player = null; old.conn.close(); }
      old.conn = conn;
      conn.room = r; conn.player = old;
      this.#update(r);
      return this.#count(r);
    }
    if (r.players.length >= 2) return conn.err('cheia', 'Essa sala já tem duas pessoas.');
    if (r.phase !== 'sala') return conn.err('tocando', 'A música já começou. Espere terminar.');
    this.#enter(r, conn, name, pic, v, part);
  }

  /** part: um instrumento, ou 'auto': guitarra para quem abre a sala, e quem entra fica com o baixo, ou com a guitarra se o baixo já tem dono. Sem ele, guitarra. */
  #enter(r, conn, name, pic, v, part) {
    if (part === 'auto') part = r.players[0] && r.players[0].part !== 'baixo' ? 'baixo' : 'guitarra';
    const p = { name, pic, wear: conn.wear, part: PARTS.includes(part) ? part : 'guitarra', v, near: false, key: randomBytes(12).toString('hex'), conn, diff: 1, ready: false, loaded: false, state: null, result: null, casts: 0, lastCast: 0, gone: null, have: [], total: 0 };
    r.players.push(p);
    if (r.lanes === 3 && !this.#three(r)) r.lanes = 4;
    conn.room = r; conn.player = p;
    this.#update(r);
  }

  #three(r) { return r.players.every(p => p.v > 1); }         // versão antiga não sabe desenhar 3 trilhas
  /** O que a pessoa toca nesta música: a escolha dela fica guardada para a próxima que tiver aquele instrumento. */
  #part(r, p) { const { id, file } = r.list[r.pos]; return !file && has(id, p.part) ? p.part : 'guitarra'; }
  #update(r) {
    if (r.same) for (const p of r.players) p.diff = r.players[0].diff;      // mesma dificuldade: vale a de quem manda na sala
    this.#show(r);
    r.players.forEach((p, i) => p.conn?.send({ t: 'room', room: r.code, you: i, key: p.key, phase: r.phase, song: r.list[r.pos].id, list: r.list, pos: r.pos, mode: r.mode, lanes: r.lanes, same: r.same, open: r.open, met: r.met, three: this.#three(r),
      players: r.players.map(q => ({ name: q.name, pic: q.pic, wear: q.wear, diff: q.diff, part: this.#part(r, q), ready: q.ready, near: q.near, online: !!q.conn, have: q.have, total: q.total })) }));
  }
  /** A música da vez: do projeto, ou a ficha de uma do Estúdio. */
  #now(r, p) {
    const c = r.list[r.pos], own = !!c.file;
    return { id: c.id, own, ms: own ? c.ms : songs.get(c.id).length_ms, top: p && (own ? cardLimit(c, p.diff, r.lanes) : limit(c.id, p.diff, r.lanes, this.#part(r, p))) };
  }
  #list(r, list, pos = 0) {
    r.list = list; r.pos = pos;
    for (const p of r.players) { p.have = p.have.filter(id => list.some(c => c.id === id)); p.total = 0; }
  }
  #other(r, p) { return r.players.find(q => q !== p); }

  drop(conn) {                                        // conexão caiu: guarda o lugar por um tempo
    this.#stand(conn);
    const { room: r, player: p } = conn;
    if (!r || p.conn !== conn) return;
    p.conn = null;
    p.ready = false;
    p.gone = setTimeout(() => this.#remove(r, p), this.grace);
    this.#update(r);
  }
  leave(conn) {
    this.#stand(conn);
    const { room: r, player: p } = conn;
    if (r) this.#remove(r, p);
  }
  #remove(r, p) {
    clearTimeout(p.gone);
    if (p.conn) p.conn.room = p.conn.player = null;
    r.players = r.players.filter(q => q !== p);
    if (!r.players.length) { clearTimeout(r.timer); this.all.delete(r.code); this.#clear(r, 'fim'); return; }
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

  /* ---------------------------------------------- plateia (crowd.js) */

  /** Aberta só se todo mundo que joga sabe dela e deixa: aplicativo antigo não tem como ver nem fechar. */
  #open(r) { return r.players.every(p => p.crowd === true); }
  watch(conn, code) {
    if ((conn.tries ??= 0) >= 5) return conn.close();         // adivinhar as quatro letras custa caro
    const r = this.all.get(String(code).toUpperCase());
    if (!r) { conn.tries++; return conn.err('sala', 'Não achei essa sala. Confira as quatro letras.'); }
    if (!this.#open(r)) return conn.tries++, conn.err('plateia', r.players.some(p => p.crowd === undefined) ? 'Alguém nessa sala está com uma versão antiga do jogo, sem plateia.' : 'A plateia dessa sala está fechada.');
    if (r.seats.length >= SEATS || this.seats >= ALL) return conn.err('lotada', 'A plateia está cheia. Tente daqui a pouco.');
    conn.seat = { room: r, at: new Map() };
    r.seats.push(conn); this.seats++;
    this.#show(r);
    this.#count(r);
    this.#feed(r);
  }
  /** Sai da plateia. */
  #stand(conn) {
    const r = conn.seat?.room;
    if (!r) return;
    conn.seat = null; this.seats--;
    r.seats = r.seats.filter(c => c !== conn);
    this.#show(r);
    this.#count(r);
  }
  #clear(r, why) {
    clearTimeout(r.pump); r.pump = null;
    for (const c of r.seats) { c.seat = null; this.seats--; c.send({ t: 'out', why }); }
    r.seats = [];
  }
  /** A sala vista de fora: sem código, sem chave e sem nada além do que está na tela. */
  #show(r) {
    if (!r.seats.length) return;
    const m = { t: 'seat', phase: r.phase, song: r.list[r.pos], mode: r.mode, lanes: r.lanes, n: r.seats.length, ...(r.phase === 'tocando' && { at: r.at }), players: r.players.map(p => ({ name: p.name, pic: p.pic, diff: p.diff, part: this.#part(r, p), online: !!p.conn })) };
    for (const c of r.seats) c.send(m);
  }
  /** Para quem joga: quantos assistem, se está aberta e qual evento a sala espera. Aplicativo antigo não recebe. */
  #count(r) { for (const p of r.players) this.#tell(r, p); }
  #tell(r, p) { if (p.crowd !== undefined) p.conn?.send({ t: 'crowd', n: r.seats.length, open: this.#open(r), on: p.crowd, next: p.log?.next ?? 0 }); }
  /** De vez em quando, depois do que é de quem joga; quem está com a ligação lenta recebe o resto na volta seguinte. */
  #pump(r) { r.pump ??= setTimeout(() => { r.pump = null; this.#feed(r); }, PACE); }
  #feed(r) {
    if (r.phase !== 'tocando') return;
    let late = false;
    for (const c of r.seats) late = !feed(c, r.players, r.at) || late;
    if (late) this.#pump(r);
  }
  #events(r, p, m) {
    if (r.phase !== 'tocando' || !p.log || !r.seats.length) return;
    const got = p.log.add(m, Date.now() - r.at), now = Date.now();
    if (got > 0) this.#pump(r);
    if (got < 0 && now - (p.told ?? 0) > 500) { p.told = now; this.#tell(r, p); }
  }

  /** Sinalização já conferida, só para a outra pessoa da sala. */
  relay(conn, m) { if (this.linked(conn.room)) this.#other(conn.room, conn.player)?.conn?.send(m); }

  handle(conn, m) {
    const { room: r, player: p } = conn;
    if (conn.seat) return;                            // da plateia não sai nada
    if (!r) return conn.err('fora', 'Você não está em uma sala.');
    switch (m.t) {
      case 'set':
        if (r.phase !== 'sala' || r.players[0] !== p) return;
        if (songs.has(m.song) && m.song !== r.list[r.pos].id) this.#list(r, [{ id: m.song }]);
        if (int(m.pos, 0, r.list.length - 1)) r.pos = m.pos;
        if (MODES.includes(m.mode)) r.mode = m.mode;
        if (LANES.includes(m.lanes) && (m.lanes !== 3 || this.#three(r))) r.lanes = m.lanes;
        if (typeof m.same === 'boolean') r.same = m.same;
        if (typeof m.open === 'boolean') {              // não muda a partida: ninguém precisa confirmar de novo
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
      case 'part':                                     // cada pessoa troca só o dela, e só ela confirma de novo
        if (r.phase !== 'sala' || !PARTS.includes(m.part)) return;
        p.part = m.part; p.ready = false;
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
        if (r.players.every(q => q.loaded)) this.#go(r);
        return;
      case 'state': return this.#state(r, p, m);
      case 'cast': return this.#cast(r, p, m);
      case 'end': return this.#end(r, p, m);
      case 'ev': return this.#events(r, p, m);
      case 'crowd':                                    // abre ou fecha a plateia; também é como o aplicativo diz que sabe dela
        p.crowd = m.on === true;
        if (!p.crowd) this.#clear(r, 'fechada');
        return this.#count(r);
    }
  }

  #load(r) {
    r.phase = 'carregando';
    r.left = null;
    r.team = 500;
    if (!this.#open(r)) this.#clear(r, 'fechada');      // chegou alguém com aplicativo antigo
    r.players.forEach((p, i) => { p.who = i; p.log = new Log(this.#now(r, p).top, r.lanes); });
    for (const c of r.seats) c.seat.at.clear();
    for (const p of r.players) Object.assign(p, { loaded: false, state: null, result: null, casts: 0, lastCast: 0, swing: 0 });
    this.#update(r);
    this.#count(r);
    for (const p of r.players) p.conn?.send({ t: 'load', song: r.list[r.pos].id, diff: p.diff, lanes: r.lanes, mode: r.mode, part: this.#part(r, p) });
    r.timer = setTimeout(() => {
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
    const { id, own, ms, top } = this.#now(r, p), where = { song: id, diff: p.diff, lanes: r.lanes, part: this.#part(r, p) }, failed = m.failed === true;
    if (!validResult(m, where, top) || (!failed && Date.now() < r.at + ms - 2500)) return p.conn?.err('placar', 'O placar não bate com a música.');
    p.result = { score: m.score, hits: m.hits, best: m.best, pct: Math.floor(m.hits * 100 / top.notes), failed };
    if (!own && !failed && r.mode === 'dupla') this.saveScore({ ...where, song: board(where), name: p.name, score: m.score, hits: m.hits, best: m.best }).catch(e => console.error('ranking:', e.message));
    if (r.mode === 'duelo' && failed) return this.#finish(r);
    if (r.players.every(q => q.result)) this.#finish(r);
  }

  #finish(r, teamFailed = false) {
    if (r.phase !== 'tocando') return;
    const all = [...r.players, ...(r.left ? [r.left] : [])];
    for (const c of r.seats) feed(c, all, r.at);
    const list = all.map(p => ({ name: p.name, pic: p.pic, wear: p.wear, part: this.#part(r, p), left: p === r.left, ...(p.result ?? { score: p.state?.score ?? 0, hits: null, best: null, pct: null, failed: false }) }));
    let winner = null;
    if (r.mode === 'duelo' && all.length === 2) {
      const lost = list.findIndex(p => p.left || p.failed);
      winner = lost >= 0 ? 1 - lost : list[0].score === list[1].score ? null : +(list[1].score > list[0].score);
    }
    for (const p of all) p.log = null;
    this.#lobby(r);
    all.forEach((p, i) => { p.total += list[i].score; });
    const more = !r.left && r.pos + 1 < r.list.length;     // saiu gente: a próxima fica para quem entrar
    if (more) r.pos++;
    for (const p of r.players) p.conn?.send({ t: 'result', more, total: r.list.length > 1 ? r.players.reduce((s, q) => s + q.total, 0) : null, mode: r.mode, players: list, winner: winner === null ? null : list[winner].name, you: all.indexOf(p), won: winner === null ? null : all[winner] === p, failed: teamFailed, team: list.reduce((s, q) => s + q.score, 0) });
    for (const c of r.seats) c.send({ t: 'final', at: r.at, mode: r.mode, players: list, win: winner, failed: teamFailed, more });
    this.#update(r);
  }

  close() { for (const r of this.all.values()) { clearTimeout(r.timer); clearTimeout(r.pump); for (const p of r.players) clearTimeout(p.gone); } }
}
