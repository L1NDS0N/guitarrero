// Recordes de uma música: Meu, Da turma e Global (só as do projeto, no servidor). Guarda as marcas em localStorage e troca as da turma pela
// ligação direta, nunca pelo servidor. É RecordsScreen.java, que troca também na sala da Wi-Fi.
import * as S from './scores.js';
import { starsOf } from './game.js';
import { wear } from './perfil.js';
import { PARTS } from './band.js';
import { mapsOf, partOf } from './studio.js';
import { rail } from './destino.js';
import { asked, partChart, turned } from './parts.js';
const $ = s => document.querySelector(s), STORE = 'guitarrero-marcas';
const node = (tag, text = '', cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const today = () => S.dayOf(Date.now(), new Date().getTimezoneOffset());

export class Records {
  /** songs(), diffs: do catálogo; lanes: as cordas; map(s): "id~rev.instrumento"; best(chave): recorde guardado; chart(s): as notas; me(): [nome, rosto]; net(): a conexão, ou null sem servidor. */
  constructor(o) {
    Object.assign(this, o, { tab: 0, two: 0, ids: new Map(), at: '', letters: 0, turn: 0 });
    let text = '';
    try { text = localStorage[STORE] ?? ''; } catch { /* navegação privada */ }
    this.book = S.read(text, today());
    this.tabs = [...document.querySelectorAll('#ranking-abas button')];
    this.tabs.forEach((b, i) => {
      b.onclick = () => { this.tab = i; this.#look(); };
      b.onkeydown = e => { const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!by) return; e.preventDefault(); const l = this.tabs.filter(t => !t.hidden), t = l[(l.indexOf(b) + by + l.length) % l.length]; t.click(); t.focus(); };
    });
    $('#ranking-musica').onchange = e => { this.song = this.songs().find(s => s.id === e.target.value); this.#look(); };
    $('#fechar-ranking').onclick = () => $('#ranking').close();
  }
  #save() { try { localStorage[STORE] = JSON.stringify(this.book); } catch { /* sem espaço: vale nesta visita */ } }
  /** Espaço e limpeza: saem as minhas marcas destas músicas; sem lista, todas, as da turma também. */
  forget(ids) {
    if (!ids) { this.book = S.fresh(); try { localStorage.removeItem(STORE); } catch { /* navegação privada */ } return; }
    for (const m of this.book.maps) if (ids.includes(m[1].split(/[/~.]/)[0])) { m[1] = ''; m[2] = []; }
    this.#save();
  }
  #where(s, diff, lanes) { return `${this.map(s)}/${diff}/${lanes}`; }
  #tidy(id, at, most, old) {
    S.sweep(this.book, this.songs().filter(x => x.own && x.hand).flatMap(x => [x, ...x.back && x.wasRev !== undefined ? [{ ...x, rev: x.wasRev }] : [], ...x.twin ? [{ ...x, rev: x.twinRev }] : []].map(this.map)));
    if (old) S.older(this.book, id, at, old.score, old.pct ?? 0, old.stars, most);
  }

  /* ------------------------------------------ partida */

  /** Fim de uma partida sozinha; old: o recorde de antes dela. Devolve a festa. */
  async solo(song, chart, { diff, lanes, score, pct, stars, failed }, old) {
    const notes = S.pick(chart, diff, lanes), id = await S.print(notes, diff, lanes), most = S.cap(notes), at = this.#where(song, diff, lanes);
    this.#tidy(id, at, most, old);
    const had = !!old || S.rows(this.book, id, false, 0, ['', ''], most).length > 0, crew = Math.max(0, ...S.rows(this.book, id, true, 0, ['', ''], most).filter(r => !r[7]).map(r => r[2]));
    if (!failed && score > 0) S.mine(this.book, id, at, [score, pct, stars, 0, today()]);
    this.#save();
    return S.cheer(score, old?.score ?? 0, had, crew, failed);
  }

  /* ------------------------------------------ sala */

  /** A sala de agora: gente nova recebe as minhas marcas quando a ligação direta abrir. */
  room(m) {
    const p = m?.players.length === 2 ? m.players[1 - m.you] : null, at = p ? m.room + m.key + p.name : '';
    if (at !== this.at) { this.at = at; this.letters = 0; }
    this.other = p;
  }
  /** Notícia da ligação direta (share.js). */
  news(t, m, share) {
    if (t === 'open') return share.tell(S.tell(this.book));
    const l = this.other && ++this.letters <= S.LETTERS && S.heard(m.l, today());
    if (!l) return;
    for (const [id, ...r] of l) S.friend(this.book, id, this.other.name, this.other.pic ?? '', r);
    this.#save();
  }
  /** Resultado da sala (diffs: a dificuldade de cada lugar na largada; seat: o meu). Com mais de duas pessoas, se alguém saiu a ordem muda, e só a minha entra. A marca de cada um entra na hora, mesmo que o aparelho da outra pessoa seja de uma versão antiga. */
  async result(m, chart, diffs, seat, lanes, robot) {
    if (!chart || m.failed) return;
    for (const [i, p] of m.players.entries()) {
      const me = i === m.you, diff = diffs[me ? seat : diffs.length === 2 ? 1 - seat : m.players.some(q => q.left) ? -1 : i];
      if (diff === undefined || p.left || p.failed || p.pct === null || me && robot) continue;
      const notes = S.pick(partChart(chart, p.part), diff, lanes), id = await S.print(notes, diff, lanes), r = [p.score, p.pct, starsOf(p.pct), 1, today()];
      if (p.score <= 0 || p.score > S.cap(notes)) continue;
      if (me) S.mine(this.book, id, '', r); else S.friend(this.book, id, p.name, p.pic ?? '', r);
    }
    this.#save();
  }

  /* ------------------------------------------ tela */

  /** menu: veio do Início, e os destinos ficam ao lado. */
  open(song, diff, lanes, menu) {
    const box = $('#ranking-musica'), all = this.songs(), own = all.filter(s => s.own), group = node('optgroup');
    this.song = song ?? all[0]; this.diff = diff; this.cords = lanes;
    if (!this.song) return;
    group.label = 'Minhas Músicas'; group.append(...own.map(s => new Option(s.title, s.id)));
    box.replaceChildren(...all.filter(s => !s.own).map(s => new Option(s.title, s.id)), ...own.length ? [group] : []);
    box.value = this.song.id;
    const nav = $('#ranking .rumo'); nav.hidden = !menu; if (menu) rail(nav, '#abrir-ranking', to => to && $('#ranking').close());
    $('#ranking').showModal();
    this.#look();
    this.tabs[this.tab].focus();
  }
  /** Um grupo de escolhas ao lado da lista; vazio, some. O foco fica onde estava. */
  #group(id, keys, names, now, go) {
    const box = $(`#ranking-${id}`), at = [...box.children].indexOf(document.activeElement);
    box.replaceChildren(...keys.map((k, i) => { const b = node('button', names[i]); b.type = 'button'; b.setAttribute('aria-pressed', k === now); b.onclick = () => { go(k); this.#look(); }; return b; }));
    box.hidden = !keys.length; if (at >= 0) box.children[Math.min(at, keys.length - 1)]?.focus();
  }
  async #look() {
    const world = !!this.net() && !this.song.own, s = this.song, turn = ++this.turn, say = t => { $('#ranking-vazio').textContent = t; };
    if (this.tab === 2 && !world) this.tab = 0;
    this.tabs[2].hidden = !world;
    this.tabs.forEach((b, i) => { b.setAttribute('aria-selected', i === this.tab); b.tabIndex = i === this.tab ? 0 : -1; });
    $('#ranking-folha').setAttribute('aria-labelledby', this.tabs[this.tab].id);
    const maps = s.own ? [] : mapsOf(s);
    this.#group('parte', maps.length > 1 ? maps : [], maps.map(p => PARTS[p]), partOf(s), p => { this.song = turned(s, p); });
    this.#group('diff', [0, 1, 2, 3], this.diffs, this.diff, d => { this.diff = d; });
    this.#group('cordas', this.lanes, this.lanes, this.cords, n => { this.cords = n; });
    this.#group('jeito', this.tab === 2 ? [] : [0, 1], ['Sozinho', 'A dois'], this.two, k => { this.two = k; });
    $('#ranking-lista').replaceChildren();
    say('');
    if (this.tab === 2) {
      say('Buscando... Se o servidor estava dormindo, leva até um minuto.');
      return this.net().ask({ t: 'top', song: s.id, diff: this.diff, lanes: this.cords, ...asked(s) });
    }
    if (!s.notes[this.diff]) return say('Esta música não tem notas nesta dificuldade.');
    const { diff, cords } = this, at = this.#where(s, diff, cords);
    try {
      if (!this.ids.has(at)) { const n = S.pick(await this.chart(s), diff, cords); this.ids.set(at, [await S.print(n, diff, cords), S.cap(n)]); }
    } catch { if (turn === this.turn) say('Esta música não abriu.'); return; }
    if (turn !== this.turn) return;
    const [id, most] = this.ids.get(at);
    this.#tidy(id, at, most, this.best(at));
    this.#draw(S.rows(this.book, id, this.tab === 1, this.two, this.me(), most));
  }
  #draw(l) {
    const crew = this.tab === 1, now = today(), mates = l.filter(r => !r[7]).length;
    $('#ranking-lista').replaceChildren(...l.map(([name, pic, score, pct, stars, , day, you], i) => {
      const r = node('tr', '', crew && you ? 'eu' : ''), who = node('th');
      if (crew) who.append(wear(node('span'), pic), `${name}${you ? ' (você)' : ''}`);
      else { who.textContent = '★'.repeat(stars); who.setAttribute('aria-label', `${stars} estrelas`); }
      r.append(node('td', `${i + 1}º`), who, node('td', score.toLocaleString('pt-BR')), node('td', pct ? `${pct}%` : ''), node('td', S.when(day, now)));
      return r;
    }));
    const old = !this.two && this.best(this.#where(this.song, this.diff, this.cords))?.stars;
    $('#ranking-vazio').textContent = crew ? (mates ? '' : `${S.EMPTY[1]} As marcas chegam de quem entra numa sala com você.`) : l.length ? '' : old ? S.stale(old) : S.EMPTY[0];
  }
  /** Os primeiros lugares, do servidor. Resposta atrasada de outra escolha não vale. */
  top(m) {
    if (this.tab !== 2 || m.song !== this.song?.id || m.diff !== this.diff || m.lanes !== this.cords) return;
    if ((m.part ?? 'guitarra') !== partOf(this.song)) { if (!m.part) $('#ranking-vazio').textContent = 'O servidor ainda não tem ranking deste instrumento. Tente mais tarde.'; return; }
    $('#ranking-lista').replaceChildren(...m.list.map((p, i) => { const r = node('tr'); r.append(node('td', `${i + 1}º`), node('th', p.name), node('td', p.score.toLocaleString('pt-BR'))); return r; }));
    $('#ranking-vazio').textContent = m.list.length ? '' : 'Ninguém tocou assim ainda. O primeiro lugar está livre!';
  }
}
