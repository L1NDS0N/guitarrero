// Salas de duas pessoas. Cada aparelho julga os próprios toques; aqui passam o placar, os feitiços e a largada.
import { randomBytes, randomInt } from 'node:crypto';
import { songs, board, hasBass, validResult, limit, LANES, int } from './songs.js';

const WORDS = ('FOGO SACI LOBO MULA LUAR BOTO IARA CUCA FOLE BODE GALO COCO XOTE ONCA TATU SAPO CIPO MATA RODA ' +
  'BRSA CAJU MILH PIPA REDE BICA VOVO FEBE LAJE JUCA ZECA CHAO POTE MITO GIBI CEIA TOCO FITA CORO SINO TREM').split(' ').filter(w => !['BRSA', 'MILH', 'FEBE'].includes(w));
const LETTERS = 'ABCDEFGHJKLMNPRSTUVXZ', MODES = ['dupla', 'duelo'], POWERS = ['breu', 'corda', 'susto'];
const MAX_ROOMS = 500;

export class Rooms {
  constructor({ grace = 20000, loadMs = 60000, countdown = 3500, saveScore = async () => null } = {}) {
    Object.assign(this, { grace, loadMs, countdown, saveScore, all: new Map() });
  }

  #code() {
    const free = WORDS.filter(w => !this.all.has(w));
    if (free.length) return free[randomInt(free.length)];
    for (;;) {
      const c = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
      if (!this.all.has(c)) return c;
    }
  }

  create(conn, name, pic, part) {
    if (this.all.size >= MAX_ROOMS) return conn.err('cheio', 'O quintal está lotado. Tente daqui a pouco.');
    const r = { code: this.#code(), phase: 'sala', song: songs.keys().next().value, mode: 'dupla', lanes: 5, players: [], timer: null };
    this.all.set(r.code, r);
    this.#enter(r, conn, name, pic, part);
  }

  join(conn, name, code, key, pic, part) {
    const r = this.all.get(String(code).toUpperCase());
    if (!r) return conn.err('sala', 'Não achei essa sala. Confira as quatro letras.');
    const old = key && r.players.find(p => p.key === key);
    if (old) {                                        // voltou depois de cair
      clearTimeout(old.gone);
      if (old.conn && old.conn !== conn) { old.conn.room = old.conn.player = null; old.conn.close(); }
      old.conn = conn;
      conn.room = r; conn.player = old;
      return this.#update(r);
    }
    if (r.players.length >= 2) return conn.err('cheia', 'Essa sala já tem duas pessoas.');
    if (r.phase !== 'sala') return conn.err('tocando', 'A música já começou. Espere terminar.');
    this.#enter(r, conn, name, pic, part);
  }

  /** part: 'guitar' (o padrão, de quem não conhece o baixo), 'bass' ou 'auto': guitarra para quem abre a sala, e quem entra fica com a que sobrou. */
  #enter(r, conn, name, pic, part = 'guitar') {
    if (part === 'auto') part = r.players[0] && r.players[0].part !== 'bass' ? 'bass' : 'guitar';
    const p = { name, pic, part, key: randomBytes(12).toString('hex'), conn, diff: 1, ready: false, loaded: false, state: null, result: null, casts: 0, lastCast: 0, gone: null };
    r.players.push(p);
    conn.room = r; conn.player = p;
    this.#update(r);
  }

  /** A parte que a pessoa vai tocar nesta música: o que ela escolheu fica guardado para a próxima que tiver baixo. */
  #part(r, p) { return p.part === 'bass' && hasBass(r.song) ? 'bass' : 'guitar'; }
  #limit(r, p) { return limit(r.song, p.diff, r.lanes, this.#part(r, p)); }
  #update(r) {
    r.players.forEach((p, i) => p.conn?.send({ t: 'room', room: r.code, you: i, key: p.key, phase: r.phase, song: r.song, mode: r.mode, lanes: r.lanes,
      players: r.players.map(q => ({ name: q.name, pic: q.pic, diff: q.diff, part: this.#part(r, q), ready: q.ready, online: !!q.conn })) }));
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
    if (!r.players.length) { clearTimeout(r.timer); this.all.delete(r.code); return; }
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
  relay(conn, m) { this.#other(conn.room, conn.player)?.conn?.send(m); }

  handle(conn, m) {
    const { room: r, player: p } = conn;
    if (!r) return conn.err('fora', 'Você não está em uma sala.');
    switch (m.t) {
      case 'set':
        if (r.phase !== 'sala' || r.players[0] !== p) return;
        if (songs.has(m.song)) r.song = m.song;
        if (MODES.includes(m.mode)) r.mode = m.mode;
        if (LANES.includes(m.lanes)) r.lanes = m.lanes;
        for (const q of r.players) q.ready = false;   // mudou o combinado: todo mundo confirma de novo
        return this.#update(r);
      case 'diff':
        if (r.phase !== 'sala' || !int(m.diff, 0, 3)) return;
        p.diff = m.diff; p.ready = false;
        return this.#update(r);
      case 'part':
        if (r.phase !== 'sala' || (m.part !== 'guitar' && m.part !== 'bass')) return;
        p.part = m.part; p.ready = false;
        return this.#update(r);
      case 'ready':
        if (r.phase !== 'sala') return;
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
    }
  }

  #load(r) {
    r.phase = 'carregando';
    r.left = null;
    r.team = 500;
    for (const p of r.players) Object.assign(p, { loaded: false, state: null, result: null, casts: 0, lastCast: 0, swing: 0 });
    this.#update(r);
    for (const p of r.players) p.conn?.send({ t: 'load', song: r.song, diff: p.diff, lanes: r.lanes, mode: r.mode, part: this.#part(r, p) });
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
    r.timer = setTimeout(() => this.#finish(r), this.countdown + songs.get(r.song).length_ms + 15000);
  }

  #state(r, p, m) {
    if (r.phase !== 'tocando' || p.result) return;
    const top = this.#limit(r, p);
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
    const where = { song: r.song, diff: p.diff, lanes: r.lanes, part: this.#part(r, p) }, failed = m.failed === true;
    if (!validResult(m, where) || (!failed && Date.now() < r.at + songs.get(r.song).length_ms - 2500)) return p.conn?.err('placar', 'O placar não bate com a música.');
    p.result = { score: m.score, hits: m.hits, best: m.best, pct: Math.floor(m.hits * 100 / this.#limit(r, p).notes), failed };
    if (!failed && r.mode === 'dupla') this.saveScore({ ...where, song: board(where), name: p.name, score: m.score, hits: m.hits, best: m.best }).catch(e => console.error('ranking:', e.message));
    if (r.mode === 'duelo' && failed) return this.#finish(r);
    if (r.players.every(q => q.result)) this.#finish(r);
  }

  #finish(r, teamFailed = false) {
    if (r.phase !== 'tocando') return;
    const all = [...r.players, ...(r.left ? [r.left] : [])];
    const list = all.map(p => ({ name: p.name, pic: p.pic, part: this.#part(r, p), left: p === r.left, ...(p.result ?? { score: p.state?.score ?? 0, hits: null, best: null, pct: null, failed: false }) }));
    let winner = null;
    if (r.mode === 'duelo' && all.length === 2) {
      const lost = list.findIndex(p => p.left || p.failed);
      winner = lost >= 0 ? 1 - lost : list[0].score === list[1].score ? null : +(list[1].score > list[0].score);
    }
    this.#lobby(r);
    for (const p of r.players) p.conn?.send({ t: 'result', mode: r.mode, players: list, winner: winner === null ? null : list[winner].name, you: all.indexOf(p), won: winner === null ? null : all[winner] === p, failed: teamFailed, team: list.reduce((s, q) => s + q.score, 0) });
    this.#update(r);
  }

  close() { for (const r of this.all.values()) { clearTimeout(r.timer); for (const p of r.players) clearTimeout(p.gone); } }
}
