// Quem joga pela internet (#111): o que o servidor contou e as falas da tela. Só contas, sem página: igual a Folk.java, conferido por tests/folk_test.mjs.
// O protocolo está em server/README.md, e a tela, em gente.js.
export const DAYS = 7, LETTERS = 300;
const many = (n, one, more) => (n === 1 ? `1 ${one}` : `${n} ${more}`);

export class Folk {
  constructor() { this.clear(); }
  /** Sem conta, sem conexão ou conta trocada: nada do que se sabia vale. */
  clear() { Object.assign(this, { id: null, show: true, chat: true, list: null, total: 0, friends: [], blocked: [], who: null, talk: null, dare: null, mine: null }); }

  /** Guarda a mensagem do servidor e devolve o aviso que a pessoa deve ler, ou ''. */
  got(m, now) {
    switch (m.t) {
      case 'me':
        if (!m.id) { this.clear(); return ''; }
        this.id = m.id; this.show = m.show; this.chat = m.chat;
        return '';
      case 'people':
        this.total = m.total;
        this.list = m.at ? [...(this.list ?? []).slice(0, m.at), ...m.list] : m.list;
        return '';
      case 'friends': {
        const was = new Map(this.friends.map(f => [f.id, f.state]));
        this.friends = m.list.sort((a, b) => order(a) - order(b) || b.news - a.news || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)); this.blocked = m.blocked;
        if (this.who) this.who.friend = this.friends.find(f => f.id === this.who.id)?.state ?? 'no';
        const x = this.friends.find(f => was.has(f.id) && was.get(f.id) !== f.state && f.state === 'yes');
        return x ? `${x.name} agora está na sua lista de amigos.` : '';
      }
      case 'friend': { const f = this.friends.find(x => x.id === m.id); if (f) { f.online = m.online; f.busy = false; } return ''; }
      case 'who': this.who = m.gone ? null : m; return m.gone ? 'Essa pessoa não está mais aqui.' : '';
      case 'chat': this.talk = { id: m.id, name: m.name, pic: m.pic, off: m.off, list: m.list, wait: [] }; this.#news(m.id, 0); return '';
      case 'said': return this.#said(m);
      case 'daring': this.mine = { id: m.id, name: m.name, until: now + m.ms }; return '';
      case 'dared': this.dare = { id: m.id, name: m.name, pic: m.pic, friend: m.friend, song: m.song, diff: m.diff, lanes: m.lanes, until: now + m.ms }; return '';
      case 'dare-end': {
        const out = this.mine?.id === m.id, name = m.name ?? this.dare?.name ?? this.mine?.name ?? 'A outra pessoa';
        if (out) this.mine = null; if (this.dare?.id === m.id) this.dare = null;
        return { recusou: out ? `${name} não quis jogar agora.` : '', demora: out ? `${name} não respondeu.` : 'Esse convite já venceu.', saiu: `${name} saiu.`, tocando: out ? `${name} começou outra música.` : `${name} já está em outra partida.`, desistiu: out ? '' : `${name} desistiu do desafio.` }[m.why] ?? '';
      }
      default: return '';
    }
  }
  #news(id, n) { const f = this.friends.find(x => x.id === id); if (f) f.news = n === null ? f.news + 1 : n; }
  #said(m) {
    const t = this.talk?.id === m.id ? this.talk : null;
    if (m.err) { if (t) t.wait = t.wait.filter(w => w.c !== m.c); return m.text; }
    if (t) {
      if (m.c !== undefined) t.wait = t.wait.filter(w => w.c !== m.c);
      if (!t.list.some(x => x.n === m.n)) t.list.push({ n: m.n, me: m.me, text: m.text, at: m.at });
      return '';
    }
    if (m.me) return '';
    this.#news(m.id, null);
    return `${m.name}: ${m.text}`;
  }
  /** Mensagem escrita aqui e ainda sem resposta do servidor. */
  write(text, c) { this.talk.wait.push({ text, c }); }
  /** Convite vencido sem o servidor avisar: a conexão pode ter caído. */
  tick(now) { if (this.dare && now > this.dare.until + 3000) this.dare = null; if (this.mine && now > this.mine.until + 3000) this.mine = null; }
  /** Mensagens novas e pedidos de amizade, para o número no botão. */
  get news() { return this.friends.reduce((n, f) => n + f.news + (f.state === 'asks' ? 1 : 0), 0); }
}
const order = f => (f.state === 'asks' ? 0 : f.state === 'asked' ? 3 : f.online ? 1 : 2);

export const line = p => `${p.busy ? 'Tocando agora' : 'Livre para jogar'}${{ yes: ', da sua lista de amigos', asks: ', pediu sua amizade', asked: ', falta aceitar seu pedido' }[p.friend] ?? ''}`;
export const pal = f => (f.state === 'asks' ? 'Pediu sua amizade' : f.state === 'asked' ? 'Falta aceitar seu pedido' : `${f.online ? (f.busy ? 'Tocando agora' : 'Livre para jogar') : 'Fora do jogo agora'}${f.news ? `, ${many(f.news, 'mensagem nova', 'mensagens novas')}` : ''}`);
export const record = w => (w.games ? `${many(w.wins, 'vitória', 'vitórias')} em ${many(w.games, 'desafio', 'desafios')}` : 'Ainda não jogou desafios.');
export const status = w => (w.online ? (w.busy ? 'Tocando agora' : 'Livre para jogar') : 'Fora do jogo agora');
export const people = (n, show) => (n ? `${many(n, 'pessoa no jogo', 'pessoas no jogo')} agora${show ? '' : '. Você não aparece para elas'}.` : `Ninguém mais por aqui agora${show ? '. Quem chegar vai ver você' : ', e você está fora da lista'}.`);
export const friendButton = s => ({ no: 'Adicionar amigo', asked: 'Cancelar o pedido', asks: 'Aceitar amizade', yes: 'Desfazer amizade' })[s];
export const secs = ms => `${Math.max(0, Math.ceil(ms / 1000))} s`;
