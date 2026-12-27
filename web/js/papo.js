// Chat da sala (#111): o que chegou e o que falta ler. Só contas, sem página: igual a Papo.java, conferido por tests/pals_test.mjs. As telas estão em conversa.js.
export const QUICK = ['Boa!', 'Eita!', 'Segura!', 'Simbora!', 'Kkkkk', 'Mais uma?'];      // de um toque só, durante a música
const PAGE = 50, SHOW = 6000;

export class Papo {
  constructor() { this.clear(); }
  /** Sala nova: nada do que se disse na outra. on: a sala tem chat e ele está ligado; null: o servidor não respondeu, porque é antigo. */
  clear() { Object.assign(this, { on: null, others: 0, list: [], news: 0, last: null }); }
  /** Guarda a mensagem do servidor e devolve o aviso que a pessoa deve ler, ou ''. open: a conversa está na tela. */
  got(m, now, open) {
    if (m.t === 'papo-on') { this.on = m.on; this.others = m.others; return ''; }
    if (m.t === 'papo-reported') { this.list = this.list.filter(x => x.me || x.name !== m.name); this.last = null; return `${m.kept ? 'Denúncia enviada.' : 'Pronto.'} Você e ${m.name} não se leem mais.`; }
    if (m.t !== 'papo') return '';
    if (m.err) return m.text;
    this.list.push({ n: m.n, me: m.me, name: m.name, pic: m.pic, text: m.text });
    if (this.list.length > PAGE) this.list.shift();
    if (m.me) return '';
    if (!open) { this.news++; this.last = { name: m.name, pic: m.pic, text: m.text, until: now + SHOW }; }
    return '';
  }
  read() { this.news = 0; this.last = null; }
  /** O balão que está no ar, ou nulo. */
  bubble(now) { return this.last && now < this.last.until ? this.last : null; }
  /** Por que ninguém responde, ou ''. people: quantas há na sala. */
  hint(people) {
    if (this.on === false) return 'Seu chat das salas está desligado.';
    if (people < 2) return 'Falta alguém na sala.';
    return this.others ? '' : people > 2 ? 'Ninguém aqui recebe a conversa: o jogo deles é antigo ou o chat está desligado.' : 'A outra pessoa não recebe a conversa: o jogo dela é antigo ou o chat está desligado.';
  }
  label() { return this.news ? `Conversa (${this.news})` : 'Conversa'; }
}
