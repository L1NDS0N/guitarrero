// A tela da pedaleira (#202): os pedais em série, a coleção, as combinações prontas e a prévia. As contas são de pedal.js; o som, de sound.js.
// Igual a RigScreen.java.
import { amp, amps, chains, flip, free, knobs, move, put, rig, RIGS, room, shelf, TOP, twist } from './pedal.js';

const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const button = (text, act, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = act; return b; };
const DRUMS = 'bateria';                                     // sem amplificador, e o balanço dela é a virada
const COLS = 6, SWING = 3.2;                                 // por linha da folha (tools/pedais_art.py); balanços por segundo da prévia, enquanto ninguém põe o dedo

export class Pedaleira {
  #T; #opt; #home; #box; #part = 'guitarra'; #pick = 0; #amp = 0; #tab = 'pedais'; #on = false; #dry = false; #solo = null; #finger = null; #turn = 0;
  /** home: store(), got() conquistas, names(id) nome da conquista, snd (sound.js), decor quem enfeita (enfeite.js), lifted() há alguma música com o som separado, parts os nomes dos instrumentos. */
  constructor(T, opt, home) { this.#T = T; this.#opt = opt; this.#home = home; this.use(); }
  set decor(d) { this.#home.decor = d; }
  get decor() { return this.#home.decor; }
  get table() { return this.#T; }
  /** O amplificador que se ouve na prévia; '': nenhum. */
  get demoAmp() { return this.#on ? this.#box_().id : null; }
  /** Quantos pedais soam na prévia; null: calada. */
  get demo() { return this.#on ? this.#sound().length : null; }
  // Cada instrumento tem a sua montagem; enquanto a pessoa não monta a do baixo ou a do teclado, vale a da guitarra. A bateria começa vazia: o efeito dela soa em todo acerto
  #kept(part) { return rig(this.#T, this.#home.got(), (part === 'guitarra' ? null : this.#opt.rigs?.[part]) ?? (part === DRUMS ? [] : this.#opt.rig), part); }
  get list() { return this.#kept(this.#part); }
  /** O amplificador de um instrumento, com os botões de cada um. */
  #amps(part = this.#part) { return amps(this.#T, this.#home.got(), part === DRUMS ? null : this.#opt.amps?.[part] ?? this.#opt.amps?.guitarra); }
  #build({ id, set }) { return id ? amp(this.#T, id, set) : null; }
  get part() { return this.#part; }
  /** Leva para a partida os pedais ligados e o amplificador do instrumento que se vai tocar. */
  use(part = 'guitarra') { const on = RIGS.includes(part); if (on) this.#part = part; const a = on && this.#amps(part); this.#home.snd.setPedals(on ? chains(this.#T, this.#kept(part)) : [], a ? this.#build({ id: a.on, set: knobs(a, a.on) }) : null, part === DRUMS); }
  /** Os que vieram com estas conquistas, pelo nome. */
  won(ids) { return [...this.#T.vagas.filter(v => ids.includes(v)).map(() => 'Vaga nova na pedaleira'), ...this.#T.pedais.filter(p => ids.includes(p.by)).map(p => `Pedal novo: ${p.name}`), ...this.#T.amps.filter(a => ids.includes(a.by)).map(a => `Amplificador novo: ${a.name}`)]; }

  setup(box) { this.#box = box; box.addEventListener('close', () => this.#hush()); }
  open() { this.#pick = 0; this.#amp = this.#seen(); this.#tab = 'pedais'; this.#solo = null; this.#draw(); this.#box.showModal(); }
  /** Os pedais montados, para a página da pessoa. */
  sample() { const l = this.list.map(o => this.#T.pedais.find(p => p.id === o[0])); return (l.length ? l : this.#T.pedais.slice(0, 1)).map(p => this.#face(p)); }
  #save(list) { if (this.#part === 'guitarra') this.#opt.rig = list; else this.#opt.rigs = { ...this.#opt.rigs, [this.#part]: list }; this.#home.store(); this.use(this.#part); }
  #seen() { return Math.max(0, this.#T.amps.findIndex(a => a.id === this.#amps().on)); }
  #keep(mine) { this.#opt.amps = { ...this.#opt.amps, [this.#part]: mine }; this.#home.store(); this.use(this.#part); this.#play(); }
  #turn_(part) { this.#part = part; if (part === DRUMS && this.#tab === 'amp') this.#tab = 'pedais'; this.#pick = 0; this.#amp = this.#seen(); this.#solo = null; if (this.#on) { this.#home.snd.hear(null); this.#play(); } this.#draw(`[data-de="${part}"]`); this.#box.querySelector('.estante-pedais').scrollTop = 0; }

  /* ------------------------------------------------ prévia */

  async #listen(on) {
    const { snd } = this.#home;
    if (!on) return this.#hush();
    await snd.wake(); await snd.pedalsLoaded();
    if (!this.#box.open) return;
    this.#on = snd.canPedal();
    if (!this.#on) return this.#draw('#ped-ouvir');
    this.#play(); cancelAnimationFrame(this.#turn);
    const step = t => {
      if (!this.#on) return;
      const b = this.#finger ?? Math.sin(t / 1000 * SWING * 2 * Math.PI), i = this.#box.querySelector('.balanco i');
      snd.lean(b); if (i) i.style.left = `${50 + b * 44}%`;
      this.#turn = requestAnimationFrame(step);
    };
    this.#turn = requestAnimationFrame(step);
  }
  #sound() { const T = this.#T; return this.#dry ? [] : this.#solo ? chains(T, (this.#solo.chain ?? []).map(id => [id, 1])) : chains(T, this.list); }
  /** O amplificador que soa agora: o ligado ou, ouvindo só ele, o que está à vista. */
  #box_() { const mine = this.#amps(), id = this.#dry ? '' : this.#solo ? this.#solo.amp ?? '' : mine.on; return { id, set: knobs(mine, id) }; }
  #play() { if (this.#on) this.#home.snd.hear(this.#sound(), this.#part, this.#build(this.#box_())); }
  /** Ouve só isto, sem mexer na pedaleira: um pedal ou uma combinação, também dos que ainda não vieram. */
  async #alone(what, focus) { this.#solo = what; this.#dry = false; if (this.#on) this.#play(); else await this.#listen(true); this.#draw(focus); }
  #hush() { this.#on = false; this.#finger = null; cancelAnimationFrame(this.#turn); this.#home.snd.hear(null); }

  /* ------------------------------------------------ desenho */

  #face(p, cls = '') { const i = this.#T.pedais.indexOf(p), e = el('i', `pedal ${cls}`); e.style.setProperty('--em', `${i % COLS / (COLS - 1) * 100}% ${Math.floor(i / COLS) / Math.max(1, Math.ceil(this.#T.pedais.length / COLS) - 1) * 100}%`); e.style.setProperty('--folha', `${COLS * 100}% ${Math.ceil(this.#T.pedais.length / COLS) * 100}%`); e.setAttribute('aria-hidden', 'true'); return this.#home.decor?.dress(e, `p.${p.id}`) ?? e; }
  #cab(a, set, lit) {                                      // o risco de cada botão e a luz ficam nos lugares marcados em tools/pedais_art.py
    const e = el('i', `caixa-som${lit ? ' acesa' : ''}`, ...set.map((v, k) => { const r = el('i'); r.style.left = `${26 + k * 18}%`; r.style.transform = `rotate(${(v - 5) * 27}deg)`; return r; }));
    e.style.setProperty('--em', `${this.#T.amps.indexOf(a) / (this.#T.amps.length - 1) * 100}% 0`); e.style.setProperty('--folha', `${this.#T.amps.length * 100}% 100%`); e.setAttribute('aria-hidden', 'true');
    return this.#home.decor?.dress(e, `c.${a.id}`) ?? e;
  }
  #room(got) {                                             // a aba do amplificador
    const T = this.#T, mine = this.#amps(), a = T.amps[this.#amp], open = x => x.by === null || got.includes(x.by), set = knobs(mine, a.id), on = mine.on === a.id;
    const row = el('div', 'caixas', ...T.amps.map((x, i) => {
      const b = el('button', open(x) ? '' : 'falta', this.#cab(x, knobs(mine, x.id), mine.on === x.id)); b.type = 'button'; b.dataset.amp = x.id;
      b.setAttribute('aria-pressed', i === this.#amp); b.setAttribute('aria-label', `${x.name}${mine.on === x.id ? ', ligado' : ''}`);
      b.onclick = () => { this.#amp = i; if (this.#solo?.amp) this.#solo = { name: x.name, amp: x.id }; this.#play(); this.#draw(`[data-amp="${x.id}"]`); };
      return b;
    }));
    const plug = button(on ? 'Não usar' : 'Usar', () => { this.#solo = null; this.#keep({ ...mine, on: on ? '' : a.id }); this.#draw('#amp-ligar'); }, on ? '' : 'principal'), hear = button('Ouvir', () => this.#alone({ name: a.name, amp: a.id }, '#amp-ouvir'));
    plug.id = 'amp-ligar'; hear.id = 'amp-ouvir'; hear.setAttribute('aria-label', `Ouvir ${a.name}`);
    const paint = button('Enfeitar', () => this.#home.decor.open(`c.${a.id}`, set, () => this.#draw('#amp-enfeitar'))); paint.id = 'amp-enfeitar';
    const turn = (k, v) => { if (this.#on && !on) this.#solo = { name: a.name, amp: a.id }; this.#keep(twist(mine, a.id, k, v)); this.#draw(`[data-botao="${k}"] button:${v > set[k] === v < TOP && v > 0 ? 'last' : 'first'}-of-type`); };
    const dials = el('div', 'giros', ...['Grave', 'Médio', 'Agudo'].map((name, k) => {
      const less = button('−', () => turn(k, set[k] - 1)), more = button('+', () => turn(k, set[k] + 1)), d = el('div', '', el('span', '', `${name} `, el('output', '', `${set[k]}`)), el('div', '', less, more));
      less.setAttribute('aria-label', `Menos ${name.toLowerCase()}`); more.setAttribute('aria-label', `Mais ${name.toLowerCase()}`); less.disabled = set[k] === 0; more.disabled = set[k] === TOP; d.dataset.botao = k;
      return d;
    }));
    return el('div', 'amplificador', row, el('div', 'ficha', this.#cab(a, set, on), el('div', '', el('b', '', a.name), el('small', 'tipo', a.kind), el('small', '', open(a) ? a.text : `Vem com a conquista ${this.#home.names(a.by)}`), el('div', 'opcoes', ...open(a) ? [plug] : [], hear, ...open(a) ? [paint] : []))), ...open(a) ? [dials] : []);
  }
  #draw(focus) {
    const T = this.#T, list = this.list, by = id => T.pedais.find(p => p.id === id), again = (l, f) => { this.#solo = null; this.#save(l); this.#play(); this.#draw(f); };
    this.#pick = Math.max(0, Math.min(this.#pick, list.length - 1));
    const mineAll = shelf(T.pedais, this.#part), got = this.#home.got(), spots = room(T, got), shut = T.vagas.filter(v => v !== null && !got.includes(v));
    const slots = T.vagas.map((_, i) => {
      const o = list[i];
      if (i >= spots) return el('li', 'vaga fechada', el('span', '', 'Vaga da conquista'), el('b', '', this.#home.names(shut[i - spots])));
      if (!o) return el('li', 'vaga', el('span', '', `${i + 1}`));
      const p = by(o[0]), b = el('button', o[1] ? 'aceso' : '', this.#face(p), el('span', '', p.name));
      b.type = 'button'; b.dataset.vaga = i; b.setAttribute('aria-pressed', i === this.#pick); b.setAttribute('aria-label', `${p.name}, ${p.kind}, ${o[1] ? 'ligado' : 'desligado'}`);
      b.onclick = () => { this.#pick = i; this.#solo = null; this.#play(); this.#draw(`[data-vaga="${i}"]`); };
      return el('li', '', b);
    });
    const i = this.#pick, now = list[i], shift = d => () => { this.#pick = i + d; again(move(list, i, d), `[data-vaga="${i + d}"]`); };
    const keys = el('div', 'opcoes'), left = button('◀', shift(-1)), right = button('▶', shift(1)), foot = button(now?.[1] ? 'Desligar' : 'Ligar', () => again(flip(list, i), '#ped-pisar')), out = button('Tirar', () => again(put(T, got, list, now[0]), list.length > 1 ? '[data-vaga]' : '#ped-ouvir'));
    left.setAttribute('aria-label', 'Mais cedo na fila'); right.setAttribute('aria-label', 'Mais tarde na fila'); foot.id = 'ped-pisar';
    left.disabled = !now || i === 0; right.disabled = !now || i === list.length - 1; foot.disabled = out.disabled = !now;
    const paint = button('Enfeitar', () => this.#home.decor.open(`p.${now[0]}`, null, () => this.#draw('#ped-enfeitar'))); paint.id = 'ped-enfeitar'; paint.disabled = !now;
    keys.append(left, foot, out, paint, right);

    const hear = button(this.#on ? 'Parar' : 'Ouvir', () => this.#listen(!this.#on).then(() => this.#draw('#ped-ouvir')), 'principal'), plain = button('Sem efeito', () => { this.#dry = !this.#dry; this.#play(); this.#draw('#ped-limpo'); });
    hear.id = 'ped-ouvir'; plain.id = 'ped-limpo'; plain.setAttribute('aria-pressed', this.#dry);
    const strip = el('div', 'balanco', el('i'), el('span', '', this.#part === DRUMS ? 'Virada' : 'Balançar'));
    const drag = e => { const r = strip.getBoundingClientRect(); this.#finger = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) / 0.44)); };
    strip.onpointerdown = e => { strip.setPointerCapture(e.pointerId); drag(e); }; strip.onpointermove = e => { if (this.#finger !== null) drag(e); }; strip.onpointerup = strip.onpointercancel = () => { this.#finger = null; };
    const solo = this.#solo, said = this.#on || this.#home.snd.canPedal() || !this.#tried ? solo ? `Ouvindo só: ${solo.name}` : now ? by(now[0]).text : 'Escolha um pedal da coleção para começar.' : 'Este navegador não toca os pedais.';

    const tabs = el('div', 'opcoes', ...[['pedais', `Pedais ${mineAll.filter(p => free(p, got)).length}/${mineAll.length}`], ['prontas', 'Combinações'], ...this.#part === DRUMS ? [] : [['amp', 'Amplificador']]].map(([k, t]) => { const b = button(t, () => { this.#tab = k; this.#draw(`[data-ped="${k}"]`); }); b.dataset.ped = k; b.setAttribute('aria-pressed', k === this.#tab); return b; }));
    const shelf_ = this.#tab === 'amp' ? this.#room(got) : this.#tab === 'pedais' ? el('ul', 'colecao', ...mineAll.map(p => {
      const open = free(p, got), on = list.some(o => o[0] === p.id), full = !on && list.length >= spots;
      const use = button(on ? 'Tirar' : full ? 'Cheia' : 'Pôr', () => { if (!on) this.#pick = list.length; again(put(T, got, list, p.id), `[data-pedal="${p.id}"] button`); }), try_ = button('Ouvir', () => this.#alone({ name: p.name, chain: [p.id] }, `[data-pedal="${p.id}"] button:last-child`));
      use.disabled = !open || full; use.setAttribute('aria-label', `${on ? 'Tirar' : 'Pôr'} ${p.name}`); try_.setAttribute('aria-label', `Ouvir ${p.name}`);
      const li = el('li', open ? '' : 'falta', this.#face(p), el('div', '', el('b', '', p.name), el('small', '', p.kind), el('small', '', open ? p.text : `Vem com a conquista ${this.#home.names(p.by)}`), el('div', 'opcoes', ...open ? [use] : [], try_)));
      li.dataset.pedal = p.id;
      return li;
    })) : el('ul', 'colecao prontas', ...shelf(T.prontas, this.#part).map((c, k) => {
      const lack = c.chain.filter(id => !free(by(id), got)).map(id => by(id).name), more = c.chain.length - spots, use = button('Montar', () => { this.#pick = 0; again(c.chain.map(id => [id, 1]), `[data-pronta="${k}"] button`); }), try_ = button('Ouvir', () => this.#alone(c, `[data-pronta="${k}"] button:last-child`));
      if (more > 0) lack.unshift(more === 1 ? 'mais 1 vaga' : `mais ${more} vagas`);
      try_.setAttribute('aria-label', `Ouvir ${c.name}`);
      const li = el('li', lack.length ? 'falta' : '', el('div', 'fila', ...c.chain.map(id => this.#face(by(id)))), el('div', '', el('b', '', c.name), el('small', '', lack.length ? `Falta: ${lack.join(', ')}` : c.chain.map(id => by(id).kind).join(', ')), el('div', 'opcoes', ...lack.length ? [] : [use], try_)));
      li.dataset.pronta = k;
      return li;
    }));
    const h = el('h2', '', 'Pedaleira'), done = button('', () => this.#box.close(), 'icone fechar'); h.id = 'pedaleira-titulo'; done.id = 'fechar-pedaleira'; done.setAttribute('aria-label', 'Fechar'); done.append(el('i'))
    const top = this.#box.querySelector('.estante-pedais')?.scrollTop ?? 0, right_ = el('section', 'estante-pedais', shelf_);
    this.#box.replaceChildren(el('header', '', h, el('div', 'opcoes de', ...RIGS.map(k => { const b = button(this.#home.parts[k], () => this.#turn_(k)); b.dataset.de = k; b.setAttribute('aria-pressed', k === this.#part); return b; })), done),
      el('section', 'tablado', el('ol', 'fila-pedais', ...slots), el('p', '', said), keys, el('div', 'previa', hear, plain, strip), ...this.#home.lifted() ? [] : [el('p', 'conselho', 'Os pedais valem nas suas músicas, quando o jogo separa o instrumento.')]),
      el('section', 'gaveta', tabs, right_));
    right_.scrollTop = top; this.#tried = true;
    if (focus) this.#box.querySelector(focus)?.focus({ preventScroll: true });
  }
  #tried = false;
}
