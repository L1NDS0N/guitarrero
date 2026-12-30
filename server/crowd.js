// Plateia: os eventos da partida de cada pessoa, conferidos um a um, e a entrega deles a quem assiste. Igual a Crowd.java na sala da Wi-Fi.
// Quem assiste só entra e sai. Quem joga manda `ev` (web/js/tape.js) apenas enquanto há plateia, ou enquanto a outra pessoa quer ver a esteira dele.
import { int } from './songs.js';

export const SEATS = 20, ALL = 300, RATE = 15;              // pessoas por sala e no servidor inteiro; mensagens por segundo de cada uma
export const PACE = 200, CHUNK = 300;                       // ms entre entregas; eventos por entrega
export const CHEERS = ['palma', 'assobio', 'fogo'], CALM = 1500, SUM = 500;      // reações da plateia; ms entre duas da mesma pessoa; ms que a sala junta antes de mandar
const LOT = 70, MOST = 16000, BAD = 5, KINDS = 14, AHEAD = 3000;      // eventos por lote e por partida; lotes ruins até desistir; ms que um evento pode estar adiantado

/** Eventos de uma pessoa numa partida: três inteiros cada (hora na música, tipo, valor). */
export class Log {
  /** top: { score, notes } possíveis; lanes: pistas. */
  constructor(top, lanes) { Object.assign(this, { l: [], k: 0, bad: 0, done: new Uint8Array(top.notes), max: [top.notes - 1, top.notes - 1, top.notes - 1, top.notes - 1, lanes - 1, lanes - 1, 0, 0, 2, 0, 23, 4, top.score, 1000] }); }
  get next() { return this.l.length / 3; }

  /** Guarda o lote m, que chegou no tempo now da música. 1: entrou algo; 0: nada novo, ou não serve; -1: falta um pedaço antes dele. */
  add(m, now) {
    const { e, n } = m;
    if (this.bad >= BAD) return 0;
    if (!Array.isArray(e) || !e.length || e.length % 3 || e.length > LOT * 3 || !int(n, 0, MOST) || !int(m.k, 0, 1023)) { this.bad++; return 0; }
    if (n > this.next) return -1;
    const from = (this.next - n) * 3, seen = new Set();
    let last = this.l.length ? this.l[this.l.length - 3] : -10000;
    if (from >= e.length || this.next + (e.length - from) / 3 > MOST) return 0;
    for (let i = from; i < e.length; i += 3) {
      const [t, kind, v] = [e[i], e[i + 1], e[i + 2]];
      const good = int(t, last, now + AHEAD) && int(kind, 0, KINDS - 1) && int(v, 0, this.max[kind]) && !(kind < 3 && (this.done[v] || seen.has(v)));      // cada nota só se resolve uma vez
      if (!good) { this.bad++; return 0; }
      if (kind < 3) seen.add(v);
      last = t;
    }
    for (const v of seen) this.done[v] = 1;
    for (let i = from; i < e.length; i++) this.l.push(e[i]);
    this.k = m.k;
    return 1;
  }
}

/** Entrega a quem assiste (conn) o que falta de cada partida; seen: até onde já foi. Devolve false se a conexão está cheia: o resto fica para a próxima. */
export function feed(conn, players, at, seen = conn.bench.at) {
  for (const p of players) {
    if (!p.log) continue;
    let from = seen.get(p) ?? 0;
    while (from < p.log.next) {
      if (!conn.free()) return false;
      const e = p.log.l.slice(from * 3, (from + CHUNK) * 3);
      conn.send({ t: 'tape', at, who: p.who, k: p.log.k, n: from, e });
      seen.set(p, from += e.length / 3);
    }
  }
  return true;
}
