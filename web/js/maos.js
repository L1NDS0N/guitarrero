// "Tocar com gestos": ligar a câmera, experimentar os dedos, acertar o tempo; e, na partida, o quadrinho com a mão da pessoa.
// Na web mora numa janela; no Android, na página do WebView (android/mao/), com as mesmas telas.
import { Camera, why, able, mb } from './camera.js';
import { Hands, laneOf } from './hands.js';
import { Air, lagOf, fixOf } from './air.js';
import { Signs, SIGNS } from './libras.js';
import { Escola } from './escola.js';
import { Arm, Lesson, sane, MOST } from './arm.js';
import { report } from './laudo.js';
import { drawArm, drawBands, drawRings } from './armview.js';
const MOLD = new URL('../assets/moldura.webp', import.meta.url), WIDE = 146, EDGE = 9, TOP = 17;       // a moldura (tools/moldura.py): a largura da imagem, a beirada de papel e o alto, com o prego e o barbante
const SHEET = new URL('../assets/mao/sinais.webp', import.meta.url);     // V E A U L O, 256 pontos cada, a mão direita vista de frente
export const COLORS = ['#3fbf4b', '#e2392c', '#f2c12e', '#3c82e6', '#f0832a', '#9a55d0'];       // as cores das pistas
const FINGER = ['indicador', 'médio', 'anelar'], FOUR = ['indicador', 'dedo médio', 'anelar', 'mínimo'], NAME = ['verde', 'vermelho', 'amarelo', 'azul', 'laranja', 'roxo'];
const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
const SAMPLES = 60, PATIENCE = 2500;                         // imagens que bastam para medir o atraso da câmera, e quanto esperar por elas, em ms
const BEAT = 600, BEATS = 12, SKIP = 3;                      // acertar o tempo: as primeiras batidas são só para pegar o passo
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; if (tag === 'button') e.type = 'button'; return e; };

const hue = (l, lanes) => COLORS[lanes === 2 ? l * 3 : l];     // com duas cordas, verde e azul

/** O desenho desliza até a última leitura em vez de saltar: a tela anda a 60 quadros, e a leitura, conforme o aparelho. */
function glide(s, now) {
  if (!s.points) return (s.drawn = null);
  const k = s.drawn ? 1 - Math.exp((s.drew - now) / 22) : 1;
  s.drawn = s.points.map((p, i) => p.map((v, j) => (s.drawn ? s.drawn[i][j] + (v - s.drawn[i][j]) * k : v)));
  s.drew = now;
  return s.drawn;
}
/** Recado pequeno no canto de baixo da imagem, encostado à direita: a velocidade neste aparelho. */
function note(c, lines, x, y, px) {
  c.save(); c.font = `600 ${px}px sans-serif`; c.textAlign = 'right'; c.lineWidth = px / 4; c.lineJoin = 'round'; c.strokeStyle = '#0b0a18'; c.fillStyle = '#ffe9c0';
  lines.forEach((s, i) => { const at = y - (lines.length - 1 - i) * px * 1.25; c.strokeText(s, x, at); c.fillText(s, x, at); });
  c.restore();
}
let paper = null;
/** A moldura de cordel em volta da imagem da câmera, que fica em x, y, w e h. Igual a mold em Quadro.java. */
export function mold(c, x, y, w, h) {
  const k = w / WIDE;
  paper ??= Object.assign(new Image(), { src: MOLD.href });
  if (paper.complete && paper.naturalWidth) c.drawImage(paper, x - EDGE * k, y - (EDGE + TOP) * k, w + 2 * EDGE * k, h + (2 * EDGE + TOP) * k);
}
/** A mão da pessoa, como no espelho: imagem apagada, dedos em linha e a ponta de cada dedo na cor da pista. */
export function drawHands(c, w, h, camera, hands, dim = 0.55, signs = false, arm = false) {
  const v = camera.video;
  c.clearRect(0, 0, w, h);
  if (!v?.videoWidth) return;
  const k = Math.max(w / v.videoWidth, h / v.videoHeight), vw = v.videoWidth * k, vh = v.videoHeight * k, x0 = (w - vw) / 2, y0 = (h - vh) / 2;
  c.save(); c.translate(w, 0); c.scale(-1, 1); c.drawImage(v, x0, y0, vw, vh); c.restore();
  c.fillStyle = `rgba(11,10,24,${1 - dim})`; c.fillRect(0, 0, w, h);
  if (arm) return drawTouch(c, w, h, hands, i => [x0 + i[0] * vw, y0 + i[1] * vh], vh);
  c.strokeStyle = 'rgba(255,233,192,.35)'; c.lineWidth = 1; c.setLineDash([4, 6]); c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke(); c.setLineDash([]);
  hands.side.forEach((s, side) => {
    const p = glide(s, performance.now());
    if (!p) return;
    const at = i => [x0 + p[i][0] * vw, y0 + p[i][1] * vh], r = Math.max(3, h / 42);
    c.strokeStyle = 'rgba(255,233,192,.85)'; c.lineWidth = r * 0.5; c.lineJoin = c.lineCap = 'round';
    for (const b of BONES) { c.beginPath(); b.forEach((i, n) => c[n ? 'lineTo' : 'moveTo'](...at(i))); c.stroke(); }
    const dot = (i, color, big) => { c.beginPath(); c.arc(...at(i), r * big, 0, 7); c.fillStyle = color; c.fill(); c.strokeStyle = '#140a0c'; c.lineWidth = r * 0.3; c.stroke(); };
    dot(4, '#ffe9c0', 1.1);
    if (signs) { [8, 12, 16, 20].forEach(i => dot(i, s.lane >= 0 ? COLORS[s.lane] : '#ffe9c0', s.lane >= 0 ? 1.6 : 1.1)); return; }
    [8, 12, 16].forEach((i, f) => { const l = laneOf(side, f, hands.lanes); if (l >= 0) dot(i, hue(l, hands.lanes), s.finger === f ? 2 : 1.3); });
  });
}

/** Guitarra no braço: as faixas onde os dedos pousaram, e as mãos que a câmera vê. */
function drawTouch(c, w, h, arm, to, vh) {
  const r = Math.max(3, h / 42), color = l => hue(l, arm.lanes), hands = arm.side.map(s => [s, glide(s, performance.now())?.map(to)]).filter(([, p]) => p), mine = hands.find(([s]) => s.plays)?.[1], b = arm.bands(vh ? (to([1, 0])[0] - to([0, 0])[0]) / vh : 1), spots = b?.spots.map(to);
  if (spots) drawArm(c, w, h, spots, b.size * vh * 0.8, arm.held, color, mine, b.size * vh);
  for (const [s, p] of hands) {
    if (spots && s.plays) continue;
    c.strokeStyle = 'rgba(255,233,192,.7)'; c.lineWidth = r * 0.4; c.lineJoin = c.lineCap = 'round';
    for (const b of BONES) { c.beginPath(); b.forEach((i, n) => c[n ? 'lineTo' : 'moveTo'](...p[i])); c.stroke(); }
  }
  if (spots && mine) drawRings(c, mine, arm.order, arm.held, color, r);
}

// A mão desenhada, antes de a câmera ligar: a esquerda, como no espelho, com a altura valendo 1; a direita é a mesma, virada. Os pontos são os do leitor
const POSE = [[.42, 1], [.57, .92], [.7, .8], [.8, .69], [.88, .58], [.6, .56], [.645, .38], [.665, .27], [.68, .17], [.47, .52], [.48, .31], [.48, .19], [.48, .08], [.35, .55], [.32, .36], [.31, .25], [.3, .15], [.24, .62], [.18, .47], [.15, .38], [.12, .3]];
const MEET = [[.79, .42], [.72, .38], [.64, .4]], TURN = 1300;      // onde o polegar encontra cada dedo; ms em cada um
/** k: 0 a mão aberta, 1 o polegar encostado no dedo f. */
function posed(f, k) {
  const at = POSE.map(p => [...p]), [x, y] = MEET[f] ?? [0, 0], to = (i, tx, ty) => { at[i][0] += (tx - at[i][0]) * k; at[i][1] += (ty - at[i][1]) * k; };
  if (k <= 0) return at;
  const b = 5 + 4 * f, [bx, by] = POSE[b];
  to(b + 1, bx + (x - bx) * .3, by + (y - by) * .3 - .13); to(b + 2, bx + (x - bx) * .8, by + (y - by) * .75 - .09); to(b + 3, x, y + .01); to(3, x + .06, y + .15); to(4, x + .01, y + .03);
  return at;
}
/** As duas mãos ensinando a pinça, uma pista de cada vez. Devolve a pista em que o polegar está encostado, ou -1. */
function drawDemo(c, w, h, lanes, t, still, signs) {
  const lane = still || signs ? -1 : Math.floor(t / TURN) % lanes, part = t % TURN / TURN, k = lane < 0 ? 0 : Math.max(0, Math.min(1, Math.sin(part * Math.PI) * 1.9 - .35)), tall = h * .82;
  c.fillStyle = '#1a1420'; c.fillRect(0, 0, w, h);
  c.lineCap = c.lineJoin = 'round';
  for (const side of [0, 1]) {
    const f = [0, 1, 2].find(f => lane >= 0 && laneOf(side, f, lanes) === lane), p = posed(f ?? 0, f === undefined ? 0 : k), at = i => [side ? w * .98 - p[i][0] * tall : w * .02 + p[i][0] * tall, h * .12 + p[i][1] * tall];
    const draw = (color, more) => {
      c.strokeStyle = c.fillStyle = color;
      c.beginPath(); [0, 1, 5, 9, 13, 17].forEach((i, n) => c[n ? 'lineTo' : 'moveTo'](...at(i))); c.closePath(); c.lineWidth = tall * .1 + more; c.fill(); c.stroke();
      for (const b of [[13, 14, 15, 16], [17, 18, 19, 20], [9, 10, 11, 12], [5, 6, 7, 8], [1, 2, 3, 4]]) { c.lineWidth = tall * (b[0] === 1 ? .115 : .095) + more; c.beginPath(); b.forEach((i, n) => c[n ? 'lineTo' : 'moveTo'](...at(i))); c.stroke(); }
    };
    draw('#2a1510', tall * .03); draw('#c98d62', 0);
    if (signs) continue;
    const dot = (i, color, r) => { c.beginPath(); c.arc(...at(i), tall * r, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = tall * .014; c.strokeStyle = '#2a1510'; c.stroke(); };
    dot(4, '#ffe9c0', .036);
    [8, 12, 16].forEach((i, n) => { const l = laneOf(side, n, lanes); if (l >= 0) dot(i, hue(l, lanes), n === f && k > .9 ? .075 : .05); });
  }
  return k > .9 ? lane : -1;
}

/** O antebraço atravessado e a outra mão com os quatro dedos nele, levantando um de cada vez. Devolve a pista tocada, ou -1. */
function drawArmDemo(c, w, h, lanes, t, still) {
  const lane = still ? -1 : Math.floor(t / TURN) % lanes, k = lane < 0 ? 0 : Math.max(0, Math.min(1, Math.sin(t % TURN / TURN * Math.PI) * 1.9 - .35)), tall = h * .8, fingers = [20, 16, 12, 8].slice(4 - lanes);
  const p = POSE.map(q => [...q]);
  p.forEach((q, i) => { if (i > 4) { const n = (i - 5) % 4, l = fingers.indexOf(i + 3 - n); if (n && l !== lane) q[1] += [0, .05, .1, .16][n]; } });       // no ar, o dedo está mais curto, fora do braço
  const at = i => [w * .28 + p[i][0] * tall, h * .2 + p[i][1] * tall], y = h * .27;
  c.fillStyle = '#1a1420'; c.fillRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round';
  for (const [color, more] of [['#2a1510', h * .025], ['#b97e55', 0]]) {
    c.strokeStyle = c.fillStyle = color; c.lineWidth = h * .3 + more; c.beginPath(); c.moveTo(-w * .1, y + h * .1); c.lineTo(w * .74, y); c.stroke();
    c.lineWidth = h * .24 + more; c.beginPath(); c.moveTo(w * .74, y); c.lineTo(w * .88, y - h * .01); c.stroke();
  }
  drawBands(c, fingers.map(i => [w * .28 + POSE[i][0] * tall, y + h * .035]), h * .3, k > .9 ? 1 << lane : 0, l => hue(l, lanes));
  for (const [color, more] of [['#2a1510', tall * .03], ['#c98d62', 0]]) {
    c.strokeStyle = c.fillStyle = color;
    c.beginPath(); [0, 1, 5, 9, 13, 17].forEach((i, n) => c[n ? 'lineTo' : 'moveTo'](...at(i))); c.closePath(); c.lineWidth = tall * .1 + more; c.fill(); c.stroke();
    for (const b of [[13, 14, 15, 16], [17, 18, 19, 20], [9, 10, 11, 12], [5, 6, 7, 8], [1, 2, 3, 4]]) { c.lineWidth = tall * .09 + more; c.beginPath(); b.forEach((i, n) => c[n ? 'lineTo' : 'moveTo'](...at(i))); c.stroke(); }
  }
  return k > .9 ? lane : -1;
}

export class Maos {
  /** box: onde a tela mora. on: { save(ligada, fix), close(), star(), e, se quiser, lost(), event(t, held) e offset(), o atraso do som que o jogo já desconta }. */
  constructor(box, on, { fix = 0, mode = 'pinca', known = [], arm = null } = {}) {
    Object.assign(this, { box, on, fix, mode, lanes: 5, asked: 5, hands: new Hands(5), air: null, beats: null, next: 0, taught: sane(arm), lesson: null });
    this.camera = new Camera(m => this.#see(m));
    const act = (text, cls, go) => { const b = el('button', text, cls); b.onclick = go; return b; };
    this.pic = el('canvas'); this.pic.width = 640; this.pic.height = 360;
    this.view = el('canvas'); this.view.width = 720; this.view.height = 514; this.view.setAttribute('role', 'img');
    this.pins = el('div', '', 'mao-pinos');
    this.say = el('p', '', 'mao-recado'); this.say.setAttribute('role', 'status');
    this.speed = el('small');
    this.bar = el('progress'); this.bar.max = 1; this.bar.setAttribute('aria-label', 'Preparando o leitor de mãos');
    this.go = act('Ligar a câmera', 'principal', () => this.start());
    this.tempo = act('Acertar o tempo', '', () => this.#train());
    this.teach = act('Acertar os dedos', '', () => this.learn());
    this.off = act('Desligar', '', () => this.stop());
    this.done = act('Pronto', 'principal', () => this.leave());
    this.exit = act('', 'icone fechar', () => this.leave()); this.exit.setAttribute('aria-label', 'Fechar'); this.exit.append(el('i'));
    this.row = el('div', '', 'botoes'); this.row.append(this.teach, this.tempo, this.off, this.done);
    this.tabs = el('div', '', 'opcoes'); this.tabs.setAttribute('role', 'group'); this.tabs.setAttribute('aria-label', 'Jeito de tocar');
    this.tabs.append(...[['pinca', 'Pinça'], ['libras', 'Libras'], ['braco', 'Braço']].map(([m, name]) => { const b = act(name, '', () => { this.mode = m; this.beats = this.lesson = null; this.on.mode?.(m); this.open(this.asked); }); b.dataset.modo = m; return b; }));
    this.school = new Escola(known, l => this.on.learn?.(l));
    this.intro = el('p');
    const title = el('h2', 'Tocar com gestos'), shot = el('div', '', 'moldura'), left = el('section', '', 'mao-imagem'), right = el('section', '', 'mao-lado');
    title.id = 'mao-titulo';
    let taps = [];                                          // cinco toques seguidos no título abrem os registros (laudo.js)
    title.onclick = () => { const now = performance.now(); taps = [...taps.filter(t => now - t < 2500), now]; if (taps.length >= 5) { taps = []; this.#log(); } };
    this.log = el('section', '', 'mao-laudo'); this.log.hidden = true; this.log.setAttribute('aria-label', 'Registros dos gestos');
    this.text = el('pre'); this.text.tabIndex = 0;
    this.copy = act('Copiar', 'principal', () => this.#copy());
    const foot = el('div', '', 'botoes'), back = act('', 'voltar', () => this.#logged(false)); back.append(el('b', 'Voltar'));
    foot.append(back, this.copy);
    this.log.append(el('h2', 'Registros'), el('small', 'Só números do leitor. Nada sai daqui se você não colar em algum lugar.'), this.text, foot);
    shot.append(this.view, this.go, this.bar);
    left.append(shot, this.speed, el('small', 'A imagem fica neste aparelho: nada é gravado nem enviado.'));
    right.append(this.intro, this.pins, this.school.box, this.say, this.row);
    box.append(this.exit, title, this.tabs, left, right, this.log);
    this.#screen('fora');
  }
  get live() { return this.camera.live; }
  get signs() { return this.mode === 'libras' && !this.on.room?.(); }      // na sala, a mão é sempre a pinça

  get arm() { return this.mode === 'braco' && !this.on.room?.(); }

  /** Os dois jeitos dos dedos, no braço e no ar (arm.js): é com eles que cada toque é comparado. */
  learn() { this.beats = null; this.hands.known = this.taught = null; this.tempo.disabled = false; this.note = null; this.lesson = new Lesson(performance.now()); this.hands.reset(); this.did = 0; }
  #screen(name, text) {
    this.name = name;
    const on = name === 'ligada';
    const had = document.activeElement === this.go;
    this.box.dataset.jeito = on && this.signs ? 'escola' : on && this.arm ? 'braco' : 'pinca';
    for (const [e, show] of [[this.intro, !on || this.mode === 'pinca'], [this.pins, !this.signs], [this.school.box, on && this.signs], [this.bar, name === 'abrindo'], [this.go, name === 'fora'], [this.tempo, on && !this.signs], [this.teach, on && this.arm], [this.row, on], [this.speed, on]]) e.hidden = !show;
    if (on && had) this.done.focus({ preventScroll: true });
    this.view.setAttribute('aria-label', on ? 'Sua mão na câmera' : this.arm ? 'Desenho de um antebraço com quatro faixas de cor e os dedos da outra mão nelas' : 'Desenho de duas mãos com o polegar encostando em cada dedo');
    this.say.textContent = text ?? (on ? '' : name === 'abrindo' ? 'Abrindo a câmera...' : `Ligue a câmera para experimentar. Na primeira vez, baixa cerca de ${mb(this.signs)} MB.`);
  }
  #log() { this.text.textContent = report(this, this.base); this.copy.textContent = 'Copiar'; this.#logged(true); this.copy.focus({ preventScroll: true }); }
  #logged(on) { this.log.hidden = !on; if (on) this.box.dataset.laudo = ''; else delete this.box.dataset.laudo; }
  async #copy() {
    try { await (this.on.copy ? this.on.copy(this.text.textContent) : navigator.clipboard.writeText(this.text.textContent)); this.copy.textContent = 'Copiado'; }
    catch { getSelection().selectAllChildren(this.text); this.copy.textContent = 'Copie o texto marcado'; }
  }
  open(lanes) {
    this.#logged(false);
    this.set(this.asked = lanes);
    [...this.tabs.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === this.mode));
    this.intro.textContent = this.signs ? 'Cada cor é uma letra do alfabeto manual de Libras. Aprenda cada uma na frente da câmera; as que você souber entram na música, uma de cada vez.'
      : this.arm ? 'Em teste. Atravesse o antebraço na frente da câmera, pouse nele os quatro dedos da outra mão e segure um instante: as cores ficam onde eles estão. Daí em diante, encostou, toca; levantou, solta.'
      : 'Encoste o polegar num dedo: cada dedo toca uma cor. Deixe o aparelho parado e vire as palmas para a câmera.';
    this.did = 0;                                           // os dedos que já valeram desde que a tela abriu
    const arm = this.arm, boxes = (arm ? ['No seu braço'] : ['Mão esquerda', 'Mão direita']).map(name => { const d = el('div'); d.append(el('small', name)); return d; });
    this.pads = Array.from({ length: this.lanes = arm ? Math.min(lanes, MOST) : lanes }, (_, l) => {
      const side = arm || l < (lanes + 1 >> 1) ? 0 : 1, f = arm ? l : [0, 1, 2].find(f => laneOf(side, f, lanes) === l), p = el('span'), name = NAME[lanes === 2 ? l * 3 : l];
      p.append(el('i'), el('b', arm ? name : FINGER[f]));
      p.style.setProperty('--cor', hue(l, lanes)); p.setAttribute('role', 'img'); p.setAttribute('aria-label', arm ? name : `${name}: ${FINGER[f]} da mão ${side ? 'direita' : 'esquerda'}`);
      boxes[side].append(p);
      return p;
    });
    this.pins.replaceChildren(...boxes);
    this.shown = true;
    if (this.live) this.#screen('ligada'); else if (this.name !== 'abrindo') this.#screen('fora');
    this.#paint();
  }
  set(lanes) {
    const Kind = this.signs ? Signs : this.arm ? Arm : Hands;
    if (this.hands.constructor !== Kind) this.hands = new Kind();
    if (this.arm && !(this.hands.rested && !this.taught)) this.hands.known = this.taught;      // sem a aula, vale o que o leitor aprendeu desde que a câmera ligou
    this.camera.whole = this.arm;
    this.camera.tune(this.signs);
    this.lanes = this.hands.lanes = this.signs ? SIGNS.length : this.arm ? Math.min(lanes, MOST) : lanes; this.hands.reset(); this.was = 0;
  }

  /** Liga a câmera. true: pronta. quiet: só para ver, sem passar a tocar com gestos. */
  async start(quiet) {
    if (this.live) return true;
    this.bar.removeAttribute('value');
    this.#screen('abrindo');
    try { await this.camera.open((v, far) => { this.bar.value = v; this.say.textContent = far && v < 1 ? 'Baixando o leitor de mãos...' : 'Preparando o leitor de mãos...'; }, this.signs); } catch (e) {
      if (e.code !== 'cancelada') this.#screen('fora', why(e.code));
      return false;
    }
    this.hands.reset();
    this.#screen('ligada');
    if (!quiet) this.on.save(true, this.fix);
    this.#paint();
    return true;
  }
  stop() { this.close(); this.on.save(false, this.fix); }
  /** Solta a câmera; a escolha de tocar com gestos continua valendo. */
  close() { this.camera.close(); this.hands.reset(); if (this.arm) this.hands.known = this.taught; this.air = this.beats = this.waiting = null; this.#screen('fora'); }
  leave() { if (!this.log.hidden) return this.#logged(false); this.shown = false; this.beats = null; if (this.name === 'abrindo') { this.camera.close(); this.#screen('fora'); } this.on.close(); }

  /** Antes da partida: liga a câmera, se preciso, e espera saber quanto ela atrasa. true: pode tocar. */
  async ready() {
    const mine = this.waiting = {};
    if (!await this.start()) return false;
    for (const end = performance.now() + PATIENCE; this.waiting === mine && this.live && this.camera.ages.length < SAMPLES && performance.now() < end;) await new Promise(r => setTimeout(r, 30));
    return this.waiting === mine && this.live;
  }
  /** Começa a partida: daqui em diante os beliscões saem por read(), cada um na hora em que foi feito. */
  play(lanes) { this.shown = false; this.beats = this.lesson = null; this.next = this.count = 0; this.set(lanes); this.lag = this.#late(this.camera.ages); return (this.air = new Air(this.lag, this.fix)); }

  /** Quanto esperar por uma leitura; no braço, por duas, que é o que cada toque pede. */
  #late(ages) { return lagOf(ages, this.fix + (this.arm ? 1000 / Math.max(10, this.camera.rate) : 0)); }

  #see(m) {
    if (m.lost) { this.camera.close(); this.#screen('fora', why('ocupada')); return this.on.lost?.(); }
    if (this.lesson) {
      this.hands.side.forEach((s, k) => { if (m.hands[k] !== undefined) { s.points = m.hands[k]; s.plays = false; } });
      if (this.lesson.put(m.t, m.hands, m.wide) && this.lesson.known) {
        this.hands.known = this.taught = this.lesson.known; this.lesson = null; this.hands.reset();
        this.note = [performance.now() + 4000, 'Pronto! Toque nas cores do seu braço.']; this.on.arm?.(this.taught);
      }
      return;
    }
    const { events, star } = this.hands.see(m.t, m.hands, m.wide);
    if (this.arm && this.shown && this.hands.rested && this.rested !== this.hands.known) { this.rested = this.hands.known; this.on.rest?.(this.rested); this.note = [performance.now() + 3500, 'Pronto! Levante os dedos e toque uma cor de cada vez.']; }
    for (const e of events) {
      this.air?.put(e.t, e.held);
      this.on.event?.(e.t, e.held);
      if (this.beats && e.held & ~(this.was ?? 0)) this.taps.push(e.t);
      this.was = e.held;
    }
    if (star) this.on.star();
    if (this.air && ++this.count % 8 === 0 && this.camera.ages.length >= SAMPLES) { this.air.want = this.#late(this.camera.ages.slice(-SAMPLES)); this.on.lag?.(this.air.want); }      // a leitura ficou mais lenta ou mais rápida no meio da música: a espera acompanha
  }

  /** Doze batidas: a pessoa belisca junto, e o meio das diferenças é o que a câmera e o corpo dela atrasam além do que se mede. */
  async #train() {
    const ctx = this.ctx ??= new AudioContext();
    await ctx.resume();
    this.lesson = null;
    const from = ctx.currentTime + 0.5, shift = performance.now() - ctx.currentTime * 1000 + (ctx.outputLatency || ctx.baseLatency || 0) * 1000;
    for (let i = 0; i < BEATS; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = from + i * BEAT / 1000;
      o.frequency.value = i % 4 ? 620 : 930; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.1);
    }
    this.taps = []; this.tempo.disabled = true;
    const mine = this.beats = Array.from({ length: BEATS }, (_, i) => from * 1000 + i * BEAT + shift);
    this.say.textContent = this.arm ? 'Toque no braço junto de cada batida, com um dedo.' : 'Belisque junto de cada batida, com qualquer dedo.';
    await new Promise(r => setTimeout(r, 500 + BEATS * BEAT + 200));
    this.tempo.disabled = false;
    if (this.beats !== mine) return;
    this.beats = null;
    const off = this.on.offset?.() ?? 0, fix = fixOf(mine.slice(SKIP).flatMap(b => { const d = this.taps.map(t => t - b - off).sort((x, y) => Math.abs(x) - Math.abs(y))[0]; return Math.abs(d) < BEAT / 2 ? [d] : []; }));
    this.note = [performance.now() + 5000, fix === null ? `Não deu para acertar. ${this.arm ? 'Toque' : 'Belisque'} uma vez em cada batida.` : 'Tempo acertado.'];
    if (fix !== null) { this.fix = fix; this.on.save(true, fix); }
  }

  /** O quadrinho da partida: a mão, quantas vezes por segundo ela é lida e, em Libras, o próximo sinal, como no espelho. */
  frame(c, w, h) {
    this.#hand(c, w, h);
    if (this.arm && !this.hands.known) note(c, ['Pouse os 4 dedos', 'no braço e segure'], w - h * 0.05, h * 0.95, h * 0.13);
    else if (this.camera.rate) note(c, [`${Math.round(this.camera.rate)}/s`], w - h * 0.05, h * 0.95, h * 0.13);
  }
  #hand(c, w, h) {
    if (!this.signs) return drawHands(c, w, h, this.camera, this.hands, 0.75, false, this.arm);
    this.sheet ??= Object.assign(new Image(), { src: SHEET.href });
    const side = this.sheet.complete && this.sheet.naturalWidth ? h : 0, shows = [0, 1, 2, 3, 4, 5].filter(l => this.next >> l & 1);
    c.save(); c.translate(side, 0); c.beginPath(); c.rect(0, 0, w - side, h); c.clip(); drawHands(c, w - side, h, this.camera, this.hands, 0.75, true); c.restore();
    c.fillStyle = '#0b0a18'; c.fillRect(0, 0, side, h);
    const each = side / Math.max(1, shows.length);
    shows.forEach((l, i) => {
      c.save(); c.translate(each * (i + 1), h - each); c.scale(-1, 1); c.drawImage(this.sheet, l * 256, 0, 256, 256, 0, 0, each, each); c.restore();
      c.fillStyle = COLORS[l]; c.font = `${h * 0.26}px Sancreek, serif`; c.fillText(SIGNS[l].key, each * i + h * 0.04, h * 0.24);
    });
  }

  /** A tela inteira a cada quadro: desligada, as mãos desenhadas; ligada, a câmera. */
  #paint() {
    if (!this.shown || this.painting) return;
    this.painting = true;
    const c = this.pic.getContext('2d'), out = this.view.getContext('2d'), k = 640 / WIDE, calm = matchMedia('(prefers-reduced-motion: reduce)');
    const step = () => {
      this.painting = false;
      if (!this.shown) return;
      const now = performance.now(), live = this.live && this.name === 'ligada';
      let held = this.hands.held, hot = false;
      if (live) { drawHands(c, 640, 360, this.camera, this.hands, this.arm ? 0.8 : 0.55, this.signs, this.arm); hot = this.#tell(now); }
      else { const l = (this.arm ? drawArmDemo : drawDemo)(c, 640, 360, this.lanes, now, calm.matches || this.name === 'abrindo', this.signs); held = l < 0 ? 0 : 1 << l; }
      out.clearRect(0, 0, 720, 514); out.drawImage(this.pic, 40, 114);
      mold(out, 40, 114, 640, 360);
      if (hot) { out.strokeStyle = '#ffe9c0'; out.lineWidth = 14; out.strokeRect(47, 121, 626, 346); }
      this.pads.forEach((p, l) => { p.classList.toggle('aceso', !this.signs && !!(held >> l & 1)); p.classList.toggle('feito', live && !!(this.did >> l & 1)); });
      this.painting = true;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** O recado e a velocidade, com a câmera ligada. true: é a hora de uma batida de acertar o tempo. */
  #tell(now) {
    const cam = this.camera, n = this.hands.side.filter(s => s.points).length;
    if (now > (this.told ?? 0)) {                           // duas vezes por segundo, para dar tempo de ler
      this.told = now + 500;
      this.speed.textContent = [cam.fps > 1 && `Câmera: ${Math.round(cam.fps)}/s`, cam.rate > 1 && `leitura: ${Math.round(cam.rate)}/s`, n && !this.signs && `atraso: ${lagOf(cam.ages, this.fix)} ms`].filter(Boolean).join(', ');
    }
    if (this.signs) { this.say.textContent = this.school.step(now, this.hands.held, n); return false; }
    if (this.lesson) {
      const l = this.lesson, late = now - l.from > 9000;
      if (l.step && now - l.from > 20000) { this.learn(); this.note = [now + 3000, 'Vamos de novo, do começo.']; }
      else this.say.textContent = this.note?.[0] > now ? this.note[1] : !n ? 'Não vejo as mãos. Mostre o braço inteiro e a outra mão.' : !l.step ? late ? 'Segure os quatro dedos parados no braço, com luz de frente.' : 'Pouse os quatro dedos no braço, um em cada lugar, e segure.'
        : l.weak >= 0 ? `Levante mais o ${FOUR[l.weak]}.` : late ? 'Levante os quatro dedos do braço, bem para cima, e segure.' : 'Agora levante os quatro dedos, sem tirar a mão do lugar, e segure.';
      return false;
    }
    this.did |= this.hands.held;
    if (!this.beats) {
      const slow = n && cam.ages.length > 40 && cam.fps < 20, all = this.did === (1 << this.lanes) - 1;
      this.say.textContent = this.note?.[0] > now ? this.note[1] : all ? 'Tudo pronto: todos os dedos valeram.' : slow ? 'A câmera está lenta. Mais luz no ambiente ajuda.' : this.arm ? this.hands.known ? 'Encoste um dedo de cada vez no braço.' : ['Atravesse o antebraço na frente da câmera.', 'Agora pouse nele os quatro dedos da outra mão e segure um instante.', 'Pouse os quatro dedos no braço e segure um instante.'][n] : n === 2 ? 'Encoste o polegar em cada dedo, um de cada vez.' : n ? 'Mostre também a outra mão.' : 'Mostre as duas mãos para a câmera.';
    }
    return !!this.beats?.some(b => now >= b && now < b + 120);
  }
}
export { able };
