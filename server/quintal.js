// O Quintal (#251): a conversa de todo mundo que está na internet, em volta da mesma fogueira. O servidor só repassa a quem está lá naquele instante:
// nada do que se fala vai ao banco, a arquivo, a registro ou fica na memória, e quem chega não lê o que veio antes. Só com a conta sem senha (people.js).
import { Quota } from './accounts.js';
import { cleanText } from './people.js';
import { int } from './songs.js';

export const RULES = {
  seats: 8,               // bonecos na tela de cada pessoa, com o dela
  crowd: 200,             // pessoas ao mesmo tempo
  letters: 160,           // por fala: tem de caber num balão
  say: 8, every: 10000,   // falas por pessoa neste tempo, em ms
  dots: 700,              // entre dois avisos de "escrevendo"
};

export class Quintal {
  constructor({ people, now = () => Date.now(), rules } = {}) {
    Object.assign(this, { people, now, rules: { ...RULES, ...rules } });
    this.in = new Map();                                 // pessoa -> { p, conns, came, spoke, dots }; spoke e came dizem quem fica na tela
    this.turn = 0;                                       // ordem de chegada e de fala: um contador, não a hora
    this.quota = new Quota(this.rules.say, this.rules.every);
  }
  has(p) { return this.in.has(p); }
  #hears(q, p) { return !this.people.apart({ me: q.p }, { me: p.p }); }
  #tell(x, m) { for (const c of x.conns) c.send(m); }

  /** Quem q vê: ela mesma e os que falaram por último; quem nunca falou, pela ordem de chegada. */
  #seen(q) {
    const all = [...this.in.values()].filter(x => x !== q && this.#hears(q, x)).sort((a, b) => b.spoke - a.spoke || a.came - b.came);
    return { total: all.length + 1, list: [q, ...all.slice(0, this.rules.seats - 1)].sort((a, b) => a.came - b.came).map(({ p }) => ({ id: p.id, name: p.name, pic: p.pic, ...p === q.p && { me: true } })) };
  }
  /** Manda a lista a quem ainda não tem esta. */
  #show(only) {
    for (const q of only ? [only] : this.in.values()) {
      const m = this.#seen(q), key = JSON.stringify(m);
      if (key === q.sent && !only) continue;
      q.sent = key;
      this.#tell(q, { t: 'yard', ...m });
    }
  }

  /** Devolve falso se a mensagem não é daqui. */
  handle(conn, m) {
    if (!['yard-in', 'yard-out', 'yard-say', 'yard-dots', 'yard-report'].includes(m.t)) return false;
    const p = conn.me;
    if (m.t === 'yard-out') return this.drop(conn);
    if (!p) return conn.err('conta', 'Para conversar no Quintal é preciso guardar o progresso numa conta. Não pede e-mail nem senha.');
    let x = this.in.get(p);
    if (m.t === 'yard-in') {
      if (!p.chat) return conn.err('chat', 'Seu chat está desligado.');
      if (!x && this.in.size >= this.rules.crowd) return conn.err('cheio', 'O Quintal está cheio. Tente daqui a pouco.');
      if (!x) this.in.set(p, x = { p, conns: new Set(), came: ++this.turn, spoke: 0, dots: 0 });
      x.conns.add(conn);
      this.#show(x);
      return this.#show();
    }
    if (!x?.conns.has(conn)) return;
    const at = this.now();
    if (m.t === 'yard-dots') {
      const on = m.on === true;
      if (on ? at - x.dots < this.rules.dots : !x.dots) return;
      x.dots = on ? at : 0;
      for (const q of this.in.values()) if (q !== x && this.#hears(q, x)) this.#tell(q, { t: 'yard-dots', id: p.id, on });
      return;
    }
    if (m.t === 'yard-report') return this.#report(x, conn, m.id);
    const text = cleanText(m.text, this.rules.letters), c = int(m.c, 0, 1e9) ? m.c : undefined;
    if (!text) return;
    if (at - (this.swept ?? 0) > 60000) { this.swept = at; this.quota.prune(at); }
    if (!this.quota.take(p.conta, at)) return conn.send({ t: 'yard-said', err: 'calma', c, text: 'Muitas falas seguidas. Espere um pouco.' });
    x.spoke = ++this.turn; x.dots = 0;
    this.#show();                                        // quem estava fora da tela entra nela antes do balão
    for (const q of this.in.values()) if (q === x || this.#hears(q, x)) for (const k of q.conns) k.send({ t: 'yard-said', id: p.id, name: p.name, pic: p.pic, text, ...k === conn && { c } });
  }
  /** Bloqueia na hora e conta a denúncia, sem texto: aqui não há cópia de nada. */
  async #report(x, conn, id) {
    const q = [...this.in.values()].find(q => q.p.id === id);
    if (!q || q === x) return conn.err('sumiu', 'Essa pessoa não está mais aqui.');
    await this.people.told(conn, q.p, [], 'quintal');
    conn.send({ t: 'yard-reported', id, name: q.p.name });
  }
  /** Esta conexão saiu do Quintal, da conta ou da internet. */
  drop(conn) {
    for (const x of this.in.values()) if (x.conns.delete(conn) && !x.conns.size) { this.in.delete(x.p); this.#show(); return; }
  }
  /** Bloqueio, nome novo ou chat desligado: quem está lá vê a mudança já. */
  fresh() {
    for (const x of [...this.in.values()]) if (!x.p.chat) { this.#tell(x, { t: 'yard-off' }); this.in.delete(x.p); }
    this.#show();
  }
}
