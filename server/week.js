// Torneio da semana (#109). De segunda a sábado há três por dia: cada pessoa toca na hora que quiser, até a meia-noite, e vale a melhor tentativa.
// Os vencedores do dia ganham vaga na chave de domingo, jogada do mesmo jeito, com prazo por fase; o placar final sai às 17h.
// O estado inteiro é uma conta sobre as tentativas guardadas e a hora: não há passo que se perca se o servidor dormir ou reiniciar.
import { createHash, randomBytes } from 'node:crypto';
import { draw } from './cup.js';
import { nameKey } from './db.js';
import { LEAD, songs, validResult } from './songs.js';

/** Tudo o que se troca sem mexer no resto. */
export const RULES = {
  zone: -3,                                                // Brasília (America/Sao_Paulo), sem horário de verão desde 2019
  daily: [{ diff: 0, lanes: 4 }, { diff: 1, lanes: 4 }, { diff: 2, lanes: 4 }],      // os torneios do dia: Fácil, Médio e Difícil; as músicas do jogo se revezam
  final: { diff: 1, lanes: 4 },
  tries: 3, spots: 3,                                      // tentativas em cada torneio e em cada fase da final; vagas por dia
  end: 17, step: 2,                                        // domingo: hora do placar final, e horas entre o prazo de uma fase e o da seguinte
  star: 4,                                                 // com menos gente classificada, ser campeão não vale estrela nem coroa
  points: { play: 1, spot: 3, win: 3 },                    // por torneio do dia jogado, por vaga e por vitória na final
  spare: 90e3,                                             // folga para carregar, abrir a cortina e mandar o placar
  sameIp: 8,                                               // pessoas na mesma internet, por torneio
};
const HOUR = 36e5, DAY = 24 * HOUR;
/** A semana de uma hora qualquer, de segunda a domingo, em Brasília. A id é a hora do placar final. */
export function weekOf(t, { zone, end } = RULES) {
  const d = Math.floor((t + zone * HOUR) / DAY), start = (d - (d + 3) % 7) * DAY - zone * HOUR;      // 1/1/1970 foi quinta
  return { id: start + 6 * DAY + end * HOUR, start, sunday: start + 6 * DAY, next: start + 7 * DAY };
}
/** Começo do mês, idem. */
export const monthOf = (t, zone = RULES.zone) => { const d = new Date(t + zone * HOUR); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth()) - zone * HOUR; };

/** Mais pontos; no empate, mais acertos, depois a maior sequência e, por fim, quem fez primeiro. */
export const order = (a, b) => b.score - a.score || b.hits - a.hits || b.best - a.best || a.at - b.at;
/** O mesmo sorteio sempre que a semana for a mesma (mulberry32). */
const dice = s => k => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % k; };

export class Week {
  constructor({ db, rules, clock = Date.now, beat = 1000 }) {
    Object.assign(this, { db, clock, rules: { ...RULES, ...rules }, eyes: new Set(), weeks: new Map(), ready: false, last: null, stale: false, ips: new Map() });
    this.timer = setInterval(() => this.#tick(), beat);
  }

  /** Lê a semana de agora e fecha as que acabaram com o servidor dormindo. Enquanto não consegue, ninguém joga: sem a leitura, as tentativas usadas voltariam. */
  load() { return this.loading ??= this.#load().finally(() => { this.loading = null; }); }
  async #load() {
    this.weeks.clear();
    const now = this.clock(), id = weekOf(now, this.rules).id;
    for (const w of await this.db.weekOpen()) if (w < id) { await this.#read(w); await this.#close(this.weeks.get(w)); this.weeks.delete(w); }
    await this.#read(id);
    this.last = await this.db.weekLast();
    this.ready = this.stale = true;
  }
  async #read(id) { const w = this.#week(id); for (const x of await this.db.weekTries(id)) this.#put(w, x); }
  #week(id) {
    if (!this.weeks.has(id)) this.weeks.set(id, { ...weekOf(id, this.rules), all: new Map(), stages: new Map(), people: new Map(), names: new Map(), closed: false });
    return this.weeks.get(id);
  }
  /** x: { id, stage, person, name, pic, start, score, hits, best, at }, at nulo enquanto a partida não termina. */
  #put(w, x) {
    w.all.set(x.id, x);
    if (!w.stages.has(x.stage)) w.stages.set(x.stage, new Map());
    const s = w.stages.get(x.stage);
    if (!s.has(x.person)) s.set(x.person, []);
    s.get(x.person).push(x);
    w.people.set(x.person, { name: x.name, pic: x.pic });
    w.names.set(nameKey(x.name), x.person);
  }

  /* ---------------------------------------------- contas */

  #song(w, i) { const ids = [...songs.keys()]; return ids[(Math.round(w.id / DAY) + i) % ids.length]; }
  /** O que se toca num torneio do dia ("d0.1": segunda, o segundo) ou numa fase da final ("f0"). */
  #where(w, stage) {
    if (stage[0] === 'f') return { song: this.#song(w, 6 * this.rules.daily.length + +stage.slice(1)), ...this.rules.final };
    const [d, k] = stage.slice(1).split('.').map(Number);
    return { song: this.#song(w, d * this.rules.daily.length + k), ...this.rules.daily[k] };
  }
  #top(w, stage, person) { return (w.stages.get(stage)?.get(person) ?? []).filter(x => x.score !== null).sort(order)[0] ?? null; }
  #board(w, stage) { return [...(w.stages.get(stage)?.keys() ?? [])].map(p => this.#top(w, stage, p)).filter(Boolean).sort(order); }
  #left(w, stage, person) { return this.rules.tries - (w.stages.get(stage)?.get(person)?.length ?? 0); }
  /** Até quando uma tentativa pode terminar. */
  #until(w, x) { return x.start + songs.get(this.#where(w, x.stage).song).length_ms + this.rules.spare; }

  /** Quem ganhou vaga nos dias que já acabaram: os primeiros de cada torneio, um de cada por vez. Quem já tem vaga passa a sua para o seguinte. */
  spots(w, now) {
    const got = [], has = new Set();
    for (let d = 0; d < 6 && w.start + (d + 1) * DAY <= now; d++) {
      const boards = this.rules.daily.map((_, k) => this.#board(w, `d${d}.${k}`).map(x => x.person));
      for (let left = this.rules.spots, moved = true; left > 0 && moved;) {
        moved = false;
        for (let k = 0; k < boards.length && left > 0; k++) {
          const p = boards[k].find(q => !has.has(q));
          if (p === undefined) continue;
          has.add(p); got.push({ person: p, day: d, k }); left--; moved = true;
        }
      }
    }
    return got;
  }
  /** A chave de domingo: { q, rounds, limits, champion }. Quem não toca perde; se nenhum dos dois toca, passa quem se classificou antes. */
  final(w, now) {
    const q = this.spots(w, w.sunday), n = q.length, rounds = [], limits = [];
    if (n < 2) return { q, rounds, limits, champion: n && now >= w.id ? 0 : null };
    const first = draw(n, dice(w.id / 6e4)), R = Math.log2(first.length) + 1;
    for (let r = 0; r < R; r++) {
      const limit = w.id - (R - 1 - r) * this.rules.step * HOUR, stage = `f${r}`, was = rounds[r - 1];
      limits.push(limit);
      const spent = i => { const l = w.stages.get(stage)?.get(q[i].person) ?? []; return l.length >= this.rules.tries && l.every(x => x.at !== null || now > this.#until(w, x)); };
      rounds.push(Array.from({ length: first.length / 2 ** r }, (_, i) => {
        const [a, b] = r ? [was[2 * i].w, was[2 * i + 1].w] : first[i], m = { a, b, w: null, s: null, direct: !r && b === null };
        if (m.direct) { m.w = a; return m; }
        const [x, y] = [a, b].map(k => (k === null ? null : this.#top(w, stage, q[k].person)));
        if (x || y) m.s = [x?.score ?? null, y?.score ?? null];
        if (a !== null && b !== null && (now >= limit || spent(a) && spent(b))) m.w = x && y ? (order(x, y) < 0 ? a : b) : x ? a : y ? b : Math.min(a, b);
        return m;
      }));
    }
    return { q, rounds, limits, champion: rounds[R - 1][0].w };
  }
  /** Onde a pessoa pode tocar na final agora: a fase, ou -1. */
  #turn(f, person) {
    const i = f.q.findIndex(x => x.person === person);
    return i < 0 ? -1 : f.rounds.findIndex(r => r.some(m => m.w === null && (m.a === i || m.b === i)));
  }

  /* ---------------------------------------------- mensagens */

  watch(conn, key) { conn.week = this.#person(key); this.eyes.add(conn); return this.#prize(conn).then(() => this.#show(conn)); }
  unwatch(conn) { this.eyes.delete(conn); conn.week = null; }
  /** Quem é: o resumo de uma chave que o aparelho sorteou. */
  #person(key) { return typeof key === 'string' && /^[0-9a-f]{32}$/.test(key) ? createHash('sha256').update(key).digest('hex').slice(0, 32) : null; }
  async #prize(conn) { conn.crown = !!conn.week && await this.db.weekStar(conn.week).catch(e => { console.error('semana:', e.message); return false; }); }

  #show(conn) {
    if (!this.ready) return conn.err('semana', 'Os torneios ainda estão abrindo. Espere um minuto.');
    const now = this.clock(), w = this.#week(weekOf(now, this.rules).id), me = conn.week, { tries, spots, star, daily, spare } = this.rules;
    const phase = now < w.sunday ? 'dias' : now < w.id ? 'final' : 'fim', day = Math.floor((now - w.start) / DAY), face = p => w.people.get(p);
    const m = { t: 'week', now, phase, day, tries, spots, star, count: daily.length, midnight: w.start + DAY, end: w.id, next: w.next, last: this.last, ...(conn.crown && { crown: true }) };
    const len = s => songs.get(s).length_ms + spare;
    if (phase === 'dias') {
      m.until = w.start + (day + 1) * DAY;
      m.list = daily.map((_, k) => {
        const stage = `d${day}.${k}`, at = this.#where(w, stage), board = this.#board(w, stage), i = board.findIndex(x => x.person === me);
        return { ...at, many: board.length, close: m.until - len(at.song), top: board.slice(0, 5).map(x => ({ ...face(x.person), score: x.score })), left: me ? this.#left(w, stage, me) : tries, ...(i >= 0 && { place: i + 1, score: board[i].score }) };
      });
      const q = this.spots(w, now);
      m.people = q.map(x => ({ ...face(x.person), day: x.day, k: x.k })); m.you = q.findIndex(x => x.person === me);
    } else {
      const f = this.final(w, now), r = phase === 'final' ? this.#turn(f, me) : -1;
      Object.assign(m, { people: f.q.map(x => ({ ...face(x.person), day: x.day, k: x.k })), you: f.q.findIndex(x => x.person === me), rounds: f.rounds, limits: f.limits, champion: f.champion });
      if (r >= 0) { const at = this.#where(w, `f${r}`); m.turn = { ...at, round: r, close: f.limits[r] - len(at.song), left: this.#left(w, `f${r}`, me) }; }
    }
    conn.send(m);
  }
  async top(conn, ever) { conn.send({ t: 'cup-top', ever, list: await this.db.cupTop(ever ? 0 : monthOf(this.clock(), this.rules.zone)) }); }

  /* ---------------------------------------------- jogar */

  /** Gasta uma tentativa. k: qual dos torneios do dia; no domingo não conta. */
  async go(conn, { key, k }, name, pic) {
    const now = this.clock(), w = this.#week(weekOf(now, this.rules).id), person = this.#person(key), no = text => conn.err('semana', text);
    if (!this.ready) return no('Os torneios ainda estão abrindo. Espere um minuto.');
    if (!person) return no('Este aparelho não conseguiu se identificar. Abra a tela dos torneios de novo.');
    if (now >= w.id) return no('A semana já terminou. A próxima começa na segunda-feira.');
    let stage, limit;
    if (now < w.sunday) {
      if (!Number.isInteger(k) || !this.rules.daily[k]) return;
      const day = Math.floor((now - w.start) / DAY);
      stage = `d${day}.${k}`; limit = w.start + (day + 1) * DAY;
    } else {
      const f = this.final(w, now), r = this.#turn(f, person);
      if (r < 0) return no('Hoje só joga quem está na chave da final.');
      stage = `f${r}`; limit = f.limits[r];
    }
    const at = this.#where(w, stage), owner = w.names.get(nameKey(name));
    if (this.#left(w, stage, person) <= 0) return no(`Você já usou as ${this.rules.tries} tentativas daqui.`);
    if (now + songs.get(at.song).length_ms + this.rules.spare > limit) return no('Não dá mais tempo de terminar a música antes do prazo.');
    if (owner && owner !== person) return conn.err('nome', 'Já tem alguém com esse nome no torneio da semana. Escolha outro.');
    if (!this.#fits(conn.ip, stage, person)) return no('Já tem gente demais desta mesma internet neste torneio.');
    const x = { id: randomBytes(12).toString('hex'), stage, person, name, pic: pic ?? null, start: now, score: null, hits: null, best: null, at: null };
    this.#put(w, x);                                       // antes de gravar: dois pedidos juntos não gastam a mesma tentativa
    try { await this.db.weekGo(w.id, x); } catch (e) {
      const l = w.stages.get(stage).get(person);
      l.splice(l.indexOf(x), 1); w.all.delete(x.id);
      throw e;
    }
    conn.week = person; conn.send({ t: 'week-play', id: x.id, ...at, left: this.#left(w, stage, person), until: this.#until(w, x) });
    this.stale = true;
  }
  #fits(ip, stage, person) {
    const day = Math.floor(this.clock() / DAY);
    if (this.day !== day) { this.day = day; this.ips.clear(); }
    const k = `${ip}/${stage}`, all = this.ips.get(k) ?? this.ips.set(k, new Set()).get(k);
    return all.size < this.rules.sameIp || all.has(person) ? !!all.add(person) : false;
  }
  /** Fim de uma tentativa. O aparelho repete o pedido até ter resposta: o que já entrou responde igual. */
  async end(conn, m) {
    if (!this.ready) return;                               // sem resposta, o aparelho pede de novo
    const now = this.clock(), person = this.#person(m.key), w = [...this.weeks.values()].find(v => v.all.has(m.id)), x = w?.all.get(m.id), no = text => conn.send({ t: 'week-done', id: m.id, ok: false, text });
    if (!x || x.person !== person) return no('Essa partida não vale para o torneio.');
    if (x.at === null) {
      const at = this.#where(w, x.stage);
      if (now > this.#until(w, x)) return no('O placar chegou depois do prazo e não valeu.');
      if (!validResult(m, at) || m.failed !== true && now - x.start < songs.get(at.song).length_ms - LEAD) return no('O placar não bate com a música.');
      const y = m.failed === true ? { at: now } : { score: m.score, hits: m.hits, best: m.best, at: now };       // o fogo apagou: a tentativa foi gasta e não vale
      await this.db.weekEnd(x.id, { ...x, ...y });
      Object.assign(x, y);
      this.stale = true;
    }
    if (x.score === null) return no('O fogo apagou antes do fim, e a tentativa não valeu.');
    const top = this.#top(w, x.stage, person);
    conn.send({ t: 'week-done', id: x.id, ok: true, score: x.score, top: top.score, best: top === x, left: this.#left(w, x.stage, person), final: x.stage[0] === 'f', place: x.stage[0] === 'f' ? 0 : this.#board(w, x.stage).indexOf(top) + 1 });
  }

  /* ---------------------------------------------- o tempo passando */

  #tick() {
    const now = this.clock(), slot = Math.floor(now / 6e4);
    if (!this.ready) { if (this.slot !== slot) { this.slot = slot; this.load().catch(e => console.error('semana:', e.message)); } return; }
    const { id } = weekOf(now, this.rules), w = this.#week(id);
    for (const v of this.weeks.values()) if (now >= v.id && !v.closed) this.#close(v).then(() => { this.stale = true; if (v.id !== id) this.weeks.delete(v.id); }).catch(e => { v.closed = false; console.error('semana:', e.message); });
      else if (v.closed && v.id !== id) this.weeks.delete(v.id);
    if (this.slot !== slot || w !== this.now) { this.slot = slot; this.now = w; this.stale = true; }      // prazos caem em minuto cheio
    if (!this.stale) return;
    this.stale = false;
    for (const conn of this.eyes) this.#show(conn);
  }
  /** Fecha a semana: pontos de cada pessoa e, com gente bastante, a estrela de campeão. Repetir não muda nada. */
  async #close(w) {
    if (w.closed) return;
    w.closed = true;
    const f = this.final(w, w.id), { play, spot, win } = this.rules.points, list = new Map(), get = p => list.get(p) ?? list.set(p, { person: p, ...w.people.get(p), place: 0, points: 0, title: 0 }).get(p);
    for (const [stage, s] of w.stages) if (stage[0] === 'd') for (const p of s.keys()) if (this.#top(w, stage, p)) get(p).points += play;
    for (const { person } of f.q) get(person).points += spot;
    f.rounds.forEach(r => r.forEach(m => { if (m.direct) return; get(f.q[m.w].person).points += win; get(f.q[m.w === m.a ? m.b : m.a].person).place = r.length + 1; }));
    if (f.champion !== null) Object.assign(get(f.q[f.champion].person), { place: 1, title: +(f.q.length >= this.rules.star) });
    if (list.size) await this.db.cupPoints(w.id, [...list.values()], f.q.length);
    this.last = await this.db.weekLast();
    for (const conn of this.eyes) await this.#prize(conn);
  }

  close() { clearInterval(this.timer); }
}
