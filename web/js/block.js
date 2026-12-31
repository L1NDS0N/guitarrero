// Bloco de músicas da sala: a lista que o servidor guarda, o que falta em cada aparelho e o envio direto (share.js). O que chega
// inteiro e conferido fica guardado nas Minhas Músicas (saved); o que ficou pela metade some ao sair da sala.
import { Share, PIECE, MAX_SIZE, sha, stamp, cleanChart, align, shift } from './share.js';
import * as studio from './studio.js';
const $ = s => document.querySelector(s), mb = n => `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB`;
const SEES = ' A outra pessoa pode ver o endereço da sua internet.';
const el = (tag, text, go) => { const e = document.createElement(tag); e.textContent = text; if (go) { e.type = 'button'; e.onclick = go; } return e; };
const keys = c => [`n${c.chart}`, `a${c.file}`];

/** O som é mesmo uma música do tamanho combinado? Lê só o cabeçalho, sem decodificar. */
const length = blob => new Promise(ok => {
  const a = new Audio(), u = URL.createObjectURL(blob), end = v => { clearTimeout(t); URL.revokeObjectURL(u); a.removeAttribute('src'); ok(v); }, t = setTimeout(() => end(NaN), 8000);
  a.preload = 'metadata'; a.onloadedmetadata = () => end(a.duration * 1000); a.onerror = () => end(NaN); a.src = u;
});

export class Block {
  /** cat: catálogo; own(): músicas do Estúdio; saved(ficha, som, notas): guarda uma que chegou; send: para o servidor; link(): voz e ligação (rtc.js) ou undefined;
   *  always(liga?): a escolha "receber sem perguntar"; linked(sala): a ligação direta já pode abrir. */
  constructor({ cat, own, saved, send, link, changed, always, linked }) {
    Object.assign(this, { cat, own, saved, send, link, changed, always, linked, passed: new Set(), asked: [], had: new Set(), from: new Map(), room: null, local: new Map(), files: new Map(), parts: new Map(), sums: new Map(), given: new Set(), wanted: new Set(), errors: new Map(), idea: null });
    this.share = new Share({
      store: {
        size: f => this.files.get(f).size, read: (f, i) => this.files.get(f).slice(i * PIECE, (i + 1) * PIECE).arrayBuffer(),
        write: (f, i, b) => { if (!this.parts.has(f)) this.parts.set(f, []); this.parts.get(f)[i] = new Blob([b]); }, finish: f => this.#check(f),
      },
      on: (t, m) => {
        if (t === 'open' || t === 'turma' || t === 'meme') return this.crew?.(t, m);      // marcas da turma (records.js) e memes (memebox.js)
        if (t === 'part') this.at = m;
        if (t === 'give') { if (m.f[0] === 'a') this.gives = m; }
        if (t === 'bad') { this.errors.set(m.f, m.text); this.parts.delete(m.f); }
        if (t === 'got') { this.parts.delete(m.f); this.#ready(); }
        this.draw();
      },
    });
    $('#abrir-bloco').onclick = () => { this.draw(); $('#bloco').showModal(); };
    $('#fechar-bloco').onclick = () => $('#bloco').close();
    $('#bloco-por').onclick = () => this.put($('#bloco-qual').value).catch(e => this.warn(e.message));
    $('#bloco-nao').onclick = () => { $('#bloco-pede').hidden = true; };
    $('#receber-sim').onclick = () => this.receive();
    $('#receber-sempre').onclick = () => { this.always(true); this.receive(); };
    $('#receber-nao').onclick = $('#receber').oncancel = () => { for (const c of this.asked) this.passed.add(c); $('#receber').close(); };      // "Agora não" ou Esc: não insiste; o botão da sala continua oferecendo
    $('#bloco-receber').onclick = () => this.receive();
    $('#bloco-parar').onclick = () => { this.share.pause(!this.share.paused); this.draw(); };
  }
  warn(text) { $('#bloco-aviso').textContent = text; }
  get host() { return this.room?.you === 0; }
  get sees() { const i = this.link()?.ice; return i?.turn ? '' : SEES; }
  /** A música da vez, pronta para tocar aqui; undefined: é do projeto. */
  source(id) { return this.local.get(id); }
  card(id) { return this.room?.list?.find(c => c.id === id && c.file); }
  title(c) { return c.file ? c.title : this.cat.songs.find(s => s.id === c.id)?.title ?? c.id; }
  missing() { return (this.room?.list ?? []).filter(c => c.file && !this.local.has(c.id)); }

  /** Ficha de uma música do Estúdio daqui. */
  async #own(song) {
    const f = await studio.open(song.id);
    if (!f) throw new Error('Este navegador apagou a música.');
    if (f.audio.size > MAX_SIZE) throw new Error(`O arquivo passa de ${MAX_SIZE / 1e6} MB, o limite para tocar junto.`);
    if (!this.sums.has(song.id)) this.sums.set(song.id, await sha(await f.audio.arrayBuffer()));
    const file = this.sums.get(song.id), chart = await stamp(f.chart);
    const card = { id: `x${file.slice(0, 12)}${chart.slice(0, 12)}`, title: song.title, artist: song.artist, ms: song.length_ms, size: f.audio.size, notes: f.chart.notes.map(d => d.length), ...f.chart.melody?.length && { voz: f.chart.melody.length }, file, chart };
    return { card, audio: f.audio, chart: f.chart };
  }
  /** Para quem só assiste: a música do Estúdio daqui que é a mesma, com as mesmas notas; undefined: não tem. */
  async find(c) {
    for (const s of this.own()) if (s.length_ms === c.ms || s.title === c.title) { const f = await this.#own(s).catch(() => null); if (f?.card.id === c.id) return s; }
  }
  #keep(card, audio, chart, off = 0) {
    this.local.set(card.id, { song: { id: card.id, own: true, title: card.title, artist: card.artist, length_ms: card.ms + off, notes: card.notes, melody: chart.melody?.length }, audio, chart, off });
  }
  /** only: veio do seletor da sala; troca a música, em vez de somar ao bloco. */
  async put(id, only) {
    const song = this.own().find(s => s.id === id);
    if (!song) return this.#add({ id });
    this.warn('Conferindo a música...');
    const { card, audio, chart } = await this.#own(song), alone = only && !$('#bloco').open;
    this.warn('');
    this.from.set(card.id, id);
    const go = () => {
      this.agreed = true; $('#bloco-pede').hidden = true;
      this.#keep(card, audio, chart);
      this.given.add(card.id);
      this.files.set(`a${card.file}`, audio); this.files.set(`n${card.chart}`, new Blob([JSON.stringify(chart)]));
      this.link()?.set({ share: true });
      if (only && this.host) this.#set([card]); else this.#add(card);
      if (alone && $('#bloco').open) $('#bloco').close();
    };
    if (this.agreed) return go();
    $('#bloco-pede p').textContent = `Envie só o que você pode compartilhar. A música vai direto para o aparelho de quem estiver na sala com você e fica guardada lá.${this.sees}`;
    $('#bloco-sim').onclick = go;
    $('#bloco-pede').hidden = false;
    if (alone) { this.draw(); $('#bloco').showModal(); }
    $('#bloco-sim').focus();
  }
  #add(card) {
    if (!this.room) return;
    const list = this.room.list;
    if (!this.host) { this.offer([card]); this.send({ t: 'suggest', song: card }); return this.warn('Sugestão enviada.'); }
    if (list.some(c => c.id === card.id)) return this.warn('Esta música já está no bloco.');
    if (list.length >= 12) return this.warn('O bloco leva até 12 músicas.');
    this.#set([...list, card]);
  }
  #set(list) { this.offer(list); this.send({ t: 'list', list }); }      // primeiro a ligação direta sabe: quem recebe pode pedir antes de a lista voltar para cá
  suggested(m) { if (this.host) { this.idea = m; this.draw(); if (!$('#bloco').open) this.changed(`${m.name} sugere ${this.title(m.song)}. Veja em Bloco.`); } }
  offer(more = []) {
    const on = (this.room?.list ?? []).concat(more).filter(c => c.file && this.given.has(c.id));
    this.share.offer(on.flatMap(keys));
  }

  /** O que falta e ainda não teve o sim. */
  open() { return this.missing().filter(c => !this.wanted.has(c.id) || keys(c).some(f => this.errors.has(f))); }
  size(l) { return mb(l.reduce((s, c) => s + c.size, 0)); }
  /** Sim de quem recebe: vale para as músicas que estão na lista agora. */
  receive() {
    for (const c of this.missing()) { this.wanted.add(c.id); for (const f of keys(c)) this.errors.delete(f); }
    this.share.paused = false;
    this.link()?.set({ share: true });
    this.#queue(); this.draw();
  }
  #queue() {
    const { list, pos } = this.room, next = [...list.slice(pos), ...list.slice(0, pos)].filter(c => c.file && this.wanted.has(c.id) && !this.local.has(c.id));
    this.share.want(next.flatMap(c => keys(c).filter(f => !this.files.has(f) && !(c.mine && f[0] === 'a')).map(f => ({ f, size: f[0] === 'a' ? c.size : 0 }))));
  }
  async #check(f) {
    const c = this.room?.list.find(c => c.file && keys(c).includes(f)), blob = new Blob(this.parts.get(f) ?? []);
    if (!c) return false;
    if (f[0] === 'a') {
      if (blob.size !== c.size || await sha(await blob.arrayBuffer()) !== c.file) return false;
      const ms = await length(blob);
      if (!(ms > 5000 && ms < c.ms * 1.5 + 30000)) return false;     // cabeçalho de MP3 erra um pouco; arquivo-bomba erra muito
      this.files.set(f, blob);
      return true;
    }
    let chart = null;
    try { chart = cleanChart(JSON.parse(await blob.text()), c); } catch { /* não é JSON */ }
    if (!chart || await stamp(chart) !== c.chart) return false;
    this.files.set(f, chart);
    return true;
  }
  #ready() {
    for (const c of this.missing()) {
      const [n, a] = keys(c).map(f => this.files.get(f)), mine = this.replace?.get(c.id);
      if (!n) continue;
      if (mine) {                                             // só as notas, com a gravação daqui
        this.replace.delete(c.id);
        const off = align(n, mine.chart), chart = off === null ? null : shift(n, off, mine.ms);
        if (!chart) { this.warn(`Sua gravação de ${c.title} é diferente demais desta. Dá para receber a música.`); this.wanted.delete(c.id); this.#queue(); continue; }
        this.#keep(c, mine.audio, chart, off);
      } else if (a) {
        this.#keep(c, a, n);
        if (!this.had.has(c.file)) { this.had.add(c.file); this.saved(c, a, n).catch(() => { this.had.delete(c.file); this.warn(`${c.title} dá para tocar agora, mas não coube para ficar guardada.`); }); }
      }
    }
    this.#tell(); this.draw(); this.changed();
  }
  /** Tenho a minha gravação: vêm só as notas. */
  async mine(c, id) {
    const song = this.own().find(s => s.id === id), f = song && await studio.open(id);
    if (!f) return;
    (this.replace ??= new Map()).set(c.id, { audio: f.audio, chart: f.chart, ms: song.length_ms });
    this.wanted.add(c.id); this.errors.delete(`n${c.chart}`);
    this.link()?.set({ share: true });
    if (this.files.has(`n${c.chart}`)) this.#ready(); else this.#queue();
    this.draw();
  }
  #tell() { this.send({ t: 'have', ids: [...this.local.keys()].filter(id => this.card(id)) }); }

  /** Notícia da sala; null: saí dela. */
  async update(r) {
    if (!r) {
      this.share.drop(); this.room = null; this.agreed = false; this.idea = null;
      for (const m of [this.given, this.local, this.files, this.parts, this.wanted, this.errors, this.had, this.from, this.passed]) m.clear();
      this.at = this.gives = null; this.asked = [];
      this.replace = null; this.told = '';
      $('#bloco').close(); $('#receber').close();
      return;
    }
    const was = this.room?.players.length ?? 0, many = r.players.length;
    if (was > many) { this.wanted.clear(); this.passed.clear(); this.gives = null; }                      // de gente nova, só recebe com outro sim; o de enviar vale para a sala
    if (was !== many && many > 1) this.link()?.set({ share: this.given.size + this.wanted.size > 0 });
    this.room = r;
    this.share.slow = r.phase !== 'sala';
    if (!r.list?.length) return;                              // servidor antigo
    const now = JSON.stringify([r.list, r.players.length, r.players[r.you].have?.length]);
    if (now !== this.told) {
      this.told = now;
      this.offer();
      for (const c of this.missing()) for (const s of this.own()) {       // já tenho o mesmo arquivo?
        const f = this.sums.has(s.id) || s.length_ms === c.ms || s.title === c.title ? await this.#own(s).catch(() => null) : null;
        if (f?.card.file !== c.file) continue;
        this.had.add(c.file);
        this.files.set(`a${c.file}`, f.audio);
        if (f.card.chart === c.chart) this.#keep(c, f.audio, f.chart);
        break;
      }
      if (this.room !== r && !this.room) return;
      this.#queue();
      if ([...this.local.keys()].filter(id => this.card(id)).length !== r.players[r.you].have?.length) this.#tell();
      if (this.free && !r.met && this.always() && this.open().some(c => !this.wanted.has(c.id))) this.receive();      // de quem veio da lista, pergunta sempre
    }
    this.draw();
  }

  status(c) {
    if (!c.file) return 'do jogo';
    const you = this.local.has(c.id), other = this.room.players[1 - this.room.you], has = other?.have?.includes(c.id), bad = keys(c).map(f => this.errors.get(f)).find(Boolean);
    if (bad) return bad;
    if (you) return !other || has ? 'pronta' : this.gives?.f === `a${c.file}` ? `${other.name} está recebendo, ${this.gives.part}%` : `esperando ${other.name} receber`;
    if (!this.wanted.has(c.id)) return `falta para você, ${mb(c.size)}`;
    const p = this.at;
    return this.share.paused ? 'parada' : p && keys(c).includes(p.f) ? `recebendo, ${Math.floor(p.done * 100 / p.size)}%` : 'na fila';
  }
  /** A outra pessoa está aí e a ligação direta pode abrir: dá para receber. */
  get free() { const r = this.room; return !!r?.list && r.phase === 'sala' && r.players.length > 1 && !!this.link() && this.linked(r); }
  /** Quanto já andou a música que está vindo ou indo, em %; -1: nada andando. */
  get going() {
    const c = this.room?.list.find(c => c.file && (this.wanted.has(c.id) && !this.local.has(c.id) ? keys(c).includes(this.at?.f) : this.gives?.f === `a${c.file}` && this.local.has(c.id) && !this.room.players[1 - this.room.you]?.have?.includes(c.id)));
    return !c ? -1 : this.local.has(c.id) ? this.gives.part : Math.floor(this.at.done * 100 / Math.max(1, this.at.size));
  }
  /** A pergunta no meio da tela, uma vez por música. */
  #ask() {
    const box = $('#receber'), l = this.free ? this.open().filter(c => !this.passed.has(c.id)) : [];
    if (!l.length || $('#bloco').open) { this.asked = []; if (box.open) box.close(); return; }
    this.asked = l.map(c => c.id);
    const who = this.room.players[1 - this.room.you].name, one = l.length === 1;
    $('#receber-titulo').textContent = one ? 'Receber a música?' : `Receber ${l.length} músicas?`;
    $('#receber-qual').textContent = one ? l[0].title : l.map(c => c.title).join(', ');
    $('#receber-texto').textContent = `${who} quer tocar com você. São ${this.size(l)}, direto do aparelho dessa pessoa, e ${one ? 'a música fica' : 'elas ficam'} em Minhas Músicas.${this.sees}`;
    $('#receber-sempre').hidden = !!this.room.met;
    if (!box.open) { box.showModal(); $('#receber-sim').focus(); }
  }
  /** Linha curta para a tela da sala. */
  line() {
    const r = this.room, c = r?.list?.[r.pos];
    if (!c || r.list.length < 2 && !c.file) return '';
    const total = r.players.reduce((s, p) => s + (p.total ?? 0), 0);
    return `${r.pos + 1} de ${r.list.length}: ${this.title(c)} (${this.status(c)})${total ? `. No bloco: ${r.players.map(p => `${p.name} ${p.total.toLocaleString('pt-BR')}`).join(', ')}` : ''}`;
  }
  draw() {
    const r = this.room;
    if (!r?.list) return;
    const free = r.phase === 'sala', list = r.list, lost = this.missing(), ask = this.open();
    const swap = (i, d) => () => { const l = [...list]; [l[i], l[i + d]] = [l[i + d], l[i]]; this.#set(l); };
    $('#bloco-lista').replaceChildren(...list.map((c, i) => {
      const li = document.createElement('li'), name = el('span', this.title(c)), bar = document.createElement('div');
      if (i === r.pos) li.setAttribute('aria-current', 'true');
      name.append(el('small', `${c.artist ? `${c.artist}, ` : ''}${this.status(c)}`));
      if (this.host && free) {
        const b = (text, label, go, off) => { const x = el('button', text, go); x.setAttribute('aria-label', `${label} ${this.title(c)}`); x.disabled = !!off; bar.append(x); };
        b('↑', 'Subir', swap(i, -1), !i); b('↓', 'Descer', swap(i, 1), i === list.length - 1); b('Tocar esta', 'Tocar agora', () => this.send({ t: 'set', pos: i }), i === r.pos); b('Tirar', 'Tirar', () => this.#set(list.filter(x => x !== c)), list.length < 2);
      }
      if (c.file && !this.local.has(c.id) && this.own().length) {
        const s = document.createElement('select');
        s.setAttribute('aria-label', `Tenho a minha gravação de ${c.title}`);
        s.append(new Option('Tenho a minha gravação...', ''), ...this.own().map(o => new Option(o.title, o.id)));
        s.onchange = () => s.value && this.mine(c, s.value);
        bar.append(s);
      }
      li.append(name, bar);
      return li;
    }));
    const pick = $('#bloco-qual'), was = pick.value, group = (label, l) => { const g = document.createElement('optgroup'); g.label = label; g.append(...l.map(s => new Option(s.title, s.id))); return g; };
    pick.replaceChildren(...[['Minhas Músicas', this.own()], ['Do jogo', this.cat.songs.filter(s => !s.own)]].filter(g => g[1].length).map(g => group(...g)));
    if (was) pick.value = was;
    $('#bloco-por').textContent = this.host ? 'Pôr no bloco' : 'Sugerir';
    $('#bloco-por').disabled = !free || !this.host && r.players.length < 2;
    $('#bloco-falta').hidden = !ask.length;
    if (ask.length) $('#bloco-falta p').textContent = `${ask.length === 1 ? `Falta ${ask[0].title}` : `Faltam ${ask.length} músicas`}, ${this.size(ask)}. Vem direto do aparelho da outra pessoa e fica guardada em Minhas Músicas.${this.sees}`;
    $('#bloco-parar').hidden = !lost.some(c => this.wanted.has(c.id));
    $('#bloco-parar').textContent = this.share.paused ? 'Continuar o envio' : 'Parar o envio';
    const s = $('#bloco-ideia'), i = this.idea;
    s.hidden = !i || !free;
    if (i) s.replaceChildren(el('p', `${i.name} sugere ${this.title(i.song)}.`), el('button', 'Pôr no bloco', () => { this.idea = null; this.#add(i.song); this.draw(); }), el('button', 'Agora não', () => { this.idea = null; this.draw(); }));
    $('#sala-bloco').textContent = this.line();
    const now = this.going;
    $('#sala-anda').hidden = now < 0; $('#sala-anda').value = Math.max(0, now);
    this.#ask();
  }
}
