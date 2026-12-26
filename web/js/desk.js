// A mesa do editor: as notas, a escolha de agora e a volta atrás. Sem tela, som nem arquivo; Desk.java faz o mesmo, passo a passo (tests/edit_test.mjs).
//   A escolha é um instante (tick) e uma corda (lane), 0 a 4. Quem mexe é a tela (editor.js), pelo dedo ou pelas teclas.
import { LEAST, aim, at, changed, close, copy, ease, move, open, paste, put, snap, step, stretch, take } from './edit.js';
import { RES, timeAt } from './transcribe.js';

const FINE = 4, KEEP = 300, SHORT = 120;                     // passo do "livre", em ticks; quantas voltas atrás; nota longa com menos ms que isto o arquivo guarda como curta

export class Desk {
  constructor(chart) {
    this.d = 3; this.tick = 0; this.lane = 0; this.div = 4;
    this.doc = open(chart); this.past = []; this.future = [];
    this.clip = null;                                       // o trecho copiado: { len, notes }, cola em qualquer dificuldade
    this.live = null;                                       // o que o dedo está arrastando: { doc, tick, lane }
    this.saved(chart);
  }
  /** chart é o que está guardado: a volta atrás continua, e dirty compara com ele. */
  saved(chart) { this.chart = chart; this.was = open(chart); this.dirty = changed(this.doc, chart, this.was); }
  /** O que vai para o arquivo. */
  out() { return close(this.doc, this.chart); }
  get end() { return (this.doc.beats.length - 1) * RES; }
  get shown() { return this.live ?? this; }
  /** A nota escolhida, ou null; on: ela tem a corda escolhida. */
  get note() { return at(this.shown.doc, this.d, this.shown.tick); }
  get on() { return !!this.note && (this.note[2] >> this.shown.lane & 1) === 1; }

  #to(doc) {
    this.live = null;
    if (doc === this.doc) return false;
    this.past.push([this.doc, this.d, this.tick, this.lane]);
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
    this.tick = l.tick; this.lane = l.lane;
    return true;
  }

  // Quantos compassos já começaram na escolha, e onde começou o de agora
  #bar() { const k = this.chart.bars.filter(b => b * RES <= this.tick).length; return [k, k ? this.chart.bars[k - 1] * RES : 0]; }
  /** Copia n compassos, do que tem a escolha em diante. Devolve quantas notas; sem nenhuma, fica a cópia de antes. */
  copy(n) {
    const [k, from] = this.#bar(), to = (this.chart.bars[k + n - 1] ?? this.end / RES) * RES, notes = copy(this.doc, this.d, from, to);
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

  pick(d) { this.d = d; this.live = null; }
  /** Fácil, Médio e Difícil saem do Expert. */
  ease() { const next = ease(this.doc); return this.#to([0, 1, 2].some(i => JSON.stringify(next.notes[i]) !== JSON.stringify(this.doc.notes[i])) ? next : this.doc); }
  undo() { return this.#back(this.past, this.future); }
  redo() { return this.#back(this.future, this.past); }
  #back(from, to) {
    this.live = null;
    const was = from.pop();
    if (!was) return false;
    to.push([this.doc, was[1], was[2], was[3]]);            // cada passo lembra onde aconteceu, para a tela ir até lá
    [, this.d, this.tick, this.lane] = was;
    this.#set(was[0]);
    return true;
  }
}
