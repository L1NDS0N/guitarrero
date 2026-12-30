// Torneio entre amigos (#109): quem abre chama por código, e a chave anda em duelos ao vivo. Todas as partidas de uma fase largam juntas, e quem não joga
// vê os placares. Igual a LanCup.java, que faz o mesmo na Wi-Fi, sem servidor. Fica só na memória. O torneio da semana é week.js. Protocolo em README.md.
import { randomBytes, randomInt } from 'node:crypto';
import { nameKey } from './db.js';
import { newCode } from './rooms.js';
import { LANES, int, songs } from './songs.js';

export const RULES = {
  min: 2, max: 16, many: 200,                              // pessoas por torneio; torneios ao mesmo tempo
  diff: 1, lanes: 4,                                       // Médio, 4 notas, até quem abriu trocar
  rest: 20e3,                                              // descanso entre as fases
  empty: 120e3,                                            // sem ninguém ligado, acaba
};

/** Primeira fase para n pessoas: pares sorteados e, se n não fecha a chave, quem passa direto (b nulo), nunca dois juntos. rnd(k): de 0 a k - 1. */
export function draw(n, rnd = randomInt) {
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const k = rnd(i + 1); [a[i], a[k]] = [a[k], a[i]]; } return a; };
  const size = 2 ** Math.ceil(Math.log2(n)), who = shuffle(Array.from({ length: n }, (_, i) => i));
  return shuffle(Array.from({ length: size / 2 }, (_, i) => [who.pop(), i < size - n ? null : who.pop()]));
}

export class Cups {
  constructor({ rooms, rules, beat = 1000 }) {
    Object.assign(this, { rooms, rules: { ...RULES, ...rules }, all: new Map() });
    this.timer = setInterval(() => this.#tick(), beat);
  }

  /* conn.cup: o torneio em que a conexão está; conn.seat: a pessoa, ou nulo para quem só assiste */

  create(conn, name, pic) {
    if (this.all.size >= this.rules.many) return conn.err('torneio', 'Já tem torneio demais agora. Tente daqui a pouco.');
    const c = { code: newCode(this.all), phase: 'aberto', song: songs.keys().next().value, diff: this.rules.diff, lanes: this.rules.lanes, people: [], rounds: [], eyes: new Set(), next: 0, empty: 0 };
    this.all.set(c.code, c);
    this.#seat(c, conn, name, pic);
  }
  /** Entra num torneio aberto, volta para o lugar de antes com a chave, ou assiste ao que já começou. */
  enter(conn, name, pic, code, key) {
    const c = this.all.get(String(code).toUpperCase()), mine = key && c?.people.find(p => p.key === key), old = mine && !mine.out ? mine : null, gone = ['torneio-sumiu', 'Não achei esse torneio. Confira as quatro letras.'];
    if (!mine && this.rooms.barred(conn, ...key ? gone : [])) return;
    if (!c) { this.rooms.miss(conn); return conn.err(...gone); }
    if (old) {
      clearTimeout(old.gone);
      if (old.conn && old.conn !== conn) { this.#off(old.conn); old.conn.close(); }
      old.conn = conn;
      this.#on(c, conn, old);
      const m = c.phase === 'jogando' && c.rounds.at(-1).find(x => x.room?.players.some(p => p.key === key));
      if (m && conn.room !== m.room) this.rooms.join(conn, old.name, m.room.code, key);
      return this.#tell(c);
    }
    if (conn.cup === c && conn.seat) return;
    if (c.phase !== 'aberto') { this.rooms.leave(conn); this.out(conn); this.#on(c, conn, null); return this.#show(c, conn); }
    if (c.people.length >= this.rules.max) return conn.err('torneio', `O torneio está cheio: cabem ${this.rules.max} pessoas.`);
    if (c.people.some(p => nameKey(p.name) === nameKey(name))) return conn.err('nome', 'Já tem alguém com esse nome neste torneio. Escolha outro.');
    this.#seat(c, conn, name, pic);
  }
  #seat(c, conn, name, pic) {
    this.rooms.leave(conn); this.out(conn);
    const p = { name, pic, key: randomBytes(12).toString('hex'), conn, wins: 0, out: false, place: 0 };
    c.people.push(p);
    this.#on(c, conn, p);
    this.#tell(c);
  }
  #on(c, conn, p) { conn.cup = c; conn.seat = p; c.eyes.add(conn); }
  #off(conn) { conn.cup?.eyes.delete(conn); conn.cup = conn.seat = null; }

  /** Saiu porque quis. Na espera e no fim, sai da lista; com a chave andando, quem estiver do outro lado passa. */
  out(conn) {
    const { cup: c, seat: p } = conn;
    if (!c) return;
    this.#off(conn);
    if (p && c.phase === 'jogando') { p.out = true; p.conn = null; if (conn.room?.cup) this.rooms.leave(conn); }
    else if (p) this.#gone(c, p);
    this.#tell(c);
  }
  #gone(c, p) { clearTimeout(p.gone); p.conn = null; if (c.phase === 'fim') p.out = true; else c.people = c.people.filter(q => q !== p); }
  drop(conn) {                                             // conexão caiu: guarda o lugar por um tempo
    const { cup: c, seat: p } = conn;
    if (!c) return;
    this.#off(conn);
    if (p?.conn === conn) { p.conn = null; if (c.phase !== 'jogando') p.gone = setTimeout(() => { if (c.phase !== 'jogando') { this.#gone(c, p); this.#tell(c); } }, this.rooms.grace); }
    this.#tell(c);
  }

  /** Quem manda: a primeira pessoa da lista que está ligada. */
  #boss(c) { return Math.max(0, c.people.findIndex(p => p.conn && !p.out)); }

  handle(conn, m) {
    const { cup: c, seat: p } = conn;
    if (!c || !p || c.people[this.#boss(c)] !== p) return;
    switch (m.t) {
      case 'cup-set':
        if (c.phase !== 'aberto') return;
        if (songs.has(m.song)) c.song = m.song;
        if (int(m.diff, 0, 3)) c.diff = m.diff;
        if (LANES.includes(m.lanes)) c.lanes = m.lanes;
        return this.#tell(c);
      case 'cup-go': {
        if (c.phase !== 'aberto') return;
        const here = c.people.filter(q => q.conn);
        if (here.length < this.rules.min) return conn.err('torneio', 'Falta gente: o torneio começa com pelo menos duas pessoas.');
        for (const q of c.people) clearTimeout(q.gone);
        c.people = here;
        c.phase = 'jogando';
        this.#round(c, draw(here.length));
        return this.#play(c);
      }
      case 'cup-again':                                    // outra vez, com quem ficou
        if (c.phase !== 'fim') return;
        c.people = c.people.filter(q => q.conn && !q.out);
        for (const q of c.people) Object.assign(q, { wins: 0, place: 0 });
        Object.assign(c, { phase: 'aberto', rounds: [], next: 0 });
        return this.#tell(c);
    }
  }

  /* ---------------------------------------------- mensagens */

  #show(c, conn) {
    const p = conn.seat;
    conn.send({
      t: 'cup', now: Date.now(), code: c.code, phase: c.phase, next: c.next, song: c.song, diff: c.diff, lanes: c.lanes, max: this.rules.max, you: c.people.indexOf(p), boss: this.#boss(c), ...(p && { key: p.key }),
      people: c.people.map(q => ({ name: q.name, pic: q.pic, on: !!q.conn, out: q.out, place: q.place })),
      rounds: c.rounds.map(r => r.map(m => ({ a: m.a, b: m.b, w: m.w, s: m.s, on: !!m.room }))),
    });
  }
  #tell(c) { for (const conn of c.eyes) this.#show(c, conn); }
  #live(c) {                                               // placar das partidas da fase, para quem não está tocando
    const s = c.rounds.at(-1).map(m => (m.room?.phase === 'tocando' ? [m.a, m.b].map(i => { const q = m.room.players.find(x => x.key === c.people[i].key); return q ? [q.state?.score ?? 0, q.state?.rock ?? 500, q.state?.mult ?? 1, q.state?.combo ?? 0] : null; }) : null));
    if (s.some(Boolean)) for (const conn of c.eyes) if (!conn.room) conn.send({ t: 'cup-live', s });
  }

  /* ---------------------------------------------- a chave andando */

  #tick(now = Date.now()) {
    for (const c of this.all.values()) {
      if (c.eyes.size) c.empty = 0;
      else if (!c.empty) c.empty = now;
      else if (now - c.empty > this.rules.empty) { for (const p of c.people) clearTimeout(p.gone); this.all.delete(c.code); continue; }
      if (c.phase !== 'jogando') continue;
      if (c.next && now >= c.next) this.#play(c); else this.#live(c);
    }
  }

  /** Mais uma fase. Já saem decididas a de quem passa direto e a de quem enfrentaria um desistente. */
  #round(c, pairs) {
    const gone = i => c.people[i].out;
    c.rounds.push(pairs.map(([a, b]) => {
      const m = { a, b, w: null, s: null, room: null };
      if (b === null) m.w = a;
      else if (gone(a) || gone(b)) this.#won(c, m, gone(a) ? b : a, pairs.length);
      return m;
    }));
  }
  #won(c, m, w, matches) {
    m.w = w;
    c.people[w].wins++;
    c.people[w === m.a ? m.b : m.a].place = matches + 1;
  }

  #play(c) {
    const round = c.rounds.at(-1), open = round.filter(m => m.w === null), seat = i => c.people[i];
    c.next = 0;
    // Uma só largada: espera todas as partidas da fase carregarem ou se resolverem
    const ready = () => { const on = open.filter(m => m.w === null); if (on.length && !on.some(m => m.going) && on.every(m => m.room?.players.length === 2 && m.room.players.every(p => p.loaded))) for (const m of on) { m.going = true; this.rooms.go(m.room); } };
    for (const m of open) {
      if (seat(m.a).out || seat(m.b).out) { this.#won(c, m, seat(m.a).out ? m.b : m.a, round.length); continue; }      // desistiu no descanso
      m.room = this.rooms.match(`${c.code}*${c.rounds.length}-${round.indexOf(m)}`, [seat(m.a), seat(m.b)], c, {
        loaded: ready,
        done: (key, score) => {
          const [a, b] = [m.a, m.b].map(i => seat(i).key);
          m.room = null; m.s = [score[a], score[b]];
          this.#won(c, m, key === a ? m.a : m.b, round.length);
          this.#step(c); ready();
        },
      });
    }
    this.#step(c);
  }
  /** Com a fase toda decidida, monta a seguinte ou encerra. */
  #step(c) {
    const round = c.rounds.at(-1);
    if (c.next === 0 && round.every(m => m.w !== null)) {
      if (round.length === 1) { c.phase = 'fim'; c.people[round[0].w].place = 1; }
      else {
        this.#round(c, Array.from({ length: round.length / 2 }, (_, i) => [round[2 * i].w, round[2 * i + 1].w]));
        c.next = Date.now() + this.rules.rest;
      }
    }
    this.#tell(c);
  }

  close() { clearInterval(this.timer); for (const c of this.all.values()) for (const p of c.people) clearTimeout(p.gone); }
}
