// Editor do Estúdio: a linha do tempo com a música, os botões, as teclas e o controle. As contas são de desk.js; no Android, Editor.java.
// A linha do tempo anda por baixo de um risco fixo (o "agora"), com uma faixa por assunto: compassos e acordes em cima (#ruler), as cordas no
// meio (#lanes) e a música inteira embaixo (#map). Acordes, letra e batidas trocam de lugar com as cordas: tracks.js.
import { spr } from './art.js';
import { Desk } from './desk.js';
import { aim, check, leap, since } from './edit.js';
import * as snd from './sound.js';
import { PARTS } from './band.js';
import { Recorder } from './recorder.js';
import { SUBJECTS, Tracks } from './tracks.js';
import { both, partOf, partsOf, saveNotes, usePart, why } from './studio.js';
import { RES, tickAt, timeAt } from './transcribe.js';

const RGB = ['40,230,80', '255,50,50', '255,220,40', '60,130,255', '255,145,30'], NAME = ['verde', 'vermelho', 'amarelo', 'azul', 'laranja'];
const GRID = [[1, '1/1', 'um compasso de quatro'], [2, '1/2', 'duas batidas'], [4, '1/4', 'uma batida'], [8, '1/8', 'meia batida'], [16, '1/16', 'um quarto de batida'], [0, 'Livre', 'sem prender']];
const BEAT = { 1: 56, 2: 72, 4: 96, 8: 128, 16: 176, 0: 176 };          // largura de uma batida: cada passo da grade fica do tamanho de um dedo
const WIDE = 40, PACE = 0.18, RATES = [1, 0.75, 0.5], RULER = 19, MAP = 19, HEAD = 0.3, NEAR = 20, HOLD = 34;                     // HEAD: onde fica o agora; HOLD: quanto a ponta de esticar fica à direita da nota; WIDE: uma batida nos acordes e na letra; PACE: nas batidas a régua é o tempo, tantos pontos por ms
const HINT = 'Toque numa corda para pôr uma nota. A escolhida você arrasta.';
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const mmss = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export class Editor {
  #on = false; #play = false; #from = 0; #finger = null; #b = {}; #job = 0; #strip = null; #stale = true; #busy = false; #told = '';
  /**
   * home: box (a seção), names (dificuldades), lanes() com quantas cordas se joga, lead(), offset() atraso do som, records(ficha) tem recorde?, saved(id, o que mudou na ficha),
   * test(chart, dificuldade, ms de onde sai) joga dali e depois chama back(texto), close(aviso) volta à lista, lrc(ficha) letra da internet.
   */
  constructor(home) {
    this.home = home; this.desk = null; this.at = 0; this.rate = 0;
    this.tracks = new Tracks(this, { ask: (...l) => this.#ask(...l), edit: go => this.#edit(go), halt: () => this.#halt(), say: t => this.#draw(t), play: () => this.play(), lead: () => home.lead(), lrc: s => home.lrc(s),
      go: ms => this.#jump(tickAt(this.desk.doc.beats, ms)), song: () => this.song });
    this.rec = new Recorder(this, { ask: (...l) => this.#ask(...l), edit: go => this.#edit(go), halt: () => this.#halt(), say: t => this.#draw(t), play: () => this.play(), roll: ms => this.#roll(ms), lanes: () => home.lanes() });
    this.#build();
  }

  /* ------------------------------------------------ abrir, guardar e sair */

  async open(song) {
    const job = ++this.#job;
    Object.assign(this, { song, desk: null, at: 0, rate: 0 });
    this.#on = true; this.#told = '';
    this.#draw('Abrindo a música...');
    try {
      const f = await both(song.id);
      if (!f.song || !f.audio) throw Object.assign(new Error('sumiu'), { code: 'sumiu' });
      if (job !== this.#job) return;
      Object.assign(song, f.song);                          // as notas são as do instrumento em uso, e voltam para ele
      this.rev = song.rev ?? 0; this.part = partOf(song);
      if (!check(f.chart)) return this.#out('Esta música está sem as batidas. Use Criar as notas, e depois edite.');
      await snd.wake();
      try { await snd.loadFile(f.audio, this.home.lead()); } catch { throw Object.assign(new Error('formato'), { code: 'formato' }); }
      if (job !== this.#job) return;
      this.desk = new Desk(f.chart);
      this.#told = HINT;
      this.#draw();
    } catch (e) { if (job === this.#job) this.#out(e.code ? why(e.code) : 'Esta música não abriu.'); }
  }
  #out(text = '') { this.#halt(); this.#job++; this.#on = false; this.desk = null; this.home.close(text); }
  /** De volta da partida de teste. */
  back(text) { this.#on = true; this.#draw(text); }
  /** Há mudanças que só existem aqui: a página avisa antes de fechar. */
  get dirty() { return !!this.desk?.dirty; }

  leave() {
    if (!this.dirty) return this.#out();
    this.#halt();
    this.#ask('Sair do editor?', 'Há mudanças que ainda não foram salvas.', [['Salvar e sair', () => this.save(true), true], ['Sair sem salvar', () => this.#out()], ['Continuar editando']]);
  }
  /** Só troca o que estava guardado depois que as notas novas couberam inteiras. */
  save(out = false, sure = false, mine = false) {
    if (!this.desk || this.#busy) return;
    if (!this.desk.dirty) return out ? this.#out() : this.#draw('Está tudo salvo.');
    if (!sure && this.desk.renoted && this.home.records(this.song)) {
      this.#halt();
      return this.#ask('Salvar as notas?', 'Com outras notas os pontos não se comparam: os recordes desta música recomeçam do zero.', [['Salvar e zerar os recordes', () => this.save(out, true), true], ['Continuar editando']]);
    }
    return this.#keep(out, mine);
  }
  async #keep(out, mine) {                                  // mine: por cima do que outra janela guardou, no instrumento que se abriu aqui
    const chart = this.desk.out(), more = this.desk.edits, job = this.#job;
    this.#busy = true;
    this.#draw('Salvando...');
    try {
      const diff = { ...mine && await usePart(this.song.id, this.part), ...await saveNotes(this.song.id, chart, mine ? undefined : this.rev, this.part, more) };
      this.home.saved(this.song.id, diff);
      if (job !== this.#job) return;
      this.#busy = false;
      this.rev = diff.rev;
      this.desk.saved(chart);
      if (out && !this.desk.dirty) return this.#out('Salvo.');
      const none = this.home.names.filter((_, i) => !diff.notes[i]);
      this.#draw(none.length ? `Salvo. Sem notas: ${none.join(', ')}.` : 'Salvo.');
    } catch (e) {
      this.#busy = false;
      if (job !== this.#job) return;
      if (e.code !== 'mudou') return this.#draw(e.code === 'espaco' ? 'Não coube no espaço do navegador. O que já estava salvo continua.' : why(e.code));
      this.#draw('Outra janela trocou estas notas.');
      this.#ask('As notas mudaram', 'Outra janela trocou as notas ou o instrumento desta música enquanto você editava aqui.', [['Valem as minhas', () => this.save(out, true, true), true], ['Continuar editando']]);
    }
  }
  test() {
    if (!this.desk) return;
    this.#halt();
    const { desk } = this, ms = Math.floor(timeAt(desk.doc.beats, this.at)), chart = since(desk.out(), ms);
    if (!chart.notes[desk.d].length) return this.#draw(`Não há notas daqui em diante no ${this.home.names[desk.d]}.`);
    this.#on = false;
    this.home.test(chart, desk.d, ms);
  }

  /* ------------------------------------------------ música */

  play() {
    if (!this.desk) return;
    if (this.#halt()) { if (!this.#seen()) this.#here(); this.#draw(); this.tracks.over(); return this.rec.over(); }
    if (this.at >= this.desk.end) this.at = 0;
    this.#roll(timeAt(this.desk.doc.beats, this.at));
  }
  // A música sai de ms, e o risco, de at
  #roll(ms) {
    this.#from = this.at; this.#play = true;
    snd.start(Math.max(0, ms + this.#late), 0, RATES[this.rate]);
    this.#draw();
  }
  get #late() { return this.home.offset() * RATES[this.rate]; }      // o atraso é do aparelho: com a música devagar, vale menos dela
  #halt() {
    if (!this.#play) return false;
    this.#play = false;
    this.tracks.idle(); this.rec.idle();
    snd.stop();
    this.#draw();
    return true;
  }
  /** A escolha vem para onde a música parou, para as teclas seguirem dali. */
  #here() { const { desk } = this; if (desk.mode) desk.spot(this.at, 24); else desk.tick = aim(desk.doc, desk.d, Math.round(this.at), 31, 24, desk.div); }
  get #choice() { const { desk } = this; return desk.mode ? tickAt(desk.doc.beats, desk.ms) : desk.tick; }
  #seen() { const x = this.#x(this.#choice), w = this.w || 640; return x >= 24 && x <= w - 60; }
  #again() { if (this.#play) { this.#play = false; snd.stop(); this.play(); } }
  /** Vai a um instante; tocando, segue dali. */
  #jump(tick) { this.at = Math.max(0, Math.min(this.desk.end, tick)); this.#again(); this.#draw(); }
  bar(by) { if (!this.desk) return; this.#jump(leap(this.desk.doc.bars, Math.round(this.at), by)); this.#pick(); this.#draw(); }
  #pick() { const { desk } = this; if (desk.mode) desk.spot(this.at, 0); else desk.tick = Math.round(this.at); }
  /** Que instante da música se ouve agora, em ms: na marcação. */
  now() { return Math.max(0, Math.round(snd.position() - this.#late)); }
  #bar(tick) { return Math.max(1, this.desk.doc.bars.filter(x => x * RES <= tick).length); }
  slow() { this.rate = (this.rate + 1) % RATES.length; this.#again(); this.#draw(); }

  /* ------------------------------------------------ editar */

  // Todo gesto passa por aqui: go devolve false se nada mudou
  #do(go, see = true) {
    if (!this.desk) return false;
    const { beats } = this.desk.doc, did = go(this.desk);
    if (beats !== this.desk.doc.beats) this.at = tickAt(this.desk.doc.beats, timeAt(beats, this.at));       // outra grade, mesmo lugar da música
    if (see && !this.#play) this.#show();
    this.#draw();
    return did;
  }
  // A escolha sempre à vista
  #show() { if (!this.#seen()) this.at = this.#choice; }
  #walk(by, down) {
    if (this.#halt()) this.#here();
    if (this.desk?.mode) { if (by) { this.#do(d => d.walk(by)); this.at = this.#choice; this.#draw(); } return !!by; }
    return this.#do(d => { const did = d.go(by, down); if (did && by) this.at = d.tick; return did; });
  }
  #edit(go) { this.#halt(); this.#do(go); }
  #flip(lane) { if (this.#halt()) this.#here(); this.#do(d => { d.lane = lane ?? d.lane; return d.flip(); }); }
  pick(d) { this.#do(k => k.pick(d), false); }
  /** Troca de assunto: notas, acordes, letra ou batidas. */
  turn(mode) { this.#halt(); this.#told = ''; this.#do(d => d.turn(mode)); }
  #subject() { this.#halt(); this.#ask('O que editar', '', SUBJECTS.map(([t, note], i) => [t, () => this.turn(i), false, { now: i === this.desk.mode, note }])); }

  #ask(title, text, list, field) {
    const { box } = this.#b;
    box.replaceChildren(el('h2', title), ...[text].flat().filter(Boolean).map(t => el('p', t)));
    const bar = el('div', '', 'botoes');
    for (const [label, go, main, more = {}] of list) {
      const b = el('button', label, main ? 'principal' : label === 'Voltar' ? 'voltar' : '');
      b.type = 'button'; Object.assign(b, { disabled: !!more.off }); if ('now' in more) b.setAttribute('aria-pressed', more.now);
      if (more.note) b.append(el('small', more.note));
      b.onclick = () => { box.close(); go?.(); };
      bar.append(b);
    }
    box.append(...field ? [field] : [], bar);
    box.showModal();
    (field?.matches('input, textarea') ? field : bar.querySelector('[aria-pressed=true]') ?? bar.querySelector('button')).focus();
  }
  #levels() {
    this.#halt();
    const { desk } = this, n = desk.doc.notes.map(l => l.length);
    this.#ask('Dificuldade', '', [...this.home.names.map((t, i) => [t, () => this.pick(i), false, { now: i === desk.d, note: n[i] === 1 ? '1 nota' : `${n[i]} notas` }]),
      ['Refazer as outras três do Expert', () => { if (this.#do(d => d.ease(), false)) this.#draw('Fácil, Médio e Difícil refeitos do Expert. Desfazer volta.'); else this.#draw('As outras já são as do Expert.'); }, false, { off: !n[3] }]]);
  }
  #clip() {
    if (this.#halt()) this.#here();
    const { desk } = this, n = desk.clip?.notes.length, bars = k => (k === 1 ? '1 compasso' : `${k} compassos`);
    this.#ask('Copiar e colar', `Do compasso ${this.#bar(desk.tick)} em diante, no ${this.home.names[desk.d]}. Colar troca as notas que estão no lugar.`, [
      ...[1, 2, 4, 8].map(k => [`Copiar ${bars(k)}`, () => this.#copy(k), false, {}]),
      [n ? `Colar ${n === 1 ? '1 nota' : `${n} notas`} aqui` : 'Colar aqui', () => this.#paste(), !!n, { off: !n }]]);
  }
  #copy(k = 1) {
    if (this.#halt()) this.#here();
    const n = this.desk.copy(k);
    this.#draw(n ? `${n === 1 ? 'Copiada 1 nota' : `Copiadas ${n} notas`}. Vá até outro compasso e cole.` : 'Não há notas neste trecho.');
  }
  #paste() {
    if (this.#halt()) this.#here();
    if (!this.desk.clip) return this.#draw('Copie um trecho antes.');
    const did = this.#do(d => d.paste());
    this.#draw(did ? `Colado no compasso ${this.#bar(this.desk.tick)}. Desfazer volta.` : 'Já está igual ao que foi copiado.');
  }
  #grid() {
    this.#ask('Prender na batida', 'De quanto em quanto as notas param.', GRID.map(([v, t, help]) => [t, () => this.#do(d => { d.div = v; }, false), false, { now: v === this.desk.div, note: help }]));
  }

  /* ------------------------------------------------ botões */

  #build() {
    const { box } = this.home, c = this.#b.line = el('canvas');
    const b = (key, text, label, go) => { const e = this.#b[key] = el('button', text, text === 'Voltar' ? 'voltar' : ''); e.type = 'button'; e.dataset.ed = key; e.title = label; e.setAttribute('aria-label', label); e.onclick = ev => { go(); if (ev.detail && !document.querySelector('dialog[open]') && this.#on) c.focus({ preventScroll: true }); }; return e; };
    const row = (...l) => { const r = el('div', '', 'fila'); r.append(...l); return r; };
    c.tabIndex = 0; c.dataset.foco = ''; c.setAttribute('role', 'application'); c.setAttribute('aria-describedby', 'editor-diz');
    c.setAttribute('aria-label', 'Linha do tempo. Setas: andar. Enter: pôr ou tirar. Espaço: tocar. 1 a 5: pôr ou tirar em cada corda. Shift e setas: mover. Mais e menos: esticar e encurtar. Ctrl C e Ctrl V: copiar e colar o compasso.');
    const who = el('div', '', 'quem'), say = this.#b.say = el('p');
    say.id = 'editor-diz'; say.setAttribute('role', 'status');
    who.append(this.#b.name = el('b'), this.#b.time = el('span'));
    this.#b.box = el('dialog', '', 'papel'); this.#b.box.id = 'editor-caixa';
    box.append(
      this.#b.top = row(b('leave', 'Voltar', 'Voltar às Minhas Músicas (Esc)', () => this.leave()), who, b('undo', 'Desfazer', 'Desfazer (Ctrl+Z)', () => this.#edit(d => d.undo())), b('redo', 'Refazer', 'Refazer (Ctrl+Y)', () => this.#edit(d => d.redo())),
        b('test', 'Testar daqui', 'Testar daqui: jogar a partir deste ponto (T)', () => this.test()), b('save', 'Salvar', 'Salvar (Ctrl+S)', () => this.save())),
      this.#b.taping = row(this.#b.where = el('b'), b('stop', 'Parar', 'Parar de gravar (Espaço)', () => this.play())), c, say,
      this.#b.song = row(b('prev', '‹ Compasso', 'Voltar 1 compasso (Page Up)', () => this.bar(-1)), b('play', 'Tocar', 'Tocar (Espaço)', () => this.play()), b('next', 'Compasso ›', 'Avançar 1 compasso (Page Down)', () => this.bar(1)),
        b('rate', '', 'Velocidade do som (V)', () => this.slow()), b('grid', '', 'Prender na batida (G)', () => this.desk && this.#grid()), b('what', 'Notas', 'Assunto: notas, acordes, letra ou batidas (A)', () => this.desk && this.#subject()), b('level', '', 'Dificuldade (D)', () => this.desk && this.#levels())),
      this.#b.strings = row(b('erase', 'Tirar', 'Tirar a nota (Delete)', () => this.#edit(d => d.erase())), b('left', '‹ Mover', 'Mover a nota para antes (Shift e seta)', () => this.#edit(d => d.nudge(-1))), b('right', 'Mover ›', 'Mover a nota para depois (Shift e seta)', () => this.#edit(d => d.nudge(1))),
        b('up', 'Subir', 'Mover a nota para a corda de cima (Shift e seta)', () => this.#edit(d => d.nudge(0, -1))), b('down', 'Descer', 'Mover a nota para a corda de baixo (Shift e seta)', () => this.#edit(d => d.nudge(0, 1))),
        b('less', 'Encurtar', 'Encurtar a nota (tecla menos)', () => this.#edit(d => d.grow(-1))), b('more', 'Esticar', 'Esticar a nota (tecla mais)', () => this.#edit(d => d.grow(1))),
        b('clip', 'Copiar', 'Copiar e colar compassos (Ctrl+C e Ctrl+V)', () => this.desk && this.#clip()), b('record', 'Gravar', 'Gravar tocando (R)', () => this.desk && this.rec.begin())),
      ...this.tracks.build(b, row), this.#b.pads = this.rec.build(), this.#b.box);
    c.addEventListener('pointerdown', e => this.#down(e));
    c.addEventListener('pointermove', e => this.#move(e));
    c.addEventListener('pointerup', e => this.#up(e));
    c.addEventListener('pointercancel', e => { if (this.#finger?.id === e.pointerId) { this.#finger = null; if (this.desk) this.desk.live = null; this.#draw(); } });
    c.addEventListener('wheel', e => { if (!this.desk || this.rec.on) return; e.preventDefault(); this.#halt(); this.#jump(this.#beyond(this.at, e.deltaX || e.deltaY)); }, { passive: false });
    addEventListener('keydown', e => this.#key(e));
    addEventListener('beforeunload', e => { if (this.dirty) e.preventDefault(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.#halt()) this.rec.over(); });
  }
  /** Botões e textos conforme o que está escolhido. text: aviso; some no gesto seguinte. */
  #draw(text) {
    this.#stale = true;
    const { desk } = this, b = this.#b, n = desk?.note;
    b.name.textContent = this.song ? this.song.title + (partsOf(this.song).length > 1 ? `, ${PARTS[partOf(this.song)].toLowerCase()}` : '') : '';
    b.name.append(this.dirty ? ' *' : '');
    b.top.hidden = b.song.hidden = this.rec.on; b.taping.hidden = b.pads.hidden = !this.rec.on;
    b.save.classList.toggle('principal', this.dirty);
    for (const k in b) if (b[k].dataset?.ed) b[k].disabled = !desk && k !== 'leave';
    b.strings.hidden = !!desk?.mode || this.rec.on; this.tracks.draw(desk);
    if (text !== undefined) this.#told = text; else if (desk && this.#told !== HINT) this.#told = '';
    if (!desk) { b.say.textContent = this.#told; return; }
    b.undo.disabled = !desk.past.length; b.redo.disabled = !desk.future.length;
    for (const k of ['erase', 'left', 'right', 'up', 'down', 'less', 'more']) b[k].disabled = !n;
    b.play.textContent = this.#play ? 'Parar' : 'Tocar';
    b.rate.textContent = `Som ${String(RATES[this.rate]).replace('.', ',')}x`;
    b.grid.textContent = `Prende ${GRID.find(g => g[0] === desk.div)[1]}`;
    b.level.textContent = this.home.names[desk.d]; b.what.textContent = SUBJECTS[desk.mode][0];
    if (desk.mode) { b.say.textContent = this.#told || this.tracks.where(desk); return; }
    const where = n && `Compasso ${this.#bar(desk.tick)}: ${NAME.filter((_, l) => n[2] >> l & 1).join(', ')}${n[1] ? ', longa' : ''}`;
    if (n && this.#told === HINT) this.#told = '';
    b.say.textContent = this.#told || where || (desk.doc.notes[desk.d].length ? '' : HINT);
  }

  /* ------------------------------------------------ dedo e mouse */

  get beat() { const m = this.desk?.mode; return (m === 1 || m === 2 ? WIDE : BEAT[m ? 4 : this.desk?.div ?? 4]) * Math.max(1, Math.min(1.6, (this.lane || 36) / 40)); }
  #x(tick) { const { desk } = this; return (this.w || 640) * HEAD + (desk.mode === 3 ? (timeAt(desk.shown.doc.beats, tick) - timeAt(desk.doc.beats, this.at)) * PACE : (tick - this.at) * this.beat / RES); }
  x(tick) { return this.#x(tick); }
  #tick(x) { return this.#beyond(this.at, x - this.w * HEAD); }
  // O ponto da música a by pontos de tela de tick
  #beyond(tick, by) { const { desk } = this; return desk.mode === 3 ? tickAt(desk.doc.beats, timeAt(desk.doc.beats, tick) + by / PACE) : tick + by * RES / this.beat; }
  #lane(y) { return Math.max(0, Math.min(4, Math.floor((y - RULER) / this.lane))); }
  #place(e) { const r = this.#b.line.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  // A ponta de esticar da nota escolhida, na corda escolhida
  #grip(n) { return this.#x(n[0] + n[1]) + HOLD; }
  #down(e) {
    if (!this.desk || this.#finger || this.rec.on || e.button > 0) return;
    const [x, y] = this.#place(e);
    if (this.tracks.busy && y <= this.h - MAP) return this.tracks.tap();
    const { mode } = this.desk, n = mode ? null : this.desk.note, lane = this.#lane(y), f = this.#finger = { id: e.pointerId, x, y, at: this.at, how: 'pan', far: false };
    try { this.#b.line.setPointerCapture(e.pointerId); } catch { /* evento sintético */ }
    if (y > this.h - MAP) { f.how = 'map'; this.#halt(); this.#jump(x / this.w * this.desk.end); }
    else if (y < RULER) f.how = 'ruler';
    else if (mode) { const s = this.desk.start; if (s !== null && Math.abs(x - this.#x(tickAt(this.desk.doc.beats, s))) < 24) { f.how = 'drag'; f.ms = s; f.off = this.#x(tickAt(this.desk.doc.beats, s)) - x; } }
    else if (n && lane === this.desk.lane && this.desk.on && Math.abs(x - this.#grip(n)) < 18) { f.how = 'rub'; f.tick = n[0]; }
    else if (n && n[2] >> lane & 1 && Math.abs(x - this.#x(n[0])) < 24) { f.how = 'pull'; f.tick = n[0]; f.lane = lane; f.own = this.desk.lane; }
  }
  #move(e) {
    const f = this.#finger;
    if (!f || f.id !== e.pointerId || !this.desk) return;
    const [x, y] = this.#place(e), by = (x - f.x) * RES / this.beat;                   // só nas notas
    if (f.how === 'map') return this.#jump(x / this.w * this.desk.end);
    if (!f.far && Math.hypot(x - f.x, y - f.y) < 8) return;
    if (!f.far) { f.far = true; this.#halt(); f.at = this.at; if (f.tick !== undefined) this.desk.tick = f.tick; if (f.how === 'drag') this.desk.ms = f.ms; }
    if (f.how === 'pull') { this.desk.pull(f.tick + by, f.own + this.#lane(y) - f.lane); this.#draw(); }
    else if (f.how === 'rub') { this.desk.rub(this.#tick(x - HOLD)); this.#draw(); }
    else if (f.how === 'drag') { this.desk.drag(this.#tick(x + f.off)); this.#draw(); }
    else this.#jump(this.#beyond(f.at, f.x - x));
  }
  #up(e) {
    const f = this.#finger;
    if (!f || f.id !== e.pointerId) return;
    this.#finger = null;
    if (!this.desk) return;
    if (f.how === 'drag') this.#do(d => (f.far ? d.drop() : (d.ms = f.ms)));
    else if (f.how === 'pull' || f.how === 'rub') { if (f.far) this.#do(d => d.drop()); else if (f.how === 'pull') this.#do(d => { d.lane = f.lane; }); }
    else if (!f.far && f.how === 'ruler') { this.#halt(); this.#jump(aim(this.desk.doc, this.desk.d, Math.round(this.#tick(f.x)), 31, 0, this.desk.div)); }
    else if (!f.far && f.how === 'pan' && this.desk.mode) this.#do(d => d.spot(this.#tick(f.x), Math.round(NEAR * RES / this.beat)), false);
    else if (!f.far && f.how === 'pan') this.#do(d => d.tap(this.#tick(f.x), this.#lane(f.y), Math.round(NEAR * RES / this.beat)), false);
  }

  /* ------------------------------------------------ teclas e controle */

  #key(e) {
    if (!this.#on || document.querySelector('dialog[open]')) return;
    if (this.rec.on) return this.rec.key(e);
    const k = e.key, ctrl = e.ctrlKey || e.metaKey, line = document.activeElement === this.#b.line || document.activeElement === document.body, go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k];
    let act;
    const { mode = 0 } = this.desk ?? {}, side = by => () => this.#edit(d => d.push(by));
    if (this.tracks.busy && !ctrl && (k === ' ' || k === 'Enter' || k === 'Escape')) act = () => (k === 'Escape' ? this.play() : e.repeat || this.tracks.tap());
    else if (mode && ctrl && /^[cv]$/i.test(k)) return;
    else if (ctrl) act = { z: () => this.#edit(d => (e.shiftKey ? d.redo() : d.undo())), y: () => this.#edit(d => d.redo()), s: () => this.save(), c: () => this.#copy(), v: () => this.#paste() }[k.toLowerCase()];
    else if (e.altKey) return;
    else if (mode && (go?.[0] && e.shiftKey)) act = side(go[0]);
    else if (go && e.shiftKey) act = () => this.#edit(d => d.nudge(...go));
    else if (go) act = () => this.#steer(...go);
    else if (!line && (k === 'Enter' || k === ' ')) return;            // o botão em foco responde sozinho
    else if (mode && /^[1-5]$/.test(k)) return;
    else if (mode && (k === 'Enter' || /^[nml]$/i.test(k))) act = () => (k === 'Enter' ? this.tracks.enter() : this.tracks.extra(k.toLowerCase()));
    else if (mode && (k === 'Delete' || k === 'Backspace')) act = () => this.#edit(d => d.remove());
    else if (mode && /^[-+=]$/.test(k)) act = mode === 3 ? () => this.#edit(d => d.shift(k === '-' ? -1 : 1)) : side(k === '-' ? -1 : 1);
    else if (/^[1-5]$/.test(k)) act = () => this.#flip(k - 1);
    else act = { Enter: () => this.#flip(), ' ': () => this.play(), Delete: () => this.#edit(d => d.erase()), Backspace: () => this.#edit(d => d.erase()), '+': () => this.#edit(d => d.grow(1)), '=': () => this.#edit(d => d.grow(1)), '-': () => this.#edit(d => d.grow(-1)),
      PageUp: () => this.bar(-1), PageDown: () => this.bar(1), Home: () => this.#leap(0), End: () => this.#leap(this.desk?.end), a: () => this.#b.what.click(), Escape: () => this.leave(),
      g: () => this.#b.grid.click(), d: () => this.#b.level.click(), v: () => this.slow(), t: () => this.test(), r: () => this.rec.begin() }[k.length === 1 ? k.toLowerCase() : k];
    if (!act) return;
    e.preventDefault();
    if (this.desk || k === 'Escape') act();
  }
  #leap(tick) { this.#halt(); this.#jump(tick); this.#pick(); this.#draw(); }
  // Setas: na linha do tempo andam com a escolha, e passando da última corda vão para os botões; nos botões, ao vizinho mais perto
  #steer(dx, dy) {
    const { line } = this.#b, now = document.activeElement === document.body ? line : document.activeElement;
    if (now === line) {
      if (this.#walk(dx, dy) || dx) return;
      return (dy > 0 ? this.#b.play : this.#b.save).focus();
    }
    const r = now.getBoundingClientRect(), x = r.left + r.width / 2;
    let best = null, far = Infinity;
    for (const o of [line, ...this.home.box.querySelectorAll('.fila:not([hidden]) button:not(:disabled)')]) {
      const q = o.getBoundingClientRect(), gap = dx ? (dx > 0 ? q.left - r.right : r.left - q.right) : dy > 0 ? q.top - r.bottom : r.top - q.bottom, off = dx ? Math.abs(q.top - r.top) * 9 : Math.max(0, q.left - x, x - q.right);
      if (o !== now && gap > -2 && (dy || o !== line) && gap + off * 2 < far) { far = gap + off * 2; best = o; }
    }
    best?.focus();
  }
  /** Botões do controle que desceram agora, e os que estão seguros (ordem padrão): A põe ou tira, X desfaz, Y e Start tocam, L1 e R1 encurtam e esticam, L2 e R2 andam um compasso, B volta. */
  pad(down, held) {
    if (this.rec.on) return this.rec.pad(down, held);
    if (!down || !this.#on) return;
    const line = document.activeElement === this.#b.line || document.activeElement === document.body, hit = b => down >> b & 1;
    if (this.tracks.busy && (down & 0xff) && !hit(3)) return hit(1) ? this.play() : this.tracks.tap();
    const dx = hit(15) - hit(14), dy = hit(13) - hit(12);
    if (dx || dy) return this.#steer(dx, dy);
    if (hit(9) || hit(3)) return this.play();
    if (hit(0) && !line) return document.activeElement.click();
    if (hit(1)) return line ? this.leave() : this.#b.line.focus();
    if (!this.desk) return;
    if (hit(0) && this.desk.mode) this.tracks.enter();
    else if (this.desk.mode && (hit(4) || hit(5))) this.#edit(d => d.push(hit(5) - hit(4)));
    else if (hit(0)) this.#flip();
    else if (hit(2)) this.#edit(d => d.undo());
    else if (hit(4) || hit(5)) this.#edit(d => d.grow(hit(5) - hit(4)));
    else if (hit(6) || hit(7)) this.bar(hit(7) - hit(6));
  }

  /* ------------------------------------------------ desenho */

  frame() {
    const { line, time } = this.#b, { desk } = this, w = line.clientWidth, h = line.clientHeight, k = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    if (line.width !== Math.round(w * k) || line.height !== Math.round(h * k)) { line.width = Math.round(w * k); line.height = Math.round(h * k); this.#stale = true; }
    this.w = w; this.h = h; this.lane = (h - RULER - MAP) / 5;
    if (this.#play) {
      this.at = Math.max(this.#from, tickAt(desk.doc.beats, snd.position() - this.#late));
      if (this.at >= desk.end || !snd.running()) { this.#halt(); this.tracks.over(); this.rec.over(); }
      this.#stale = true;
    }
    if (this.rec.on) { this.rec.frame(RGB); this.#b.where.textContent = `Gravando, compasso ${this.#bar(this.at)}`; }
    if (!this.#stale) return;
    this.#stale = false;
    const c = line.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0);
    c.fillStyle = '#1c110d'; c.fillRect(0, 0, w, h);
    if (!desk) return;
    time.textContent = `${mmss(Math.max(0, timeAt(desk.doc.beats, this.at) - this.home.lead()))}, compasso ${this.#bar(this.at)}`;
    this.#lines(c); this.#ruler(c); if (desk.mode) this.tracks.paint(c, RULER, this.lane * 5, RGB); else this.#lanes(c);
    this.#map(c);
    c.fillStyle = '#ff9a3c'; c.fillRect(w * HEAD - 1, 0, 2, h - MAP);
    c.beginPath(); c.moveTo(w * HEAD - 7, 0); c.lineTo(w * HEAD + 7, 0); c.lineTo(w * HEAD, 9); c.fill();
    if (this.rec.on) this.rec.count(c, w / 2, h / 2);
  }
  // Riscos de compasso, batida e grade
  #lines(c) {
    const { desk, w, h } = this, end = Math.min(desk.end, this.#tick(w)), bars = new Set(desk.shown.doc.bars), step = desk.div > 4 && !desk.mode ? RES * 4 / desk.div : RES;
    for (let l = 0; l < 5; l++) {
      if (l % 2 === 0) { c.fillStyle = 'rgba(255,233,192,.05)'; c.fillRect(0, RULER + l * this.lane, w, this.lane); }
      if (desk.mode) continue;
      c.fillStyle = `rgba(${RGB[l]},.5)`; c.fillRect(0, RULER + (l + 0.5) * this.lane - 0.75, w, 1.5);
    }
    for (let t = Math.max(0, Math.floor(this.#tick(0) / step) * step); t <= end; t += step) {
      const bar = bars.has(t / RES);
      c.fillStyle = `rgba(255,233,192,${bar ? 0.75 : t % RES ? 0.13 : 0.32})`;
      c.fillRect(this.#x(t) - (bar ? 1 : 0.5), bar ? 0 : RULER, bar ? 2 : 1, h - MAP - (bar ? 0 : RULER));
    }
    c.fillStyle = 'rgba(0,0,0,.45)';                        // antes da primeira batida e depois da última não há onde pôr nota
    const a = this.#x(0), z = this.#x(desk.end);
    if (a > 0) c.fillRect(0, 0, a, h - MAP);
    if (z < w) c.fillRect(z, 0, w - z, h - MAP);
  }
  #ruler(c) {
    const { desk, w } = this, { beats, bars, chords } = desk.doc;
    c.font = '13px "Germania One", Georgia, serif'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,233,192,.75)';
    bars.forEach((b, i) => { const x = this.#x(b * RES); if (x > -40 && x < w) c.fillText(i + 1, x + 5, RULER / 2 + 1); });
    c.fillStyle = '#ff9a3c'; c.textAlign = 'right';
    let last = -99;
    for (const [ms, name] of desk.mode === 1 ? [] : chords) {     // acordes, só para se achar; ficam à esquerda do risco seguinte
      const x = this.#x(tickAt(beats, ms)) + 46;
      if (x > 0 && x < w + 46 && x - last > 34) { c.fillText(name, x, RULER / 2 + 1); last = x; }
    }
    c.textAlign = 'left';
  }
  #lanes(c) {
    const { desk, w } = this, { doc } = desk.shown, size = Math.min(this.lane * 1.02, 58), mid = l => RULER + (l + 0.5) * this.lane, sel = this.rec.on ? null : desk.note;
    for (const n of doc.notes[desk.d]) {
      const x = this.#x(n[0]), tail = this.#x(n[0] + n[1]), lit = this.#play && x <= w * HEAD && x > w * HEAD - 14;
      if (tail < -40 || x > w + 40) continue;
      for (let l = 0; l < 5; l++) if (n[2] >> l & 1) {
        if (n[1]) { c.fillStyle = `rgb(${RGB[l]})`; c.fillRect(x, mid(l) - 5, tail - x, 10); }
        if (n === sel) { c.strokeStyle = '#ffe9c0'; c.lineWidth = l === desk.shown.lane ? 4 : 2; c.beginPath(); c.arc(x, mid(l), size / 2 + 0.5, 0, 7); c.stroke(); }
        spr(c, `PAD${lit ? '_ON' : ''}${l}`, x - size / 2, mid(l) - size / 2, size, size);
      }
    }
    if (this.rec.on) return;
    const l = desk.shown.lane, x = this.#x(desk.shown.tick);
    if (!desk.on) {                                         // a escolha sem nota: a casa onde ela entraria
      c.strokeStyle = '#ffe9c0'; c.lineWidth = 2; c.setLineDash([5, 4]);
      c.strokeRect(x - size / 2, mid(l) - size / 2, size, size); c.setLineDash([]);
    } else if (sel) {
      const g = this.#grip(sel), y = mid(l);
      c.fillStyle = '#ffe9c0'; c.fillRect(x + size / 2, y - 1, g - x - size / 2, 2);
      c.beginPath(); c.arc(g, y, 11, 0, 7); c.fill();
      c.fillStyle = '#2a1510'; c.beginPath(); c.moveTo(g - 8, y); c.lineTo(g - 2, y - 5); c.lineTo(g - 2, y + 5); c.moveTo(g + 8, y); c.lineTo(g + 2, y - 5); c.lineTo(g + 2, y + 5); c.fill();
    }
  }
  // A música inteira: onde há notas, onde se está. Tocar nela leva até lá
  #map(c) {
    const { desk, w, h } = this, y = h - MAP, l = desk.shown.doc.notes[desk.d];
    if (this.#strip?.l !== l || this.#strip.w !== w) {
      const p = el('canvas'), t = p.getContext('2d');
      p.width = Math.ceil(w); p.height = MAP;
      t.fillStyle = '#3a241a'; t.fillRect(0, 0, w, MAP);
      t.fillStyle = 'rgba(255,233,192,.55)';
      for (const n of l) t.fillRect(n[0] / desk.end * w, 5, 1, MAP - 8);
      this.#strip = { l, w, p };
    }
    c.drawImage(this.#strip.p, 0, y);
    const a = Math.max(0, this.#tick(0)) / desk.end * w, b = Math.min(desk.end, this.#tick(w)) / desk.end * w;
    c.strokeStyle = '#ffe9c0'; c.lineWidth = 2; c.strokeRect(a + 1, y + 1, Math.max(6, b - a - 2), MAP - 2);
    c.fillStyle = '#ff9a3c'; c.fillRect(this.at / desk.end * w - 1.5, y, 3, MAP);
  }
}
