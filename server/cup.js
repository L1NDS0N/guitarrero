// Torneios (#109): três por dia, com hora marcada, em chaves de duelo. Todas as partidas de uma fase largam juntas, e quem não joga assiste.
// A chave fica no banco a cada passo: se o servidor reiniciar, ela segue. Protocolo em server/README.md.
import { randomBytes, randomInt } from 'node:crypto';
import { nameKey } from './db.js';
import { songs } from './songs.js';

/** Tudo o que se troca sem mexer no resto. */
export const RULES = {
  hours: [12, 18, 21], zone: -3,                           // Brasília, sem horário de verão
  open: 10 * 60e3,                                         // a inscrição abre antes da hora
  min: 2, max: 32,                                         // com menos gente o torneio não acontece
  star: 4,                                                 // com menos gente que isto, ser campeão não vale estrela nem prêmio
  diff: 1, lanes: 4,                                       // Médio, 4 notas, igual para todo mundo
  points: { play: 1, win: 3 },
  rest: 20e3, back: 45e3,                                  // descanso entre as fases; espera depois de o servidor reiniciar
  sameIp: 8,                                               // pessoas na mesma internet
};
const HOUR = 36e5, DAY = 24 * HOUR, LONG = 2 * HOUR;
/** Começo do dia, na hora de Brasília. */
const dayOf = (t, zone) => Math.floor((t + zone * HOUR) / DAY) * DAY - zone * HOUR;
/** Começo do mês, idem. */
export const monthOf = (t, zone = RULES.zone) => { const d = new Date(t + zone * HOUR); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth()) - zone * HOUR; };
/** Horas marcadas de hoje e de amanhã. */
export const timesOf = (t, { hours, zone } = RULES) => [0, 1].flatMap(d => hours.map(h => dayOf(t, zone) + d * DAY + h * HOUR));

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const k = randomInt(i + 1); [a[i], a[k]] = [a[k], a[i]]; } return a; };
/** Primeira fase para n pessoas: pares sorteados e, se n não fecha a chave, quem passa direto (b nulo), nunca dois juntos. */
export function draw(n) {
  const size = 2 ** Math.ceil(Math.log2(n)), who = shuffle(Array.from({ length: n }, (_, i) => i));
  return shuffle(Array.from({ length: size / 2 }, (_, i) => [who.pop(), i < size - n ? null : who.pop()]));
}

export class Cups {
  constructor({ rooms, db, rules, times, beat = 1000 }) {
    this.rules = { ...RULES, ...rules };
    this.times = times ?? (t => timesOf(t, this.rules));
    Object.assign(this, { rooms, db, cup: null, eyes: new Set(), saving: Promise.resolve() });
    this.timer = setInterval(() => this.#tick(), beat);
  }

  /** Retoma o torneio que o servidor deixou no meio. */
  async load() {
    const c = await this.db.openCup();
    if (!c || Date.now() - c.at > LONG) return;
    for (const p of c.people) p.conn = null;
    for (const m of c.rounds.at(-1)) m.room = null;
    c.next = Date.now() + this.rules.back;
    this.cup = c;
    this.#tell();
  }

  /* ---------------------------------------------- quem está na tela */

  watch(conn) { this.eyes.add(conn); this.#agenda(conn); if (this.cup) this.#show(conn); }
  unwatch(conn) { if (!this.#me(conn)) this.eyes.delete(conn); }
  #agenda(conn) {
    const { open, min, max, star, diff, lanes } = this.rules, now = Date.now(), all = this.times(now), n = this.rules.hours.length;
    const today = all.slice(0, n), over = now > today.at(-1) && this.cup?.phase !== 'jogando';       // acabaram os de hoje: mostra os de amanhã
    conn.send({ t: 'cups', now, list: over ? all.slice(n) : today, open, min, max, star, diff, lanes });
  }
  #me(conn) { return conn.cup && this.cup?.people.includes(conn.cup) ? conn.cup : null; }

  /** Entra no torneio aberto, ou volta para o lugar de antes com a chave. */
  enter(conn, name, pic, key) {
    const c = this.cup, old = key && c?.people.find(p => p.key === key && !p.out);
    if (old) {
      clearTimeout(old.gone);
      if (old.conn && old.conn !== conn) { old.conn.cup = null; old.conn.close(); }
      old.conn = conn; conn.cup = old;
      this.eyes.add(conn);
      const m = c.phase === 'jogando' && c.rounds.at(-1).find(x => x.room?.players.some(p => p.key === key));
      if (m && conn.room !== m.room) this.rooms.join(conn, old.name, m.room.code, key);
      return this.#tell();
    }
    if (c?.phase !== 'aberto') return conn.err('torneio', c?.phase === 'jogando' ? 'O torneio já começou. Você pode assistir, e o próximo está na lista.' : 'A inscrição ainda não abriu.');
    if (this.#me(conn)) return;
    if (c.people.length >= this.rules.max) return conn.err('torneio', 'O torneio está cheio. Você pode assistir.');
    if (c.people.some(p => nameKey(p.name) === nameKey(name))) return conn.err('nome', 'Já tem alguém com esse nome neste torneio. Escolha outro.');
    if (conn.ip && c.people.filter(p => p.conn?.ip === conn.ip).length >= this.rules.sameIp) return conn.err('torneio', 'Já tem gente demais desta mesma internet no torneio.');
    this.rooms.leave(conn);
    const p = { name, pic, key: randomBytes(12).toString('hex'), conn, stars: 0, wins: 0, out: false, place: 0 };
    c.people.push(p);
    conn.cup = p;
    this.eyes.add(conn);
    this.#tell();
    this.db.cupStars(name).then(n => { if (n) { p.stars = n; this.#tell(); } }).catch(e => console.error('torneio:', e.message));
  }

  /** Desistiu. Na espera, sai da lista; com a chave andando, quem estiver do outro lado passa. */
  out(conn) {
    const c = this.cup, p = this.#me(conn);
    if (!p) return;
    conn.cup = null;
    if (c.phase === 'aberto') c.people = c.people.filter(q => q !== p);
    else if (c.phase === 'jogando') { p.out = true; if (conn.room?.cup) this.rooms.leave(conn); }
    this.#tell();
  }
  drop(conn) {                                             // conexão caiu
    const c = this.cup, p = this.#me(conn);
    this.eyes.delete(conn);
    if (!p || p.conn !== conn) return;
    p.conn = null;
    if (c.phase === 'aberto') p.gone = setTimeout(() => { if (c.phase !== 'aberto') return; c.people = c.people.filter(q => q !== p); this.#tell(); }, this.rooms.grace);
    this.#tell();
  }

  /* ---------------------------------------------- mensagens */

  #show(conn) {
    const c = this.cup, p = this.#me(conn), i = c.people.indexOf(p);
    conn.send({
      t: 'cup', now: Date.now(), at: c.at, phase: c.phase, next: c.next, song: this.#song(c), few: !!c.few, you: i, ...(p && { key: p.key }),
      people: c.people.map(q => ({ name: q.name, pic: q.pic, stars: q.stars, on: !!q.conn, out: q.out, place: q.place, points: q.points })),
      rounds: c.rounds.map(r => r.map(m => ({ a: m.a, b: m.b, w: m.w, s: m.s, on: !!m.room }))),
      ...(p && c.phase === 'fim' && !c.few && { prize: this.#prize(c, p) }),
    });
  }
  #prize(c, p) { return p.place === 1 && c.people.length >= this.rules.star ? 'campeao' : 'torneio'; }
  #tell() { for (const conn of this.eyes) this.#show(conn); }
  #live() {                                                // placar das partidas da fase, para quem não está tocando
    const s = this.cup.rounds.at(-1).map(m => m.room?.phase === 'tocando' && [m.a, m.b].map(i => { const q = m.room.players.find(x => x.key === this.cup.people[i].key); return q ? [q.state?.score ?? 0, q.state?.rock ?? 500, q.state?.mult ?? 1, q.state?.combo ?? 0] : null; }));
    if (s.some(Boolean)) for (const conn of this.eyes) if (!conn.room) conn.send({ t: 'cup-live', s });
  }
  async top(conn, ever) { conn.send({ t: 'cup-top', ever, list: await this.db.cupTop(ever ? 0 : monthOf(Date.now(), this.rules.zone)) }); }

  /* ---------------------------------------------- a chave andando */

  #tick(now = Date.now()) {
    const c = this.cup;
    if (!c || c.phase === 'fim') {
      const at = this.times(now).find(t => t > now && t - now <= this.rules.open);
      if (!at) return;
      this.cup = { at, phase: 'aberto', next: at, people: [], rounds: [] };
      for (const conn of this.eyes) { conn.cup = null; this.#agenda(conn); }
      return this.#tell();
    }
    if (c.phase === 'aberto') { if (now >= c.at) this.#start(c); return; }
    if (c.next && now >= c.next) return this.#play(c);
    this.#live();
  }

  #start(c) {
    for (const p of c.people) clearTimeout(p.gone);
    if (c.people.length < this.rules.min) { c.phase = 'fim'; c.few = true; for (const p of c.people) p.place = 0; return this.#tell(); }
    c.phase = 'jogando';
    this.#round(c, draw(c.people.length));
    this.#play(c);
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
  #song(c) { const ids = [...songs.keys()]; return ids[Math.max(0, c.rounds.length - 1) % ids.length]; }

  #play(c) {
    const round = c.rounds.at(-1), where = { song: this.#song(c), diff: this.rules.diff, lanes: this.rules.lanes }, open = round.filter(m => m.w === null);
    c.next = 0;
    // Uma só largada: espera todas as partidas da fase carregarem ou se resolverem
    const ready = () => { const on = open.filter(m => m.w === null); if (on.length && !on.some(m => m.going) && on.every(m => m.room?.players.length === 2 && m.room.players.every(p => p.loaded))) for (const m of on) { m.going = true; this.rooms.go(m.room); } };
    const seat = i => c.people[i];
    for (const m of open) {
      if (seat(m.a).out || seat(m.b).out) { this.#won(c, m, seat(m.a).out ? m.b : m.a, round.length); continue; }      // desistiu no descanso
      m.room = this.rooms.match(`*${c.rounds.length}-${round.indexOf(m)}`, [seat(m.a), seat(m.b)], where, {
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
  /** Guarda e mostra; com a fase toda decidida, monta a seguinte ou encerra. */
  #step(c) {
    const round = c.rounds.at(-1);
    if (c.next === 0 && round.every(m => m.w !== null)) {
      if (round.length === 1) return this.#end(c, round[0].w);
      this.#round(c, Array.from({ length: round.length / 2 }, (_, i) => [round[2 * i].w, round[2 * i + 1].w]));
      c.next = Date.now() + this.rules.rest;
    }
    this.#save(() => this.db.saveCup(c.at, this.#pack(c)));
    this.#tell();
  }
  #pack(c) {
    return { at: c.at, phase: c.phase, people: c.people.map(({ name, pic, key, stars, wins, out, place }) => ({ name, pic, key, stars, wins, out, place })), rounds: c.rounds.map(r => r.map(({ a, b, w, s }) => ({ a, b, w, s }))) };
  }
  #end(c, champion) {
    const { play, win } = this.rules.points, n = c.people.length;
    c.phase = 'fim'; c.next = 0;
    c.people[champion].place = 1;
    for (const p of c.people) p.points = play + win * p.wins;
    const list = c.people.map(p => ({ name: p.name, place: p.place, points: p.points, title: p.place === 1 && n >= this.rules.star }));
    this.#save(async () => { await this.db.cupPoints(c.at, list); await this.db.saveCup(c.at, null); });
    this.#tell();
    for (const conn of this.eyes) this.#agenda(conn);
  }
  /** Uma gravação de cada vez, na ordem; o banco fora do ar não para o torneio. */
  #save(go) { this.saving = this.saving.then(go).catch(e => console.error('torneio:', e.message)); }

  async close() { clearInterval(this.timer); for (const p of this.cup?.people ?? []) clearTimeout(p.gone); await this.saving; }
}
