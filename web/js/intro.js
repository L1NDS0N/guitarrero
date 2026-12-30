// A apresentação, na primeira vez (#86): boas-vindas, treino, a música da pessoa e a primeira partida. Igual a Intro.java.
// Textos e notas do treino em shared/apresenta.json. Quem decide se ela aparece é a main.js, pelo que está guardado em opt.intro.
import { Play } from './game.js';
import { drawBoard, drawControls, laneX, pins, spot, text } from './view.js';
import { KEYS } from './input.js';
import { cut, standing, tall, H, W } from './art.js';
import { sideOf } from './thumbs.js';
import * as perfil from './perfil.js';

const LANES = 4, PADS = ['L2', 'L1', 'R1', 'R2'], PINS = [0, 1, 3], FROM = 400;      // FROM: a primeira nota já aponta no fundo da esteira
const MOUTH = [-214, 126];                                 // boca de quem canta, a contar do meio e do alto da tela de 640x360

/** O treino: as regras da partida em poucas notas. Cada passo se repete até sair; o ponteiro não anda, e ninguém perde. */
export class Lesson {
  constructor(train, mode) { this.train = train; this.at = 0; this.turn(mode); }
  get steps() { return this.train.steps.filter(s => s[this.mode]); }
  get step() { return this.steps[this.at]; }
  get says() { return !this.end ? this.step[this.mode] : this.train[this.ok ? 'good' : 'again']; }
  /** touch, keys ou pad: só o dedo arrasta. */
  turn(mode) { this.mode = mode; this.at = Math.min(this.at, this.steps.length - 1); this.#begin(); }
  #begin() {
    const notes = this.step.notes.map(([ms, sus, m]) => [ms, sus, 0, 1, 1, m, m]), last = notes.at(-1);
    this.chart = { notes: [notes], beats: Array.from({ length: Math.ceil(last[0] / this.train.beat) + 12 }, (_, i) => i * this.train.beat), bars: [0, 4, 8, 12, 16, 20] };
    this.play = new Play(this.chart, 0, LANES, { touch: this.mode === 'touch' && { split: !pins() } });
    this.now = FROM; this.end = 0; this.ok = this.tried = false;
  }
  /** Notas que valeram: a comprida, só segurada em mais da metade. */
  get done() { return this.play.notes.filter(n => n.st === 1 && (n.end ?? []).every(e => e >= n.ms + n.sus / 2)).length; }
  /** Um quadro. Devolve true quando acabou o último passo. */
  tick(dt, held, down, swipes = 0) {
    this.now += Math.min(50, dt);                           // voltar de outra janela não pula nota
    if (down) this.tried = true;
    this.play.step(this.now, held, down, swipes);
    this.play.rock = 500;
    const last = this.play.notes.at(-1);
    if (!this.end && this.now > last.ms + last.sus + 500) { this.end = this.now; this.ok = this.done >= this.step.need; }
    if (!this.end || this.now - this.end < 900) return false;
    if (this.ok && ++this.at === this.steps.length) { this.at--; return true; }
    this.#begin();
    return false;
  }
  /** O polegar que mostra como faz, até a pessoa apertar: pista, se está apertado e quanto já arrastou (0 a 1). */
  hand(side) {
    if (this.mode !== 'touch' || this.tried || this.end) return null;
    for (const n of this.play.notes) {
      const l = [0, 1, 2, 3].find(i => n.mask >> i & 1 && sideOf(i, LANES) === side), t = this.now - n.ms;
      if (l === undefined || t > n.sus + 420) continue;
      const pull = n.pull?.[side];
      return { lane: l, down: t >= -40 && t < Math.max(n.sus, pull ? 380 : 140), drag: pull ? Math.min(1, Math.max(0, (t - 60) / 260)) : 0 };
    }
    return null;
  }
}

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const face = (pic, cls = '') => perfil.wear(el('i', '', cls), pic);

export class Intro {
  /** home: { texts, touch, input, buzz(ms, força), level(), busy(), house(), convert(arquivo, passo(v), sinal), play(música), leave(para onde), seen() } */
  constructor(home) {
    this.home = home; this.page = ''; this.box = document.querySelector('#intro'); this.lesson = null; this.last = 0;
    this.file = document.querySelector('#intro-arquivo');
    this.file.onchange = () => { const f = this.file.files[0]; this.file.value = ''; if (f) this.#listen(f); };
    this.thumb = new Image();
    addEventListener('resize', () => this.#beak());
    addEventListener('keydown', e => { if (this.page && this.page !== 'treino' && e.key === 'Escape' && !e.repeat) this.skip(); });
  }
  get training() { return this.page === 'treino'; }
  start() { this.from = 'menu'; this.thumb.src = 'assets/polegar.webp'; this.#go('ola'); }
  /** Direto na escolha do arquivo, pelo convite da lista. */
  song() { this.from = 'musicas'; this.#go('musica'); }
  close() { this.page = ''; this.lesson = null; this.box.replaceChildren(); }
  skip() {
    if (this.page === 'treino') return this.#go('musica');
    const to = this.page === 'pronta' ? 'musicas' : this.from ?? 'menu';
    this.home.seen(); this.close(); this.home.leave(to);
  }

  #go(page, bad = '') {
    const T = this.home.texts, act = (text, go, cls = '') => { const b = el('button', text, cls); b.type = 'button'; b.onclick = go; return b; };
    this.page = page; this.lesson = null; this.home.input.active = page === 'treino';
    if (page === 'musica') this.home.seen();                // daqui em diante a pessoa já sabe do que se trata: não volta sozinha
    const out = act(page === 'treino' ? T.train.skip : T.hello.skip, () => this.skip(), 'solto pular');
    if (page === 'treino') {
      this.lesson = new Lesson(T.train, this.home.touch ? 'touch' : 'keys');
      const box = el('div', '', 'papel licao'), say = this.say = el('p', '', 'ordem');
      say.setAttribute('role', 'status');
      this.pins = el('ol');
      box.append(this.pins, say);
      this.box.replaceChildren(box, el('p', T.train.turn, 'vire'), out);
      this.#pins();
      return this.home.input.reset(LANES);
    }
    const box = el('div', '', `papel fala ${page}`), t = T[{ ola: 'hello', musica: 'song', espera: 'wait', pronta: 'ready' }[page]], h = el('h2', t.title), p = el('p', t.text.replace('@', this.home.level()));
    h.id = 'intro-titulo';
    const row = el('div', '', 'lado'), house = act(T.song.house, () => this.#play(this.home.house()), 'outra');
    if (page === 'ola') box.append(h, p, act(t.go, () => this.#go('treino'), 'principal'));
    if (page === 'musica') {
      const pick = act('', () => this.file.click(), 'principal grande'), note = el('p', bad || t.safe, bad ? 'ruim' : 'cofre');
      pick.append(face('radio'), el('span', t.go));
      if (bad) note.setAttribute('role', 'alert');
      row.append(note, house);
      box.append(h, p, pick, row);
    }
    if (page === 'espera') { this.bar = el('progress'); this.bar.max = 1; this.bar.value = 0; this.bar.setAttribute('aria-labelledby', 'intro-titulo'); box.append(h, el('p', this.name, 'nome'), this.bar, p, act(t.stop, () => this.stop.abort(), 'outra')); }
    if (page === 'pronta') { row.append(act(t.go, () => this.#play(this.mine), 'principal'), house); box.append(h, el('p', this.mine.title, 'nome'), p, row); }
    box.setAttribute('role', 'group'); box.setAttribute('aria-labelledby', 'intro-titulo');
    const logo = el('div', '', 'logo');
    if (page === 'ola') logo.append(cut('LOGO'));
    this.box.replaceChildren(...page === 'ola' ? [logo] : [], box, out);
    (box.querySelector('.principal') ?? box.querySelector('button')).focus({ preventScroll: true });
    this.#beak();
  }
  #play(song) { this.home.seen(); this.close(); this.home.play(song); }
  async #listen(file) {
    if (this.home.busy()) return this.#go('musica', 'Espere acabar a conversão que está andando.');
    const stop = this.stop = new AbortController();
    this.name = file.name.replace(/\.\w+$/, '');
    this.#go('espera');
    const mine = () => this.page === 'espera' && this.stop === stop;
    try {
      const song = await this.home.convert(file, v => { if (mine()) this.bar.value = v; }, stop.signal);
      if (mine()) { this.mine = song; this.#go('pronta'); } else this.home.late(song);       // pulou: a conversão seguiu sozinha
    } catch (e) {
      if (mine()) this.#go('musica', stop.signal.aborted ? '' : /Tente/.test(e.message) ? e.message : `${e.message} ${this.home.texts.song.other}`);
    }
  }

  #pins() {
    const l = this.lesson;
    this.pins.replaceChildren(...l.steps.map((s, i) => {
      const li = el('li', '', i < l.at ? 'ja' : i === l.at ? 'agora' : '');
      li.setAttribute('aria-label', s.name);
      if (i === l.at) li.setAttribute('aria-current', 'step');
      li.append(cut(`${i <= l.at ? 'GEM' : 'TARGET'}${PINS[i]}`));
      return li;
    }));
  }
  /** O bico da fala: do papel até perto da boca de quem canta. */
  #beak() {
    const box = this.box.querySelector('.fala');
    this.box.querySelector('svg')?.remove();
    if (!box) return;
    const up = standing(), s = up ? Math.min(innerWidth / 440, innerHeight / 560) : Math.min(innerHeight / 360, innerWidth / 640), f = box.getBoundingClientRect(), k = 3.4 * s, r = 13 * s;
    const x = innerWidth / 2 + MOUTH[0] * (up ? 0.92 : 1) * s, y = up ? (84 + MOUTH[1] * 0.92) * s : innerHeight / 2 + (MOUTH[1] - 180) * s;       // em pé, o quintal é o de yard.js
    const top = f.left < x, at = top ? Math.max(f.left + r, Math.min(x + 26 * s, f.right - 3 * r)) : Math.max(f.top + r, Math.min(y - r * 0.4, f.bottom - 4 * r));
    // de cima, no celular em pé, ou da beira esquerda; curto: para a um palmo da boca, por cima do violão
    const a = top ? [at, f.top + 5 * s] : [f.left + 5 * s, at], b = top ? [at + 2 * r, f.top + 5 * s] : [f.left + 5 * s, at + 2 * r], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], far = Math.hypot(x - m[0], y - m[1]), q = Math.min(1, 56 * s / far);
    const tip = [m[0] + (x - m[0]) * q, m[1] + (y - m[1]) * q], n = p => p.map(v => v.toFixed(1)).join(' ');
    this.box.insertAdjacentHTML('beforeend', `<svg class="tela" aria-hidden="true"><path d="M${n(a)}L${n(tip)}L${n(b)}" fill="#dcc391" stroke="#a32a16" stroke-width="${k}" stroke-linejoin="round"/><path d="M${n(a)}L${n(b)}" stroke="#dcc391" stroke-width="${k * 2.6}"/></svg>`);
  }

  /** Um quadro do treino, por cima do quintal. */
  frame(c, t) {
    const l = this.lesson, { input } = this.home, r = input.read(), dt = this.last ? t - this.last : 0;
    this.last = t;
    if (r.cmds.includes('pause')) return this.skip();
    const mode = input.prevPad && r.down ? 'pad' : input.codes.size && r.down ? 'keys' : null;
    if (mode && mode !== l.mode) { l.turn(mode); this.#pins(); }      // veio de outro lugar: os nomes mudam, e só o dedo arrasta
    const was = l.at, hits = l.play.hits, end = l.tick(dt, r.held, r.down, r.swipes);
    if (l.play.hits > hits) this.home.buzz(24, 0.5);
    if (end) return this.#go('musica');
    if (l.at !== was) this.#pins();
    if (this.say.textContent !== l.says) this.say.textContent = l.says;
    drawBoard(c, l.play, l.chart, l.now, 1);
    drawControls(c, l.play, l.now);
    if (l.mode !== 'touch') (l.mode === 'pad' ? PADS : KEYS[LANES].map(k => k.slice(3))).forEach((k, i) => text(c, k, laneX(i, LANES), tall() ? H - 96 : 338, 21, '#ffe6b0', 'center'));
    for (const s of [0, 1]) {
      const h = l.hand(s);
      if (!h || !this.thumb.naturalWidth) continue;
      const [px, py] = spot(h.lane, LANES), w = 56, x = px + (s ? -1 : 1) * h.drag * 58, y = py + (h.down ? 6 : 22), k = h.down ? 1 : 1.07;
      c.save(); c.translate(x, y); c.rotate(s ? -0.62 : 0.62); c.scale(k, k);
      c.drawImage(this.thumb, -w / 2, -w * 0.39, w, w * 330 / 168);
      c.restore();
    }
  }
}
