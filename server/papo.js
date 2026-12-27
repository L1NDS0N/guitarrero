// Chat da sala (#111): texto entre quem está nela, antes, durante e depois da música. Fica só na memória, até PAGE mensagens, e some com a sala.
// Só fala e escuta quem disse que sabe ("papo-on"): jogo antigo não recebe nada, e o de cá diz a quem escreve que ninguém ouve.
import { Quota } from './accounts.js';
import { cleanText } from './people.js';
import { int } from './songs.js';

export const PAGE = 50;

export class Papo {
  constructor({ people, now = () => Date.now(), limit = 8 }) {
    Object.assign(this, { people, now });
    this.rooms = new WeakMap();                          // sala -> { n, list: [{ n, from, name, pic, text, at }] }
    this.quota = new Quota(limit, 10000);
  }
  #of(r) { let t = this.rooms.get(r); if (!t) this.rooms.set(r, t = { n: 0, list: [] }); return t; }
  /** q ouve o que p escreve. */
  #hears(q, p) { return q !== p && !!q.conn && !!q.papo && !q.deaf?.has(p) && !p.deaf?.has(q) && !(q.conn && p.conn && this.people.apart(q.conn, p.conn)); }
  /** Quantas pessoas da sala recebem o que cada uma escrever. */
  #tell(r) { for (const p of r.players) if (p.conn && p.papo !== undefined) p.conn.send({ t: 'papo-on', on: p.papo, others: r.players.filter(q => this.#hears(q, p)).length }); }

  /** Devolve falso se a mensagem não é daqui. */
  handle(conn, m) {
    if (!['papo-on', 'papo', 'papo-report'].includes(m.t)) return false;
    const { room: r, player: p } = conn;
    if (!r || r.cup) return;
    const t = this.#of(r);
    if (m.t === 'papo-on') { p.papo = m.on === true; p.since ??= t.n; return this.#tell(r); }
    if (m.t === 'papo-report') return this.#report(r, conn, t.list.find(x => x.n === m.n));
    const text = cleanText(m.text), at = this.now();
    if (!text || !p.papo) return;
    if (at - (this.swept ?? 0) > 60000) { this.swept = at; this.quota.prune(at); }
    if (!this.quota.take(`${r.code}/${p.key}`, at)) return conn.send({ t: 'papo', err: 'calma', c: m.c, text: 'Muitas mensagens seguidas. Espere um pouco.' });
    const x = { n: ++t.n, from: p, name: p.name, pic: p.pic, text, at };
    t.list.push(x);
    if (t.list.length > PAGE) t.list.shift();
    const { from, ...out } = x;
    conn.send({ t: 'papo', me: true, ...int(m.c, 0, 1e9) && { c: m.c }, ...out });
    for (const q of r.players) if (this.#hears(q, p)) q.conn.send({ t: 'papo', me: false, ...out });
  }
  /** O que foi dito na sala, para quem denuncia: só o que esta pessoa pôde ver. */
  copy(conn) {
    const { room: r, player: p } = conn, t = r && this.rooms.get(r);
    return t ? t.list.filter(x => x.n > (p.since ?? Infinity)).map(x => ({ by: x.from === p ? 'quem denunciou' : x.name, text: x.text, at: x.at })) : [];
  }
  async #report(r, conn, x) {
    const p = conn.player;
    if (!x || x.from === p || p.deaf?.has(x.from)) return;
    (p.deaf ??= new Set()).add(x.from);                  // os dois deixam de se ler já, com conta ou sem
    this.#tell(r);
    conn.send({ t: 'papo-reported', n: x.n, name: x.name, kept: await this.people.told(conn, x.from, this.copy(conn)) });
  }
}
