// Memes na sala: lista, busca, envio e o som, que sai direto do MyInstants para este aparelho. Contas em memes.js; Android: MemeScreen.java.
// Nada é pedido ao site enquanto a pessoa não abre a lista ou não aceita receber; nada daqui encosta no relógio da música.
import { SITE, Line, Pace, clean, kept, put, quick, url } from './memes.js';
const $ = s => document.querySelector(s), BOX = 'guitarrero-memes', OPEN = 7000;      // OPEN: ms com a listinha da partida aberta
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const button = (text, go, label) => { const b = el('button', text); b.type = 'button'; b.onclick = go; if (label) b.setAttribute('aria-label', label); return b; };
/** Vale no encostar, e não no soltar: com o outro polegar segurando uma nota, o navegador não dá o clique. */
const tap = (b, go) => { b.onpointerdown = e => { e.preventDefault(); go(); }; b.onclick = e => { if (!e.detail) go(); }; return b; };
const TABS = [['alta', 'Em alta'], ['busca', 'Buscar'], ['fav', 'Favoritos'], ['last', 'Recentes']];
const NONE = { fav: 'Toque na estrela de um meme para guardar aqui.', last: 'O que você mandar ou receber aparece aqui.', busca: 'Escreva o que procura.' };

export class MemeBox {
  /** server: endereço do servidor, que faz a busca; send(m): pelo servidor da sala; near(m): pela ligação direta, falso se ela não está de pé; screen(): a tela de agora; inside(): estou numa sala. */
  constructor({ opt, store, server, send, near, screen, inside }) {
    Object.assign(this, { opt, store, server: server.replace(/\/$/, ''), send, near, screen, inside, pace: new Pace(), line: new Line(), found: new Map(), tab: 'alta', words: '', asks: null, playing: null, open: false, warn: '' });
    opt.memes ??= true; opt.memeOut ??= true; opt.memeOk ??= false; opt.memeVol ??= 70;      // receber; mandar; já disse que quer receber; volume
    try { const o = JSON.parse(localStorage[BOX] ?? '{}'); this.fav = kept(o.fav); this.last = kept(o.last); } catch { this.fav = []; this.last = []; }
    document.querySelectorAll('[data-opt=memes], [data-opt=memeOut]').forEach(b => { b.hidden = false; });
    this.#build();
    $('#abrir-memes').onclick = () => { if (this.line.now) return this.stop(); this.tab = 'alta'; this.warn = ''; $('#memes').showModal(); this.look(''); };
    tap($('#meme'), () => this.#tray());
    $('#meme-parar').onclick = () => { $('#meme-parar').blur(); this.stop(); };
    $('#meme-sim').onclick = () => this.answer(true);
    $('#meme-nao').onclick = () => this.answer(false);
    $('#meme-pede').oncancel = () => { this.asks = null; this.draw(); };      // Esc não é resposta: pergunta de novo no próximo
    addEventListener('keydown', e => {                       // na partida, M abre a listinha e 1, 2 e 3 mandam
      if (this.screen() !== 'jogo' || e.repeat || e.ctrlKey || e.metaKey) return;
      const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (e.code === 'KeyM') this.#tray(); else if (i >= 0 && this.open) $('#meme-lista').querySelectorAll('button')[i]?.click();
    });
  }

  #save() { try { localStorage[BOX] = JSON.stringify({ fav: this.fav, last: this.last }); } catch { /* sem espaço: valem até fechar a página */ } }
  /** A opção mudou em Opções. */
  changed(k) { if (k === 'memes') { this.opt.memeOk = this.opt.memes; this.store(); if (!this.opt.memes) this.#mute(); } this.draw(); }
  #mute() { this.asks = null; this.stop(); }

  /** Mudou a tela, e sair da sala sempre muda. A pergunta não cobre a partida: espera a sala. */
  shown() {
    this.#shut();
    if (!this.inside()) this.#mute();
    if (!['sala', 'fim'].includes(this.screen())) { $('#memes').close(); $('#meme-pede').close(); }
    else if (this.asks) this.#ask();
    this.draw();
  }

  /* ------------------------------------------------ o que chega */

  /** m veio de alguém da sala, por qualquer caminho; aqui não se confia em quem mandou. */
  hear(m, name) {
    const x = clean(m);
    if (!x || !this.inside() || !this.opt.memes || !this.pace.pass(name, performance.now())) return;
    x.from = name;
    if (!this.opt.memeOk) { this.asks = x; if (['sala', 'fim'].includes(this.screen())) this.#ask(); return this.draw(); }
    this.#take(x);
  }
  #ask() {
    $('#meme-qual').textContent = this.asks.title;
    $('#meme-texto').textContent = `${this.asks.from} mandou um meme. Eles tocam direto do site MyInstants, onde qualquer pessoa publica, sem revisão, e o site vê o endereço da sua internet, como em qualquer página. Dá para mudar em Opções.`;
    if (!$('#meme-pede').open) $('#meme-pede').showModal();
  }
  answer(yes) {
    const x = this.asks;
    this.asks = null;
    this.opt.memes = this.opt.memeOk = yes;
    this.store();
    document.querySelectorAll('[data-opt=memes]').forEach(b => { b.setAttribute('aria-checked', yes); b.lastChild.textContent = yes ? 'Ligado' : 'Desligado'; });
    $('#meme-pede').close();
    this.#shut();
    if (!yes) this.#mute();
    if (yes && x) this.#take(x); else this.draw();
  }
  #take(x) { if (this.line.push(x, performance.now())) { this.last = put(this.last, { f: x.f, title: x.title }); this.#save(); } this.#sync(); }

  /* ------------------------------------------------ o que sai */

  mail(m) {
    const t = performance.now(), left = this.pace.wait('', t);
    if (!this.inside() || !this.opt.memeOut) return;
    if (left) return this.#say(`Espere ${Math.ceil(left / 1000)} s para mandar outro.`);
    this.pace.pass('', t, 0);
    this.warn = '';
    if (!this.near(m)) this.send({ t: 'meme', f: m.f, title: m.title });
    this.#take({ ...m, from: 'Você' });                      // quem manda ouve junto
  }
  #note(text) { this.warn = text; clearTimeout(this.fade); if (text) this.fade = setTimeout(() => this.#say(''), this.screen() === 'jogo' ? 4000 : 20000); }
  #say(text) { this.#note(text); this.draw(); }

  /* ------------------------------------------------ o som */

  /** Só aqui se pede algo ao site: toca o da vez e larga o que passou. */
  #sync() {
    const m = this.line.now;
    if (m === this.playing) return;
    if (this.audio) { this.audio.onplaying = this.audio.onended = this.audio.onerror = null; this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); this.audio = null; }
    clearInterval(this.timer);
    this.playing = m;
    this.#shut();
    if (m) {
      const a = this.audio = new Audio(url(m.f)), end = () => { if (this.audio === a) { this.line.next(performance.now()); this.#sync(); } }, bad = () => { if (this.audio !== a) return; this.#note('Esse som não abriu. O MyInstants pode estar fora do ar.'); end(); };
      a.volume = this.opt.memeVol / 100 * 0.8;
      a.onplaying = () => this.line.live(performance.now());
      a.onended = end; a.onerror = bad;
      a.play().catch(bad);
      this.timer = setInterval(() => { const late = this.line.on === null; this.line.step(performance.now()); if (this.line.now !== m && late) this.#note('O MyInstants demorou demais.'); this.#sync(); }, 200);
    }
    this.draw();
  }
  stop() { this.line.stop(); this.#sync(); }
  /** Só para mim. */
  try(m) { const same = this.playing?.f === m.f && !this.playing.from; this.line.stop(); if (!same) this.line.push({ ...m, from: '' }, performance.now()); this.warn = ''; this.#sync(); }
  star(m) { this.fav = this.fav.some(o => o.f === m.f) ? this.fav.filter(o => o.f !== m.f) : put(this.fav, { f: m.f, title: m.title }); this.#save(); this.draw(); }

  /* ------------------------------------------------ busca, pelo nosso servidor */

  async look(q) {
    if (this.found.has(q)) return this.draw();
    const me = this.asked = {};
    this.#say(q ? 'Procurando...' : 'Buscando os em alta...');
    let text = '';
    try {
      const r = await fetch(`${this.server}/memes?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(12000) }), o = await r.json();
      if (r.ok) { this.found.set(q, o.list.map(clean).filter(Boolean)); setTimeout(() => this.found.delete(q), 6e5); }
      text = r.ok ? '' : o.err === 'calma' ? 'Muita busca agora. Espere um minuto.' : 'O MyInstants está fora do ar. Favoritos e Recentes continuam aqui.';
    } catch { text = 'Não deu para buscar agora. Favoritos e Recentes continuam aqui.'; }
    if (me === this.asked) this.#say(text);
  }

  /* ------------------------------------------------ na partida */

  #tray() {
    if (!this.inside() || this.playing) return this.stop();
    if (this.open) return this.#shut();
    if (!this.asks && !this.opt.memeOut) return;
    this.open = true;
    clearTimeout(this.closing);
    this.closing = setTimeout(() => this.#shut(), OPEN);
    this.draw();
    if (!this.asks && this.#quick().length < 3) this.look('');
  }
  #shut() { if (!this.open) return; this.open = false; clearTimeout(this.closing); this.draw(); }
  #quick() { return quick(this.fav, this.last, this.found.get('') ?? []); }

  /* ------------------------------------------------ tela */

  #build() {
    const box = $('#memes'), tabs = el('div', '', 'opcoes'), title = el('h2', 'Memes'), form = el('form'), word = el('input'), list = el('ul'), foot = el('div', '', 'botoes'), vol = el('input'), take = el('button'), from = el('p', 'Sons do '), site = el('a', 'MyInstants');
    title.id = 'memes-titulo';
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Lista');
    for (const [k, name] of TABS) { const b = button(name, () => { this.tab = k; this.warn = ''; this.draw(); if (k === 'alta') this.look(''); if (k === 'busca') word.focus(); }); b.dataset.lista = k; tabs.append(b); }
    form.id = 'memes-busca';
    word.maxLength = 60; word.id = 'memes-palavra'; word.autocomplete = 'off'; word.enterKeyHint = 'search'; word.setAttribute('aria-label', 'Buscar meme');
    const go = el('button', 'Buscar'); go.type = 'submit';
    form.append(word, go);
    form.onsubmit = e => { e.preventDefault(); this.words = word.value.trim(); if (this.words) this.look(this.words); };
    list.id = 'memes-lista';
    const say = el('p'); say.id = 'memes-aviso'; say.setAttribute('role', 'status');
    vol.type = 'range'; vol.min = 0; vol.max = 100; vol.step = 5; vol.id = 'memes-volume'; vol.value = this.opt.memeVol; vol.setAttribute('aria-label', 'Volume dos memes');
    vol.oninput = () => { this.opt.memeVol = +vol.value; this.store(); if (this.audio) this.audio.volume = this.opt.memeVol / 100 * 0.8; };
    take.type = 'button'; take.id = 'memes-receber'; take.setAttribute('role', 'switch'); take.onclick = () => { this.answer(!this.opt.memes); };
    const label = el('label', 'Volume'); label.append(vol);
    const halt = button('Parar o som', () => this.stop()); halt.id = 'memes-parar';
    foot.append(take, label, halt);
    site.href = SITE; site.target = '_blank'; site.rel = 'noopener noreferrer';
    from.id = 'memes-credito'; from.append(site, ', enviados por quem usa o site.');
    const end = button('Pronto', () => box.close()); end.id = 'fechar-memes'; end.className = 'principal';
    box.append(title, tabs, form, list, say, foot, from, end);
    box.addEventListener('close', () => { if (this.playing && !this.playing.from) this.stop(); });       // a prova é só da lista
  }
  draw() {
    const game = this.screen() === 'jogo', now = this.playing, own = !!now?.from, out = this.opt.memeOut;
    $('#abrir-memes').textContent = own ? 'Parar' : 'Memes';
    const b = $('#meme'), tray = $('#meme-lista'), tag = $('#meme-toca');
    b.hidden = !this.inside() || !game || !!this.open || !own && !out && !this.asks;
    b.textContent = own ? 'Parar' : 'Meme';
    b.classList.toggle('chama', !!this.asks);
    tag.hidden = !this.inside() || !!this.open || !(own || game && (this.asks || this.warn));
    $('#meme-nome').textContent = own ? `${now.from}: ${now.title}` : this.asks ? `${this.asks.from} mandou um meme` : this.warn;
    $('#meme-parar').hidden = game || !own;
    tray.hidden = !this.inside() || !this.open || !game;
    if (!tray.hidden) {
      const l = this.#quick();
      tray.replaceChildren(...this.asks ? [el('p', 'Ouvir memes do MyInstants?'), tap(button('Receber'), () => this.answer(true)), tap(button('Não receber'), () => this.answer(false))]
        : l.length ? l.map(m => tap(button(m.title, null, `Mandar ${m.title}`), () => { this.#shut(); this.mail(m); })) : [el('p', this.warn || 'Escolha favoritos na sala, em Memes.')]);
    }
    if (!$('#memes').open) return;
    document.querySelectorAll('[data-lista]').forEach(t => t.setAttribute('aria-pressed', t.dataset.lista === this.tab));
    $('#memes-busca').hidden = this.tab !== 'busca';
    const all = this.tab === 'fav' ? this.fav : this.tab === 'last' ? this.last : this.found.get(this.tab === 'alta' ? '' : this.words) ?? [], had = document.activeElement?.closest?.('#memes-lista') ? [...$('#memes-lista').querySelectorAll('button')].indexOf(document.activeElement) : -1;
    $('#memes-lista').replaceChildren(...all.map(m => {
      const li = el('li'), on = now?.f === m.f && !now.from, liked = this.fav.some(o => o.f === m.f);
      const hear = button(on ? 'Parar' : 'Ouvir', () => this.try(m), `${on ? 'Parar' : 'Ouvir'} ${m.title}, só para mim`), star = button(liked ? '★' : '☆', () => this.star(m), `${liked ? 'Tirar dos' : 'Pôr nos'} favoritos: ${m.title}`), go = button('Mandar', () => this.mail(m), `Mandar ${m.title}`);
      go.className = 'principal'; go.disabled = !out;
      li.append(el('span', m.title), hear, star, go);
      return li;
    }));
    $('#memes-lista').querySelectorAll('button')[had]?.focus();
    const empty = this.tab === 'busca' && this.words && this.found.has(this.words) ? 'Nada com essas palavras.' : NONE[this.tab] ?? '';
    $('#memes-aviso').textContent = own ? `${now.from}: ${now.title}` : this.warn || (out ? all.length ? '' : empty : 'Mandar memes está desligado em Opções.');
    $('#memes-parar').hidden = !now;
    $('#memes-volume').value = this.opt.memeVol;
    $('#memes-receber').textContent = `Receber: ${this.opt.memes ? 'ligado' : 'desligado'}`; $('#memes-receber').setAttribute('aria-checked', this.opt.memes);
  }
}
