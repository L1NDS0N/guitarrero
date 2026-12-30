// Minhas Músicas (#192): todas em ordem alfabética ou uma pilha para cada artista, procurar, as letras e o artista aberto; e as perguntas da tela. Igual a Mine.java.
// Só mostra e escolhe: o que muda numa música é de main.js. A ordem e os grupos vêm de find.js. Nada do que se escolhe aqui fica guardado.
import { cover, near } from './passos.js';
import { find, initial, letters, shelf, sorted } from './find.js';
import { fold } from './tags.js';

const $ = s => document.querySelector(s);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const button = (text, act, cls = '') => { const b = el('button', cls, ...text === '' ? [] : [text]); b.type = 'button'; b.onclick = act; return b; };

/** Uma pergunta, em papel e sem X: as respostas estão nos botões. Devolve true, ou o texto se há campo; null se a pessoa desistiu. field: [rótulo, valor, tamanho máximo]. */
export function ask({ title, text = '', yes, no = 'Cancelar', field }) {
  const box = $('#pergunta'), form = el('form'), go = el('button', 'principal', yes), h = el('h2', '', title), input = field && el('input');
  h.id = 'pergunta-titulo'; go.type = 'submit';
  if (input) { input.value = field[1]; input.maxLength = field[2]; input.setAttribute('aria-label', field[0]); input.oninput = () => { go.disabled = !input.value.trim(); }; }
  form.append(h, ...text ? [el('p', '', text)] : [], ...input ? [input] : [], el('div', 'botoes', button(no, () => box.close()), go));
  box.replaceChildren(form);
  return new Promise(ok => {
    let said = null;
    form.onsubmit = e => { e.preventDefault(); said = input ? input.value.trim() : true; box.close(); };
    box.addEventListener('close', () => ok(said), { once: true });
    box.showModal(); (input ?? form.querySelector('button')).focus(); input?.select();
  });
}

/** home: { own() as músicas, stars(s), picture, lead() silêncio do começo, note(s) o que se passa com a música, old(s) dá para atualizar?, sel(), open(s) o perfil, fix(s) arrumar, rename(músicas, nome) }. */
export class Minhas {
  mode = 'todas'; #who = ''; #finding = false; #home; #key = ''; #seen; #aim = ''; #above = 0;       // above: onde a lista estava antes de abrir um artista ou a busca
  constructor(home) {
    this.#home = home;
    this.#seen = new IntersectionObserver(l => l.forEach(e => { if (!e.isIntersecting) return; this.#seen.unobserve(e.target); const s = home.own().find(s => s.id === e.target.dataset.de0); if (s) cover(e.target, s, home.picture); }), { rootMargin: '200px' });
    const body = $('#estudio-corpo');
    body.addEventListener('scroll', () => { if (!this.#aim) this.#mark(); }, { passive: true });
    for (const k of ['pointerdown', 'wheel', 'touchstart']) body.addEventListener(k, () => { this.#aim = ''; }, { passive: true });
    $('#estudio-procurar').onclick = () => { this.#keep(); this.#finding = true; $('#estudio-texto').value = ''; this.draw(); $('#estudio-texto').focus(); };
    $('#estudio-largar').onclick = () => this.back();
    $('#estudio-texto').oninput = () => this.draw();
    $('#estudio-texto').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#estudio-lista button')?.click(); } };
    $('#estudio').addEventListener('keydown', e => {
      const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (e.key === 'Escape' && !e.repeat && this.back()) e.preventDefault();
      else if (go && !(go[0] && e.target.id === 'estudio-texto')) { e.preventDefault(); this.walk(...go); }
    });
  }
  /** Um passo para trás aqui dentro: da busca ou do artista para a lista. Falso: já é a lista, e quem fecha é a janela. */
  back() {
    if (this.#finding) this.#finding = false; else if (this.#who) this.#who = ''; else return false;
    this.draw();
    if (!this.#who) $('#estudio-corpo').scrollTop = this.#above; (this.#finding ? $('#estudio-texto') : $('#estudio-modo [aria-pressed=true]') ?? $('#fechar-estudio')).focus({ preventScroll: true });
    return true;
  }
  #keep() { if (!this.#who && !this.#finding) this.#above = $('#estudio-corpo').scrollTop; }
  /** Abrir a tela volta à lista, no alto. */
  reset() { this.#who = ''; this.#finding = false; this.#key = ''; $('#estudio-corpo').scrollTop = 0; }
  /** A barra dos destinos: os mesmos botões do Início. */
  rail() {
    $('#estudio-rumo').replaceChildren(...[...document.querySelectorAll('#itens .linha')].map(o => {
      const here = o.id === 'abrir-estudio', b = button('', () => { if (here) { this.reset(); this.draw(); } else { $('#estudio').close(); o.click(); } }, 'linha');
      b.append(o.querySelector('i').cloneNode(), el('span', '', o.textContent)); b.title = o.textContent; b.hidden = o.hidden;
      if (here) b.setAttribute('aria-current', 'page');
      return b;
    }));
  }

  draw() {
    const H = this.#home, all = H.own(), names = all.map(s => ({ title: s.title, artist: s.artist ?? '' })), { artists, alone } = shelf(names), text = this.#finding ? $('#estudio-texto').value : '';
    const one = this.#who && !this.#finding ? artists.find(p => fold(p.artist) === this.#who) : null;
    if (this.#who && !one && !this.#finding) this.#who = '';       // sobrou menos de duas: o artista não tem mais tela
    const piles = one ? [] : this.#finding ? find(names, text).filter(r => r.of) : this.mode === 'artista' ? artists : [];
    const rows = one ? one.of : this.#finding ? find(names, text).filter(r => !r.of).map(r => r.at) : this.mode === 'artista' ? alone : sorted(names.map(s => s.title));
    const what = one ? 'aberto' : this.#finding ? 'procurar' : this.mode, box = $('#estudio'), list = $('#estudio-lista'), n = rows.length + (this.#finding ? piles.length : 0);
    const card = s => [s.id, s.title, s.artist, H.note(s), H.old(s), one && [H.stars(s), s.length_ms, s.notes.some(n => n)], s.id === H.sel()?.id];
    const key = JSON.stringify([what, this.#who, text, all.length, piles.map(p => [p.artist, p.of.map(i => all[i].id)]), rows.map(i => card(all[i]))]);
    if (key === this.#key) return;
    this.#key = key;
    const had = box.contains(document.activeElement) ? document.activeElement.dataset.k : null, at = $('#estudio-corpo').scrollTop;
    box.dataset.vista = all.length ? what : 'vazia';
    $('#estudio-titulo').textContent = one ? one.artist : !all.length ? 'Minhas Músicas' : this.mode === 'artista' && artists.length ? artists.length === 1 ? '1 artista' : `${artists.length} artistas` : all.length === 1 ? '1 música' : `${all.length} músicas`;
    $('#estudio-modo').replaceChildren(...[['todas', 'Todas'], ['artista', 'Por artista']].map(([k, name]) => { const b = button(name, () => { this.mode = k; this.draw(); $('#estudio-corpo').scrollTop = 0; $(`#estudio-modo [data-v=${k}]`).focus(); }); b.dataset.v = k; b.setAttribute('aria-pressed', this.mode === k); return b; }));
    $('#estudio-conta').textContent = !text.trim() ? '' : n ? n === 1 ? '1 achado' : `${n} achados` : 'Nenhum achado';
    this.#seen.disconnect();
    list.className = one ? 'linhas largas' : 'linhas';
    list.replaceChildren(
      ...piles.map(p => el('li', this.#finding ? '' : 'monte', this.#pile(p, all))),
      ...piles.length && rows.length && !this.#finding ? [el('li', 'parte', 'Uma música só')] : [],
      ...rows.map(i => el('li', '', this.#row(all[i], one))),
      ...text.trim() && !n ? [el('li', 'nada', 'Nada com esse nome nas suas músicas.')] : []);
    this.#artist(one, all);
    $('#estudio-vazia').hidden = !!all.length;
    this.#letters(one || this.#finding ? [] : [...piles.map(p => p.artist), ...rows.map(i => all[i].title)]);
    $('#estudio-corpo').scrollTop = at;
    if (had) list.querySelector(`[data-k="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
    this.tight();
  }
  #picture(s) { const i = el('i'); i.dataset.de0 = s.id; this.#seen.observe(i); return i; }
  #row(s, one) {
    const H = this.#home, old = H.old(s), ready = s.notes.some(n => n), note = H.note(s), b = button('', () => (ready ? H.open(s) : H.fix(s)), old ? 'velha' : ''), n = one ? H.stars(s) : 0;       // sem notas não há perfil: só o que arrumar
    b.dataset.k = b.dataset.id = s.id; b.setAttribute('aria-current', s.id === H.sel()?.id);
    b.append(this.#picture(s), el('b', '', s.title), el('small', note ? 'nota' : '', note || (one ? '' : s.artist || 'Sem artista')));
    if (old) b.title = 'Dá para atualizar, em Arrumar';
    if (one) {
      const ms = Math.max(0, s.length_ms - H.lead()), stars = el('span', n ? 'estrelas' : '', n ? '★'.repeat(n) + '☆'.repeat(5 - n) : 'Não tocada');
      if (n) stars.setAttribute('aria-label', `${n} de 5 estrelas`);
      b.append(el('span', 'tempo', `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`), stars);
    }
    return b;
  }
  #pile(p, all) {
    const b = button('', () => { this.#keep(); this.#who = fold(p.artist); this.#finding = false; this.draw(); $('#estudio-corpo').scrollTop = 0; $('#estudio-lista button')?.focus({ preventScroll: true }); }, 'pilha'), pack = el('span', 'capas', ...p.of.slice(0, 3).reverse().map(i => this.#picture(all[i])));
    b.dataset.k = `:${fold(p.artist)}`;
    b.append(pack, el('b', '', p.artist), el('small', '', this.#finding ? `Artista, ${p.of.length} músicas` : `${p.of.length} músicas`));
    return b;
  }
  /** O papel do artista aberto: quatro capas, quantas são, quanto tempo e o nome para mudar. */
  #artist(p, all) {
    const box = $('#estudio-artista');
    box.hidden = !p;
    if (!p) return;
    const ms = p.of.reduce((n, i) => n + Math.max(0, all[i].length_ms - this.#home.lead()), 0), s = Math.round(ms / 1000);
    box.replaceChildren(el('div', 'quatro', ...p.of.slice(0, 4).map(i => this.#picture(all[i]))), el('p', '', el('b', '', `${p.of.length} músicas`), el('small', '', s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`)), button('Mudar o nome', async () => {
      const name = await ask({ title: 'Mudar o nome do artista', text: `Vale para as ${p.of.length} músicas daqui. Os convidados de cada uma continuam.`, field: ['Nome do artista', p.artist, 60], yes: 'Mudar o nome' });
      if (!name || name === p.artist) return;
      this.#who = fold(name);
      await this.#home.rename(p.of.map(i => all[i]), name);
      $('#estudio-artista button')?.focus();
    }));
  }
  #letters(row) {
    const box = $('#estudio-letras'), l = letters(row, row);
    box.hidden = l.length < 3;
    box.replaceChildren(...l.map(([c, i]) => {
      const b = button(c, () => {
        const list = $('#estudio-corpo'), li = [...document.querySelectorAll('#estudio-lista li:not(.parte)')][i];
        this.#aim = c; list.scrollTop += li.getBoundingClientRect().top - list.getBoundingClientRect().top - 4; this.#mark();
      });
      b.dataset.v = c; if (c === '#') b.setAttribute('aria-label', 'Números e sinais');
      return b;
    }));
    this.#mark();
  }
  /** A letra acesa é a da primeira música à vista, ou a que se tocou. */
  #mark() {
    const box = $('#estudio-letras');
    if (box.hidden) return;
    const top = $('#estudio-corpo').getBoundingClientRect().top, first = [...document.querySelectorAll('#estudio-lista b')].find(b => b.parentNode.getBoundingClientRect().bottom > top + 8), now = this.#aim || (first ? initial(first.textContent) : '');
    for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.v === now);
    const on = box.querySelector('[aria-pressed=true]');
    if (on) box.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - box.clientWidth / 2;
  }
  /** O título sai quando os botões do alto não deixam lugar. */
  tight() { const h = $('#estudio > header'); if (!h.clientWidth) return; h.classList.remove('apertado'); h.classList.toggle('apertado', h.scrollWidth > h.clientWidth + 1); this.#mark(); }
  /** Setas do teclado e do controle: o botão mais perto naquela direção. */
  walk(dx, dy) {
    const all = [...document.querySelectorAll('#estudio button, #estudio-texto')].filter(b => !b.disabled && b.getClientRects().length), i = all.indexOf(document.activeElement);
    if (i < 0) return all[0]?.focus();
    const to = all[near(all.map(b => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), i, dx, dy)];
    this.#aim = ''; to.focus();
  }
}
