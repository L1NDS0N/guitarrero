// A mesa do editor: as notas, a escolha de agora e a volta atrás. Sem tela, som nem arquivo; Desk.java faz o mesmo, passo a passo (tests/edit_test.mjs).
//   A escolha é um instante (tick) e uma corda (lane), 0 a 4. Quem mexe é a tela (editor.js), pelo dedo ou pelas teclas.
//   mode é o assunto: 0 notas, 1 acordes, 2 letra, 3 batidas. Fora das notas a escolha é ms: vale o acorde, o verso ou a batida que está ali (item).
import { LEAST, aim, at, changed, close, copy, ease, edits, move, open, paste, put, renoted, snap, step, stretch, take, tickOf } from './edit.js';
import { span } from './rec.js';
import * as T from './track.js';
import { RES, tickAt, timeAt } from './transcribe.js';

const FINE = 4, KEEP = 300, SHORT = 120, LATE = 100, TINY = 10;                     // passo do "livre", em ticks; quantas voltas atrás; nota longa com menos ms que isto o arquivo guarda como curta; passo do verso e da batida, em ms

export class Desk {
  constructor(chart) {
    this.d = 3; this.tick = 0; this.lane = 0; this.div = 4; this.mode = 0; this.ms = 0;
    this.doc = open(chart); this.past = []; this.future = [];
    this.clip = null;                                       // o trecho copiado: { len, notes }, cola em qualquer dificuldade
    this.live = null;                                       // o que o dedo está arrastando: { doc, tick, lane }, ou { doc, ms }
    this.saved(chart);
  }
  /** chart é o que está guardado: a volta atrás continua, e dirty compara com ele. */
  saved(chart) { this.chart = chart; this.was = open(chart); this.dirty = changed(this.doc, chart, this.was); }
  /** O que vai para o arquivo. */
  out() { return close(this.doc, this.chart); }
  /** O que mudou além das notas, para todos os instrumentos; e se as notas são outras, que aí os recordes recomeçam. */
  get edits() { return edits(this.doc, this.chart, this.was); }
  get renoted() { return renoted(this.doc, this.chart, this.was); }
  get end() { return (this.doc.beats.length - 1) * RES; }
  get shown() { return this.live ?? this; }
  /** A nota escolhida, ou null; on: ela tem a corda escolhida. */
  get note() { return at(this.shown.doc, this.d, this.shown.tick); }
  get on() { return !!this.note && (this.note[2] >> this.shown.lane & 1) === 1; }

  #to(doc) {
    this.live = null;
    if (doc === this.doc) return false;
    this.past.push([this.doc, this.d, this.tick, this.lane, this.mode, this.ms]);
    if (this.past.length > KEEP) this.past.shift();
    this.future = [];
    this.#set(doc);
    return true;
  }
  #set(doc) { this.doc = doc; this.dirty = changed(doc, this.chart, this.was); }
  #same(doc) { return doc === this.doc || JSON.stringify(doc.notes[this.d]) === JSON.stringify(this.doc.notes[this.d]); }
  #in(tick) { return Math.max(0, Math.min(this.end, tick)); }
  // Nota longa que o arquivo não guardaria já aparece curta
  #whole(doc, tick) { const n = at(doc, this.d, tick); return n?.[1] && timeAt(doc.beats, n[0] + n[1]) - timeAt(doc.beats, n[0]) < SHORT ? stretch(doc, this.d, tick, 0) : doc; }

  /** Toque numa corda: escolhe a nota que está ali ou põe uma; perto de outra (near ticks), as duas ficam juntas. */
  tap(tick, lane, near) {
    const bit = 1 << lane;
    this.tick = aim(this.doc, this.d, Math.round(tick), bit, near, this.div); this.lane = lane;
    this.tick = this.note?.[0] ?? this.tick;
    return this.on ? false : this.#to(put(this.doc, this.d, this.tick, bit));
  }
  /** Pelas teclas: põe ou tira a corda escolhida. */
  flip() {
    const n = this.note, bit = 1 << this.lane;
    if (n) this.tick = n[0];
    return this.#to(this.on ? take(this.doc, this.d, this.tick, bit) : put(this.doc, this.d, this.tick, bit));
  }
  /** Tira a corda escolhida da combinação; se a nota não a tem, tira a nota. */
  erase() { return this.#to(take(this.doc, this.d, this.tick, this.on ? 1 << this.lane : 31)); }
  /** Anda com a escolha: até a próxima linha da grade, ou nota que venha antes dela, e de corda. false: já estava na ponta. */
  go(by, down = 0) {
    const lane = this.lane + down;
    if (lane < 0 || lane > 4) return false;
    this.lane = lane;
    if (!by) return true;
    const to = this.#in(step(this.tick, this.div || 32, by)), l = this.doc.notes[this.d].map(n => n[0]);
    this.tick = (by > 0 ? l.find(t => t > this.tick && t < to + LEAST) : l.reverse().find(t => t < this.tick && t > to - LEAST)) ?? to;
    return true;
  }
  /** Leva a nota escolhida um passo para o lado (by) ou de corda (down). */
  nudge(by, down = 0) {
    const n = this.note;
    if (!n) return false;
    const to = by ? this.#in(this.div ? step(n[0], this.div, by) : n[0] + by * FINE) : n[0], next = move(this.doc, this.d, n[0], to, down);
    if (!this.#to(next)) return false;
    this.tick = at(next, this.d, to)[0]; this.lane += down;
    return true;
  }
  /** Um passo a mais ou a menos na duração. */
  grow(by) {
    const n = this.note;
    if (!n) return false;
    let end = n[0] + n[1], next = this.doc;
    do {
      end = this.div ? step(end, this.div, by) : end + by * LEAST;
      next = this.#whole(stretch(this.doc, this.d, n[0], Math.max(0, end - n[0])), n[0]);
    } while (by > 0 && this.#same(next) && end < n[0] + n[1] + RES);        // um passo curto demais para se guardar: tenta o seguinte
    return this.#to(this.#same(next) ? this.doc : next);
  }
  /** O dedo leva a nota escolhida; só vale em drop(). Para fora da esteira, ela vai até onde cabe. */
  pull(tick, lane) {
    const n = at(this.doc, this.d, this.tick);
    if (!n) return;
    const to = this.#in(snap(Math.round(tick), this.div));
    let by = lane - this.lane, next = move(this.doc, this.d, n[0], to, by);
    while (next === this.doc && by) { by -= Math.sign(by); next = move(this.doc, this.d, n[0], to, by); }
    this.live = next === this.doc ? null : { doc: next, tick: at(next, this.d, to)[0], lane: this.lane + by };
  }
  /** O dedo puxa a ponta da nota escolhida até tick. */
  rub(tick) {
    const n = at(this.doc, this.d, this.tick);
    if (!n) return;
    const doc = this.#whole(stretch(this.doc, this.d, n[0], Math.max(0, this.#in(snap(Math.round(tick), this.div)) - n[0])), n[0]);
    this.live = this.#same(doc) ? null : { doc, tick: n[0], lane: this.lane };
  }
  drop() {
    const l = this.live;
    if (!l) return false;
    this.#to(l.doc);
    if (this.mode) this.ms = l.ms; else { this.tick = l.tick; this.lane = l.lane; }
    return true;
  }

  // Quantos compassos já começaram na escolha, e onde começou o de agora
  #bar() { const k = this.doc.bars.filter(b => b * RES <= this.tick).length; return [k, k ? this.doc.bars[k - 1] * RES : 0]; }
  /** Copia n compassos, do que tem a escolha em diante. Devolve quantas notas; sem nenhuma, fica a cópia de antes. */
  copy(n) {
    const [k, from] = this.#bar(), to = (this.doc.bars[k + n - 1] ?? this.end / RES) * RES, notes = copy(this.doc, this.d, from, to);
    if (notes.length) this.clip = { len: to - from, notes };
    return notes.length;
  }
  /** Cola do começo deste compasso em diante, no lugar do que havia. */
  paste() {
    if (!this.clip) return false;
    const [, from] = this.#bar();
    if (!this.#to(paste(this.doc, this.d, from, this.clip.len, this.clip.notes))) return false;
    this.tick = from;
    return true;
  }
  /** As notas gravadas (rec.js) no lugar das que havia naquele trecho ou, com mix, junto delas. Só mostra; vale em drop(). Devolve quantas havia ali. */
  lay(notes, mix) {
    this.live = null;
    if (!notes.length) return 0;
    const [a, b] = span(notes), [[tick, , m]] = notes, doc = paste(this.doc, this.d, a, mix ? 0 : b - a, notes.map(n => [n[0] - a, n[1], n[2]]));
    if (doc !== this.doc) this.live = { doc, tick: at(doc, this.d, tick)[0], lane: 31 - Math.clz32(m & -m) };
    return this.doc.notes[this.d].filter(n => n[0] >= a && n[0] < b).length;
  }

  /* ------------------------------------------------ acordes, letra e batidas */

  turn(mode) {
    if (mode === this.mode) return;
    const { beats } = this.doc;
    this.live = null;
    if (!this.mode) this.ms = Math.round(timeAt(beats, this.tick));
    if (!mode) this.tick = Math.min(this.end, tickOf(beats, this.ms));
    if (mode === 3) this.ms = beats[T.beatAt(this.doc, this.ms)];
    this.mode = mode;
  }
  /** Qual acorde, verso ou batida está escolhido; -1: nenhum. */
  get item() { const { doc, ms } = this.shown; return this.mode === 1 ? T.chordAt(doc.chords, ms) : this.mode === 2 ? T.verseAt(doc, ms) : T.beatAt(doc, ms); }
  /** Onde começa o escolhido, em ms, ou null. */
  get start() { const k = this.item; return k < 0 ? null : this.#list(this.shown.doc)[k][0]; }
  #list(doc) { return this.mode === 1 ? doc.chords : this.mode === 2 ? doc.lyrics ?? [] : doc.beats.map(b => [b]); }
  #time(tick) { return Math.round(timeAt(this.doc.beats, this.#in(tick))); }
  /** Toque na linha do tempo: vale o começo de um deles, até near ticks; longe de todos, os acordes caem na grade. */
  spot(tick, near) {
    if (this.mode === 3) { this.ms = this.doc.beats[T.beatAt(this.doc, this.#time(tick))]; return; }
    let best = null, far = near;
    for (const [ms] of this.#list(this.doc)) { const off = Math.abs(tickAt(this.doc.beats, ms) - tick); if (off <= far && (best === null || off < far)) { best = ms; far = off; } }
    this.ms = best ?? this.#time(this.mode === 1 ? snap(Math.round(tick), this.div) : tick);
  }
  /** Setas: até a próxima linha da grade, ou começo que venha antes dela. */
  walk(by) {
    const { beats } = this.doc;
    if (this.mode === 3) { this.ms = beats[Math.max(0, Math.min(beats.length - 1, T.beatAt(this.doc, this.ms) + by))]; return; }
    const to = this.#time(step(tickOf(beats, this.ms), this.div || 32, by)), l = this.#list(this.doc).map(x => x[0]);
    this.ms = (by > 0 ? l.find(t => t > this.ms && t < to) : l.reverse().find(t => t < this.ms && t > to)) ?? to;
  }
  // O escolhido com outro começo
  #start(ms) { const k = this.item, { doc } = this; return k < 0 ? doc : this.mode === 1 ? T.moveChord(doc, k, ms) : this.mode === 2 ? T.moveVerse(doc, k, ms) : T.moveBeat(doc, k, ms); }
  /** Leva o começo do escolhido um passo para o lado. */
  push(by) {
    const k = this.item;
    if (k < 0) return false;
    const [ms] = this.#list(this.doc)[k], t = tickOf(this.doc.beats, ms), next = this.#start(this.mode === 1 ? this.#time(this.div ? step(t, this.div, by) : t + by * FINE) : ms + by * (this.mode === 2 ? LATE : TINY));
    if (!this.#to(next)) return false;
    [this.ms] = this.#list(next)[k];
    return true;
  }
  /** O dedo leva o começo do escolhido; só vale em drop(). */
  drag(tick) {
    this.live = null;
    const k = this.item, doc = this.#start(this.#time(this.mode === 1 ? snap(Math.round(tick), this.div) : tick));
    this.live = doc === this.doc ? null : { doc, ms: this.#list(doc)[k][0] };
  }
  /** Tira o acorde ou o verso escolhido. */
  remove() { const k = this.item; return k >= 0 && this.mode < 3 && this.#to(this.mode === 1 ? T.takeChord(this.doc, k) : T.takeVerse(this.doc, k)); }
  /** Troca o acorde escolhido; fresh: põe outro no lugar escolhido. */
  chord(name, fresh) {
    const { doc } = this, k = fresh ? T.chordNear(doc, this.ms) : this.item;
    if (!this.#to(k < 0 ? T.putChord(doc, this.ms, name) : T.nameChord(doc, k, name))) return false;
    if (k >= 0) [this.ms] = doc.chords[k];
    return true;
  }
  /** Troca as palavras do verso escolhido; fresh: põe outro verso no lugar escolhido. */
  verse(text, fresh) { const k = this.item; return this.#to(fresh ? T.putVerse(this.doc, this.ms, text) : k < 0 ? this.doc : T.textVerse(this.doc, k, text)); }
  /** O verso escolhido, ou o próximo, começa em ms, e a escolha passa ao seguinte. Devolve quantos faltam; -1: não coube. */
  mark(ms) {
    const k = T.verseNext(this.doc, this.ms), l = this.doc.lyrics ?? [], next = k < l.length ? T.markVerse(this.doc, k, ms) : null;
    if (!next || (next === this.doc && l[k][0] !== ms)) return -1;
    this.#to(next);
    [this.ms] = next.lyrics[Math.min(k + 1, l.length - 1)];
    return l.length - 1 - k;
  }
  /** A letra toda anda junto, com o verso escolhido começando em ms. */
  align(ms) {
    const k = this.item;
    if (k < 0 || !this.#to(T.slide(this.doc, ms - this.doc.lyrics[k][0]))) return false;
    this.ms = ms;
    return true;
  }
  /** Letra de fora no lugar da que há. Devolve quantos versos, negativo se vieram sem tempo; 0: nada mudou. */
  bring(text, lead) {
    const next = T.bring(this.doc, text, lead);
    if (!this.#to(next)) return 0;
    [[this.ms]] = next.lyrics;
    return next.lyrics.length * (T.timed(text) ? 1 : -1);
  }
  mute() { return this.#to(T.mute(this.doc)); }
  get per() { return T.per(this.doc, this.item); }
  /** O compasso começa na batida escolhida; com n, o compasso da batida escolhida passa a ter n batidas, e os seguintes também. */
  meter(n) { const k = this.item; return this.#to(T.meter(this.doc, n ? this.doc.bars.filter(b => b <= k).pop() ?? k : k, n ?? this.per)); }
  shift(by) { const next = T.shiftBeats(this.doc, by * TINY); if (!this.#to(next)) return false; this.ms += by * TINY; return true; }
  twice() { return this.#to(T.twice(this.doc)); }
  half() { return this.#near(T.half(this.doc)); }
  tempo(taps, all) { return this.#near(T.tempo(this.doc, taps, all)); }
  #near(next) { const did = this.#to(next); this.ms = next.beats[T.beatAt(next, this.ms)]; return did; }

  pick(d) { this.d = d; this.live = null; }
  /** Fácil, Médio e Difícil saem do Expert. */
  ease() { const next = ease(this.doc); return this.#to([0, 1, 2].some(i => JSON.stringify(next.notes[i]) !== JSON.stringify(this.doc.notes[i])) ? next : this.doc); }
  undo() { return this.#back(this.past, this.future); }
  redo() { return this.#back(this.future, this.past); }
  #back(from, to) {
    this.live = null;
    const was = from.pop();
    if (!was) return false;
    to.push([this.doc, ...was.slice(1)]);            // cada passo lembra onde aconteceu, para a tela ir até lá
    [, this.d, this.tick, this.lane, this.mode, this.ms] = was;
    this.#set(was[0]);
    return true;
  }
}
