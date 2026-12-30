// Telas do treino dos gestos (#148): a lista, a lição na esteira e o cartão do fim. Igual a DrillScreen.java; as contas são de drill.js, e os textos, de shared/treino.json.
// O que já foi aprendido ("li.") e o convite que já foi feito ("cv.") ficam junto das dicas vistas.
import { rail } from './destino.js';
import { Drill, LANES, SEE, CALM, advise } from './drill.js';
import { Moons, startOf, wayOf } from './moons.js';
import { KEYS } from './input.js';
import { toward } from './thumbs.js';
import { drawBoard, drawControls, drawHud, laneX, resetView, setMoons, spot, text } from './view.js';
import { spr, standing, tall, H, W } from './art.js';

const PADS = ['L2', 'L1', 'R1', 'R2'];
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const act = (text, go, cls = '') => { const b = el('button', text, cls); b.type = 'button'; b.onclick = go; return b; };

export class Treino {
  drill = null; #from = 'menu'; #last = 0; #moons = null; #shown = null; #done = null;
  /** home: { T, touch, input, motion, show(tela), leave(para onde), lesson(lição ou null), on(ev), seen(), see(chave), has(chave), isOn(chave), turn(chave, ligada), camera(libras) ou null, calm(), buzz(ms, força) } */
  constructor(home) {
    this.home = home; this.T = home.T;
    this.box = document.querySelector('#treino'); this.bar = document.querySelector('#aula');
    this.thumb = new Image();
    addEventListener('keydown', e => { if (document.body.dataset.tela === 'treino' && e.key === 'Escape' && !e.repeat) this.back(); });
  }
  /** from: menu, pausa ou fim. id: direto numa lição, pelo convite do resultado. */
  open(from, id) {
    this.#from = from; this.#done = null; this.thumb.src ||= 'assets/polegar.webp';
    if (id) return this.#start(this.T.lessons.find(l => l.id === id));
    this.#list();
  }
  get star() { return this.drill?.lesson.act === 'star'; }
  /** Sem tela de toque, os gestos dos dedos não aparecem nas partidas; a câmera só pelo menu. */
  #here(l) { return l.open ? !!this.home.camera && this.#from === 'menu' : this.home.touch || !!l.act; }

  #start(lesson) {
    if (lesson.open) return this.home.camera(lesson.open === 'libras');
    const { home } = this;
    this.#done = null; this.#last = 0; this.#shown = null;
    this.drill = new Drill(this.T, lesson, home.touch ? 'touch' : 'keys', ev => home.on(ev));
    home.show('aula'); home.lesson(lesson);
    home.input.reset(LANES);
    this.#head();
  }
  get fire() { return this.#moons?.fire; }                  // a cor da fogueira lá atrás
  #stop() { this.drill = this.#moons = null; this.home.lesson(null); }
  back() {
    if (this.drill) { this.#stop(); return this.#list(); }
    if (this.#done && this.#from !== 'fim') return this.#list();
    this.#done = null; this.home.leave(this.#from);
  }

  #list() {
    const { T, home } = this, ul = el('ul', '', 'aulas');
    this.#done = null;
    for (const l of T.lessons) if (this.#here(l)) {
      const li = el('li'), b = act('', () => this.#start(l)), ok = home.seen().includes(`li.${l.id}`);
      b.dataset.aula = l.id;
      b.append(el('strong', l.name)); if (l.en) b.append(el('em', l.en));
      b.append(el('span', !home.touch && l.desk || l.what));
      if (ok) { const s = el('i', '★'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Já aprendeu'); b.append(s); }
      li.append(b); ul.append(li);
    }
    this.box.className = 'destino';
    const head = el('header'), nav = el('nav', '', 'rumo'), body = el('div', '', 'corpo');
    nav.setAttribute('aria-label', 'Ir para'); nav.hidden = this.#from !== 'menu'; if (!nav.hidden) rail(nav, '.abrir-treino', to => to && this.back());
    head.append(act('Voltar', () => this.back(), 'voltar'), el('h2', T.title)); body.append(el('p', home.touch ? T.about : T.desk), ul);
    this.box.replaceChildren(nav, head, body);
    home.show('treino');
    ul.querySelector('button')?.focus({ preventScroll: true });
  }
  #card(l) {
    const { T, home } = this, end = this.#from === 'fim', at = T.lessons.indexOf(l), next = end ? null : T.lessons.slice(at + 1).find(x => !x.open && this.#here(x));
    this.#done = l;
    this.box.className = 'papel cartaz';
    const row = el('div', '', 'botoes');
    row.append(act(T.again, () => this.#start(l)), act(end ? T.close : T.all, () => this.back(), next ? '' : 'principal'));
    if (next) row.append(act(T.next.replace('@', next.name), () => this.#start(next), 'principal'));
    this.box.replaceChildren(el('h2', T.learned), el('h3', l.name + (l.en ? ` (${l.en})` : '')), el('p', l.end));
    if (home.has(l.key)) {
      const b = act('', async () => { await home.turn(l.key, !home.isOn(l.key)); draw(); }, 'chave'), t = el('span', T.keys[l.key]), v = el('b');
      const draw = () => { v.textContent = home.isOn(l.key) ? T.on : T.off; b.setAttribute('aria-checked', home.isOn(l.key)); };
      t.append(el('small', T.where[l.group])); b.append(t, v); b.setAttribute('role', 'switch'); b.setAttribute('aria-label', T.keys[l.key]);
      draw(); this.box.append(b);
    }
    this.box.append(row);
    home.show('treino');
    row.lastChild.focus({ preventScroll: true });
  }

  /** O papel do alto: a lição, a etapa e a frase de agora; e os dois botões. */
  #head() {
    const { T, drill: d } = this, l = d.lesson, box = el('div', '', 'papel'), top = el('p', '', 'qual');
    this.dots = el('span'); this.say = el('p', '', 'frase-aula'); this.say.setAttribute('role', 'status');
    top.append(el('b', l.name + (l.en ? ` (${l.en})` : '')), this.dots);
    box.append(top, this.say);
    this.flip = act('', () => { d.jump(d.stage === SEE ? CALM : SEE); this.home.input.reset(LANES); }, 'solto esq');
    this.bar.className = l.act === 'star' ? 'garrafa' : '';     // no fogo azul a garrafa, no canto direito, tem que aparecer: a frase e os botões chegam para o lado
    this.bar.replaceChildren(box, this.flip, act(T.out, () => this.back(), 'solto dir'));
  }
  #write(say, mood = '') {
    const { T, drill: d } = this, n = Math.min(d.stage, d.stages - 1), dots = `${'●'.repeat(n + 1)}${'○'.repeat(d.stages - 1 - n)} ${T.stages[n]}`, flip = d.stage === SEE ? T.go : T.back;
    if (this.dots.textContent !== dots) this.dots.textContent = dots;
    if (this.flip.textContent !== flip) this.flip.textContent = flip;
    if (this.say.textContent !== say) this.say.textContent = say;
    this.say.dataset.jeito = mood;
  }

  /** Um quadro da lição, por cima do quintal. */
  frame(c, t) {
    const { T, home, drill: d } = this, { input, motion } = home, r = input.read(), dt = this.#last ? t - this.#last : 0;
    this.#last = t;
    if (r.cmds.includes('pause')) return this.back();
    if (d.lesson.up && !standing()) { this.#write(T.turn); return this.#phone(c, W / 2, 216, Math.sin(t / 420) > 0 ? -1.57 : 0); }      // o aparelho ainda não virou
    if (input.prevPad && r.down) d.way = 'pad'; else if (input.codes.size) d.way = 'keys'; else if (input.touch.size) d.way = 'touch';
    const lean = motion.step(t, d.play), star = motion.tilt.take() || r.cmds.includes('star'), hits = d.play.hits;
    d.tick(dt, r.held, r.down, r.swipes, lean, star);
    if (d.play.hits > hits && d.stage !== SEE) home.buzz(24, 0.5);
    if (d.over) { const l = d.lesson; home.see(`li.${l.id}`); this.#stop(); return this.#card(l); }
    if (this.#shown !== d.play) { this.#shown = d.play; resetView(); setMoons(this.#moons = new Moons(d.play.notes, d.chart.beats, d.chart.bars, LANES)); }
    const m = this.#moons;
    m.on = m.touch; if (m.touch) m.curl(d.stage === SEE ? d.curl : input.curl); m.step(d.now, d.play.spOn);
    drawBoard(c, d.play, d.chart, d.now, 1);
    const finger = d.way === 'touch';
    if (this.star) drawHud(c, d.play, d.now, 60000, null, null, { calm: home.calm(), fall: 1, open: 1, words: false });
    drawControls(c, d.play, d.now);
    if (!finger) (d.way === 'pad' ? PADS : KEYS[LANES].map(k => k.slice(3))).forEach((k, i) => text(c, k, laneX(i, LANES), tall() ? H - 96 : 338, 21, '#ffe6b0', 'center'));
    if (home.touch && d.way !== 'pad') d.hands().forEach((p, s) => p && this.#hand(c, p, s, d.stage === SEE ? 1 : 0.8));
    const f = d.phone;
    if (f && finger) this.#phone(c, W / 2, tall() ? H * 0.52 : 214, f.shake ? Math.sin(t / 75) * 0.3 : f.lean * 0.42);
    const fresh = d.bad && (d.rest > 0 && !d.ok || d.clock - d.badAt < 1500);
    this.#write(!finger && !d.lesson[d.way] && home.touch ? T.finger : fresh ? d.bad : d.says, !fresh ? '' : d.bad.startsWith(T.good) ? 'bom' : 'ruim');
  }
  /** O polegar que mostra: a ponta do dedo no botão, ou no pino. */
  #hand(c, p, s, al) {
    if (p.off >= 1 || !this.thumb.naturalWidth) return;
    const w = 56, k = p.down ? 1 : 1.07, out = s ? 1 : -1, r = 30 * Math.min(1, p.turn / 0.6), q = p.arc ? (startOf(p.arc) - 1) * Math.PI / 2 + wayOf(p.arc) * p.turn : 0, [dx, dy] = p.dir ? toward(p.dir, s) : [0, 0];
    const [x0, y0] = spot(p.l, LANES), [x1, y1] = spot(p.to, LANES);
    const x = x0 + (x1 - x0) * p.k + dx * p.drag * 58 + Math.cos(q) * r + out * p.off * 34;
    const y = y0 + (y1 - y0) * p.k + dy * p.drag * 58 + Math.sin(q) * r + (p.down ? 6 : 16) + p.off * 40;
    c.save(); c.globalAlpha = al * (1 - p.off); c.translate(x, y); c.rotate(s ? -0.62 : 0.62); c.scale(k, k);
    c.drawImage(this.thumb, -w / 2, -w * 0.39, w, w * 330 / 168);
    c.restore();
  }
  /** O celular desenhado, girado em radianos. */
  #phone(c, x, y, turn) {
    const box = (color, a, b, w, h) => { c.fillStyle = color; c.fillRect(a, b, w, h); };
    c.save(); c.translate(x, y); c.rotate(turn);
    box('#140806', -49, -27, 98, 54); box('#ffe6b0', -46, -24, 92, 48); box('#3a6ea8', -34, -19, 68, 38);
    c.fillStyle = '#140806'; c.beginPath(); c.arc(40, 0, 3, 0, 7); c.fill();
    spr(c, 'GEM1', -14, -12, 28, 21);
    c.restore();
  }

  /** Depois de uma partida: a lição do gesto que mais deu trabalho, uma vez cada, ou nada. */
  advise(play) {
    const l = advise(play.notes, this.T.lessons, this.home.seen().filter(k => k.startsWith('cv.')).map(k => k.slice(3)), k => this.home.isOn(k));
    if (l) this.home.see(`cv.${l.id}`);
    return l;
  }
}
