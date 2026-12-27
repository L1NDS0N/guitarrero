// Salas de 2 a 8 pessoas. Cada aparelho julga os próprios toques; aqui passam o placar, os feitiços e a largada.
import { randomBytes, randomInt } from 'node:crypto';
import { songs, validResult, limit, card, cardLimit, LANES, LIST, int } from './songs.js';

const WORDS = ('FOGO SACI LOBO MULA LUAR BOTO IARA CUCA FOLE BODE GALO COCO XOTE ONCA TATU SAPO CIPO MATA RODA ' +
  'BRSA CAJU MILH PIPA REDE BICA VOVO FEBE LAJE JUCA ZECA CHAO POTE MITO GIBI CEIA TOCO FITA CORO SINO TREM').split(' ').filter(w => !['BRSA', 'MILH', 'FEBE'].includes(w));
const LETTERS = 'ABCDEFGHJKLMNPRSTUVXZ', MODES = ['dupla', 'duelo'], POWERS = ['breu', 'corda', 'susto'];
const MAX_ROOMS = 500, SHOWN = 30, SIZES = [2, 3, 4, 6, 8], ARROWS = ['cada', 'com', 'sem'], WAYS = ['toque', 'manche', 'outro', 'mao'], HANDS = ['cada', 'dedos', 'mao'], TOLD = 200;      // TOLD: de quantos em quantos ms sai o placar da turma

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
    const r = { code: newCode(this.all), id: randomBytes(6).toString('hex'), open, met: false, size: 2, arrows: 'cada', hands: 'cada', phase: 'sala', list: [{ id: songs.keys().next().value }], pos: 0, mode: 'dupla', lanes: 4, same: false, players: [], timer: null };
    this.all.set(r.code, r);
    this.#enter(r, conn, name, pic, v);
  }

  /** Salas esperando gente, para a lista. A privada aparece com cadeado e sem o código; a de versão antiga não sabe da lista e fica fora. */
  waiting(conn) {
    return [...this.all.values()].filter(r => r.phase === 'sala' && r.players.length < r.size && r.players[0].conn && r.players[0].v > 1 && !this.#apart(r, conn)).reverse()
      .sort((a, b) => b.open - a.open).slice(0, SHOWN)
      .map(r => ({ ...r.open && { id: r.id }, open: r.open, name: r.players[0].name, pic: r.players[0].pic, song: songs.has(r.list[r.pos].id) ? r.list[r.pos].id : null, mode: r.mode, lanes: r.lanes, players: r.players.length, max: r.size }));
  }
  #apart(r, conn) { return r.players.some(p => this.apart(conn, p.conn)); }      // quem bloqueou ou foi bloqueado
  /** Entra por um toque na lista: só sala pública. As duas pessoas podem não se conhecer, e a ligação direta espera o sim das duas. */
  meet(conn, name, pic, v, id) {
    const r = [...this.all.values()].find(q => q.id === id);
    if (!r?.open || r.phase !== 'sala' || r.players.length >= r.size || this.#apart(r, conn)) return conn.err('foi', 'Essa sala já encheu ou fechou. Escolha outra.');
    if (!this.#fits(r, conn, v)) return;
    r.met = true;
    this.#enter(r, conn, name, pic, v);
  }
  #fits(r, conn, v) { return r.size === 2 || v > 2 || conn.err('versao', 'Esta sala é para mais de duas pessoas. Atualize o jogo para entrar.'); }
  /** A ligação direta é de um para um, e mostra o endereço de internet: em sala maior não abre, e entre desconhecidos só com o sim dos dois. */
  linked(r) { return r.size === 2 && (!r.met || r.players.every(p => p.near)); }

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
    if (r.players.length >= r.size) return conn.err('cheia', r.size === 2 ? 'Essa sala já tem duas pessoas.' : 'Essa sala já está cheia.');
    if (r.phase !== 'sala') return conn.err('tocando', 'A música já começou. Espere terminar.');
    if (!this.#fits(r, conn, v)) return;
    this.#enter(r, conn, name, pic, v);
  }

  #enter(r, conn, name, pic, v) {
    this.#seat(r, conn, name, pic, v);
    if (r.lanes === 3 && !this.#three(r)) r.lanes = 4;
    this.#update(r);
  }
  #seat(r, conn, name, pic, v, key = randomBytes(12).toString('hex')) {
    const p = { name, pic, v, conta: conn?.me?.conta, id: conn?.me?.show ? conn.me.id : undefined, near: false, way: null, key, conn, diff: 1, ready: false, loaded: false, state: null, result: null, casts: 0, lastCast: 0, gone: null, have: [], total: 0 };
    r.players.push(p);
    if (conn) { conn.room = r; conn.player = p; }
    return p;
  }

  /**
   * Partida de torneio (cup.js): duelo que já começa carregando, sem sala de espera, sem voz e sem ligação direta.
   * seats: [{ key, name, pic, conn }], conn nulo se a pessoa caiu. cup.loaded(): os dois carregaram; cup.done(key de quem venceu, { key: pontos }).
   */
  match(code, seats, { song, diff, lanes }, cup) {
    const r = { code, phase: 'sala', list: [{ id: song }], size: 2, arrows: 'cada', hands: 'dedos', pos: 0, mode: 'duelo', lanes, same: false, players: [], timer: null, cup };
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
    const r = { code: newCode(this.all), id: randomBytes(6).toString('hex'), open: false, met, size: 2, phase: 'sala', list: [{ id: song }], pos: 0, mode: 'desafio', lanes, same: true, players: [], timer: null };
    this.all.set(r.code, r);
    for (const { conn, name, pic } of seats) this.#seat(r, conn, name, pic, 2).diff = diff;
    this.#load(r);
  }
  /** Largada de uma partida de torneio, quando todas as da fase estão prontas. */
  go(r) { this.#go(r); }

  #three(r) { return r.players.every(p => p.v > 1); }         // versão antiga não sabe desenhar 3 trilhas

  #sizes(r) { return r.mode === 'desafio' ? [2] : SIZES.filter(n => n === 2 ? r.players.length < 3 : n >= r.players.length && r.players.every(p => p.v > 2)); }      // versão antiga só conhece sala de duas

  #update(r) {
    if (r.same) for (const p of r.players) p.diff = r.players[0].diff;      // mesma dificuldade: vale a de quem manda na sala
    r.players.forEach((p, i) => p.conn?.send({ t: 'room', room: r.code, you: i, key: p.key, phase: r.phase, song: r.list[r.pos].id, list: r.list, pos: r.pos, mode: r.mode, lanes: r.lanes, same: r.same, open: r.open, met: r.met, size: r.size, arrows: r.arrows, hands: r.hands, sizes: this.#sizes(r), three: this.#three(r), ...(r.cup && { cup: true }),
      players: r.players.map(q => ({ id: q.id, name: q.name, pic: q.pic, diff: q.diff, ready: q.ready, near: q.near, way: q.way, online: !!q.conn, have: q.have, total: q.total })) }));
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
    if (r.cup) { r.left.push(p); return this.#finish(r); }
    if (!r.players.length) { clearTimeout(r.timer); this.all.delete(r.code); return; }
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
        if (this.#sizes(r).includes(m.size)) r.size = m.size;
        if (ARROWS.includes(m.arrows)) r.arrows = m.arrows;
        if (HANDS.includes(m.hands)) r.hands = m.hands;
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
      case 'ready':
        if (r.phase !== 'sala') return;
        if (m.on === true && this.#now(r).own && !r.players.every(q => q.have.includes(r.list[r.pos].id))) return conn.err('falta', r.size === 2 ? 'A música ainda não está nos dois aparelhos.' : 'A música ainda não está em todos os aparelhos.');
        p.ready = m.on === true;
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
    }
  }

  #send(r, p) { p.conn?.send({ t: 'load', song: r.list[r.pos].id, diff: p.diff, lanes: r.lanes, mode: r.mode, arrows: r.arrows, hands: r.hands, ...(r.cast.length > 2 && { you: r.cast.indexOf(p), players: r.cast.map(q => ({ name: q.name, pic: q.pic })) }) }); }
  #load(r) {
    r.phase = 'carregando';
    r.left = [];
    r.cast = [...r.players];                          // o lugar de cada um no placar, mesmo se alguém sair
    r.told = 0;
    r.team = 500;
    for (const p of r.players) Object.assign(p, { loaded: false, state: null, result: null, casts: 0, lastCast: 0, swing: 0 });
    this.#update(r);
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
    const { id, own, ms, top } = this.#now(r, p), where = { song: id, diff: p.diff, lanes: r.lanes }, failed = m.failed === true;
    if (!validResult(m, where, top) || (!failed && Date.now() < r.at + ms - 2500)) return p.conn?.err('placar', 'O placar não bate com a música.');
    p.result = { score: m.score, hits: m.hits, best: m.best, pct: Math.floor(m.hits * 100 / top.notes), failed };
    if (!own && !failed && r.mode === 'dupla' && p.way !== 'mao') this.saveScore({ ...where, name: p.name, score: m.score, hits: m.hits, best: m.best }).catch(e => console.error('ranking:', e.message));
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
    const list = all.map(p => ({ name: p.name, pic: p.pic, left: r.left.includes(p), ...(p.result ?? { score: p.state?.score ?? 0, hits: null, best: null, pct: null, failed: false }) }));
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
    if (r.cup) return this.#close(r, all, list, winner);
    if (r.mode === 'desafio' && all.length === 2 && !this.#now(r).own) this.saveDare(all.map(p => p.conta), winner === null ? null : all[winner].conta).catch(e => console.error('desafio:', e.message));
    this.#lobby(r);
    all.forEach((p, i) => { p.total += list[i].score; });
    const more = !r.left.length && r.pos + 1 < r.list.length;     // saiu gente: a próxima fica para quem entrar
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
