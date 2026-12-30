// Enfeitar um pedal ou amplificador (#206, #208): o estilo da caixa e até três adesivos, onde e do jeito que a pessoa quiser. As contas são de oficina.js e cola.js; a pintura, de atelie.js.
// Os botões de girar, a luz e o pisante são uma folha transparente (tools/pedais_art.py --ferragem), sempre por cima. Igual a DecorScreen.java.
import { ask, canvas } from './botoes.js';
import { corners, drag, fit, grab, hit } from './cola.js';
import { PIECES } from './pintor.js';
import * as of from './oficina.js';

const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const button = (text, act, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = act; return b; };
const sheets = new Map();
function sheet(name) { if (!sheets.has(name)) { const p = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(name)); i.src = `assets/${name}.webp`; }); p.catch(() => sheets.delete(name)); sheets.set(name, p); } return sheets.get(name); }
const ROUGH = 0.5, FINE = 1.5, NEXT = [[0, 0], [60, -75], [-60, 75]];      // pontos pintados por ponto da folha, com o dedo andando e parado; onde cada adesivo novo cai

export class Enfeite {
  #P; #b; #box; #key = ''; #set = [5, 5, 5]; #tab = 'a.'; #now = -1; #said = ''; #faces = new Map(); #pic = null; #kit = null; #house = null; #busy = false; #next = null; #fingers = new Map(); #grip = null; #moved = false; #done = null;
  /** P: os pedais e amplificadores (pedais.json); botoes: quem guarda a coleção; home: got() conquistas, names(id) nome da conquista. */
  constructor(P, botoes, home) { this.#P = P; this.#b = botoes; this.home = home; }
  #item(key) { return (key[0] === 'p' ? this.#P.pedais : this.#P.amps).find(p => p.id === key.slice(2)); }
  #beast(id) { return this.#b.table.bichos.find(b => b.id === id); }
  /** Como a peça está: { style, list }, ou null, de fábrica. */
  look(key) { const [style, beast] = this.#item(key).look; return of.dressed(this.#b.state, this.#b.table, this.home.got(), key, [style, beast, fit(key[0], this.#beast(beast))]); }
  #job(key, { style, list }, k) { return ask({ piece: key[0], style: this.#b.table.estilos.findIndex(e => e.id === style), list: list.map(([b, ...at]) => [this.#beast(b), ...at]), k }).then(o => canvas(o[0])); }
  /** Pinta por cima do que está em g, no tamanho s: a caixa, com os cantos redondos, e a ferragem. */
  #put(g, key, pic, kit, s) {
    const p = PIECES[key[0]], at = key[0] === 'c' ? 756 : (this.#item(key).look[2] - 1) * 252;
    g.save(); g.beginPath(); g.roundRect(p.x * s, p.y * s, p.W * s, p.H * s, p.round * s); g.clip(); g.drawImage(pic, p.x * s, p.y * s, p.W * s, p.H * s); g.restore();
    g.drawImage(kit, at, 0, p.w, p.h, 0, 0, p.w * s, p.h * s);
  }
  /** Põe a pintura da pessoa num desenho de pedal ou amplificador da pedaleira. Enquanto não fica pronta, ou sem internet, aparece o de fábrica. */
  dress(e, key) {
    const look = this.look(key);
    if (!look) { this.#faces.delete(key); return e; }
    const want = JSON.stringify(look), use = c => { const k = el('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); e.prepend(k); e.classList.add('pintada'); };
    let f = this.#faces.get(key);
    if (f?.want !== want) {
      f = { want, art: null };
      f.wait = Promise.all([this.#job(key, look, 1), sheet('oficina/ferragem')]).then(([pic, kit]) => { const p = PIECES[key[0]], c = el('canvas'); c.width = p.w; c.height = p.h; this.#put(c.getContext('2d'), key, pic, kit, 1); return f.art = c; });
      f.wait.catch(() => { if (this.#faces.get(key) === f) this.#faces.delete(key); });
      this.#faces.set(key, f);
    }
    if (f.art) use(f.art); else f.wait.then(use, () => {});
    return e;
  }

  /* ------------------------------------------------ a tela */

  setup(box) { this.#box = box; box.addEventListener('close', () => { this.#fingers.clear(); this.#grip = null; this.#done?.(); }); new ResizeObserver(() => { if (box.open) this.#show(); }).observe(box); }
  /** set: os botões do amplificador; done: ao fechar. */
  open(key, set, done) { this.#key = key; this.#set = set ?? [5, 5, 5]; this.#done = done; this.#now = this.#list().length - 1; this.#tab = 'a.'; this.#said = ''; this.#pic = this.#kit = this.#house = null; this.#draw(); this.#box.showModal(); this.#show(); this.#paint(); }
  #list() { return this.#b.state.cola[this.#key]?.[1] ?? []; }
  #lack() { this.#said = 'Sem internet para buscar o desenho. Tente de novo quando a conexão voltar.'; const p = this.#box.querySelector('.dito'); if (p) p.textContent = this.#said; }
  /** Pinta a peça de agora. Um pedido de cada vez: com o dedo andando, só o mais novo espera. */
  async #paint(k = FINE) {
    if (this.#busy) { this.#next = k; return; }
    const key = this.#key, look = this.look(key);
    this.#busy = true;
    try {
      if (look) { const [pic, kit] = await Promise.all([this.#job(key, look, k), sheet('oficina/ferragem')]); if (key === this.#key) { this.#pic = pic; this.#kit = kit; } }
      else { const house = await sheet(key[0] === 'p' ? 'pedais' : 'amps'); if (key === this.#key) { this.#pic = null; this.#house = house; } }
      if (key === this.#key) this.#show();
    } catch (e) { console.warn('enfeite:', e.message); if (key === this.#key) this.#lack(); }
    this.#busy = false;
    if (this.#next !== null) { const n = this.#next; this.#next = null; this.#paint(n); }
  }
  #scale() { const c = this.#box.querySelector('.palco-of'); return c ? c.getBoundingClientRect().width / PIECES[this.#key[0]].w : 1; }
  #show() {
    const c = this.#box.querySelector('.palco-of'), p = PIECES[this.#key[0]];
    if (!c || !c.clientWidth) return;
    const s = this.#scale() * Math.min(2, devicePixelRatio || 1), g = c.getContext('2d'), w = Math.round(p.w * s), h = Math.round(p.h * s);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else g.clearRect(0, 0, w, h);
    if (this.#pic) this.#put(g, this.#key, this.#pic, this.#kit, s);
    else if (this.#house) {
      const amp = this.#key[0] === 'c', i = (amp ? this.#P.amps : this.#P.pedais).indexOf(this.#item(this.#key)), a = this.#house, cw = amp ? a.height : a.width / 6, ch = amp ? cw : cw * 288 / 168;
      g.drawImage(a, amp ? i * cw : i % 6 * cw, amp ? 0 : Math.floor(i / 6) * ch, cw, ch, 0, 0, w, h);
    } else return;
    if (this.#key[0] === 'c') { g.strokeStyle = '#f3deab'; g.lineWidth = w * 0.022; this.#set.forEach((v, k) => { const x = w * (0.26 + k * 0.18), y = h * 0.2, t = (v - 5) * 27 * Math.PI / 180, l = h * 0.042; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(t) * l, y - Math.cos(t) * l); g.stroke(); }); }
    const a = this.#list()[this.#now];
    if (!a) return;
    const q = corners(this.#key[0], this.#beast(a[0]), a).map(v => v.map(n => n * s)), k = s / this.#scale();
    for (const [color, wide] of [['#1a0d08', 5], ['#f4c04e', 2.5]]) { g.strokeStyle = color; g.lineWidth = wide * k; g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); }
    g.beginPath(); g.arc(q[2][0], q[2][1], 10 * k, 0, 7); g.fillStyle = '#f4c04e'; g.fill(); g.strokeStyle = '#1a0d08'; g.lineWidth = 2 * k; g.stroke();
  }
  #save(focus) { this.#b.keep(); this.#draw(focus); this.#paint(); }
  #change(d) { const a = this.#list()[this.#now]; if (!a) return; of.shift(this.#b.state, this.#key, this.#now, a.slice(1).map((v, i) => v + d[i])); this.#b.keep(); this.#show(); this.#paint(); }

  /* ------------------------------------------------ dedos */

  #at(e) { const r = this.#box.querySelector('.palco-of').getBoundingClientRect(), s = this.#scale(); return [(e.clientX - r.left) / s, (e.clientY - r.top) / s]; }
  #hold(pull) { const a = this.#list()[this.#now]; this.#grip = a ? grab(this.#key[0], a, [...this.#fingers.values()].slice(0, 2), pull) : null; }
  #down(e) {
    if (this.#fingers.size > 1) return;
    const c = e.currentTarget, v = this.#at(e), kind = this.#key[0], list = this.#list(), old = this.#now;
    c.setPointerCapture(e.pointerId); this.#fingers.set(e.pointerId, v);
    let pull = false;
    if (this.#fingers.size === 1) {
      const a = list[old], q = a && corners(kind, this.#beast(a[0]), a)[2];
      pull = !!q && Math.hypot(v[0] - q[0], v[1] - q[1]) * this.#scale() < 24;
      if (!pull) this.#now = hit(kind, list.map(x => this.#beast(x[0])), list, old, ...v);
    }
    this.#hold(pull); this.#show(); this.#keys();
  }
  #move(e) {
    if (!this.#fingers.has(e.pointerId)) return;
    this.#fingers.set(e.pointerId, this.#at(e));
    if (!this.#grip) return;
    of.shift(this.#b.state, this.#key, this.#now, drag(this.#key[0], this.#grip, [...this.#fingers.values()])); this.#moved = true;
    this.#show(); this.#paint(ROUGH);
  }
  #up(e) {
    if (!this.#fingers.delete(e.pointerId)) return;
    if (this.#fingers.size) return this.#hold(false);
    this.#grip = null;
    if (this.#moved) { this.#moved = false; this.#b.keep(); this.#paint(); }
  }
  #keys() { const on = !!this.#list()[this.#now]; for (const b of this.#box.querySelectorAll('.mexer button')) b.disabled = !on; }

  /* ------------------------------------------------ a coleção */

  #where(beast) { const l = Object.entries(this.#b.state.cola).filter(([, c]) => c[1].some(a => a[0] === beast)).map(([k]) => this.#item(k)?.name).filter(Boolean); return l.join(', '); }
  #glue(p) {
    const T = this.#b.table, o = this.#b.state, got = this.home.got(), key = p.id.slice(2), n = this.#list().length, focus = `[data-cola="${p.id}"]`;
    if (n >= of.STICK) { this.#said = `Já são ${of.STICK} adesivos. Descole um para pôr outro.`; return this.#draw(focus); }
    if (of.loose(o, T, got, key) < 1) { this.#said = `${p.name}: já está colado em ${this.#where(key)}.`; return this.#draw(focus); }
    this.#now = of.glue(o, T, got, this.#key, key, [...NEXT[n], n ? 45 : fit(this.#key[0], p), 0]); this.#said = ''; this.#save(focus);
  }
  #shelf(kind) {
    const T = this.#b.table, o = this.#b.state, got = this.home.got(), c = o.cola[this.#key], [style, beast] = this.#item(this.#key).look, on = c?.[1][0]?.[0] ?? beast, mine = p => of.has(o, T, got, p.id);
    const all = of.pieces(T).filter(p => p.id.startsWith(kind)).sort((a, b) => mine(b) - mine(a) || a.rar - b.rar);
    const cards = all.map(p => {
      const have = mine(p), key = p.id.slice(2), free = kind === 'a.' ? of.loose(o, T, got, key) : 0, by = Object.keys(T.certas).find(k => T.certas[k] === p.id);
      const b = button('', () => {
        if (!have) { this.#said = `${p.name}: vem ${by ? `com a conquista ${this.home.names(by)}, ou ` : ''}num sorteio.`; return this.#draw(`[data-cola="${p.id}"]`); }
        if (kind === 'a.') return this.#glue(p);
        of.coat(o, T, got, this.#key, key); this.#said = ''; this.#save(`[data-cola="${p.id}"]`);
      });
      b.append(this.#b.chip(p, on), el('span', '', p.name), el('small', `rar${p.rar}`, kind === 'a.' && have ? free > 0 ? free === 1 ? 'Solto' : `${free} soltos` : 'Colado' : T.raridades[p.rar]));
      b.dataset.cola = p.id; b.setAttribute('aria-disabled', !have); b.setAttribute('aria-pressed', kind === 'a.' ? this.#list().some(a => a[0] === key) : (c?.[0] || style) === key);
      return el('li', have ? '' : 'falta', b);
    });
    return el('ul', 'pecas-of', ...cards);
  }
  #draw(focus) {
    const T = this.#b.table, o = this.#b.state, got = this.home.got(), kind = this.#key[0], p = PIECES[kind], item = this.#item(this.#key), top = this.#box.querySelector('.estante-of')?.scrollTop ?? 0, old = this.#box.querySelector('.palco-of');
    const stage = old?.dataset.peca === this.#key ? old : el('canvas', 'palco-of');
    if (stage !== old) {
      stage.dataset.peca = this.#key; stage.tabIndex = 0; stage.setAttribute('role', 'img'); stage.style.aspectRatio = `${p.w} / ${p.h}`;
      stage.onpointerdown = e => this.#down(e); stage.onpointermove = e => this.#move(e); stage.onpointerup = stage.onpointercancel = e => this.#up(e);
      stage.onkeydown = e => { const d = { ArrowLeft: [-6, 0, 0, 0], ArrowRight: [6, 0, 0, 0], ArrowUp: [0, 6, 0, 0], ArrowDown: [0, -6, 0, 0] }[e.key]; if (d && this.#list()[this.#now]) { e.preventDefault(); this.#change(d); } };
    }
    stage.setAttribute('aria-label', `${item.name}: ${this.#list().map(a => this.#beast(a[0]).name).join(', ') || 'sem adesivos'}. As setas movem o adesivo escolhido.`);
    const act = (text, id, name, go) => { const b = button(text, go); b.id = id; b.setAttribute('aria-label', name); return b; };
    const keys = el('div', 'mexer', act('−', 'enf-menor', 'Menor', () => this.#change([0, 0, -6, 0])), act('+', 'enf-maior', 'Maior', () => this.#change([0, 0, 6, 0])), act('↺', 'enf-esq', 'Girar para a esquerda', () => this.#change([0, 0, 0, -10])), act('↻', 'enf-dir', 'Girar para a direita', () => this.#change([0, 0, 0, 10])),
      act('Por cima', 'enf-cima', 'Por cima dos outros', () => { of.lift(o, this.#key, this.#now); this.#now = this.#list().length - 1; this.#save('#enf-cima'); }),
      act('Descolar', 'enf-tirar', 'Descolar: volta para a coleção', () => { const a = this.#list()[this.#now]; of.peel(o, this.#key, this.#now); this.#now = this.#list().length - 1; this.#said = `${this.#beast(a[0]).name} voltou para a coleção.`; this.#save('#enf-tirar'); }));
    const plain = button('De fábrica', () => { delete o.cola[this.#key]; this.#now = -1; this.#said = 'Voltou ao de fábrica. Os adesivos estão na coleção.'; this.#save('#enf-casa'); });
    plain.id = 'enf-casa'; plain.disabled = !o.cola[this.#key];
    const num = k => of.pieces(T).filter(x => x.id.startsWith(k) && of.has(o, T, got, x.id)).length;
    const tabs = el('div', 'opcoes', ...[['a.', `Adesivos: ${num('a.')}`], ['e.', `Estilos: ${num('e.')}`]].map(([k, t]) => { const b = button(t, () => { this.#tab = k; this.#said = ''; this.#draw(`[data-enf="${k}"]`); this.#box.querySelector('.estante-of').scrollTop = 0; }); b.dataset.enf = k; b.setAttribute('aria-pressed', k === this.#tab); return b; }));
    const h = el('h2', '', `Enfeitar: ${item.name}`), done = button('', () => this.#box.close(), 'icone fechar'), said = el('p', 'dito', this.#said || (this.#list().length ? 'Arraste com um dedo. Com dois, gire e mude o tamanho.' : 'Toque num adesivo para colar.')), shelf = el('section', 'estante-of', this.#shelf(this.#tab));
    h.id = 'enfeite-titulo'; done.id = 'fechar-enfeite'; done.setAttribute('aria-label', 'Fechar'); done.append(el('i')); said.setAttribute('role', 'status');
    this.#box.replaceChildren(el('header', '', h, done), el('section', `mesa-of ${kind}`, el('div', 'palco', stage), el('div', 'lado', keys, plain)), el('section', 'gaveta', said, tabs, shelf));
    shelf.scrollTop = top; this.#keys(); if (this.#box.open) this.#show();
    if (focus) (this.#box.querySelector(`${focus}:not(:disabled)`) ?? stage).focus({ preventScroll: true });
  }
}
