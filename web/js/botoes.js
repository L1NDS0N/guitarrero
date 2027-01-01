// Meus botões (#210): a tela da Oficina, as peças que caem no fim da partida e os botões pintados que a esteira usa. As contas são de oficina.js; a pintura, de atelie.js.
// Igual a ButtonsScreen.java.
import { skins } from './art.js';
import { NEON, VITRAL, WAVES } from './pintor.js';
import * as of from './oficina.js';

const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const button = (text, act, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = act; return b; };
const COLORS = ['verde', 'vermelho', 'amarelo', 'azul', 'laranja', 'roxo'], RIM = [[0, 192], [384, 256]], SPOT = [[128, 96.9], [128, 126.5]];      // linhas de aros.webp: onde começa e altura; meio do miolo (tools/oficina_art.py)
const CHIP = 96, SAMPLE = 0xd8a24a;                          // amostra da coleção; cor do selo mostrado nela

/* ------------------------------------------------ quem pinta */

let crew = null, count = 0;
const wait = new Map();
function hire() {
  crew = new Promise(ok => {
    const page = () => ok(job => import('./atelie.js').then(m => m.paint(job)));
    if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') return page();
    const w = new Worker(new URL('./oficina-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      if (data.ready) return ok(job => new Promise((done, fail) => { wait.set(++count, [done, fail]); w.postMessage({ id: count, job }); }));
      const [done, fail] = wait.get(data.id); wait.delete(data.id);
      if (data.error) fail(new Error(data.error)); else done(data.out);
    };
    w.onerror = () => { for (const [, fail] of wait.values()) fail(new Error('o pintor parou')); wait.clear(); page(); };
  });
}
export const ask = async job => { if (!crew) hire(); return (await crew)(job); };
export const canvas = ({ w, h, px }) => { const c = el('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0); return c; };
let rims = null;
const rim = () => { rims ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { rims = null; no(new Error('aros')); }; i.src = 'assets/oficina/aros.webp'; }); return rims; };

export class Botoes {
  #T; #home; #o; #box; #lane = 0; #tab = 'estilos'; #row = false; #made = new Map(); #chips = new Map(); #turn = 0; #said = ''; #stuck = false;
  /** home: got() conquistas, names(id) nome da conquista, changed() algo mudou, calm() menos movimento. */
  constructor(T, home) {
    this.#T = T; this.#home = home;
    let o = null;
    try { o = JSON.parse(localStorage.oficina || 'null'); } catch { /* estragado: começa de novo */ }
    this.#o = of.read(o, crypto.getRandomValues(new Int32Array(1))[0]);
  }
  /** Para enfeitar pedais e amplificadores (enfeite.js): a mesa das peças, o que a pessoa tem e guardar. */
  get table() { return this.#T; }
  get state() { return this.#o; }
  keep() { this.#save(); }
  #save() { try { localStorage.oficina = JSON.stringify(this.#o); } catch { /* navegação privada */ } this.#home.changed?.(); }
  /** As peças, para a conta. */
  get pieces() { return this.#o.tem.map(x => x[0]); }
  join(ids) { if (of.join(this.#o, this.#T, ids)) { this.#save(); this.dress(); } }
  /** Fim de partida: sorteia e devolve as linhas do que veio. news: de prize.earn; old e now: estrelas do recorde antes e agora; best: maior sequência. */
  finish(news, today, old, now, best) {
    const T = this.#T, got = this.#home.got(), n = of.rolls(this.#o, T, today, { met: news.met.length, stars: of.shine(old, now), best });
    const won = [...of.sure(T, news.got.map(c => c.id)).filter(id => !this.#o.tem.some(t => t[0] === id)).map(id => ({ id, isNew: true, by: 1 })), ...Array.from({ length: n }, () => of.draw(this.#o, T, got))];
    if (n) this.#save();
    return won.sort((a, b) => b.isNew - a.isNew || of.piece(T, b.id).rar - of.piece(T, a.id).rar).map(w => this.#line(w));
  }
  #line({ id, isNew }) { const p = of.piece(this.#T, id), kind = { e: 'Estilo', s: 'Selo', a: 'Adesivo' }[id[0]]; return [`${isNew ? `${kind} novo` : `${kind} repetido`}: ${p.name}`, isNew ? `${this.#T.raridades[p.rar]}. Está na sua página, em Personalizar: ${id[0] === 'a' ? 'Pedaleira, Enfeitar' : 'Meus botões'}` : `${this.#T.raridades[p.rar]}. ${this.#T.junta} repetidas viram uma mais rara`]; }

  /* ------------------------------------------------ a esteira */

  /** Pinta o que a pessoa usa e entrega à esteira. Enquanto não fica pronto, ou sem internet, aparece o botão do jogo. */
  async dress() {
    const turn = ++this.#turn, worn = of.worn(this.#o, this.#T, this.#home.got());
    this.#stuck = false;
    const named = l => [`GEM${l}`, `PAD${l}`, `WAVE${l}`, `GEM_SP${l}`, '', `WAVE_SP${l}`];
    for (let l = 0; l < of.LANES; l++) if (!worn[l]) named(l).forEach(n => skins.delete(n));       // o botão do jogo volta já, sem esperar a pintura dos outros
    for (let l = 0; l < of.LANES; l++) {
      const names = named(l), u = worn[l];
      if (!u) continue;
      try {
        const art = await this.#button(l, ...u);
        if (turn !== this.#turn) return;
        names.forEach((n, i) => { if (n) skins.set(n, art[i]); });
      } catch (e) { console.warn('oficina:', e.message); this.#stuck = true; names.forEach(n => skins.delete(n)); }
    }
    if (!this.#box?.open) return;
    this.#row_();
    if (this.#stuck && !this.#said) this.#box.querySelector('.dito').textContent = 'Sem internet para buscar o desenho. Ele aparece quando a conexão voltar.';
  }
  /** As seis imagens de um botão: pino, de cima, onda, e as três no Fogo Assombrado. */
  #button(lane, seal, style) {
    const key = `${lane}/${seal}/${style}`, T = this.#T;
    if (!this.#made.has(key)) {
      if (this.#made.size > 23) this.#made.delete(this.#made.keys().next().value);
      const n = T.estilos.findIndex(e => e.id === style), plate = n === NEON || n === VITRAL;
      const p = Promise.all([rim(), ask({ beast: T.bichos.find(b => b.id === seal), style: n, wave: T.estilos[n].onda, lane })]).then(([rims_, out]) => out.map((o, i) => {
        if (i % 3 === 2) return Object.assign(canvas(o), { light: T.estilos[n].onda === 1 });       // a de luz se soma ao fogo; as outras têm traço escuro
        const [top, h] = RIM[i % 3], [x, y] = SPOT[i % 3], c = el('canvas'), g = c.getContext('2d');
        c.width = 256; c.height = h; g.drawImage(rims_, (i < 3 ? lane : 6) * 256, top + (plate ? h : 0), 256, h, 0, 0, 256, h); g.drawImage(canvas(o), Math.round(x - o.w / 2), Math.round(y - o.h / 2));
        return c;
      }));
      p.catch(() => this.#made.delete(key)); this.#made.set(key, p);
    }
    return this.#made.get(key);
  }

  /* ------------------------------------------------ a tela */

  setup(box) { this.#box = box; }
  /** Os quatro primeiros botões de agora, para a página da pessoa. */
  sample() {
    return [0, 1, 2, 3].map(l => { const c = el('canvas'), g = c.getContext('2d'), art = skins.get(`GEM${l}`); c.width = 256; c.height = 192; if (art) g.drawImage(art, 0, 0); else this.#home.stock(g, l); return c; });
  }
  open() { this.#said = ''; this.#draw(); this.#box.showModal(); if (this.#stuck) this.dress(); }
  #use(lane) { return of.worn(this.#o, this.#T, this.#home.got())[lane]; }
  #name(u) { return u ? `${of.piece(this.#T, `s.${u[0]}`).name}, ${of.piece(this.#T, `e.${u[1]}`).name}` : 'O botão do jogo'; }
  #did(focus) { this.#save(); this.dress(); this.#draw(focus); }
  #row_() {                                                 // as seis cores, com o desenho de agora
    for (const b of this.#box.querySelectorAll('[data-cor]')) {
      const l = +b.dataset.cor, c = b.querySelector('canvas'), g = c.getContext('2d'), art = skins.get(`GEM${l}`);
      g.clearRect(0, 0, c.width, c.height);
      if (art) g.drawImage(art, 0, 0); else this.#home.stock(g, l);
    }
  }
  /** O acerto, no botão tocado: a onda do bicho, no jeito do estilo. */
  #wave(lane) {
    const b = this.#box.querySelector(`[data-cor="${lane}"]`), art = skins.get(`WAVE${lane}`), c = b?.querySelector('.onda');
    if (!art || !c || this.#home.calm()) return;
    const g = c.getContext('2d'), from = performance.now(), s = art.width, step = t => {
      const k = (t - from) / 480 * WAVES | 0;
      g.clearRect(0, 0, s, s);
      if (k < WAVES && c.isConnected) { g.drawImage(art, 0, Math.max(0, k) * s, s, s, 0, 0, s, s); requestAnimationFrame(step); }
    };
    requestAnimationFrame(step);
  }
  /** seal: o bicho que mostra o estilo. */
  chip(p, seal = this.#use(this.#lane)?.[0] ?? this.#T.casa.find(c => c[0] === 's').slice(2)) {                                                 // a amostra: o estilo no bicho deste botão, ou o bicho em xilogravura
    const style = p.id[0] === 'e', key = style ? `${p.id}/${seal}` : p.id, c = el('canvas');
    c.width = c.height = CHIP; c.setAttribute('aria-hidden', 'true');
    if (!this.#chips.has(key)) this.#chips.set(key, ask({ beast: this.#T.bichos.find(b => b.id === (style ? seal : p.id.slice(2))), style: style ? this.#T.estilos.findIndex(e => `e.${e.id}` === p.id) : 0, side: CHIP, ...style ? {} : { tint: SAMPLE } }).then(o => canvas(o[0])));
    this.#chips.get(key).then(i => c.getContext('2d').drawImage(i, 0, 0), () => this.#chips.delete(key));
    return c;
  }
  #shelf(kind) {
    const T = this.#T, o = this.#o, got = this.#home.got(), all = of.pieces(T).filter(p => p.id.startsWith(kind)), mine = p => of.has(o, T, got, p.id), now = this.#use(this.#lane);
    return el('ul', 'pecas-of', ...[...all].sort((a, b) => mine(b) - mine(a) || a.rar - b.rar).map(p => {
      const have = mine(p), many = o.tem.find(t => t[0] === p.id)?.[1] ?? 0, key = p.id.slice(2), on = now?.[kind === 'e.' ? 1 : 0] === key, by = Object.keys(T.certas).find(c => T.certas[c] === p.id);
      const from = by ? `com a conquista ${this.#home.names(by)}, ou num sorteio` : 'num sorteio';
      const b = button('', () => { if (!have) { this.#said = `${p.name}: vem ${from}.`; return this.#draw(`[data-peca="${p.id}"]`); } of.put(o, T, got, this.#lane, kind === 'e.' ? { style: key, all: this.#row } : { seal: key }); this.#said = ''; this.#did(`[data-peca="${p.id}"]`); });
      b.append(this.chip(p), el('span', '', p.name), el('small', `rar${p.rar}`, T.raridades[p.rar], ...many > 1 ? [` ×${many}`] : []));
      b.dataset.peca = p.id; b.setAttribute('aria-disabled', !have); b.setAttribute('aria-pressed', on);
      if (!have) b.title = `Vem ${from}`;
      return el('li', have ? '' : 'falta', b);
    }));
  }
  #luck() {
    const T = this.#T, o = this.#o, got = this.#home.got(), all = of.pieces(T);
    return el('div', 'sorteio', el('p', '', 'Metas do dia, estrelas novas e sequências longas soltam um sorteio. As conquistas difíceis dão uma peça certa.'),
      el('ul', '', ...T.raridades.map((name, r) => {
        const l = all.filter(p => p.rar === r), n = of.spare(o, T, r), b = button(`Juntar ${T.junta}`, () => { const w = of.melt(o, T, got, r); if (w) this.#said = this.#line(w).join('. '); this.#did(`[data-junta="${r}"]`); });
        b.dataset.junta = r; b.disabled = n < T.junta; b.setAttribute('aria-label', `Juntar ${T.junta} repetidas, ${name}`);
        return el('li', '', el('span', '', el('b', `rar${r}`, name), el('small', '', `${T.chances[r]} em cada 100. Você tem ${l.filter(p => of.has(o, T, got, p.id)).length} de ${l.length}`), el('small', '', n === 1 ? '1 repetida' : `${n} repetidas`)), b);
      })), el('p', '', `Depois de ${T.garantia - 1} sorteios sem uma rara, a próxima é garantida.`));
  }
  #draw(focus) {
    const T = this.#T, o = this.#o, u = this.#use(this.#lane), top = this.#box.querySelector('.estante-of')?.scrollTop ?? 0;
    const row = el('div', 'fileira', ...COLORS.map((n, l) => {
      const c = el('canvas'), w = el('canvas', 'onda'), b = button('', () => { if (this.#lane !== l) { this.#lane = l; this.#said = ''; this.#draw(`[data-cor="${l}"]`); } this.#wave(l); });
      c.width = 256; c.height = 192; w.width = w.height = 128; b.append(c, w); b.dataset.cor = l; b.setAttribute('aria-pressed', l === this.#lane); b.setAttribute('aria-label', `Botão ${n}: ${this.#name(this.#use(l))}`);
      return b;
    }));
    const whole = button('Estilo na fileira toda', () => { this.#row = !this.#row; this.#draw('#of-todos'); }), back = button('Botão do jogo', () => { of.plain(o, this.#lane); this.#did('#of-casa'); }), all = button('Todos do jogo', () => { of.plain(o, -1); this.#did('#of-zerar'); });
    whole.id = 'of-todos'; whole.setAttribute('aria-pressed', this.#row); back.id = 'of-casa'; back.disabled = !u; all.id = 'of-zerar'; all.disabled = !o.use.some(Boolean);
    const got = this.#home.got(), num = k => { const l = of.pieces(T).filter(p => p.id.startsWith(k)); return `${l.filter(p => of.has(o, T, got, p.id)).length} de ${l.length}`; };
    const tabs = el('div', 'opcoes', ...[['estilos', `Estilos: ${num('e.')}`], ['selos', `Selos: ${num('s.')}`], ['sorteio', 'Sorteios']].map(([k, t]) => { const b = button(t, () => { this.#tab = k; this.#draw(`[data-of="${k}"]`); }); b.dataset.of = k; b.setAttribute('aria-pressed', k === this.#tab); return b; }));
    const h = el('h2', '', 'Meus botões'), done = button('', () => this.#box.close(), 'icone fechar'), shelf = el('section', 'estante-of', this.#tab === 'sorteio' ? this.#luck() : this.#shelf(this.#tab === 'estilos' ? 'e.' : 's.')), said = el('p', 'dito', this.#said || `${COLORS[this.#lane][0].toUpperCase()}${COLORS[this.#lane].slice(1)}: ${this.#name(u)}.`);
    h.id = 'botoes-titulo'; done.id = 'fechar-botoes'; done.setAttribute('aria-label', 'Fechar'); done.append(el('i')); said.setAttribute('role', 'status');
    this.#box.replaceChildren(el('header', '', h, done), el('section', 'bancada', row, said, el('div', 'opcoes', whole), el('div', 'botoes', back, all)), el('section', 'gaveta', tabs, shelf));
    shelf.scrollTop = top; this.#row_();
    if (focus) (this.#box.querySelector(`${focus}:not(:disabled)`) ?? this.#box.querySelector('[data-cor][aria-pressed=true]'))?.focus({ preventScroll: true });
  }
}
