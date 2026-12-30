// Jogar em três passos (#192): as capas e o perfil da música, o instrumento e a dificuldade; e a janela de ajustes. Igual a Steps.java.
// Aqui só se escolhe: o que cada escolha faz, e o que fica guardado, é de main.js. As contas, por tests/home_test.mjs.
import * as perfil from './perfil.js';
import { faceOf } from './home.js';
import { find, initial, letters } from './find.js';
import { BAD, clock, sheet, verses } from './previa.js';
import { chordAt, chordColor } from './chords.js';

export const COVERS = 0, SHEET = 1, PART = 2, DIFF = 3;       // o passo 1 tem duas telas: as capas e o perfil
const NAMES = ['capas', 'perfil', 'instrumento', 'dificuldade'], TITLES = ['Escolha a música', '', 'Com que instrumento?', 'Qual dificuldade?'];
export const FACE = { guitarra: 'guitarrista', baixo: 'baixista', bateria: 'zabumbeira', teclado: 'sanfoneiro', voz: 'cantora', gestos: 'et', mais: 'radio' }, HARD = ['menino', 'vo', 'guitarrista', 'lobisomem'];

/** As partes do grupo do alto: Todas, as da casa, Minhas e, se a pessoa tem mais de uma aba, a lista delas. Devolve [partes, qual está escolhida]. */
export function groups(cats, now) {
  const mine = cats.filter(k => k.own), l = [['todas', 'Todas'], ...cats.filter(k => !k.own).map(k => [k.id, k.name]), ['minhas', 'Minhas']], at = mine.find(k => k.id === now);
  if (mine.length > 1) l.push(['abas', at ? at.name : 'Abas']);
  const i = l.findIndex(k => k[0] === now);
  return [l, at ? l.length - 1 : Math.max(0, i)];
}
/** Para onde o controle vai: o botão mais perto naquela direção, ou o mesmo. boxes: [x, y, largura, altura]. */
export function near(boxes, from, dx, dy) {
  const [fx, fy, fw, fh] = boxes[from];
  let to = from, best = 1e9;
  boxes.forEach(([x, y, w, h], i) => {
    const a = x + w / 2 - fx - fw / 2, b = y + h / 2 - fy - fh / 2, along = a * dx + b * dy, off = Math.max(0, dx ? Math.abs(b) - h / 2 : Math.abs(a) - w / 2);      // de lado, só conta o que passa da beira do outro
    if (i !== from && along > 4 && off < along * 6 && along + off * 2.5 < best) { best = along + off * 2.5; to = i; }
  });
  return to;
}

const $ = s => document.querySelector(s);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const button = (text, act, cls = '') => { const b = el('button', cls, ...text === '' ? [] : [text]); b.type = 'button'; b.onclick = act; return b; };

/* As capas que vêm nos arquivos: uma lida por vez, pequena, só a de quem está à vista, e as últimas ficam. */
const KEEP = 60, SIDE = 360, ready = new Map(), wanted = new Map();
let reading = false;
async function small(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const k = Math.min(1, SIDE / Math.min(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
async function read(picture) {
  if (reading) return;
  reading = true;
  while (wanted.size) {
    const [id, boxes] = [...wanted].at(-1);                 // a que se pediu por último é a que está à vista
    wanted.delete(id);
    if (!ready.has(id) && ![...boxes].some(b => b.isConnected)) continue;
    if (!ready.has(id)) {
      ready.set(id, await picture(id).then(u => u && small(u)).catch(() => null) ?? '');      // imagem estragada: fica o rosto
      if (ready.size > KEEP) ready.delete(ready.keys().next().value);
    }
    for (const b of boxes) if (b.dataset.de === id) paint(b, ready.get(id));
  }
  reading = false;
}
function paint(box, url) { if (!url) return; box.className = 'capa'; box.style.backgroundImage = `url(${url})`; box.style.backgroundPosition = ''; }
/** Põe a capa de uma música numa caixa: o rosto na hora e, se o arquivo traz uma, ela. */
export function cover(box, s, picture, now = true) {
  if (box.dataset.de === s.id && box.className) return;
  const names = perfil.faces();
  box.dataset.de = s.id; box.className = ''; box.style.backgroundImage = '';
  perfil.wear(box, names[faceOf(s.id, s.artist, names.length)]);
  if (!s.own) return;
  if (ready.get(s.id)) paint(box, ready.get(s.id));
  else if (now && !ready.has(s.id)) { wanted.set(s.id, (wanted.get(s.id) ?? new Set()).add(box)); read(picture); }
}

/**
 * home: all() as músicas todas, songs() da aba, sel(), take(s) escolhe, stars(s), cats(), tab(), turn(aba), parts() e hards() dos cartões, lanes() e speeds() da janela
 * ([valor, nome, escolhido]), set(chave, valor), sum() o resumo, previa o tocador, how() como vai ser tocada, can(), picture, invite(), exit() ao Início.
 */
export class Passos {
  at = COVERS; finding = false; origin = null;             // origin: volta para quem abriu o perfil, se não foi a fileira
  #home; #seen; #hits; #aim = null; #soon = 0; #from = COVERS;
  guest = false; #mid = '';                                 // guest: a fileira está parada no convite; mid: a aba e a música que já foram postas no meio
  constructor(home) {
    this.#home = home;
    const list = $('#lista'), click = (id, act) => { $(id).onclick = act; };
    this.#seen = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) this.#cover(e.target); }), { root: list, rootMargin: '0px 300px' });
    this.#hits = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { this.#hits.unobserve(e.target); this.#cover(e.target); } }));
    list.addEventListener('scroll', () => { this.#soon ||= requestAnimationFrame(() => { this.#soon = 0; this.#slid(); }); }, { passive: true });
    for (const k of ['pointerdown', 'wheel', 'touchstart']) list.addEventListener(k, () => { this.#aim = null; }, { passive: true });
    new ResizeObserver(() => this.centre(false)).observe(list);
    click('#trocar', () => this.go(COVERS)); click('#avancar', () => this.go(PART)); click('#abrir-ajustes', () => { this.draw(); $('#ajustes').showModal(); }); click('#ajustes-pronto', () => $('#ajustes').close()); click('#fechar-ajustes', () => $('#ajustes').close());
    click('#previa-toca', () => home.previa.toggle()); click('#previa-antes', () => this.#next(-1)); click('#previa-depois', () => this.#next(1));
    $('#previa-barra').oninput = e => { this.#pull = +e.target.value; }; $('#previa-barra').onchange = e => { this.#pull = null; home.previa.seek(+e.target.value); };
    for (const k of ['pointercancel', 'touchcancel']) $('#previa-barra').addEventListener(k, () => { this.#pull = null; });      // o aparelho tomou o gesto: a barra volta a seguir a música
    document.querySelectorAll('#capa-abas button').forEach((b, i) => { b.onclick = () => this.#leaf(!!i); });
    for (const k of ['pointerdown', 'wheel', 'touchstart']) $('#folha').addEventListener(k, () => { this.#follow = false; }, { passive: true });
    click('#abas-fechar', () => $('#abas').close());
    click('#procurar', () => this.search()); click('#busca-fechar', () => this.go(COVERS));
    $('#busca-texto').oninput = () => { this.#only = null; this.#found(); };
    $('#busca-texto').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#achados button')?.click(); } };
    new ResizeObserver(() => this.#tight()).observe($('#menu > header'));
    document.querySelectorAll('#passos button').forEach((b, i) => { b.onclick = () => this.go(i ? i + 1 : SHEET); });
  }
  /** Entra num passo. how: com o foco na escolha de agora. */
  go(at, focus = true) {
    if (at !== COVERS && !this.#home.sel()) at = COVERS;
    if (at === COVERS) this.origin = null;
    this.at = at; this.finding = this.guest = false; this.#leaf(false);
    this.draw();
    if (focus) this.focus();
  }
  focus() { ($(this.at === COVERS ? '#lista [aria-current=true]' : this.at === SHEET ? '#tocar' : this.at === PART ? '#op-part [aria-pressed=true]' : '#op-diff [aria-pressed=true]') ?? $('#lista button'))?.focus({ preventScroll: true }); }
  /** Um passo para trás; do primeiro, ao Início. */
  back() { if (this.at === SHEET && this.origin) this.gone(); else if (this.finding) this.go(COVERS); else if (this.at === COVERS) this.#home.exit(); else this.go(this.at - 1); }
  /** Sai do perfil para onde ele foi aberto. */
  gone() { const to = this.origin; this.origin = null; if (!to) return this.go(COVERS); this.at = COVERS; this.#home.exit(); to(); }
  /* O tocador da prévia (previa.js). A música seguinte é a da fileira; na ponta, dá a volta */
  #pull = null; #told = '';                                 // o dedo na barra; e o que está escrito
  #next(d) { const l = this.#home.songs(), i = l.indexOf(this.#home.sel()); if (l.length) this.#home.take(l[i < 0 ? 0 : (i + d + l.length) % l.length]); }
  /* A folha por cima da capa: a letra e a cifra inteiras. Começa fechada; aberta, segue a música até a pessoa rolar. Não depende de a prévia ter tocado */
  #open = false; #of = null; #follow = true; #row = -1;
  #leaf(on) {
    this.#open = on;
    document.querySelectorAll('#capa-abas button').forEach((b, i) => b.setAttribute('aria-pressed', !!i === on));
    $('#folha').hidden = !on;
    this.#of = null;                                        // aberta de novo, lê de novo: a pessoa pode ter mexido na letra
    if (on) this.#fill(this.#home.sel());
  }
  async #fill(s) {
    if (!s || this.#of === s) return;
    this.#of = s;
    const box = $('#folha'), say = t => box.replaceChildren(el('p', 'recado', t));
    say('Buscando a letra...');
    try {
      const { lyrics, chords } = await this.#home.words(s);
      if (this.#of !== s) return;
      if (!lyrics.length && !chords.length) return say('Esta música não tem letra nem cifra.');
      box.replaceChildren(...lyrics.length ? [] : [el('p', 'recado', 'Sem letra: só a cifra.')], ...sheet(lyrics, chords).map(([ms, parts]) => {
        const p = el('p', parts.some(x => x[1]) ? '' : 'so-cifra');
        p.dataset.ms = ms; if (parts.some(x => x[0])) p.classList.add('com-cifra');
        p.append(...parts.flatMap(([c, w]) => { const e = el('span', '', w); if (c) { const b = el('b', '', c); b.style.color = `rgb(${chordColor(c)})`; e.prepend(b); } return [e, ' ']; }));
        return p;
      }));
      box.scrollTop = 0; this.#row = -1; this.#follow = true;
    } catch (e) { if (this.#of === s) { this.#of = null; say('Não deu para abrir a letra. Feche e abra a aba para tentar de novo.'); } console.warn(`letra: ${e.message}`); }
  }
  /** Acende a linha de agora. ms: o tempo das notas. */
  #light(ms) {
    if (!this.#open) return;
    const s = this.#home.sel(), box = $('#folha');
    if (this.#of && this.#of !== s) { this.#fill(s); return; }
    const rows = box.querySelectorAll('[data-ms]');
    let i = -1;
    while (i + 1 < rows.length && +rows[i + 1].dataset.ms <= ms) i++;
    if (i === this.#row) return;
    this.#row = i;
    rows.forEach((r, k) => r.classList.toggle('agora', k === i));
    if (this.#follow && i >= 0) box.scrollTo({ top: rows[i].offsetTop - (box.clientHeight - rows[i].offsetHeight) / 2, behavior: this.#home.calm() ? 'auto' : 'smooth' });
  }
  /** A cada quadro. heard: acordes, letra e o silêncio da largada, que só as notas contam. */
  hear(heard) {
    if (this.at === COVERS) return;
    const p = this.#home.previa, at = this.#pull ?? p.pos(), now = at + (heard?.lead ?? 0), i = heard ? chordAt(heard.chords, now) : -1, chord = i < 0 ? '' : heard.chords[i][1];
    const [[a, b], on] = heard?.lyrics.length ? verses(heard.lyrics, now) : [['', ''], -1], bar = $('#previa-barra');
    if (this.#pull === null) { bar.max = p.length; bar.value = at; }
    this.#light(at + this.#home.lead());
    bar.style.setProperty('--foi', `${100 * at / Math.max(1, p.length)}%`);
    const key = [p.live, p.state === BAD, clock(at), clock(p.length), chord, a, b, on].join('|');
    if (key === this.#told) return;
    this.#told = key;
    $('#previa').classList.toggle('tocando', p.live); $('#previa-toca').setAttribute('aria-label', p.live ? 'Pausar' : 'Ouvir');
    const [from, to] = document.querySelectorAll('#previa-tempo span');
    from.textContent = p.state === BAD ? 'Não abriu' : clock(at); to.textContent = clock(p.length); bar.setAttribute('aria-valuetext', `${clock(at)} de ${clock(p.length)}`);
    const box = $('#previa-letra'), [x, y] = box.querySelectorAll('span');
    box.hidden = !chord && !a && !b;
    box.firstChild.textContent = chord; box.firstChild.hidden = !chord; if (chord) box.firstChild.style.color = `rgb(${chordColor(chord)})`;
    x.textContent = a; y.textContent = b; x.classList.toggle('agora', !on);
  }
  /** A barra dos destinos, só com os desenhos: os mesmos botões do Início. */
  rail() {
    $('#rumo').replaceChildren(...[...document.querySelectorAll('#itens .linha')].map((o, i) => {
      const b = button('', () => (i ? o.click() : this.go(COVERS)), o.classList.contains('precisa-rede') ? 'precisa-rede' : '');
      b.append(o.querySelector('i').cloneNode()); b.title = o.textContent; b.setAttribute('aria-label', o.textContent); b.hidden = o.hidden;
      if (!i) b.setAttribute('aria-current', 'page');
      return b;
    }));
  }

  /** As capas da aba de agora, todas de novo. */
  list() {
    const { songs, stars } = this.#home, box = $('#lista'), now = () => box.querySelector('[aria-current=true]')?.parentNode, was = now(), off = was && box.scrollLeft - was.offsetLeft, mid = this.#mid;
    this.#seen.disconnect();
    box.replaceChildren(...songs().map(s => {
      const n = stars(s), d = el('small', '', '★'.repeat(n)), b = button('', () => { this.#home.take(s); this.go(SHEET); });
      if (n) d.setAttribute('aria-label', `${n} estrelas`);
      b.dataset.id = s.id; b.append(el('i'), el('span', '', s.title), el('em', '', s.artist), d);
      let held = false;                                     // com o mouse ou o dedo quem escolhe é o clique: se a fileira andasse antes, ele cairia fora da capa
      b.onpointerdown = () => { held = true; setTimeout(() => { held = false; }); };
      b.onfocus = () => { if (!held && (this.guest || this.#home.sel() !== s)) { this.guest = false; this.#home.take(s); } };
      const li = el('li', '', b);
      this.#seen.observe(li);
      return li;
    }), this.#home.invite());
    this.draw(true);
    // A mesma música na mesma aba: a fileira fica onde a pessoa a deixou, até com o dedo nela
    const e = now();
    if (e && was && mid === this.#mid && box.clientWidth) box.scrollLeft = e.offsetLeft + off; else this.centre(false);
  }
  #cover(li) { const b = li.firstChild, s = this.#home.all().find(s => s.id === b.dataset.id); this.#seen.unobserve(li); if (s) cover(b.firstChild, s, this.#home.picture); }
  /** Quem rola a fileira escolhe a capa que chega ao meio. */
  #slid() {
    const box = $('#lista'), all = [...box.children], mid = box.scrollLeft + box.clientWidth / 2, gap = e => Math.abs(e.offsetLeft + e.offsetWidth / 2 - mid);
    if (this.at !== COVERS || !box.clientWidth || !all.length) return;
    const i = all.reduce((a, e, k) => (gap(e) < gap(all[a]) ? k : a), 0);
    if (this.#aim !== null) { if (i === this.#aim || !all[this.#aim]) this.#aim = null; return; }       // a fileira anda sozinha até a escolhida
    const s = this.#home.songs()[i], back = this.guest && !!s;
    this.guest = !s;
    if (s && s !== this.#home.sel()) this.#home.take(s, true); else if (back || !s) this.draw(true);
  }
  centre(soft = true) {
    const box = $('#lista'), b = box.querySelector('[aria-current=true]')?.parentNode;
    if (!b || !box.clientWidth) return;
    const to = Math.max(0, Math.min(box.scrollWidth - box.clientWidth, b.offsetLeft + b.offsetWidth / 2 - box.clientWidth / 2));
    if (Math.abs(to - box.scrollLeft) < 2) return;
    this.#aim = [...box.children].indexOf(b);
    box.scrollTo({ left: to, behavior: soft && !this.#home.calm() ? 'smooth' : 'instant' });
  }

  /** O que muda ao trocar de passo, de música ou de ajuste. byHand: a pessoa está rolando, e a fileira não anda sozinha. */
  draw(byHand = false) {
    const H = this.#home, s = H.sel(), at = this.at = s ? this.at : COVERS;
    if (at !== this.#from) { this.#from = at; if (at === COVERS) requestAnimationFrame(() => this.centre(false)); }
    if (at !== COVERS) this.finding = false;
    $('#menu').dataset.passo = this.finding ? 'procurar' : NAMES[at]; $('#passo-titulo').textContent = TITLES[at];
    document.querySelectorAll('#lista button').forEach(b => b.setAttribute('aria-current', !!s && b.dataset.id === s.id));
    const mid = JSON.stringify([H.tab(), s?.id, this.guest]);
    if (at === COVERS && !byHand && mid !== this.#mid) this.centre();      // só quando muda o que fica no meio: outro redesenho não puxa a fileira do dedo
    this.#mid = mid;
    const [tabs, now] = groups(H.cats(), H.tab()), had = $('#op-aba').contains(document.activeElement) ? document.activeElement.dataset.v : null;
    $('#op-aba').replaceChildren(...tabs.map(([id, name], i) => { const b = button(name, () => (id === 'abas' ? this.#tabs() : H.turn(id))); b.dataset.v = id; b.setAttribute('aria-pressed', i === now); return b; }));
    if (had !== null) $(`#op-aba [data-v="${had}"]`)?.focus({ preventScroll: true });
    this.#letters(s); this.#tight();
    $('#tocar').disabled = !H.can() || at === COVERS && this.guest;
    document.querySelectorAll('#passos button').forEach((b, i) => {
      const done = i < Math.max(0, at - 1), here = i === Math.max(0, at - 1);
      b.disabled = here || !s; b.className = done ? 'feito' : ''; b.toggleAttribute('aria-current', here); b.firstChild.textContent = done ? '✓' : i + 1;
      if (here) b.setAttribute('aria-current', 'step');
    });
    if (!s) return;
    const n = H.stars(s);
    $('#abrir-arrumar').hidden = !s.own; $('#trocar').hidden = !!s.own && at === SHEET;       // os cinco não cabem numa fila; ali, trocar é o Voltar
    document.querySelectorAll('.capa-de').forEach(e => { if (at !== COVERS) cover(e.firstElementChild, s, H.picture); });
    document.querySelectorAll('.nome-de').forEach(e => { e.textContent = s.title; });
    document.querySelectorAll('.artista-de').forEach(e => { e.textContent = s.artist; });
    document.querySelectorAll('.estrelas-de').forEach(e => { e.textContent = '★'.repeat(n) + '☆'.repeat(5 - n); e.setAttribute('aria-label', n ? `${n} de 5 estrelas` : 'Sem estrelas ainda'); });
    $('#resumo').textContent = H.sum(); $('#perfil-como').textContent = H.how();
    this.#cards('#op-part', H.parts(), at === PART, v => { if (H.set('part', v) !== false) this.go(DIFF); });
    this.#cards('#op-diff', H.hards(), at === DIFF, v => { H.set('diff', v); $('#tocar').focus({ preventScroll: true }); });
    this.#group('#op-lanes', H.lanes(), 'lanes'); this.#group('#op-speed', H.speeds(), 'speed');
  }
  #cards(id, all, on, act) {
    const box = $(id), had = box.contains(document.activeElement) ? document.activeElement.dataset.v : null;
    if (!on) return;
    box.replaceChildren(...all.map(c => {
      const i = el('i'), b = button('', c.act ?? (() => act(c.v)), 'cartao');
      perfil.wear(i, c.face); b.append(i, el('b', '', c.name), el('small', '', c.note));
      b.dataset.v = c.v; if (c.id) b.id = c.id; b.disabled = !!c.off; b.setAttribute('aria-pressed', !!c.on);
      return b;
    }));
    if (had !== null) box.querySelector(`[data-v="${had}"]`)?.focus({ preventScroll: true });
  }
  #group(id, all, key) {
    const box = $(id), had = box.contains(document.activeElement);
    box.replaceChildren(...all.map(([v, name, on]) => { const b = button(name, () => { this.#home.set(key, v); $(`${id} [data-v="${v}"]`)?.focus(); }); b.dataset.v = v; b.setAttribute('aria-pressed', on); return b; }));
    if (had) box.querySelector('[aria-pressed=true]')?.focus();
  }
  /** O título sai quando os botões do alto não deixam lugar: o pé já diz em que passo se está. */
  #tight() { const h = $('#menu > header'); if (!h.clientWidth) return; h.classList.remove('apertado'); h.classList.toggle('apertado', h.scrollWidth > h.clientWidth + 1); }
  /** As letras embaixo das capas. Com duas ou menos, não há para onde pular. */
  #letters(s) {
    const box = $('#letras'), row = this.#home.songs(), l = letters(this.#home.all().map(x => x.title), row.map(x => x.title)), now = s && row.includes(s) ? initial(s.title) : '', key = JSON.stringify([l, now]);
    if (box.dataset.de === key) return;
    const had = box.contains(document.activeElement);
    box.dataset.de = key; box.hidden = l.length < 3;
    box.replaceChildren(...l.map(([c, i]) => {
      const b = button(c, () => { this.#home.take(this.#home.songs()[i]);      /* a fileira de agora: a mesma faixa de letras serve a outra aba */ $(`#letras [data-v="${c}"]`)?.focus({ preventScroll: true }); });
      b.dataset.v = c; b.disabled = i < 0; b.setAttribute('aria-pressed', c === now); if (c === '#') b.setAttribute('aria-label', 'Números e sinais');
      return b;
    }));
    const on = box.querySelector('[aria-pressed=true]');
    if (on) box.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - box.clientWidth / 2;
    if (had) on?.focus({ preventScroll: true });
  }
  /** Procurar: acha enquanto se escreve, em todas as músicas. */
  #only = null;                                              // o artista em que se tocou: só as músicas dele
  search() { this.at = COVERS; this.finding = true; this.#only = null; $('#busca-texto').value = ''; this.draw(); this.#found(); $('#busca-texto').focus(); }
  #found() {
    const H = this.#home, all = H.all(), text = $('#busca-texto').value, l = this.#only ? this.#only.map(at => ({ at })) : find(all, text), n = l.length;
    $('#busca-conta').textContent = !text.trim() ? '' : n ? n === 1 ? '1 achado' : `${n} achados` : 'Nenhum achado';
    this.#hits.disconnect();
    $('#achados').replaceChildren(...l.map(r => {
      const s = all[r.at ?? r.of[0]], b = button('', () => {
        if (r.of) { this.#only = r.of; $('#busca-texto').value = r.artist; this.#found(); $('#achados button')?.focus(); return; }
        if (!H.songs().includes(s)) H.turn('todas');
        H.take(s); this.go(SHEET);
      }, r.of ? 'pilha' : '');
      b.append(el('i'), el('b', '', r.of ? r.artist : s.title), el('small', '', r.of ? `Artista, ${r.of.length} músicas` : s.artist)); b.dataset.id = s.id;
      const li = el('li', '', b);
      this.#hits.observe(li);
      return li;
    }), ...text.trim() && !n ? [el('li', 'nada', 'Nada com esse nome. Confira a escrita, ou ponha a música em Minhas Músicas.')] : []);
    $('#achados').scrollTo(0, 0);
  }
  /** As abas da pessoa, que não cabem no grupo. */
  #tabs() {
    const H = this.#home, box = $('#abas');
    $('#abas-lista').replaceChildren(...H.cats().filter(k => k.own).map(k => { const b = button(k.name, () => { box.close(); H.turn(k.id); }); b.dataset.v = k.id; b.setAttribute('aria-pressed', k.id === H.tab()); return b; }));
    box.showModal();
  }
  /** As setas na busca: do campo para o primeiro achado, por eles, e de volta. */
  #hunt(dx, dy) {
    const all = [$('#busca-texto'), $('#busca-fechar'), ...document.querySelectorAll('#achados button')], i = all.indexOf(document.activeElement);
    if (i < 0) return all[0].focus();
    all[near(all.map(b => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), i, dx, dy)].focus();
  }
  /** Setas do teclado e do controle. */
  walk(dx, dy) {
    const now = document.activeElement, list = $('#lista');
    if (this.finding) return this.#hunt(dx, dy);
    if (dx && list.contains(now)) { [...list.querySelectorAll('button')].at(Math.max(0, Math.min(list.children.length - 1, [...list.children].indexOf(now.parentNode) + dx)))?.focus({ preventScroll: true }); if (now !== document.activeElement && document.activeElement.id === 'convite') document.activeElement.scrollIntoView({ block: 'nearest', inline: 'center' }); return; }
    const all = [...document.querySelectorAll('#menu button, #previa-barra, #folha')].filter(b => !b.disabled && b.getClientRects().length && (!list.contains(b) || b.getAttribute('aria-current') === 'true' || b.id === 'convite')), i = all.indexOf(now);
    if (i < 0) return this.focus();
    if (dx && now.id === 'previa-barra') return this.#home.previa.seek(this.#home.previa.pos() + dx * 5000);
    if (dy && now.id === 'folha') { const was = now.scrollTop; this.#follow = false; now.scrollTo({ top: was + dy * 60, behavior: 'auto' }); if (now.scrollTop !== was) return; }       // rola até a ponta, e daí sai
    const bar = $('#letras'), letter = () => bar.querySelector('[aria-pressed=true]:enabled') ?? bar.querySelector(':enabled');
    if (this.at === COVERS && !bar.hidden && (dy > 0 && list.contains(now) || dy < 0 && $('#menu > footer').contains(now))) return letter()?.focus({ preventScroll: true });      // as letras ficam entre as capas e o pé
    if (this.at === COVERS && (dy > 0 && now.closest('#menu > header') || dy < 0 && ($('#menu > footer').contains(now) || bar.contains(now)))) return this.focus();      // da beirada, para a capa do meio
    if (dy > 0 && bar.contains(now)) return $('#tocar').focus();
    if (dy < 0 && list.contains(now)) return $('#op-aba [aria-pressed=true]').focus();
    const b = all[near(all.map(b => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), i, dx, dy)];
    b.focus({ preventScroll: list.contains(b) });
  }
}
