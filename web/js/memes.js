// Memes de áudio do MyInstants na sala. Vai e vem só o nome do arquivo e o título; cada aparelho toca o som direto do site.
// file, title e clean são iguais em server/memes.js e Memes.java; os três passam por tests/memes/casos.json.
const SITE = 'https://www.myinstants.com/media/sounds/', NAME = 120, TITLE = 60;
const GAP = 5200, NEAR = 4000, LONG = 10000, SLOW = 8000, FAV = 60, LAST = 20, QUICK = 4;      // o servidor conta 5 s; aqui sobra um pouco para a rede

/** Nome de arquivo do site: sem barra, sem .., só .mp3. */
export const file = s => typeof s === 'string' && s.length <= NAME && /^[A-Za-z0-9_-][A-Za-z0-9._-]*\.mp3$/.test(s) && !s.includes('..');

const within = (c, l) => l.some(([a, b]) => c >= a && c <= b);
const SPACE = [[9, 13], [32, 32], [0xa0, 0xa0], [0x1680, 0x1680], [0x2000, 0x200a], [0x2028, 0x2029], [0x202f, 0x202f], [0x205f, 0x205f], [0x3000, 0x3000]];
const HIDDEN = [[0, 31], [0x7f, 0x9f], [0xad, 0xad], [0x61c, 0x61c], [0x180e, 0x180e], [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x206f], [0xd800, 0xdfff], [0xfeff, 0xfeff], [0xfff9, 0xfffb], [0xe0000, 0xe0fff]];
const MARK = [[0x300, 0x36f], [0x483, 0x489], [0x1ab0, 0x1aff], [0x1dc0, 0x1dff], [0x20d0, 0x20ff], [0xfe20, 0xfe2f]];
/** Título escrito por qualquer um: uma linha, sem controles nem inversão de texto, sem pilha de acentos, até max letras. */
export function title(s, max = TITLE) {
  let o = '', n = 0, marks = 0, gap = 0;
  for (const ch of String(s).slice(0, 400).normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (within(c, SPACE)) { gap = n ? 1 : 0; continue; }
    if (within(c, HIDDEN)) continue;
    marks = within(c, MARK) ? marks + 1 : 0;
    if (marks > 2) continue;
    if (n + gap >= max) break;
    o += (gap ? ' ' : '') + ch; n += 1 + gap; gap = 0;
  }
  return o;
}
/** Cópia limpa da mensagem, ou null. */
export const clean = m => m && file(m.f) && typeof m.n === 'string' ? { t: 'meme', f: m.f, n: title(m.n) || title(m.f.slice(0, -4)) } : null;

const $ = s => document.querySelector(s), el = (tag, text = '') => { const e = document.createElement(tag); e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
const TABS = [['hot', 'Em alta'], ['find', 'Buscar'], ['fav', 'Favoritos'], ['last', 'Recentes'], ['conf', 'Ajustes']];
const DOWN = 'O MyInstants não respondeu. Favoritos e Recentes continuam aqui.', OFF = 'A busca precisa do servidor das salas, que não está no ar. Favoritos e Recentes continuam aqui.';

export class Memes {
  /** send(m): manda para a sala; ask(q): pede uma busca, false se não há servidor; who(): nome da outra pessoa; muted(): ela está silenciada. */
  constructor({ opt, store, send, ask, who, muted }) {
    Object.assign(this, { store, send, ask, who, muted });
    const o = opt.memes ?? {}, list = (l, max) => (Array.isArray(l) ? l : []).map(clean).filter(Boolean).map(({ f, n }) => ({ f, n })).slice(0, max);
    // get: null, a pessoa ainda não respondeu se quer receber
    this.conf = opt.memes = { send: o.send !== false, get: typeof o.get === 'boolean' ? o.get : null, vol: Number.isFinite(o.vol) ? Math.min(100, Math.max(0, o.vol)) : 60, fav: list(o.fav, FAV), last: list(o.last, LAST) };
    this.tab = 'hot'; this.found = []; this.hot = []; this.quick = []; this.at = 'menu'; this.sent = this.heard = -1e9; this.held = 0;
    $('#memes-abas').replaceChildren(...TABS.map(([id, name]) => { const b = el('button', name); b.dataset.aba = id; b.onclick = () => this.go(id); return b; }));
    $('#abrir-memes').onclick = () => this.show(this.tab === 'conf' ? 'hot' : this.tab);
    $('#opcoes-memes').onclick = () => this.show('conf');
    $('#fechar-memes').onclick = () => $('#memes').close();
    $('#memes-parar').onclick = () => this.stop();
    $('#memes').addEventListener('close', () => { if (this.how === 'me') this.stop(); });
    $('#memes').addEventListener('keydown', e => {
      const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], type = e.target.type;
      if (go && !(go[0] && (type === 'range' || type === 'search'))) { e.preventDefault(); this.#walk(...go); }
    });
    $('#memes-busca').onsubmit = e => { e.preventDefault(); const q = title($('#memes-texto').value, 40); if (q) this.#search(q); };
    document.querySelectorAll('[data-meme]').forEach(b => { b.onclick = () => { const k = b.dataset.meme; this.conf[k] = !this.conf[k]; this.#kept(); if (k === 'get') { this.wait = null; if (!this.conf.get && this.how === 'they') this.stop(); this.#tell(null); } }; });
    $('#memes-volume').oninput = e => { this.conf.vol = +e.target.value; if (this.audio) this.audio.volume = this.conf.vol / 100; this.store(); };
    // Na partida, o botão não pode ficar com o foco: Espaço é o Star Power
    for (const s of ['#meme-jogo', '#meme-fila', '#meme-aviso']) $(s).addEventListener('pointerdown', e => { if (this.at === 'jogo') e.preventDefault(); });
    $('#meme-jogo').onclick = () => this.strip();
    addEventListener('keydown', e => {
      if (this.at !== 'jogo' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyM') this.strip();
      else if (this.quick.length && /^(Digit|Numpad)[1-4]$/.test(e.code)) this.fire(+e.code.slice(-1) - 1);
    });
    document.addEventListener('close', () => this.#place(), true);
    this.draw();
  }
  #kept() { this.store(); this.draw(); }
  #note(text) { $('#memes-nota').textContent = text; }

  /* ------------------------------------------ som: um por vez, do site para este aparelho */

  /** how: me, só para mim; sent, mandei; they, chegou. */
  play(x, how) {
    this.stop();
    const a = this.audio = new Audio(SITE + x.f), end = why => { if (a !== this.audio) return; this.stop(); if (why) this.#fail(why, x, how); };
    this.now = x; this.how = how;
    a.volume = this.conf.vol / 100;
    a.onplaying = () => { a.onplaying = null; clearTimeout(this.cut); this.cut = setTimeout(end, LONG); };
    a.onended = () => end();
    a.onerror = () => end('O MyInstants não respondeu.');
    this.cut = setTimeout(() => end('O MyInstants demorou demais.'), SLOW);
    a.play().catch(e => end(e.name === 'NotAllowedError' ? 'O navegador não deixou tocar. Toque em Ouvir.' : 'O MyInstants não respondeu.'));
    this.#playing();
  }
  stop() {
    clearTimeout(this.cut);
    const a = this.audio;
    this.audio = this.now = this.how = null;
    if (a) { a.pause(); a.removeAttribute('src'); a.load(); }       // solta o que ainda estava baixando
    this.#playing();
  }
  #playing() {
    $('#memes-parar').hidden = !this.audio;
    if (this.told?.x) this.#tell(this.told);
  }
  #fail(why, x, how) { this.#note(why); if (how !== 'me') this.#tell({ text: `${why} ${x.n}`, x }); }

  /* ------------------------------------------ listas, só neste aparelho */

  #has(x) { return this.conf.fav.some(y => y.f === x.f); }
  star(x) {
    const c = this.conf;
    if (this.#has(x)) c.fav = c.fav.filter(y => y.f !== x.f);
    else if (c.fav.length >= FAV) return this.#note(`Já são ${FAV} favoritos. Tire a estrela de um para guardar outro.`);
    else c.fav = [{ f: x.f, n: x.n }, ...c.fav];
    this.store();
    document.querySelectorAll('#memes-lista li').forEach(li => { if (li.dataset.f === x.f) this.#starry(li.querySelector('.estrela'), x); });      // a linha fica até trocar de aba: dá para desfazer
    if (this.told?.x) this.#tell(this.told);
  }
  #starry(b, x) { const on = this.#has(x); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', `Favorito: ${x.n}`); }
  #recent(x) { this.conf.last = [{ f: x.f, n: x.n }, ...this.conf.last.filter(y => y.f !== x.f)].slice(0, LAST); this.store(); }

  /* ------------------------------------------ mandar e receber */

  /** Por que não dá para mandar agora; vazio: dá. */
  blocked() {
    const left = Math.ceil((this.sent + GAP - performance.now()) / 1000);
    return !this.conf.send ? 'Mandar memes está desligado, em Ajustes.' : !this.pair ? 'Espere a outra pessoa entrar na sala.' : !this.able ? 'O servidor desta sala ainda não passa memes.' : left > 0 ? `Um meme a cada 5 segundos. Falta${left > 1 ? 'm' : ''} ${left}.` : '';
  }
  fire(i) { const x = this.quick[i]; this.#close(); if (x) this.post(x); }
  post(y) {
    const why = this.blocked(), x = clean(y), playing = this.at === 'jogo';
    if (why || !x) { this.#note(why); if (playing) this.#tell({ text: why }); return false; }
    this.sent = performance.now();
    this.send(x);
    this.#recent(x);
    this.play(x, 'sent');
    this.#note(`Mandado: ${x.n}`);
    if (playing) this.#tell({ text: `Você: ${x.n}`, x });
    return true;
  }
  get busy() { return this.at === 'jogo' || this.at === 'carregando'; }
  /** Meme da outra pessoa. Sem o sim de quem recebe, nada é pedido ao site. */
  got(m) {
    const x = clean(m), t = performance.now(), c = this.conf;
    if (!x || c.get === false || t - this.heard < NEAR) return;
    this.heard = t;
    if (this.muted()) { this.#recent(x); this.#tell({ text: `${this.who()}, em silêncio: ${x.n}`, x }); return; }
    if (c.get === null) { this.wait = x; if (this.busy) this.#tell({ text: `${this.who()}: ${x.n}` }); else this.#ask(); return; }
    this.#take(x);
  }
  #take(x) { this.#recent(x); this.play(x, 'they'); this.#tell({ text: `${this.who()}: ${x.n}`, x }); }
  #ask() { this.#tell({ ask: true, text: `${this.who()} mandou um meme de áudio: ${this.wait.n}. Quer receber memes? O som vem do site MyInstants, que vê o endereço da sua internet.` }); }
  #answer(yes) {
    const x = this.wait;
    this.wait = null; this.conf.get = yes; this.#kept();
    if (yes && x && !this.muted()) this.#take(x); else this.#tell({ text: 'Para mudar depois: Opções, Memes.' });
  }
  /** "Silenciar a outra pessoa", no menu da voz, cala também o meme dela. */
  mute() { if (this.how === 'they' && this.muted()) this.stop(); }

  /* ------------------------------------------ aviso com o nome, para quem joga sem ouvir */

  /** o: {text, x, ask} ou null. x: o meme, com estrela e Parar ou Ouvir. A pergunta espera a resposta; o resto some sozinho. */
  #tell(o) {
    clearTimeout(this.fade);
    this.told = o;
    const box = $('#meme-aviso'), bar = el('div');
    bar.className = 'botoes';
    box.hidden = !o;
    if (!o) return;
    const on = o.x && this.now?.f === o.x.f, act = (text, go) => { const b = el('button', text); b.onclick = go; bar.append(b); return b; };
    if (o.ask) { act('Receber', () => this.#answer(true)).className = 'principal'; act('Não quero', () => this.#answer(false)); }
    if (o.x) {
      const s = act('', () => this.star(o.x)); s.className = 'estrela'; this.#starry(s, o.x);
      if (on) act('Parar', () => this.stop()); else if (!this.busy && !this.muted()) act('Ouvir', () => this.play(o.x, 'me'));
    }
    const p = el('p', o.text);
    box.replaceChildren(p, ...bar.children.length ? [bar] : []);
    this.#place();
    if (!o.ask && !on) this.fade = setTimeout(() => this.#tell(null), 5000);
  }
  /** Com uma janela aberta, o resto da página não recebe toque: o aviso vai para dentro dela. */
  #place() { const box = $('#meme-aviso'), home = [...document.querySelectorAll('dialog[open]')].pop() ?? document.body; if (box.parentNode !== home) home.append(box); }

  /* ------------------------------------------ sala e partida */

  /** Quem está na sala; null: saí dela. */
  room(r) {
    const other = r?.players[1 - r.you];
    this.pair = !!other?.online; this.able = !!r?.memes;
    if (!r || !other) { this.wait = null; if (this.told?.ask) this.#tell(null); }
    if (!r) { this.stop(); this.#tell(null); $('#memes').close(); }
    this.#button();
  }
  screen(name) {
    this.at = name;
    this.#close();
    if (this.busy) $('#memes').close();
    if (this.busy && this.told?.ask) this.#tell(null);
    if (!this.busy && this.wait && this.conf.get === null) this.#ask();
    this.#button();
  }
  #button() { $('#meme-jogo').hidden = !(this.at === 'jogo' && this.pair && this.able && this.conf.send); if ($('#meme-jogo').hidden) this.#close(); }
  #close() { clearTimeout(this.shut); this.quick = []; $('#meme-fila').hidden = true; }
  /** Durante a música: quatro à mão, dos favoritos, dos recentes e dos em alta já vistos. */
  strip() {
    if ($('#meme-jogo').hidden) return;
    if (this.quick.length) return this.#close();
    const all = [...this.conf.fav, ...this.conf.last, ...this.hot];
    this.quick = all.filter((x, i) => all.findIndex(y => y.f === x.f) === i).slice(0, QUICK);
    if (!this.quick.length) return this.#tell({ text: 'Favorite memes na sala para mandar daqui.' });
    this.pick = 0;
    $('#meme-fila').replaceChildren(...this.quick.map((x, i) => { const b = el('button', `${i + 1}  ${x.n}`); b.tabIndex = -1; b.onclick = () => this.fire(i); return b; }));
    $('#meme-fila').hidden = false;
    this.#mark();
  }
  #mark() { [...$('#meme-fila').children].forEach((b, i) => b.setAttribute('aria-pressed', i === this.pick)); clearTimeout(this.shut); this.shut = setTimeout(() => this.#close(), 6000); }
  /** Botões do controle na partida: R3 abre e manda, esquerda e direita escolhem. */
  pad(held) {
    const down = held & ~this.held;
    this.held = held;
    if (down >> 11 & 1) { if (this.quick.length) this.fire(this.pick); else this.strip(); }
    const d = (down >> 15 & 1) - (down >> 14 & 1), n = this.quick.length;
    if (d && n) { this.pick = (this.pick + d + n) % n; this.#mark(); }
  }

  /* ------------------------------------------ tela dos memes */

  get open() { return $('#memes').open; }
  show(tab) { this.#note(''); if (!this.open) $('#memes').showModal(); this.go(tab); $(`[data-aba=${tab}]`).focus(); this.#place(); }
  go(tab) {
    this.tab = tab; this.#note(this.audio ? `Tocando: ${this.now.n}` : '');
    if (tab === 'hot' && !this.hot.length) this.#search('');
    this.draw();
    $('#memes-lista').scrollTop = 0;
  }
  #search(q) {
    const slow = () => { this.busyWith = null; this.#note(DOWN); this.draw(); };
    if (this.busyWith === q) return;
    clearTimeout(this.late);
    this.busyWith = null;
    const how = this.ask(q);                                 // false: sem servidor; true: conectado; 'espera': acordando
    if (!how) return this.#note(OFF);
    this.busyWith = q;
    this.#note(how === 'espera' ? 'Chamando o servidor... Se ele estava dormindo, leva até um minuto.' : 'Buscando...');
    this.late = setTimeout(slow, how === 'espera' ? 75000 : 12000);
  }
  /** Resposta da busca. */
  results(m) {
    if (m.q !== this.busyWith) return;
    clearTimeout(this.late);
    this.busyWith = null;
    const l = Array.isArray(m.list) ? m.list.slice(0, 40).map(x => clean({ f: x?.[0], n: x?.[1] })).filter(Boolean) : null;
    if (l) { if (m.q) this.found = l; else this.hot = l; }
    this.#note(!l ? m.err === 'muitas' ? 'Buscas demais. Espere um minuto.' : DOWN : l.length ? '' : m.q ? `Nada com "${m.q}".` : DOWN);
    this.draw();
    $('#memes-lista').scrollTop = 0;
  }
  /** O servidor caiu ou não atendeu. */
  lost() { if (this.busyWith === null || this.busyWith === undefined) return; clearTimeout(this.late); this.busyWith = null; this.#note(OFF); }

  draw() {
    const c = this.conf, tab = this.tab, list = tab === 'conf' ? [] : tab === 'hot' ? this.hot : tab === 'find' ? this.found : c[tab];
    document.querySelectorAll('[data-aba]').forEach(b => b.setAttribute('aria-pressed', b.dataset.aba === tab));
    $('#memes-busca').hidden = tab !== 'find'; $('#memes-ajustes').hidden = tab !== 'conf'; $('#memes-lista').hidden = tab === 'conf';
    $('#memes-lista').replaceChildren(...list.map(x => {
      const li = el('li'), s = el('button'), n = el('span', x.n), hear = el('button', 'Ouvir'), send = el('button', 'Mandar');
      li.dataset.f = x.f; s.className = 'estrela'; n.title = x.n;
      this.#starry(s, x);
      hear.setAttribute('aria-label', `Ouvir só para mim: ${x.n}`); send.setAttribute('aria-label', `Mandar: ${x.n}`);
      s.onclick = () => this.star(x);
      hear.onclick = () => { this.play(x, 'me'); this.#note(`Tocando: ${x.n}`); };
      send.onclick = () => this.post(x);
      li.append(s, n, hear, ...c.send ? [send] : []);
      return li;
    }));
    const empty = { fav: 'Toque na estrela de um meme para guardar aqui.', last: 'O que você mandar e receber aparece aqui.' }[tab];
    if (empty && !list.length) $('#memes-lista').append(el('li', empty));
    document.querySelectorAll('[data-meme]').forEach(b => { const v = c[b.dataset.meme]; b.setAttribute('aria-checked', !!v); b.lastChild.textContent = v === null ? 'Vai perguntar' : v ? 'Ligado' : 'Desligado'; });
    $('#memes-volume').value = c.vol;
    this.#button();
  }
  /** De linha em linha e, nela, de botão em botão. */
  #walk(dx, dy) {
    const rows = [...document.querySelectorAll('#memes-abas, #memes-busca, #memes-lista li, #memes-ajustes > *, #memes-pe')].map(r => (r.matches('button') ? [r] : [...r.querySelectorAll('button, input')]).filter(b => b.offsetParent)).filter(r => r.length);
    const y = rows.findIndex(r => r.includes(document.activeElement)), x = rows[y]?.indexOf(document.activeElement) ?? 0;
    const row = y < 0 ? rows[0] : rows[Math.max(0, Math.min(rows.length - 1, y + dy))];
    const to = row[Math.max(0, Math.min(row.length - 1, x + dx))];
    to.focus(); to.scrollIntoView({ block: 'nearest' });
  }
  /** O mesmo, no controle. */
  menu(down) {
    const dx = (down >> 15 & 1) - (down >> 14 & 1), dy = (down >> 13 & 1) - (down >> 12 & 1), now = document.activeElement;
    if (dx && now?.type === 'range') { now[dx > 0 ? 'stepUp' : 'stepDown'](); now.dispatchEvent(new Event('input')); }
    else if (dx || dy) this.#walk(dx, dy);
    else if (down & 1) now?.click();
    else if (down & 2) $('#memes').close();
  }
}
