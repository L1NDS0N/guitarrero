// A tela da campanha (#167): escolher as músicas, ver o caminho e tocar a próxima. Igual a CampanhaScreen.java; as contas são de campanha.js.
// Segue os menus novos (#192): papel para a informação, as músicas no escuro, um botão principal só.
import { MIN, at, far, list, need, open, tidy, toggle } from './campanha.js';

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const act = (text, go, cls = '') => { const b = el('button', text, cls); b.type = 'button'; b.onclick = go; return b; };

export class Campanha {
  #sel = null; #picking = false; #end = false;
  /** home: { opt, store(), songs() as da pessoa, levels() os nomes das dificuldades, begin(música), add() pôr música, close() } */
  constructor(home) {
    this.home = home;
    home.opt.campanha = tidy(home.opt.campanha);
    this.box = document.querySelector('#campanha');
    addEventListener('keydown', e => {
      if (this.box.hidden || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape' && !e.repeat) { e.preventDefault(); this.back(); }
      const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], all = [...this.box.querySelectorAll('button:not(:disabled)')];
      if (by) { e.preventDefault(); all[(all.indexOf(document.activeElement) + by + all.length) % all.length]?.focus(); }
    });
  }
  get data() { return this.home.opt.campanha; }
  set data(c) { this.home.opt.campanha = c; this.home.store(); }
  /** Só as que têm notas em toda dificuldade: a campanha nunca para numa vazia. */
  #here() { return this.home.songs().filter(s => s.notes.every(n => n)); }
  get songs() { const all = this.#here(); return list(this.data, all.map(s => s.id)).map(id => all.find(s => s.id === id)); }

  /** Onde ela está: a primeira ainda não vencida; o tamanho da lista, se acabou. */
  get at() { return at(this.data, this.songs.map(s => s.id)); }
  get done() { return this.at === this.songs.length; }
  /** Ao chegar, do menu ou de uma partida: escolhida, a próxima. */
  enter() {
    this.#picking = false; this.#sel = null; this.#end = true;
    this.draw();
    this.box.querySelector('.principal:not(:disabled), .musicas button')?.focus({ preventScroll: true });
  }
  back() { if (this.#picking && this.songs.length >= MIN) { this.#picking = false; this.draw(); } else this.home.close(); }

  draw() {
    const { home } = this, old = document.activeElement, was = this.box.contains(old) ? old.dataset.id ?? old.textContent : null, top = this.box.querySelector('.musicas')?.scrollTop ?? 0, first = !this.box.childElementCount;
    if (this.songs.length < MIN) this.#picking = true;
    const head = el('header'), paper = el('div', '', 'papel'), ul = el('ul', '', 'musicas');
    head.append(act('Voltar', () => this.back(), 'voltar'), el('h2', 'Campanha'));
    if (this.#picking) this.#pick(head, paper, ul); else this.#path(head, paper, ul);
    this.box.replaceChildren(head, paper, ul);
    if (!first && !this.#end) ul.scrollTop = top; else ul.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
    this.#end = false;
    if (was !== null) [...this.box.querySelectorAll('button')].find(b => (b.dataset.id ?? b.textContent) === was)?.focus({ preventScroll: true });
  }
  #row(ul, s, mark, side) {
    const li = el('li'), b = act('', null), who = el('span');
    b.dataset.id = s.id;
    who.append(el('strong', s.title), el('small', s.artist || 'Sem artista'));
    b.append(el('b', mark), who, side);
    li.append(b); ul.append(li);
    return b;
  }
  #pick(head, paper, ul) {
    const all = this.#here(), ids = all.map(s => s.id), l = list(this.data, ids), done = act('Pronto', () => { this.#picking = false; this.#end = true; this.draw(); this.box.querySelector('.principal')?.focus(); }, 'principal'), say = el('p', need(l), 'falta');
    head.append(act('Pôr música', () => this.home.add()));
    say.setAttribute('role', 'status'); done.disabled = l.length < MIN;
    paper.append(el('h3', `Escolha ${MIN} músicas suas ou mais`), say, el('p', all.length ? 'A ordem em que você marca é a ordem da campanha.' : 'Aqui entram as músicas que você põe em Minhas Músicas.'), done);
    for (const s of all) {
      const i = l.indexOf(s.id), b = this.#row(ul, s, i < 0 ? '' : i + 1, el('i'));
      b.setAttribute('aria-pressed', i >= 0);
      b.onclick = () => { this.data = toggle(this.data, s.id); this.draw(); };
    }
    if (!all.length) ul.append(el('li', 'Nenhuma música sua ainda.', 'vazia'));
  }
  #path(head, paper, ul) {
    const { home, data } = this, all = this.songs, l = all.map(s => s.id), now = at(data, l), levels = el('div', '', 'opcoes');
    if (!l.includes(this.#sel) || !open(data, l, l.indexOf(this.#sel))) this.#sel = l[now] ?? l[0];
    const sel = all[l.indexOf(this.#sel)];
    head.append(act('Mudar as músicas', () => { this.#picking = true; this.#end = true; this.draw(); }));
    levels.setAttribute('role', 'group'); levels.setAttribute('aria-label', 'Dificuldade');
    home.levels().forEach((d, i) => { const b = act(d, () => { home.opt.diff = i; home.store(); this.draw(); }); b.setAttribute('aria-pressed', home.opt.diff === i); levels.append(b); });
    paper.append(el('h3', far(data, l)), el('p', sel.title, 'qual'), levels, act('Tocar', () => home.begin(sel), 'principal'));
    all.forEach((s, i) => {
      const stars = data.won[s.id], can = open(data, l, i), side = el('i', stars ? '★'.repeat(stars) + '☆'.repeat(5 - stars) : can ? 'Agora' : 'Fechada');
      if (stars) { side.setAttribute('role', 'img'); side.setAttribute('aria-label', `Vencida com ${stars} de 5 estrelas`); }
      const b = this.#row(ul, s, i + 1, side);
      b.disabled = !can; b.setAttribute('aria-current', s === sel);
      b.onclick = () => { this.#sel = s.id; this.draw(); };
    });
  }
}
