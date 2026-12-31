// A conversa no Quintal (#251): quem está em qual lugar em volta do fogo, o que cada um acabou de dizer e onde cabe cada balão. Só contas, sem página: igual a Roda.java, conferido por tests/roda_test.mjs.
// O protocolo está em server/README.md, e a tela, em rodaview.js. Nada do que se fala é guardado: o balão some, e quem chega não lê o que veio antes.
export const LETTERS = 160, SEATS = 8;
export const TALK = 1, THINK = 2;
const DOTS = 5000;                                           // "escrevendo" sem notícia nova vale isto
/** Quanto o balão fica: o tempo de ler, com folga. */
export const stay = text => Math.min(12000, 3500 + [...text].length * 75);
/** Quanto a boca se mexe. */
export const speak = text => Math.min(5000, 700 + [...text].length * 45);

export class Roda {
  constructor() { this.clear(); }
  /** Saiu, ou caiu a conexão. */
  clear() { this.inside = false; this.total = 0; this.seats = Array(SEATS).fill(null); this.said = new Map(); this.dots = new Map(); }

  /** Guarda a mensagem do servidor e devolve o aviso que a pessoa deve ler, ou ''. */
  got(m, now) {
    switch (m.t) {
      case 'yard': {
        this.inside = true; this.total = m.total;
        const left = new Map(m.list.map(p => [p.id, p]));
        this.seats = this.seats.map(p => { const q = p && left.get(p.id); if (q) left.delete(q.id); return q ?? null; });        // quem já estava não muda de lugar
        for (const p of [...left.values()].sort((a, b) => !!b.me - !!a.me)) { const k = this.seats.indexOf(null); if (k >= 0) this.seats[k] = p; }
        for (const l of [this.said, this.dots]) for (const id of [...l.keys()]) if (!this.seats.some(p => p?.id === id)) l.delete(id);
        return '';
      }
      case 'yard-said':
        if (m.err) return m.text;
        this.dots.delete(m.id);
        this.said.delete(m.id); this.said.set(m.id, { text: m.text, at: now });       // o mais novo, por último
        return '';
      case 'yard-dots': if (m.on) this.dots.set(m.id, now + DOTS); else this.dots.delete(m.id); return '';
      case 'yard-reported': return `Denúncia enviada. ${m.name} não encontra mais você.`;
      case 'yard-off': this.clear(); return 'Seu chat foi desligado, e você saiu da conversa.';
      default: return '';
    }
  }
  tick(now) {
    for (const [id, s] of this.said) if (now >= s.at + stay(s.text)) this.said.delete(id);
    for (const [id, end] of this.dots) if (now >= end) this.dots.delete(id);
  }
  /** O que o boneco deste lugar faz agora. */
  bits(seat, now) {
    const p = this.seats[seat], s = p && this.said.get(p.id);
    return !p ? 0 : s && now < s.at + speak(s.text) ? TALK : this.dots.has(p.id) ? THINK : 0;
  }
  /** Os balões, do mais novo para o mais velho: [lugar, texto], com o texto vazio em quem está escrevendo e não tem fala por ler. */
  get balloons() {
    const seat = id => this.seats.findIndex(p => p?.id === id);
    return [...[...this.said].reverse().map(([id, s]) => [seat(id), s.text]), ...[...this.dots.keys()].filter(id => !this.said.has(id)).map(id => [seat(id), ''])];
  }
}

/** Onde fica cada balão, do mais novo para o mais velho. items: { x, top, w, h }, o meio e o alto da cabeça e o tamanho do balão. O mais novo fica colado em quem falou; os outros sobem até caber, e o que não cabe fica por baixo.
    corner: [largura, altura] do botão Voltar, que balão nenhum cobre. */
export function place(items, width, ceil, corner) {
  const put = [];
  for (const { x, top, w, h } of items) {
    const left = Math.max(6, Math.min(width - w - 6, x - w / 2)), roof = left < corner[0] ? Math.max(ceil, corner[1]) : ceil;
    let y = Math.max(roof, top - h - 10), under = false;
    for (let k = 0; k <= put.length; k++) {
      const hit = put.find(b => !b.under && left < b.x + b.w + 4 && left + w + 4 > b.x && y < b.y + b.h + 4 && y + h + 4 > b.y);
      if (!hit) break;
      if (hit.y - h - 5 < roof) { under = true; y = Math.max(roof, top - h - 10); break; }
      y = hit.y - h - 5;
    }
    put.push({ x: left, y, w, h, under });
  }
  return put;
}
/** As plaquinhas com os nomes, ao pé de cada um: { x, foot, w }, com o meio. Quem cairia por cima da vizinha desce uma linha. Devolve [esquerda, alto] de cada uma. */
export function plates(items, width, h) {
  const put = [];
  for (const { x, foot, w } of items) {
    const left = Math.max(2, Math.min(width - w - 2, x - w / 2));
    let y = foot + 2;
    for (let k = 0; k <= put.length; k++) {
      const hit = put.find(b => left < b.x + b.w + 2 && left + w + 2 > b.x && y < b.y + h + 1 && y + h + 1 > b.y);
      if (!hit) break;
      y = hit.y + h + 2;
    }
    put.push({ x: left, y, w });
  }
  return put.map(b => [b.x, b.y]);
}
export const people = n => (n < 2 ? 'Só você por enquanto' : `${n} pessoas na conversa`);
