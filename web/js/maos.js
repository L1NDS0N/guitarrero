// "Tocar com gestos": ligar a câmera, experimentar os dedos, acertar o tempo; e, na partida, o quadrinho com a mão da pessoa.
// Na web mora numa janela; no Android, na página do WebView (android/mao/), com as mesmas telas.
import { Camera, why, able, mb } from './camera.js';
import { Hands, laneOf } from './hands.js';
import { Air, lagOf, fixOf } from './air.js';
import { Signs, SIGNS } from './libras.js';
import { Escola } from './escola.js';
const MOLD = new URL('../assets/moldura.webp', import.meta.url), WIDE = 146, EDGE = 9, TOP = 17;       // a moldura (tools/moldura.py): a largura da imagem, a beirada de papel e o alto, com o prego e o barbante
const SHEET = new URL('../assets/mao/sinais.webp', import.meta.url);     // V E A U L O, 256 pontos cada, a mão direita vista de frente
export const COLORS = ['#3fbf4b', '#e2392c', '#f2c12e', '#3c82e6', '#f0832a', '#9a55d0'];       // as cores das pistas
const FINGER = ['indicador', 'médio', 'anelar'], NAME = ['verde', 'vermelho', 'amarelo', 'azul', 'laranja', 'roxo'];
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
export function drawHands(c, w, h, camera, hands, dim = 0.55, signs = false) {
  const v = camera.video;
  c.clearRect(0, 0, w, h);
  if (!v?.videoWidth) return;
  const k = Math.max(w / v.videoWidth, h / v.videoHeight), vw = v.videoWidth * k, vh = v.videoHeight * k, x0 = (w - vw) / 2, y0 = (h - vh) / 2;
  c.save(); c.translate(w, 0); c.scale(-1, 1); c.drawImage(v, x0, y0, vw, vh); c.restore();
  c.fillStyle = `rgba(11,10,24,${1 - dim})`; c.fillRect(0, 0, w, h);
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

export class Maos {
  /** box: onde a tela mora. on: { save(ligada, fix), close(), star(), e, se quiser, lost(), event(t, held) e offset(), o atraso do som que o jogo já desconta }. */
  constructor(box, on, { fix = 0, mode = 'pinca', known = [] } = {}) {
    Object.assign(this, { box, on, fix, mode, lanes: 5, asked: 5, hands: new Hands(5), air: null, beats: null, next: 0 });
    this.camera = new Camera(m => this.#see(m));
    const act = (text, cls, go) => { const b = el('button', text, cls); b.onclick = go; return b; };
    this.view = el('canvas'); this.view.width = 640; this.view.height = 360; this.view.setAttribute('role', 'img'); this.view.setAttribute('aria-label', 'Sua mão na câmera');
    this.pins = el('div', '', 'mao-pinos');
    this.say = el('p', '', 'mao-recado'); this.say.setAttribute('role', 'status');
    this.bar = el('progress'); this.bar.max = 1; this.bar.setAttribute('aria-label', 'Preparando o leitor de mãos');
    this.go = act('Ligar a câmera', 'principal', () => this.start());
    this.tempo = act('Acertar o tempo', '', () => this.#train());
    this.off = act('Desligar', '', () => this.stop());
    this.done = act('Pronto', 'principal', () => this.leave());
    this.exit = act('Voltar', 'voltar', () => this.leave());
    const row = el('div', '', 'botoes');
    row.append(this.go, this.tempo, this.off, this.done, this.exit);
    this.tabs = el('div', '', 'opcoes'); this.tabs.setAttribute('role', 'group'); this.tabs.setAttribute('aria-label', 'Jeito de tocar');
    this.tabs.append(...[['pinca', 'Pinça'], ['libras', 'Libras']].map(([m, name]) => { const b = act(name, '', () => { this.mode = m; this.beats = null; this.on.mode?.(m); this.open(this.asked); }); b.dataset.modo = m; return b; }));
    this.school = new Escola(known, l => this.on.learn?.(l));
    this.intro = el('p');
    box.append(this.tabs, this.intro,
      this.view, this.pins, this.school.box, this.say, this.bar, row, el('small', 'A imagem fica neste aparelho: nada é gravado nem enviado.'));
    this.#screen('fora');
  }
  get live() { return this.camera.live; }
  get signs() { return this.mode === 'libras' && !this.on.room?.(); }      // na sala, a mão é sempre a pinça

  #screen(name, text) {
    this.name = name;
    const on = name === 'ligada';
    for (const [e, show] of [[this.view, on], [this.pins, on && !this.signs], [this.school.box, on && this.signs], [this.bar, name === 'abrindo'], [this.go, name === 'fora'], [this.tempo, on && !this.signs], [this.off, on], [this.done, on], [this.exit, !on]]) e.hidden = !show;
    this.say.textContent = text ?? (on ? '' : name === 'abrindo' ? 'Abrindo a câmera...' : `Na primeira vez, baixa cerca de ${mb(this.signs)} MB.`);
  }
  open(lanes) {
    this.set(this.asked = lanes);
    [...this.tabs.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === this.mode));
    this.intro.textContent = this.signs ? 'Cada cor é uma letra do alfabeto manual de Libras. Aprenda cada uma na frente da câmera; as que você souber entram na música, uma de cada vez.'
      : 'Encoste o polegar num dedo: cada dedo toca uma cor. Deixe o aparelho parado, com as duas mãos na frente da câmera e as palmas viradas para ela.';
    this.pins.replaceChildren(...Array.from({ length: lanes }, (_, l) => {
      const side = l < (lanes + 1 >> 1) ? 0 : 1, f = [0, 1, 2].find(f => laneOf(side, f, lanes) === l), p = el('span');
      p.append(el('i'), el('b', FINGER[f]), el('small', side ? 'direita' : 'esquerda'));
      p.style.setProperty('--cor', hue(l, lanes)); p.setAttribute('aria-label', `${NAME[lanes === 2 ? l * 3 : l]}: ${FINGER[f]} da mão ${side ? 'direita' : 'esquerda'}`);
      return p;
    }));
    this.shown = true;
    if (this.live) this.#screen('ligada'); else if (this.name !== 'abrindo') this.#screen('fora');
    this.#paint();
  }
  set(lanes) {
    if (this.hands instanceof Signs !== this.signs) this.hands = this.signs ? new Signs() : new Hands();
    this.camera.tune(this.signs);
    this.lanes = this.hands.lanes = this.signs ? SIGNS.length : lanes; this.hands.reset(); this.was = 0;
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
  close() { this.camera.close(); this.hands.reset(); this.air = this.beats = this.waiting = null; this.#screen('fora'); }
  leave() { this.shown = false; this.beats = null; if (this.name === 'abrindo') { this.camera.close(); this.#screen('fora'); } this.on.close(); }

  /** Antes da partida: liga a câmera, se preciso, e espera saber quanto ela atrasa. true: pode tocar. */
  async ready() {
    const mine = this.waiting = {};
    if (!await this.start()) return false;
    for (const end = performance.now() + PATIENCE; this.waiting === mine && this.live && this.camera.ages.length < SAMPLES && performance.now() < end;) await new Promise(r => setTimeout(r, 30));
    return this.waiting === mine && this.live;
  }
  /** Começa a partida: daqui em diante os beliscões saem por read(), cada um na hora em que foi feito. */
  play(lanes) { this.shown = false; this.beats = null; this.next = this.count = 0; this.set(lanes); this.lag = lagOf(this.camera.ages, this.fix); return (this.air = new Air(this.lag, this.fix)); }

  #see(m) {
    if (m.lost) { this.camera.close(); this.#screen('fora', why('ocupada')); return this.on.lost?.(); }
    const { events, star } = this.hands.see(m.t, m.hands, m.wide);
    for (const e of events) {
      this.air?.put(e.t, e.held);
      this.on.event?.(e.t, e.held);
      if (this.beats && e.held & ~(this.was ?? 0)) this.taps.push(e.t);
      this.was = e.held;
    }
    if (star) this.on.star();
    if (this.air && ++this.count % 8 === 0 && this.camera.ages.length >= SAMPLES) { this.air.want = lagOf(this.camera.ages.slice(-SAMPLES), this.fix); this.on.lag?.(this.air.want); }      // a leitura ficou mais lenta ou mais rápida no meio da música: a espera acompanha
  }

  /** Doze batidas: a pessoa belisca junto, e o meio das diferenças é o que a câmera e o corpo dela atrasam além do que se mede. */
  async #train() {
    const ctx = this.ctx ??= new AudioContext();
    await ctx.resume();
    const from = ctx.currentTime + 0.5, shift = performance.now() - ctx.currentTime * 1000 + (ctx.outputLatency || ctx.baseLatency || 0) * 1000;
    for (let i = 0; i < BEATS; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = from + i * BEAT / 1000;
      o.frequency.value = i % 4 ? 620 : 930; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.1);
    }
    this.taps = []; this.tempo.disabled = true;
    const mine = this.beats = Array.from({ length: BEATS }, (_, i) => from * 1000 + i * BEAT + shift);
    this.say.textContent = 'Belisque junto de cada batida, com qualquer dedo.';
    await new Promise(r => setTimeout(r, 500 + BEATS * BEAT + 200));
    this.tempo.disabled = false;
    if (this.beats !== mine) return;
    this.beats = null;
    const off = this.on.offset?.() ?? 0, fix = fixOf(mine.slice(SKIP).flatMap(b => { const d = this.taps.map(t => t - b - off).sort((x, y) => Math.abs(x) - Math.abs(y))[0]; return Math.abs(d) < BEAT / 2 ? [d] : []; }));
    this.note = [performance.now() + 5000, fix === null ? 'Não deu para acertar. Belisque uma vez em cada batida.' : 'Tempo acertado.'];
    if (fix !== null) { this.fix = fix; this.on.save(true, fix); }
  }

  /** O quadrinho da partida: a mão, quantas vezes por segundo ela é lida e, em Libras, o próximo sinal, como no espelho. */
  frame(c, w, h) {
    this.#hand(c, w, h);
    if (this.camera.rate) note(c, [`${Math.round(this.camera.rate)}/s`], w - h * 0.05, h * 0.95, h * 0.13);
  }
  #hand(c, w, h) {
    if (!this.signs) return drawHands(c, w, h, this.camera, this.hands, 0.75);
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

  #paint() {
    if (!this.shown || !this.live || this.painting) return;
    this.painting = true;
    const step = () => {
      this.painting = false;
      if (!this.shown || !this.live) return;
      const now = performance.now(), cam = this.camera, n = this.hands.side.filter(s => s.points).length;
      drawHands(this.view.getContext('2d'), 640, 360, this.camera, this.hands, 0.55, this.signs);
      if (now > (this.told ?? 0)) {                         // a velocidade neste aparelho, em palavras; duas vezes por segundo, para dar tempo de ler
        this.told = now + 500;
        this.pace = [cam.fps > 1 && `câmera: ${Math.round(cam.fps)} imagens por segundo`, cam.rate > 1 && `leitura: ${Math.round(cam.rate)} por segundo, ${cam.cost} ms cada`].filter(Boolean);
      }
      note(this.view.getContext('2d'), this.pace, 630, 348, 23);
      if (this.signs) { this.say.textContent = this.school.step(now, this.hands.held, n); this.painting = true; return requestAnimationFrame(step); }
      const hot = this.beats?.some(b => now >= b && now < b + 120);
      this.view.classList.toggle('batida', !!hot);
      [...this.pins.children].forEach((p, l) => p.classList.toggle('aceso', !!(this.hands.held >> l & 1)));
      if (!this.beats) {
        const slow = n && cam.ages.length > 40 && cam.fps < 20;
        this.say.textContent = this.note?.[0] > now ? this.note[1] : slow ? 'A câmera está lenta. Mais luz no ambiente ajuda.' : n === 2 ? `Tudo pronto. Atraso da câmera: ${lagOf(this.camera.ages, this.fix)} ms, já descontado.` : n ? 'Mostre também a outra mão.' : 'Mostre as duas mãos para a câmera.';
      }
      this.painting = true;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
export { able };
