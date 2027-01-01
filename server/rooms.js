// Salas de 2 a 8 pessoas. Cada aparelho julga os próprios toques; aqui passam o placar, os feitiços e a largada.
import { randomBytes, randomInt } from 'node:crypto';
import { Quota } from './accounts.js';
import { SEATS, ALL, PACE, CHEERS, CALM, SUM, Log, feed } from './crowd.js';
import { EVERY, clean as meme } from './memes.js';
import { songs, board, has, validResult, limit, card, cardLimit, sung, sungLimit, LANES, LIST, int } from './songs.js';

const LETTERS = 'ABCDEFGHJKLMNPRSTUVXZ', MODES = ['dupla', 'duelo'], POWERS = ['breu', 'corda', 'susto'];
const PARTS = ['guitarra', 'baixo', 'bateria', 'teclado', 'voz'];      // os de web/js/band.js
const MAX_ROOMS = 500, SHOWN = 30, SIZES = [2, 3, 4, 6, 8], ARROWS = ['cada', 'com', 'sem'], WAYS = ['toque', 'manche', 'outro', 'mao'], HANDS = ['cada', 'dedos', 'mao'], TOLD = 200;      // TOLD: de quantos em quantos ms sai o placar da turma

/** Quatro letras sorteadas, que ainda não estão em uso no mapa. */
export function newCode(taken) {
  for (;;) {
    const c = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    if (!taken.has(c)) return c;
  }
}

export class Rooms {
  constructor({ grace = 20000, loadMs = 60000, countdown = 3500, wrong = 15, wrongAll = 30, saveScore = async () => null, saveDare = async () => {}, apart = () => false } = {}) {
    Object.assign(this, { grace, loadMs, countdown, saveScore, saveDare, apart, all: new Map(), seats: 0, wrong: new Quota(wrong, 600e3), wrongAll: new Quota(wrongAll, 60e3) });
  }

  /** Códigos errados, de sala e de torneio: tantos por endereço em 10 minutos, e tantos por minuto somando todo mundo. */
  barred(conn, code = 'calma', text = 'Muitos códigos errados. Espere uns minutos e tente de novo.') { return (this.wrong.full(conn.ip) || this.wrongAll.full('')) && (conn.err(code, text), true); }
  miss(conn) { this.wrong.add(conn.ip); this.wrongAll.add(''); }

  /** Sala nova: a de sempre, a do torneio e a do desafio só mudam o que passam aqui. */
  #fresh(o) {
    const r = { code: o.code ?? newCode(this.all), id: randomBytes(6).toString('hex'), open: false, met: false, next: 0, size: 2, arrows: 'cada', hands: 'cada', hear: false, phase: 'sala', list: [{ id: songs.keys().next().value }], pos: 0, mode: 'dupla', lanes: 4, same: false, players: [], timer: null, seats: [], pump: null, cheers: null, ...o };
    this.all.set(r.code, r);
    return r;
  }
  create(conn, name, pic, v = 1, open = false, part) {
    if (this.all.size >= MAX_ROOMS) return conn.err('cheio', 'O quintal está lotado. Tente daqui a pouco.');
    const r = this.#fresh({ open });
    this.#enter(r, conn, name, pic, v, part);
  }

  /** Salas esperando gente, para a lista. A privada aparece com cadeado e sem o código; a de versão antiga não sabe da lista e fica fora. */
  waiting(conn) {
    return [...this.all.values()].filter(r => r.phase === 'sala' && r.players.length < r.size && r.players[0].conn && r.players[0].v > 1 && !this.#apart(r, conn)).reverse()
      .sort((a, b) => b.open - a.open).slice(0, SHOWN)
      .map(r => ({ ...r.open && { id: r.id }, open: r.open, name: r.players[0].name, pic: r.players[0].pic, song: songs.has(r.list[r.pos].id) ? r.list[r.pos].id : null, mode: r.mode, lanes: r.lanes, players: r.players.length, max: r.size }));
  }
  /** Salas em jogo, para assistir: só a pública, com a plateia aberta pelos dois e com lugar. O id não é o código. */
  playing(conn) {
    return [...this.all.values()].filter(r => r.open && r.phase !== 'sala' && r.players.some(p => p.conn) && r.seats.length < SEATS && this.#open(r) && !this.#apart(r, conn)).reverse().slice(0, SHOWN)
      .map(r => ({ id: r.id, song: songs.has(r.list[r.pos].id) ? r.list[r.pos].id : null, mode: r.mode, lanes: r.lanes, n: r.seats.length, players: r.players.map(p => ({ name: p.name, pic: p.pic })) }));
  }
  #apart(r, conn) { return r.players.some(p => this.apart(conn, p.conn)); }      // quem bloqueou ou foi bloqueado
  /** Entra por um toque na lista: só sala pública. As duas pessoas podem não se conhecer, e a ligação direta espera o sim das duas. */
  meet(conn, name, pic, v, id, part) {
    const r = [...this.all.values()].find(q => q.id === id);
    if (!r?.open || r.phase !== 'sala' || r.players.length >= r.size || this.#apart(r, conn)) return conn.err('foi', 'Essa sala já encheu ou fechou. Escolha outra.');
    if (!this.#fits(r, conn, v)) return;
    r.met = true;
    this.#enter(r, conn, name, pic, v, part);
  }
  #fits(r, conn, v) { return r.size === 2 || v > 2 || conn.err('versao', 'Esta sala é para mais de duas pessoas. Atualize o jogo para entrar.'); }
  /** A ligação direta é de um para um, e mostra o endereço de internet: em sala maior não abre, e entre desconhecidos só com o sim dos dois. */
  linked(r, p, q) { return !r.cup && (!r.met || p.near && q.near); }      // de duas em duas: na sala grande, quem aceitou se liga a quem aceitou
  /** Há com quem se ligar? A credencial custa, e só sai para quem vai usá-la. */
  mates(conn) { const { room: r, player: p } = conn; return r?.players.filter(q => q !== p && this.linked(r, p, q)).length ?? 0; }

  join(conn, name, code, key, pic, v = 1, part) {
    const r = this.all.get(String(code).toUpperCase()), old = key && r?.players.find(p => p.key === key);
    const gone = ['sala', 'Não achei essa sala. Confira as quatro letras.'];
    if (!old && !r?.open && this.barred(conn, ...key ? gone : [])) return;       // quem caiu volta sempre, pela chave; se a sala dele acabou, só este aviso o tira da partida
    if (!r) { this.miss(conn); return conn.err(...gone); }
    if (old) {                                        // voltou depois de cair
      clearTimeout(old.gone);
      if (old.conn && old.conn !== conn) { old.conn.room = old.conn.player = null; old.conn.close(); }
      old.conn = conn;
      conn.room = r; conn.player = old;
      this.#update(r);
      if (r.cup && r.phase === 'carregando' && !old.loaded) this.#send(r, old);      // caiu antes de receber a partida
      return this.#count(r);
    }
    if (r.players.length >= r.size) return conn.err('cheia', r.size === 2 ? 'Essa sala já tem duas pessoas.' : 'Essa sala já está cheia.');
    if (r.phase !== 'sala') return conn.err('tocando', 'A música já começou. Espere terminar.');
    if (!this.#fits(r, conn, v)) return;
    this.#enter(r, conn, name, pic, v, part);
  }

  /** part: um instrumento, ou 'auto': guitarra para quem abre a sala, e quem entra fica com o que tem menos gente, guitarra ou baixo. Sem ele, guitarra. */
  #enter(r, conn, name, pic, v, part) {
    if (part === 'auto') part = r.players.filter(q => q.part === 'baixo').length * 2 < r.players.length ? 'baixo' : 'guitarra';
    this.#seat(r, conn, name, pic, v, part);
    if (r.lanes === 3 && !this.#three(r)) r.lanes = 4;
    this.#update(r);
  }
  #seat(r, conn, name, pic, v, part, key = randomBytes(12).toString('hex')) {
    const p = { n: r.next++, name, pic, conta: conn?.me?.conta, id: conn?.me?.show ? conn.me.id : undefined, wear: conn?.wear, part: PARTS.includes(part) ? part : 'guitarra', v, near: false, way: null, key, conn, diff: 1, ready: false, loaded: false, state: null, result: null, casts: 0, lastCast: 0, gone: null, have: [], total: 0, view: false, seen: new Map() };
    r.players.push(p);
    if (conn) { conn.room = r; conn.player = p; }
    return p;
  }

  /**
   * Partida de torneio (cup.js): duelo que já começa carregando, sem sala de espera, sem voz e sem ligação direta.
   * seats: [{ key, name, pic, conn }], conn nulo se a pessoa caiu. cup.loaded(): os dois carregaram; cup.done(key de quem venceu, { key: pontos }).
   */
  match(code, seats, { song, diff, lanes }, cup) {
    const r = this.#fresh({ code, id: undefined, open: undefined, met: undefined, hands: 'dedos', list: [{ id: song }], mode: 'duelo', lanes, cup });
    for (const { conn, name, pic, key } of seats) {
      if (conn) this.leave(conn);
      const p = this.#seat(r, conn, name, pic, 2, 'guitarra', key);
      p.diff = diff;
      if (!conn) p.gone = setTimeout(() => this.#remove(r, p), this.grace);
    }
    this.#load(r);
    return r;
  }
  /** Desafio por pontos (people.js): os dois já disseram sim, então a sala nasce carregando. Depois, é uma sala comum, em que o modo não muda. */
  dare(seats, { song, diff, lanes }, met) {
    const r = this.#fresh({ met, list: [{ id: song }], mode: 'desafio', lanes, same: true });
    for (const { conn, name, pic } of seats) this.#seat(r, conn, name, pic, 2).diff = diff;
    this.#load(r);
  }
  /** Largada de uma partida de torneio, quando todas as da fase estão prontas. */
  go(r) { this.#go(r); }

  #three(r) { return r.players.every(p => p.v > 1); }         // versão antiga não sabe desenhar 3 trilhas
  #sizes(r) { return r.mode === 'desafio' ? [2] : SIZES.filter(n => n === 2 ? r.players.length < 3 : n >= r.players.length && r.players.every(p => p.v > 2)); }      // versão antiga só conhece sala de duas
  /** O que a pessoa toca nesta música: a escolha dela fica guardada para a próxima que tiver aquele instrumento. */
  #part(r, p) { const c = r.list[r.pos], { id, file } = c; return p.part === 'voz' && sung(c) ? 'voz' : !file && has(id, p.part) ? p.part : 'guitarra'; }
  #update(r) {
    if (r.same) for (const p of r.players) p.diff = r.players[0].diff;      // mesma dificuldade: vale a de quem manda na sala
    this.#show(r);
    r.players.forEach((p, i) => p.conn?.send({ t: 'room', room: r.code, you: i, key: p.key, phase: r.phase, song: r.list[r.pos].id, list: r.list, pos: r.pos, mode: r.mode, lanes: r.lanes, same: r.same, open: r.open, met: r.met, size: r.size, arrows: r.arrows, hands: r.hands, hear: r.hear, sizes: this.#sizes(r), three: this.#three(r), ...(r.cup && { cup: true }),
      players: r.players.map(q => ({ n: q.n, id: q.id, name: q.name, pic: q.pic, wear: q.wear, diff: q.diff, part: this.#part(r, q), lag: q.lag, ready: q.ready, near: q.near, way: q.way, online: !!q.conn, have: q.have, total: q.total })) }));
  }
  /** A música da vez: do projeto, ou a ficha de uma do Estúdio. */
  #now(r, p) {
    const c = r.list[r.pos], own = !!c.file;
    return { id: c.id, own, ms: own ? c.ms : songs.get(c.id).length_ms, top: p && (this.#part(r, p) === 'voz' ? sungLimit(sung(c)) : own ? cardLimit(c, p.diff, r.lanes) : limit(c.id, p.diff, r.lanes, this.#part(r, p))) };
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
    if (r.cup) { r.left.push(p); return this.#finish(r); }
    if (!r.players.length) { clearTimeout(r.timer); this.all.delete(r.code); this.#clear(r, 'fim'); return; }
    for (const q of r.players) q.near = false;
    if (r.players.length === 1) r.met = false;
    for (const q of r.players) q.conn?.send({ t: 'left', name: p.name });
    if (r.phase === 'carregando') this.#lobby(r);
    else if (r.phase === 'tocando') { r.left.push(p); if (!this.#over(r)) this.#crowd(r); }
    this.#update(r);
  }

  #lobby(r) {
    clearTimeout(r.timer);
    r.phase = 'sala';
    for (const p of r.players) p.ready = p.loaded = false;
  }

  /* ---------------------------------------------- plateia (crowd.js) */

  /** Aberta só se todo mundo que joga sabe dela e deixa: aplicativo antigo não tem como ver nem fechar. */
  #open(r) { return r.size === 2 && !r.cup && r.players.every(p => p.crowd === true && this.#part(r, p) !== 'voz'); }      // quem canta não anota a partida para a plateia
  /** Assiste por um toque na lista: só enquanto a sala for pública. */
  look(conn, id) {
    const r = [...this.all.values()].find(q => q.id === id);
    if (!r?.open || !this.#open(r) || this.#apart(r, conn)) return conn.err('foi', 'Essa partida acabou ou fechou a plateia. Escolha outra.');
    this.#sit(r, conn);
  }
  watch(conn, code) {
    if ((conn.tries ??= 0) >= 5) return conn.close();         // adivinhar as quatro letras custa caro
    if (this.barred(conn)) return;
    const r = this.all.get(String(code).toUpperCase());
    if (!r || this.#apart(r, conn)) { conn.tries++; this.miss(conn); return conn.err('sala', 'Não achei essa sala. Confira as quatro letras.'); }       // quem foi bloqueado também não assiste
    if (!this.#open(r)) return conn.tries++, conn.err('plateia', r.size > 2 ? 'A plateia é só de sala para duas pessoas.' : r.players.some(p => p.crowd === undefined) ? 'Alguém nessa sala está com uma versão antiga do jogo, sem plateia.' : 'A plateia dessa sala está fechada.');
    this.#sit(r, conn);
  }
  #sit(r, conn) {
    if (r.seats.length >= SEATS || this.seats >= ALL) return conn.err('lotada', 'A plateia está cheia. Tente daqui a pouco.');
    conn.bench = { room: r, at: new Map() };
    r.seats.push(conn); this.seats++;
    this.#show(r);
    this.#count(r);
    this.#feed(r);
  }
  /** Sai da plateia. */
  #stand(conn) {
    const r = conn.bench?.room;
    if (!r) return;
    conn.bench = null; this.seats--;
    r.seats = r.seats.filter(c => c !== conn);
    this.#show(r);
    this.#count(r);
  }
  #clear(r, why) {
    clearTimeout(r.pump); r.pump = null;
    clearTimeout(r.cheers?.timer); r.cheers = null;
    for (const c of r.seats) { c.bench = null; this.seats--; c.send({ t: 'out', why }); }
    r.seats = [];
  }
  /** Reação de quem assiste, sem nome: a sala junta as que chegam perto e manda uma conta só, a quem joga e à plateia. Aplicativo antigo não recebe. */
  #cheer(conn, k) {
    const { room: r } = conn.bench, i = CHEERS.indexOf(k), now = Date.now();
    if (i < 0 || now - (conn.cheered ?? 0) < CALM) return;
    conn.cheered = now;
    r.cheers ??= { n: CHEERS.map(() => 0), timer: setTimeout(() => {
      const { n } = r.cheers;
      r.cheers = null;
      for (const c of [...r.players.filter(p => p.crowd !== undefined).map(p => p.conn), ...r.seats]) c?.send({ t: 'cheer', n });
    }, SUM) };
    r.cheers.n[i]++;
  }
  /** A sala vista de fora: sem código, sem chave e sem nada além do que está na tela. */
  #show(r) {
    if (!r.seats.length) return;
    const m = { t: 'seat', phase: r.phase, song: r.list[r.pos], mode: r.mode, lanes: r.lanes, n: r.seats.length, cheer: true, ...(r.phase === 'tocando' && { at: r.at }), players: r.players.map(p => ({ name: p.name, pic: p.pic, diff: p.diff, part: this.#part(r, p), online: !!p.conn })) };
    for (const c of r.seats) c.send(m);
  }
  /** Para quem joga: quantos assistem, se está aberta e qual evento a sala espera. Aplicativo antigo não recebe. */
  #count(r) { for (const p of r.players) this.#tell(r, p); }
  #tell(r, p) { if (p.crowd !== undefined) p.conn?.send({ t: 'stands', n: r.seats.length, open: this.#open(r), on: p.crowd, next: p.log?.next ?? 0, view: this.#seen(r, p) }); }
  /** A outra pessoa da sala quer ver a esteira desta. Vale mesmo com a plateia fechada: é só para quem joga junto. */
  #seen(r, p) { return r.size === 2 && this.#part(r, p) !== 'voz' && !!this.#other(r, p)?.view; }
  /** Entrega à pessoa p, na hora, o que falta da partida da outra. */
  #peer(r, p) { const q = r.size === 2 && this.#other(r, p); if (q && p.view && p.conn && r.phase === 'tocando') feed(p.conn, [q], r.at, p.seen); }
  /** De vez em quando, depois do que é de quem joga; quem está com a ligação lenta recebe o resto na volta seguinte. */
  #pump(r) { r.pump ??= setTimeout(() => { r.pump = null; this.#feed(r); }, PACE); }
  #feed(r) {
    if (r.phase !== 'tocando') return;
    let late = false;
    for (const c of r.seats) late = !feed(c, r.players, r.at) || late;
    if (late) this.#pump(r);
  }
  #events(r, p, m) {
    if (r.phase !== 'tocando' || !p.log || !r.seats.length && !this.#seen(r, p)) return;
    const got = p.log.add(m, Date.now() - r.at), now = Date.now();
    if (got > 0) { if (r.seats.length) this.#pump(r); for (const q of r.players) if (q !== p) this.#peer(r, q); }
    if (got < 0 && now - (p.told ?? 0) > 500) { p.told = now; this.#tell(r, p); }
  }

  /** Sinalização já conferida, só para uma pessoa da mesma sala: a outra, na de duas; nas maiores, a do número to, que recebe em from o de quem mandou. */
  relay(conn, m, to) {
    const { room: r, player: p } = conn, q = r.size === 2 ? this.#other(r, p) : r.players.find(x => x !== p && x.n === to);
    if (q && this.linked(r, p, q)) q.conn?.send(r.size === 2 ? m : { ...m, from: p.n });
  }

  handle(conn, m) {
    const { room: r, player: p } = conn;
    if (conn.bench) return m.t === 'cheer' ? this.#cheer(conn, m.k) : undefined;       // da plateia não sai mais nada
    if (!r) return conn.err('fora', 'Você não está em uma sala.');
    switch (m.t) {
      case 'set':
        if (r.phase !== 'sala' || r.players[0] !== p) return;
        if (songs.has(m.song) && m.song !== r.list[r.pos].id) this.#list(r, [{ id: m.song }]);
        if (int(m.pos, 0, r.list.length - 1)) r.pos = m.pos;
        if (MODES.includes(m.mode) && r.mode !== 'desafio') r.mode = m.mode;
        if (LANES.includes(m.lanes) && (m.lanes !== 3 || this.#three(r))) r.lanes = m.lanes;
        if (this.#sizes(r).includes(m.size) && m.size !== r.size) { r.size = m.size; if (m.size > 2) this.#clear(r, 'fechada'); this.#count(r); }
        if (ARROWS.includes(m.arrows)) r.arrows = m.arrows;
        if (HANDS.includes(m.hands)) r.hands = m.hands;
        if (typeof m.hear === 'boolean') r.hear = m.hear;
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
        const c = card(m.song);
        if (r.phase !== 'sala' || !c || r.players[0] === p || Date.now() - (p.asked ?? 0) < 1000) return;
        p.asked = Date.now();
        return r.players[0].conn?.send({ t: 'suggest', song: c, name: p.name });
      }
      case 'have':                                     // o que já está no aparelho, para o envio e a largada; vale também durante a partida
        if (!Array.isArray(m.ids) || m.ids.length > LIST) return;
        p.have = r.list.filter(c => c.file && m.ids.includes(c.id)).map(c => c.id);
        return this.#update(r);
      case 'meme': {                                   // só título e nome do arquivo: cada aparelho toca direto do MyInstants, se a pessoa quis receber
        const x = !r.cup && meme(m), now = Date.now();      // no torneio, não
        if (!x || now - (p.joked ?? 0) < EVERY - 500) return;       // a folga é a variação da rede
        p.joked = now;
        for (const q of r.players) if (q !== p) q.conn?.send({ t: 'meme', ...x, name: p.name });
        return;
      }
      case 'way':                                      // com o que a pessoa toca agora: a tela, o manche, a mão na câmera ou outra coisa; só na tela e no manche há seta
        if (!WAYS.includes(m.way) || m.way === p.way) return;
        p.way = m.way;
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
        if (m.on === true && this.#now(r).own && !r.players.every(q => q.have.includes(r.list[r.pos].id))) return conn.err('falta', r.size === 2 ? 'A música ainda não está nos dois aparelhos.' : 'A música ainda não está em todos os aparelhos.');
        p.ready = m.on === true;
        if (int(m.lag, 0, 1000)) p.lag = m.lag;         // o atraso medido do microfone de quem canta
        this.#update(r);
        if (r.players.length > 1 && r.players.every(q => q.ready && q.conn)) this.#load(r);       // quem está na sala e pronto; não espera encher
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
      case 'ev': return this.#events(r, p, m);
      case 'stands':                                   // abre ou fecha a plateia; também é como o aplicativo diz que sabe dela
        p.crowd = m.on === true;
        if (!p.crowd) this.#clear(r, 'fechada');
        return this.#count(r);
      case 'view': {                                   // quer ver a esteira da outra pessoa (web/js/rival.js), a partir do evento n
        const q = this.#other(r, p);
        if (r.size > 2 || !int(m.n, 0, 16000)) return;
        p.view = m.on === true;
        if (q) { p.seen.set(q, m.n); this.#tell(r, q); }
        return this.#peer(r, p);
      }
    }
  }

  #send(r, p) { p.conn?.send({ t: 'load', song: r.list[r.pos].id, diff: p.diff, lanes: r.lanes, mode: r.mode, arrows: r.arrows, hands: r.hands, hear: r.hear, part: this.#part(r, p), ...(r.cast.length > 2 && { you: r.cast.indexOf(p), players: r.cast.map(q => ({ n: q.n, name: q.name, pic: q.pic })) }) }); }
  #load(r) {
    r.phase = 'carregando';
    r.left = [];
    r.cast = [...r.players];                          // o lugar de cada um no placar, mesmo se alguém sair
    r.told = 0;
    r.team = 500;
    if (!this.#open(r)) this.#clear(r, 'fechada');      // chegou alguém com aplicativo antigo
    r.players.forEach((p, i) => { p.who = i; p.log = new Log(this.#now(r, p).top, r.lanes); });
    for (const c of r.seats) c.bench.at.clear();
    for (const p of r.players) Object.assign(p, { seen: new Map(), loaded: false, state: null, result: null, casts: 0, lastCast: 0, swing: 0 });
    this.#update(r);
    this.#count(r);
    for (const p of r.cast) this.#send(r, p);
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
      r.team = Math.min(1000, Math.max(0, r.team + Math.min(500, Math.max(-500, m.swing - p.swing)) * 2 / r.cast.length));       // com mais gente, cada um pesa menos
      p.swing = m.swing;
      p.conn?.send({ t: 'team', rock: Math.round(r.team) });
    }
    if (r.cast.length > 2) { if (Date.now() - r.told >= TOLD) this.#crowd(r); }
    else this.#other(r, p)?.conn?.send({ t: 'state', ...p.state, ...mark, ...(r.mode === 'dupla' && { team: Math.round(r.team) }) });
    if (r.mode === 'dupla' && r.team <= 0) this.#finish(r, true);
  }

  /** Placar da turma numa mensagem só, na ordem do "load": [pontos, multiplicador, ponteiro, como está]; 0 tocando, 1 caiu, 2 apagou, 3 terminou, 4 saiu. */
  #crowd(r) {
    if (r.cast.length < 3 || r.phase !== 'tocando') return;
    r.told = Date.now();
    const list = r.cast.map(p => [p.result?.score ?? p.state?.score ?? 0, p.state?.mult ?? 1, p.state?.rock ?? 500, r.left.includes(p) ? 4 : p.result ? p.result.failed ? 2 : 3 : p.conn ? 0 : 1]);
    for (const p of r.players) p.conn?.send({ t: 'crowd', list, ...(r.mode === 'dupla' && { team: Math.round(r.team) }) });
  }

  #cast(r, p, m) {
    if (r.phase !== 'tocando' || r.mode !== 'duelo' || p.result || !POWERS.includes(m.power)) return;
    const now = Date.now();
    if (now - p.lastCast < 400 || ++p.casts > 40) return;
    p.lastCast = now;
    if (r.cast.length < 3) return this.#other(r, p)?.conn?.send({ t: 'hurt', power: m.power });
    const [to] = r.players.filter(q => q !== p && q.conn && !q.result).sort((a, b) => (b.state?.score ?? 0) - (a.state?.score ?? 0));      // um adversário só: o que está na frente
    to?.conn.send({ t: 'hurt', power: m.power, name: p.name });
    if (to) p.conn?.send({ t: 'aimed', power: m.power, name: to.name });
  }

  #end(r, p, m) {
    if (r.phase !== 'tocando' || p.result) return;
    const { id, own, ms, top } = this.#now(r, p), where = { song: id, diff: p.diff, lanes: r.lanes, part: this.#part(r, p) }, failed = m.failed === true;
    if (!validResult(m, where, top) || (!failed && Date.now() < r.at + ms - 2500)) return p.conn?.err('placar', 'O placar não bate com a música.');
    p.result = { score: m.score, hits: m.hits, best: m.best, pct: Math.floor(m.hits * 100 / top.notes), failed };
    if (!own && !failed && r.mode === 'dupla' && p.way !== 'mao' && where.part !== 'voz') this.saveScore({ ...where, song: board(where), name: p.name, score: m.score, hits: m.hits, best: m.best }).catch(e => console.error('ranking:', e.message));
    if (!this.#over(r)) this.#crowd(r);
  }
  /** Acabou? Quando todos terminaram ou, no duelo, quando sobra um só com a fogueira acesa. */
  #over(r) {
    const done = r.players.length < 2 || r.players.every(q => q.result) || r.mode === 'duelo' && r.players.filter(q => !q.result?.failed).length < 2;
    if (done) this.#finish(r);
    return done;
  }

  #finish(r, teamFailed = false) {
    if (r.phase !== 'tocando' && !r.cup) return;
    const all = [...r.players, ...r.left], out = p => p.left ? 2 : +p.failed;
    for (const c of r.seats) feed(c, all, r.at);
    const list = all.map(p => ({ name: p.name, pic: p.pic, wear: p.wear, part: this.#part(r, p), left: r.left.includes(p), ...(p.result ?? { score: p.state?.score ?? 0, hits: null, best: null, pct: null, failed: false }) }));
    let winner = null;
    if (all.length > 2) {                             // colocação: quem apagou fica atrás, e quem saiu, depois; empate divide o lugar
      const above = (a, b) => out(a) < out(b) || out(a) === out(b) && a.score > b.score;
      for (const p of list) p.place = 1 + list.filter(q => above(q, p)).length;
      const first = list.filter(p => p.place === 1);
      if (r.mode === 'duelo' && first.length === 1) winner = list.indexOf(first[0]);
    } else if (r.mode !== 'dupla' && all.length === 2) {          // no desafio quem deixou o fogo apagar fica com os pontos que fez
      const lost = list.findIndex(p => p.left || p.failed && r.mode === 'duelo');
      winner = lost >= 0 ? 1 - lost : list[0].score === list[1].score ? null : +(list[1].score > list[0].score);
    }
    for (const p of all) p.log = null;
    if (r.cup) return this.#close(r, all, list, winner);
    if (r.mode === 'desafio' && all.length === 2 && !this.#now(r).own) this.saveDare(all.map(p => p.conta), winner === null ? null : all[winner].conta).catch(e => console.error('desafio:', e.message));
    this.#lobby(r);
    all.forEach((p, i) => { p.total += list[i].score; });
    const more = !r.left.length && r.pos + 1 < r.list.length;     // saiu gente: a próxima fica para quem entrar
    if (more) r.pos++;
    for (const p of r.players) p.conn?.send({ t: 'result', more, total: r.list.length > 1 ? r.players.reduce((s, q) => s + q.total, 0) : null, mode: r.mode, players: list, winner: winner === null ? null : list[winner].name, you: all.indexOf(p), won: winner === null ? null : all[winner] === p, failed: teamFailed, team: list.reduce((s, q) => s + q.score, 0) });
    for (const c of r.seats) c.send({ t: 'final', at: r.at, mode: r.mode, players: list, win: winner, failed: teamFailed, more });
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

  close() { for (const r of this.all.values()) { clearTimeout(r.timer); clearTimeout(r.pump); clearTimeout(r.cheers?.timer); for (const p of r.players) clearTimeout(p.gone); } }
}
