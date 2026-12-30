// O treino dos gestos (#148): uma lição por recurso, em três etapas: veja, com calma (o relógio espera na nota) e no tempo.
// Contas puras; Drill.java é igual, conferido por tests/drill_test.mjs. Quem julga é a Play de sempre; aqui se diz o que deu errado.
import { Play, WINDOW, SP_MAX } from './game.js';
import { sideOf, source, spin, toward, bend, HAMMER, PULL } from './thumbs.js';
import { wayOf } from './moons.js';

export const LANES = 4, SEE = 0, CALM = 1, TEMPO = 2, OVER = 3;
const FROM = 900, PACE = [0.55, 0.7, 1], READ = 2300, REST = 900;       // FROM: a primeira nota já vem na esteira; PACE: velocidade de cada etapa; READ: tempo de ler o erro; REST: respiro entre etapas
const LATE = 260, SWAY = 450, STAR = 1900;                   // ms: depois da janela, ainda se sabe que foi tarde; ondulando; a garrafa quebra na demonstração
const lane = n => 31 - Math.clz32(n.mask), bits = m => [0, 1, 2, 3].filter(l => m >> l & 1);

/** Põe nas notas o gesto que já vem escrito na lição: [ms, sus, máscara, gesto, a, b]; na lua, mais a volta de cada polegar (moons.js). */
function mark(notes, list) {
  list.forEach(([ms, , mask, kind, a, b, turn], i) => {
    const n = notes[i];
    n.worth = 'hps'.includes(kind ?? '-') || list[i + 1]?.[3] === 'p' ? 1 : bits(mask).length;
    if (kind === 'd') n.pull = [a, b];
    if (kind === 'm') { n.moon = a; n.till = ms + b; n.turn = turn; }
    if (kind && 'hps'.includes(kind)) { n.from = notes[i - 1]; n.from.to = n; if (kind !== 's') n.tie = kind === 'h' ? HAMMER : PULL; }
  });
}
/** O que cada polegar faz: { side, l, from, till, to, a, b, dir, moon, arc }, em ms da esteira; arc: a volta (moons.js). */
export function strokes(notes) {
  const out = [], put = (l, from, till, more) => out.push({ side: sideOf(l, LANES), l, from, till, ...more });
  for (const n of notes) {
    if (n.from && n.tie !== HAMMER) continue;
    const b = n.to;
    if (b?.tie === PULL) { put(source(b), n.ms, b.ms); put(lane(b), n.ms, b.ms + Math.max(b.sus, 420)); }
    else if (b?.tie === HAMMER) put(lane(n), n.ms, b.ms + Math.max(b.sus, 260));
    else if (b) put(lane(n), n.ms, b.ms + Math.max(b.sus, 260), { to: lane(b), a: n.ms, b: b.ms });
    else for (const l of bits(n.mask)) {
      const dir = n.pull?.[sideOf(l, LANES)] ?? 0;
      put(l, n.ms, n.ms + (n.moon ? (n.moon === 2 ? 1180 : 780) : dir ? 460 : Math.max(n.sus, 180)), { dir, moon: n.moon ?? 0, arc: n.turn?.[sideOf(l, LANES)] ?? 0 });
    }
  }
  return out;
}
/** Onde está o polegar daquele lado: { l, to, k, down, off, dir, drag, turn, arc }; off: de 0, na nota, a 1, longe dela. */
export function pose(list, side, t) {
  let s = null;
  for (const x of list) if (x.side === side && t < x.till + 320 && (!s || t > s.till && x.from - t < 420)) s = x;
  if (!s || s.from - t > 1500) return null;
  const go = (a, b) => Math.min(1, Math.max(0, (t - s.from - a) / b));
  return { l: s.l, to: s.to ?? s.l, k: s.to === undefined ? 0 : bend((t - s.a) / (s.b - s.a)), down: t >= s.from && t < s.till, off: t < s.from ? Math.min(1, (s.from - t) / 420) : t < s.till ? 0 : Math.min(1, (t - s.till) / 320),
    dir: s.dir ?? 0, drag: s.dir ? go(110, 240) : 0, turn: s.moon ? go(120, s.moon === 2 ? 1000 : 600) * s.moon * Math.PI : 0, moon: s.moon ?? 0, arc: s.arc ?? 0 };
}

export class Drill {
  /** T: shared/treino.json; way: 'touch', 'app', 'keys' ou 'pad', para a frase do aparelho; on(ev): os avisos da Play. */
  constructor(T, lesson, way = 'touch', on = () => {}) {
    Object.assign(this, { T, lesson, way, on, slow: 0, group: 0, bad: '', badAt: -1e9, clock: 0 });
    this.stage = SEE; this.#begin();
  }
  get stages() { return this.lesson.run ? 3 : 2; }
  get over() { return this.stage === OVER; }
  get #do() { return this.lesson[this.way] ?? this.lesson.do; }
  /** A frase de agora. */
  get says() {
    if (this.over) return this.T.learned;
    if (this.rest && this.ok) return this.T.good;
    if (this.stage === TEMPO) return this.lesson.tempo;
    const N = this.play.notes, at = N.findIndex(n => !n.st || n.st === 3), i = (at < 0 ? Math.max(0, N.length - 1) : at) + this.skip, n = N.length + this.skip;
    return this.lesson.last && i === n - 1 ? this.lesson.last : this.#do[Math.min(i, this.#do.length - 1)];
  }
  /** De novo desde a etapa pedida. */
  jump(stage) { this.stage = stage; this.slow = this.group = 0; this.bad = ''; this.#begin(); }

  #begin() {
    const { lesson: L, stage } = this, all = stage === TEMPO ? L.run : stage === SEE ? L.see ?? L.one : L.one;
    let first = 0;                                           // com calma, recomeça no grupo que não saiu
    if (stage === CALM) for (let g = 0; g < this.group; g++) do first++; while ('hps'.includes(all[first]?.[3] ?? '-'));
    this.skip = first;
    const back = first ? all[first][0] - all[0][0] : 0, list = all.slice(first).map(([ms, ...x]) => [ms - back, ...x]);
    const notes = list.map(([ms, sus, m]) => [ms, sus, 0, 1, m, m, m]), last = notes.at(-1) ?? [4000, 0], beat = this.T.beat;
    const beats = Array.from({ length: Math.ceil((last[0] + last[1]) / beat) + 24 }, (_, i) => i * beat);
    this.chart = { notes: [[], [], notes], beats, bars: beats.map((_, i) => i).filter(i => i % 4 === 0) };
    this.play = new Play(this.chart, 2, LANES, { on: ev => this.on(ev) });
    mark(this.play.notes, list);
    if (L.act === 'star') this.play.sp = SP_MAX;
    this.moves = strokes(this.play.notes);
    this.groups = this.play.notes.filter(n => !n.from).map(a => ({ a, b: a.to ?? null, st: 0, sway: 0 }));
    this.now = FROM; this.wait = this.rest = 0; this.ok = false; this.curl = [0, 0];
    this.press = Array(LANES).fill(-1e9); this.mv = 0; this.done = 0; this.arrived = false; this.starAt = 0;
  }
  /** A nota que segura o relógio, na etapa com calma. */
  get gate() {
    const n = this.play.notes.find(n => (!n.st || n.st === 3) && !n.cut);
    return this.stage === CALM && !this.rest && n && this.now >= n.ms ? n : null;
  }
  get #swaying() { return this.lesson.act === 'sway' ? this.groups.find(g => g.a.st === 1 && this.play.hold.includes(g.a)) : null; }

  /** Os polegares desenhados: na demonstração e enquanto o relógio espera. -> [esquerdo, direito] */
  hands() {
    if (this.stage === SEE) return [0, 1].map(s => pose(this.moves, s, this.now));
    const n = this.gate;
    if (!n || this.lesson.act === 'star') return [null, null];
    const len = Math.max(500, ...this.moves.filter(m => m.from >= n.ms - 1 || m.till >= n.ms).map(m => (m.from >= n.ms - 1 ? m.till : Math.min(m.till, n.ms + 420)) - n.ms)) + 260, t = n.ms - 240 + this.wait % (len + 240);
    return [0, 1].map(s => pose(this.moves, s, t));
  }
  /** O celular desenhado: { shake, lean }, ou nada. */
  get phone() {
    const { act } = this.lesson, t = this.stage === SEE ? this.now : this.clock;
    if (act === 'star') return this.play.spOn || this.rest ? null : { shake: this.stage !== SEE || t > STAR - 1000 ? 1 : 0, lean: 0 };
    return act === 'sway' && (this.stage === SEE || this.stage === CALM && this.#swaying) ? { shake: 0, lean: this.stage === SEE ? this.#lean() : Math.sin(t / 330) } : null;
  }
  #lean() { const n = this.play.notes[0]; return this.now > n.ms + 200 && this.now < n.ms + n.sus ? Math.sin((this.now - n.ms - 200) / 190) : 0; }

  /** Um quadro: dt em ms de verdade; held, down e swipes como em Play.step; lean: a ondulação, de -1 a 1; star: pediu o fogo azul. */
  tick(dt, held = 0, down = 0, swipes = 0, lean = 0, star = false) {
    dt = Math.min(50, dt);
    this.clock += dt;
    if (this.over) return;
    if (this.rest) {                                         // entre uma tentativa e outra: ler a frase
      if ((this.rest -= dt) > 0) return;
      this.rest = 0;
      if (this.ok) { this.stage = this.stage === CALM && !this.lesson.run || this.stage === TEMPO ? OVER : this.stage + 1; this.group = 0; this.bad = ''; if (this.over) return; }
      return this.#begin();
    }
    const p = this.play, gate = this.gate, hold = this.stage === CALM && this.#swaying, stuck = gate || hold && hold.sway < SWAY && this.now >= hold.a.ms + 700 || this.stage === CALM && this.lesson.act === 'star' && !p.spOn && this.now >= STAR;
    this.wait = gate ? this.wait + dt : 0;
    const speed = Math.max(0.7, PACE[this.stage] - this.slow * 0.15);
    let to = this.now + (stuck ? 0 : dt * (this.stage === SEE ? PACE[0] : speed));
    if (this.stage === CALM && !stuck) for (const n of p.notes) if (!n.st && !n.cut && n.ms > this.now) to = Math.min(to, n.ms);
    if (this.stage === SEE) ({ held, down, swipes, lean, star } = this.#show(this.now, to));
    this.now = to;
    for (const l of bits(down)) { this.press[l] = to; this.mv &= ~(15 << sideOf(l, LANES) * 4 | spin(sideOf(l, LANES), 15)); }
    this.mv |= swipes;
    this.arrived ||= !!p.glide && !p.glide.tie && (swipes >> 12 & p.glide.mask) !== 0;
    const armed = p.armed, glide = p.glide;
    p.step(to, held, down, swipes);
    p.bend = lean; p.rock = 500;
    if (star && this.lesson.act === 'star' && p.star()) this.starAt = to;
    this.#judge(dt, held, down, lean, armed);
    if (p.glide !== glide) this.arrived = false;
    this.#end();
  }
  /** O que a demonstração aperta de um momento a outro. */
  #show(was, now) {
    let held = 0, down = 0, swipes = 0;
    for (const s of this.moves) {
      const go = (a, b) => t => (t - s.from - a) / b, cross = f => f(was) < 0.92 && f(now) >= 0.92;
      if (now < s.from || now >= s.till) continue;
      const at = s.to !== undefined && bend((now - s.a) / (s.b - s.a)) > 0.9 ? s.to : s.l;
      held |= 1 << at;
      if (was < s.from) down |= 1 << s.l;
      if (at !== s.l && !(bend((was - s.a) / (s.b - s.a)) > 0.9)) swipes |= 1 << 12 + at;
      if (s.dir && cross(go(110, 240))) swipes |= 1 << s.side * 4 + s.dir - 1;
      if (s.moon) { const f = go(120, s.moon === 2 ? 1000 : 600); this.curl[s.side] = Math.min(1, Math.max(0, f(now))) * s.moon * Math.PI * wayOf(s.arc); if (cross(f)) swipes |= spin(s.side, wayOf(s.arc) > 0 ? s.moon : s.moon << 2); }
    }
    return { held: held | down, down, swipes, lean: this.lesson.act === 'sway' ? this.#lean() : 0, star: was < STAR && now >= STAR };
  }

  #tell(why) { this.bad = why; this.badAt = this.clock; }
  /** Este grupo não saiu. */
  #fail(g, why) {
    if (g.st) return;
    g.st = 2;
    if (this.stage === SEE) return;
    this.#tell(why);
    if (this.stage === CALM) { this.group += this.groups.indexOf(g); this.ok = false; this.rest = READ; }
  }
  #judge(dt, held, down, lean, armed) {
    const { why } = this.T, p = this.play, now = this.now, calm = this.stage === CALM, near = (l, n) => this.press[l] > n.ms - 700 && this.press[l] < n.ms - WINDOW;
    for (const g of this.groups) {
      if (g.st) continue;
      const { a, b } = g;
      if (g.miss) {                                          // apertou tarde, ou não apertou
        if (now > a.ms + WINDOW + LATE) this.#fail(g, g.miss); else if (down & a.mask) this.#fail(g, why.late);
        continue;
      }
      if (a.st === 2) {
        if (armed === a) this.#fail(g, this.#slip(a, held));
        else {
          const all = bits(a.mask), hit = all.filter(l => this.press[l] > a.ms - WINDOW - 60), soon = all.filter(l => near(l, a)), astray = [0, 1, 2, 3].some(l => !(a.mask >> l & 1) && Math.abs(this.press[l] - a.ms) <= WINDOW + 60);
          if (hit.length) this.#fail(g, why.one); else if (soon.length) this.#fail(g, why.early); else if (astray) this.#fail(g, why.other); else g.miss = b?.tie === PULL ? why.both : b ? why.hold : all.length > 1 ? why.both : why.press;
        }
        continue;
      }
      if (this.lesson.act === 'sway' && a.st === 1) {
        if (p.hold.includes(a)) { if (Math.abs(lean) > 0.4) g.sway += dt; }
        else if (g.sway >= SWAY) this.#good(g); else this.#fail(g, now < a.ms + a.sus - 60 ? why.swayCut : why.swayNone);
        continue;
      }
      if (a.st !== 1) continue;
      if (!b) { this.#good(g); continue; }
      if (b.st === 1) { if (!b.sus || now >= b.ms + b.sus || !p.hold.includes(b)) this.#good(g); continue; }
      const src = source(b), on = held >> src & 1;
      if (b.cut) this.#fail(g, b.tie === HAMMER ? why.hammerCut : b.tie === PULL ? (on ? why.pullWrong : held & b.mask ? why.pullEarly : why.pullBoth) : this.arrived ? why.slideEnd : why.slideCut);
      else if (calm && b.tie === HAMMER && !on) this.#fail(g, why.hammerCut);      // na partida, perto da hora, soltar já não custa nada; aqui se aprende a segurar
      else if (b.st === 2) this.#fail(g, b.tie === HAMMER ? (this.press[lane(b)] > a.ms && this.press[lane(b)] < b.ms ? why.hammerEarly : why.hammerMiss) : b.tie === PULL ? why.pullMiss : why.slideMiss);
    }
    const n = this.gate;
    if (n && down && !(down & n.mask) && !n.from) this.#tell(this.T.wrong);
  }
  /** Apertou, e o gesto não veio. */
  #slip(n, held) {
    const { why, ways } = this.T;
    if (n.moon) return [0, 1].some(s => n.turn[s] && this.mv & spin(s, wayOf(n.turn[s]) > 0 ? 12 : 3) && !(this.mv & spin(s, wayOf(n.turn[s]) > 0 ? 3 : 12))) ? why.moonWay : this.now <= n.till ? why.moonCut : why.moonLate;
    for (const s of [0, 1]) {
      const d = n.pull[s], did = this.mv >> s * 4 & 15;
      if (!d || did >> d - 1 & 1) continue;
      const [x, y] = toward(d, s);
      if (did) return why.dragWay.replace('@', ways[x ? (x < 0 ? 0 : 1) : y < 0 ? 2 : 3]);
      return bits(n.mask).some(l => sideOf(l, LANES) === s && held >> l & 1) ? why.dragLate : why.dragNone;
    }
    return why.dragLate;
  }
  #good(g) {
    g.st = 1; this.done++;
    if (this.stage === TEMPO) this.#tell(this.T.count.replace('@', Math.min(this.done, this.lesson.need)).replace('#', this.lesson.need)); else this.bad = '';
  }
  #end() {
    if (this.rest) return;
    if (this.lesson.act === 'star') { if (!this.play.spOn || this.now < this.starAt + 1500) return; this.ok = true; this.rest = REST; return; }
    if (!this.groups.every(g => g.st) || this.now < this.play.notes.at(-1).ms + (this.stage === SEE ? 900 : 300)) return;
    this.ok = this.stage !== TEMPO || this.done >= this.lesson.need;
    this.rest = this.ok ? REST : READ;
    if (!this.ok) { this.slow = Math.min(2, this.slow + 1); this.#tell(this.T.slow); }
  }
}

/** Gestos que a pessoa mais errou numa partida: { hammer: 3, ... }, para o convite do resultado. */
export function stumbles(notes) {
  const out = {};
  for (const n of notes) if (n.st === 2) {
    const k = n.from ? (n.from.st === 1 ? ['slide', 'hammer', 'pull'][n.tie ?? 0] : null) : n.moon ? n.turn.every(t => t) ? 'twin' : ['half', 'full'][n.moon - 1] : n.pull && !n.soft ? 'arrows' : null;
    if (k) out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}
/** A lição a oferecer: a de mais erros, com três ou mais, que ainda não foi oferecida nem está desligada. */
export const MANY = 3;
export function advise(notes, lessons, told, on) {
  const s = stumbles(notes);
  return lessons.filter(l => s[l.id] >= MANY && !told.includes(l.id) && on(l.key)).sort((a, b) => s[b.id] - s[a.id])[0] ?? null;
}
