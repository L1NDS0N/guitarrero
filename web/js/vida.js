// O resumo da partida e a página da pessoa: números, treino, conquistas, estante e adornos do rosto. As contas estão em life.js e prize.js;
// aqui é só a tela e onde se guarda. Tudo fica em localStorage.vida: { life, last, prize }. Igual a LifeScreen.java no Android.
// Na conta (#97) vão as conquistas, e com elas os adornos; números, histórico e estante são de cada aparelho.
import * as life from './life.js';
import * as prize from './prize.js';
import * as perfil from './perfil.js';

const COLS = 6, RGB = ['#28e650', '#ff3232', '#ffdc28', '#3c82ff', '#ff911e', '#ba46ff'];
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const num = n => n.toLocaleString('pt-BR'), mmss = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const span = ms => { const m = Math.floor(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const today = () => life.dayOf(Date.now(), new Date().getTimezoneOffset());
const ago = d => (d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`);
let img, texts;
function sheet(then) {
  if (!img) { img = new Image(); img.src = 'assets/vida.webp'; }
  if (img.naturalWidth) then(); else img.addEventListener('load', then, { once: true });
}
const SLOTS = ['aura', 'pescoco', 'orelha', 'rosto', 'cabeca'], slot = id => SLOTS.indexOf(texts.adornos.find(a => a.id === id)?.slot);
/** Os adornos por cima de um rosto já desenhado em x, y; a aura passa um pouco da moldura. Chave desconhecida, de um jogo mais novo, não aparece. */
export function dress(c, pic, x, y, size, wear) {
  if (!img) sheet(() => {});
  if (!img.naturalWidth) return;
  const u = size / 100, [ax, ay, z, turn] = texts.ancoras[pic] ?? [50, 50, 1, 0], w = img.naturalWidth / COLS;
  for (const id of [...wear].sort((a, b) => slot(a) - slot(b))) {
    const a = texts.adornos.findIndex(q => q.id === id), n = texts.suvenires.length + a, aura = texts.adornos[a]?.slot === 'aura', half = 62.5 * u * (aura ? 1 : z);
    if (a < 0) continue;
    c.save();
    c.translate(x + (aura ? 50 : ax) * u, y + (aura ? 50 : ay) * u);
    if (!aura) c.rotate(turn * Math.PI / 180);
    c.drawImage(img, n % COLS * w, Math.floor(n / COLS) * w, w, w, -half, -half, half * 2, half * 2);
    c.restore();
  }
}

export const TOOLS = [                                      // o que se personaliza: a tela, o nome e o que é. Igual a LifeScreen.java
  ['pedaleira', 'Pedaleira', 'Pedais e amplificadores, o som das suas notas longas. Monte, ouça e enfeite.'],
  ['botoes', 'Meus botões', 'Os bichos e os estilos dos botões da esteira. Você ganha as peças jogando.'],
];

export class Vida {
  #screens = {}; #left = '';
  #T; #opt; #store; #cat; #tab = 'jornada'; #news = null;
  constructor(T, opt, store, cat) {
    Object.assign(this, { life: life.fresh(), prize: prize.fresh(), last: [] });
    this.#T = texts = T; this.#opt = opt; this.#store = store; this.#cat = cat;
    let o = {};
    try { o = JSON.parse(localStorage.vida || '{}') ?? {}; } catch { /* estragado: começa de novo */ }
    this.life = life.read(o.life); this.prize = prize.read(o.prize);
    if (Array.isArray(o.last) && o.last.every(x => Array.isArray(x) && x.length === 10)) this.last = o.last.slice(0, life.LAST);
    if (!opt.nick || !perfil.faces().includes(opt.pic)) {       // a primeira vez: nome e rosto sorteados, que ficam. O nome só vai para fora depois de entrar numa sala
      const p = perfil.draw();
      opt.nick = opt.name || p.name;
      if (!perfil.faces().includes(opt.pic)) opt.pic = p.pic;
      store();
    }
  }
  #save() { try { localStorage.vida = JSON.stringify({ life: this.life, last: this.last, prize: this.prize }); } catch { /* navegação privada */ } }
  /** Conquistas de outro aparelho da mesma conta: valem aqui também, sem fragmentos, que ficam com quem ganhou. */
  join(ids) {
    const more = this.#T.conquistas.map(c => c.id).filter(id => ids.includes(id) && !this.prize.got.includes(id));
    if (!more.length) return;
    this.prize.got.push(...more); this.#save(); this.changed?.();
  }
  /** Os nomes de conquistas, na ordem da página. */
  prizes(ids) { return this.#T.conquistas.filter(c => ids.includes(c.id)).map(c => c.name); }
  /** As peças de vida.webp, na ordem da folha. */
  get bits() { return [...this.#T.suvenires, ...this.#T.adornos].map(p => p.id); }
  get name() { return this.#opt.name || this.#opt.nick; }

  /** O rosto com os adornos, num quadro de size pontos. */
  face(size, pic = this.#opt.pic, wear = this.prize.wear) {
    const c = el('canvas', 'retratinho'), T = this.#T, k = Math.ceil(size * 1.25 * Math.min(2, devicePixelRatio || 1)), faces = new Image();
    c.width = c.height = k; c.style.width = c.style.height = `${size * 1.25}px`; c.style.margin = `${-size * 0.125}px`;
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', [perfil.label(pic), ...wear.map(id => T.adornos.find(a => a.id === id)?.name)].filter(Boolean).join(', '));
    const draw = () => {
      if (!faces.naturalWidth) return;
      const g = c.getContext('2d'), u = k / 125, i = Math.max(0, perfil.faces().indexOf(pic)), s = faces.naturalWidth / 5;
      g.clearRect(0, 0, k, k);
      g.drawImage(faces, i % 5 * s, Math.floor(i / 5) * s, s, s, 12.5 * u, 12.5 * u, 100 * u, 100 * u);
      if (wear.length) dress(g, pic, 12.5 * u, 12.5 * u, 100 * u, wear);
    };
    faces.onload = draw; faces.src = 'assets/retratos.webp';
    if (wear.length) sheet(draw);
    return c;
  }
  /** Uma peça da folha (suvenir ou adorno), pelo número. */
  #piece(n, size, label) {
    const c = el('canvas', 'peca'), k = Math.ceil(size * Math.min(2, devicePixelRatio || 1));
    c.width = c.height = k; c.style.width = c.style.height = `${size}px`;
    if (label) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', label); } else c.setAttribute('aria-hidden', 'true');
    sheet(() => { const w = img.naturalWidth / COLS; c.getContext('2d').drawImage(img, n % COLS * w, Math.floor(n / COLS) * w, w, w, 0, 0, k, k); });
    return c;
  }

  /* ---------------------------------------------- fim da partida */

  /** Resume a partida e, se quem tocou foi a pessoa (keep), guarda. now: até onde a música foi, em ms. */
  finish(play, song, now, failed, keep, stars = () => [0, 0]) {
    const sum = life.sum(play.notes, play.lanes), day = today(), mean = life.mean(this.life, play.diff);
    let news = null;
    if (keep && sum.seen) {
      const done = !failed;
      life.record(this.life, { id: song.id, title: song.title, part: song.part || 'guitarra', diff: play.diff, lanes: play.lanes, day, ms: Math.round(Math.max(0, Math.min(now, song.length_ms) - (this.#cat.lead_ms ?? 0))), all: play.notes.length, hits: sum.hits, seen: sum.seen, lane: sum.lane, best: play.best, done });
      life.push(this.last, [Math.floor(Date.now() / 1000), song.id, [...song.title].slice(0, 40).join(''), play.diff, play.lanes, play.pct, play.score, play.best, +done, sum.off]);
      news = prize.earn(this.prize, this.life, this.#T, day);
      news.pieces = this.pieces?.(news, day, ...stars(), play.best) ?? [];       // as da Oficina (botoes.js)
      this.#save();
    }
    this.#news = news;
    return { sum, mean, news };
  }
  /** Prêmios de torneio: guarda e devolve os que são novos, já desenhados. */
  award(ids) {
    const old = prize.whole(this.prize, this.#T), got = prize.award(this.prize, this.#T, ids), made = [];
    if (!got.length) return [];
    for (let i = old; i < prize.whole(this.prize, this.#T); i++) made.push(i);
    this.#save(); this.changed?.();
    return this.#gains({ got, met: [], made });
  }
  /** Preenche a tela de fim: quem tocou, em who; barras, em more; novidades, em gains. lanes 0: cantou, sem cores nem dedo adiantado. */
  drawEnd({ who, more, gains }, { sum, news }, lanes) {
    who.replaceChildren(this.face(46), el('strong', '', this.name));
    more.replaceChildren(...lanes ? [this.#colors(sum.lane, lanes)] : [], ...lanes && sum.hits ? [this.#timing(sum)] : [], ...sum.seen ? [this.#stretch(sum)] : []);
    gains.replaceChildren(...this.#gains(news));
  }
  #gains(news) {                                           // três linhas; o resto está na página
    if (!news) return [];
    const gift = news.got.map(c => [c, this.pedals?.([c.id]) ?? []]);       // a que trouxe algo para a pedaleira vem antes, e diz o quê
    const T = this.#T, l = [...news.made.map(i => [`Suvenir inteiro: ${T.suvenires[i].name}`, 'Está na sua estante', i]), ...[...gift.filter(x => x[1].length), ...gift.filter(x => !x[1].length)].map(([c, won]) => [`Conquista: ${c.name}`, won.length ? `${won.join('. ')}, em Opções, Som` : `${c.text}. +${prize.MEDAL} fragmentos`, undefined, won.length]), ...(news.pieces ?? []).map(([a, b]) => [a, b, undefined, true]), ...news.met.map(g => ['Meta do dia cumprida', `${g.text}. +1 fragmento`])];
    if (l.length > 3) l.splice(2, l.length, [`E mais ${l.length - 2}`, 'Tudo está na sua página, no menu']);
    return l.length ? [el('ul', 'ganhos', ...l.map(([a, b, i, won]) => el('li', won ? 'trouxe' : '', ...i === undefined ? [] : [this.#piece(i, 44)], el('span', '', el('b', '', a), el('small', '', b)))))] : [];
  }
  #colors(lane, lanes) {                                    // acerto em cada cor; a pior ganha o destaque, se houve erro
    const T = this.#T, on = lane.map((v, i) => [i, ...v]).filter(x => x[2] || (lanes && x[0] >= life.color(0, lanes) && x[0] <= life.color(lanes - 1, lanes))), worst = Math.min(...on.filter(x => x[2]).map(x => x[1] / x[2]));
    return el('ul', 'cores', ...on.map(([i, h, t]) => {
      const p = t ? Math.floor(h * 100 / t) : 0, bar = el('i', ''), li = el('li', t && h / t === worst && worst < 1 ? 'pior' : '', el('span', 'barra', bar), el('b', '', t ? `${p}%` : '-'), el('small', '', T.cores[i]));
      bar.style.height = `${Math.max(p, t ? 3 : 0)}%`; bar.style.background = RGB[i];
      li.title = `${T.cores[i]}: ${h} de ${t}`;
      return li;
    }));
  }
  #timing(s) {
    const n = s.early + s.just + s.late, seg = (k, v, name) => { const e = el('i', k); e.style.flexGrow = v; e.title = `${name}: ${v}`; return e; }, line = el('div', 'faixa', seg('cedo', s.early, 'Cedo'), seg('hora', s.just, 'Na hora'), seg('tarde', s.late, 'Tarde'));
    line.setAttribute('role', 'img'); line.setAttribute('aria-label', `De ${n} acertos, ${s.early} cedo, ${s.just} na hora e ${s.late} tarde`);
    return el('div', 'tempo', line, el('div', 'legenda', el('span', '', `Cedo ${s.early}`), el('span', '', `Na hora ${s.just}`), el('span', '', `Tarde ${s.late}`)));
  }
  #stretch(s) {
    const lead = this.#cat.lead_ms ?? 0, text = s.hard ? `Trecho mais difícil: ${mmss(Math.max(0, s.hard.a - lead))} a ${mmss(Math.max(0, s.hard.b - lead))}, com ${s.hard.pct}%` : 'Nenhum trecho deu trabalho', hard = s.hard ? s.parts.findIndex(([h, t]) => t >= 4 && h < t && Math.floor(h * 100 / t) === s.hard.pct) : -1;
    const box = el('div', 'trechos', ...s.parts.map(([h, t], i) => { const e = el('i', i === hard ? 'pior' : ''); e.style.height = `${t ? Math.max(4, h * 100 / t) : 0}%`; return e; }));
    box.setAttribute('aria-hidden', 'true');
    return el('div', 'caminho', box, el('p', '', text));
  }

  /* ---------------------------------------------- a página */

  setup(box, changed) {
    this.box = box; this.changed = changed;
    box.addEventListener('close', () => changed());
  }
  /** As telas de personalizar, que se abrem daqui e voltam para cá. */
  custom(screens) {
    this.#screens = screens;
    for (const k of Object.keys(screens)) document.getElementById(k).addEventListener('close', () => setTimeout(() => {       // depois dos outros ouvintes, que ainda arrumam a saída dela
      if (this.#left !== k || document.querySelector('dialog[open]')) return;
      this.#left = ''; this.open('personalizar'); this.box.querySelector(`#abrir-${k}`).focus();
    }));
  }
  open(tab = 'jornada') { this.#tab = tab; this.#draw(); this.box.showModal(); }
  #draw(focus) {
    const TABS = { jornada: 'Jornada', treino: 'Treino', conquistas: 'Conquistas', estante: 'Estante', rosto: 'Rosto', personalizar: 'Personalizar' }, opt = this.#opt;
    const name = el('input'), dice = el('button', '', 'Sortear'), done = el('button', 'icone fechar', el('i')), tabs = el('div', 'opcoes', ...Object.entries(TABS).map(([k, t]) => {
      const b = el('button', '', t);
      b.type = 'button'; b.dataset.aba = k; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k === this.#tab); b.setAttribute('aria-pressed', k === this.#tab);
      b.onclick = () => { this.#tab = k; this.#draw(`[data-aba="${k}"]`); };
      return b;
    }));
    tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Partes da página');
    name.value = this.name; name.maxLength = perfil.MAX; name.autocomplete = 'nickname'; name.spellcheck = false; name.setAttribute('aria-label', 'Seu nome');
    const put = n => { if (n.length < 2) return; opt.nick = n; if (opt.name) opt.name = n; this.#store(); };       // quem ainda não entrou numa sala segue sem nome lá fora
    name.onchange = () => { put(perfil.clean(name.value)); name.value = this.name; this.changed(); };
    dice.type = done.type = 'button';
    dice.onclick = () => { const p = perfil.draw(this.name); put(p.name); opt.pic = p.pic; this.#store(); this.#draw('#vida-sortear'); this.changed(); };
    dice.id = 'vida-sortear'; done.id = 'fechar-vida'; done.setAttribute('aria-label', 'Fechar'); done.onclick = () => this.box.close();
    const body = el('div', 'miolo', ...this[`_${this.#tab}`]());
    body.setAttribute('role', 'tabpanel'); body.tabIndex = -1;
    const h = el('h2', '', 'Sua página'); h.id = 'vida-titulo';
    this.box.replaceChildren(el('header', '', this.face(64), el('div', 'nome', h, el('div', 'linha', name, dice)), done), tabs, body);
    if (focus) this.box.querySelector(focus)?.focus();
  }
  #goals() {
    const day = today(), l = this.life;
    return el('ul', 'metas', ...prize.goals(this.#T, day).map(g => this.#mark(g, prize.measure(l, g.stat, day), this.prize.day === day && this.prize.met.includes(g.id))));
  }
  #mark(m, have, got) {                                     // meta ou conquista, com o que falta
    const p = document.createElement('progress'), n = Math.min(have, m.need), li = el('li', got ? 'feita' : '', el('span', '', ...m.name ? [el('b', '', m.name)] : [], el('small', '', m.text)), el('em', '', got ? 'Feita' : `${num(n)} de ${num(m.need)}`), p);
    p.max = m.need; p.value = got ? m.need : n; p.setAttribute('aria-label', m.name || m.text);
    return li;
  }
  _jornada() {
    const l = this.life, day = today(), cell = (a, b) => [el('dt', '', a), el('dd', '', b)], when = x => ago(day - life.dayOf(x[0] * 1000, new Date().getTimezoneOffset()));
    const facts = el('dl', 'fatos', ...[['Tempo tocado', span(l.ms)], ['Partidas', num(l.n)], ['Precisão', l.notes ? `${Math.floor(l.hits * 100 / l.notes)}%` : '-'], ['Maior sequência', num(l.best)], ['Com 100%', num(l.full)], ['Músicas', num(l.songs.length)]].map(([a, b]) => el('div', '', ...cell(a, b))));
    return [facts, el('h3', '', 'Metas de hoje'), this.#goals(), el('h3', '', 'Últimas partidas'), this.last.length ? el('ul', 'recentes', ...this.last.slice(0, 8).map(x => el('li', '', el('span', '', x[2], el('small', '', `${this.#cat.difficulties[x[3]]}, ${x[4]} cordas, ${when(x)}`)), el('b', '', x[8] ? `${x[5]}%` : 'parou no meio')))) : el('p', '', 'Toque uma música, e ela aparece aqui.')];
  }
  _treino() {
    const l = this.life, T = this.#T, day = today(), [k, v] = life.lesson(l, this.last), t = life.trend(l, day), c = life.curve(l, day, 14), top = Math.max(60000, ...c.map(d => d[0]));
    const graph = (label, h, text) => { const g = el('div', 'dias', ...c.map((d, i) => { const e = el('i', ''); e.style.height = `${h(d)}%`; e.title = `${ago(13 - i)}: ${text(d)}`; return e; })); g.setAttribute('role', 'img'); g.setAttribute('aria-label', label); return el('figure', '', el('figcaption', '', label), g, el('div', 'legenda', el('span', '', 'há 13 dias'), el('span', '', 'hoje'))); };
    const rows = (head, list) => el('table', '', el('thead', '', el('tr', '', el('th', '', head), el('td', '', 'Partidas'), el('td', '', 'Precisão'))), el('tbody', '', ...list.filter(x => x[1]).map(([n, a, h, s]) => el('tr', '', el('th', '', n), el('td', '', num(a)), el('td', '', s ? `${Math.floor(h * 100 / s)}%` : '-')))));
    return [el('p', 'conselho', T.dicas[k].replace('@', k === 'corda' ? T.cores[v] : v)),
      ...t ? [el('p', '', `Precisão nesta semana: ${t[0]}%, ${t[0] === t[1] ? 'igual à' : `${Math.abs(t[0] - t[1])} ${Math.abs(t[0] - t[1]) === 1 ? 'ponto' : 'pontos'} ${t[0] > t[1] ? 'a mais que na' : 'a menos que na'}`} anterior.`)] : [],
      el('div', 'graficos', graph('Minutos por dia', d => d[0] * 100 / top, d => span(d[0])), graph('Precisão por dia', d => (d[2] ? d[1] * 100 / d[2] : 0), d => (d[2] ? `${Math.floor(d[1] * 100 / d[2])}%` : 'sem tocar'))),
      ...l.notes ? [el('h3', '', 'Por cor'), this.#colors(l.lane), rows('Dificuldade', l.diff.map((d, i) => [this.#cat.difficulties[i], ...d])), rows('Cordas', [2, 3, 4, 5, 6].map(n => [`${n} cordas`, ...l.cords[life.CORDS.indexOf(n)]])), ...l.part.length > 1 ? [rows('Instrumento', l.part)] : []] : []];
  }
  _conquistas() {
    const day = today(), p = this.prize, l = [...this.#T.conquistas].sort((a, b) => p.got.includes(b.id) - p.got.includes(a.id));
    return [el('p', '', `${p.got.length} de ${l.length}. Cada uma vale ${prize.MEDAL} fragmentos de suvenir.`), el('ul', 'metas', ...l.map(c => this.#mark(c, prize.measure(this.life, c.stat, day), p.got.includes(c.id))))];
  }
  _estante() {
    const T = this.#T, n = prize.whole(this.prize, T), k = prize.loose(this.prize, T);
    return [el('p', '', n === T.suvenires.length ? 'A estante está completa!' : `${prize.EACH} fragmentos fazem um suvenir. Eles vêm das metas do dia e das conquistas.`),
      el('ul', 'estante', ...T.suvenires.map((s, i) => el('li', i < n ? '' : 'falta', this.#piece(i, 84), el('b', '', i < n ? s.name : i === n ? `${k} de ${prize.EACH}` : '?'), ...i < n ? [el('small', '', s.text)] : [])))];
  }
  _personalizar() {
    return [el('div', 'oficinas', ...TOOLS.map(([k, name, text]) => {
      const b = el('button', '', el('span', 'amostra', ...this.#screens[k].sample()), el('b', '', name), el('small', '', text));
      b.type = 'button'; b.id = `abrir-${k}`; b.setAttribute('aria-haspopup', 'dialog'); b.firstChild.setAttribute('aria-hidden', 'true');
      b.onclick = () => { this.#left = k; this.box.close(); this.#screens[k].open(); };
      return b;
    }))];
  }
  _rosto() {
    const T = this.#T, opt = this.#opt, p = this.prize, SLOT = { cabeca: 'Cabeça', rosto: 'Óculos', orelha: 'Orelha', pescoco: 'Pescoço', aura: 'Aura' };
    const again = f => { this.#store(); this.#save(); this.#draw(f); this.changed(); };
    return [...Object.entries(SLOT).flatMap(([slot, title]) => [el('h3', '', title), el('div', 'adornos', ...T.adornos.filter(a => a.slot === slot).map(a => {
      const open = prize.free(p, a), b = el('button', '', this.face(62, opt.pic, [a.id]), el('span', '', a.name, ...open ? [] : [el('small', '', `Conquista: ${T.conquistas.find(c => c.id === a.by).name}`)]));
      b.type = 'button'; b.dataset.adorno = a.id; b.disabled = !open; b.setAttribute('aria-pressed', p.wear.includes(a.id));
      b.onclick = () => { prize.wear(p, T, a.id); again(`[data-adorno="${a.id}"]`); };
      return b;
    }))]), el('h3', '', 'Quem você é'), el('div', 'rostos', ...perfil.faces().map(k => {
      const b = perfil.wear(el('button', ''), k);
      b.type = 'button'; b.dataset.cara = k; b.title = perfil.label(k); b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', k === opt.pic);
      b.onclick = () => { opt.pic = k; again(`[data-cara="${k}"]`); };
      return b;
    }))];
  }
}
