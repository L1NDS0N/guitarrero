// Onde ficam os botões da tela (#157): um em cima do outro, lado a lado ou onde a pessoa os puser; e a tela em que ela escolhe e arrasta. Igual a Arrange.java: as contas são conferidas por tests/arrange_test.mjs.
import { Play } from './game.js';
import { drawBoard, drawHud, resetView, setPads, spread } from './view.js';

export const STACK = 0, ROW = 1, FREE = 2, NAMES = ['Fliperama', 'Lado a lado', 'Livre'];
export const HIDDEN = 'Com “Tocar nos pinos” ligado, em Jogo, os botões não aparecem.';
export const TOP = 100, CLOSE = 0.96;                       // CLOSE: encostar pode, um tico, como nos arcos de 5 e 6 notas; acima de TOP ficam a pausa, a letra e o toque que solta o Star Power
const GAP = 4, ARC = [[[70, 262, 56]], [[46, 226, 41], [112, 290, 41]], [[36, 216, 34], [94, 250, 34], [128, 311, 34]]];      // a contar da beira: 1+1, 2+2, 3+2 e 3+3, num arco que acompanha o polegar
const KEEP = [[167, 169], [114, 168]], WIDE = 776, FINGER = 26;      // colunas da voz, dos memes e das frases, nas salas: x a contar da direita, e até onde descem; a segunda, só em tela estreita

/** [x, y, raio] de cada botão, com x de 0 a vw. half: meia largura da esteira no pé, que a fileira não cobre. saved: o que write guardou. */
export function pads(kind, saved, lanes, vw, vh, half) {
  const left = (lanes + 1) >> 1, out = Array.from({ length: lanes }, (_, l) => {
    const right = l >= left, n = right ? lanes - left : left, i = right ? lanes - 1 - l : l;      // quantos deste lado, e qual, da beira para dentro
    let [x, y, r] = ARC[n - 1][i];
    if (kind === ROW && n > 1) { r = Math.min(r, (vw / 2 - half - GAP * (n + 1)) / 2 / n); x = GAP + r + i * (2 * r + GAP); y = 290; }
    return [right ? vw - x : x, y, r];
  });
  if (kind !== FREE || !saved) return out;
  const at = saved.split(' ').map(s => s.split(',').map(v => (v.trim() ? +v : NaN)));
  if (at.length !== lanes) return out;
  const free = at.map(([x, y], l) => [x < 0 ? vw + x : x, y, out[l][2]]);
  return free.every(([x, y], l) => fits(free, l, x, y, vw, vh)) ? free : out;      // guardado estragado, ou que não cabe nesta tela: o de sempre
}
/** Cada lugar a contar da beira mais perto: serve em tela de outra largura. */
export const write = (list, vw) => list.map(([x, y]) => `${Math.round(x > vw / 2 ? x - vw : x)},${Math.round(y)}`).join(' ');
/** O botão l cabe ali: dentro da tela, sem encostar em outro nem nos botões das salas. */
export function fits(list, l, x, y, vw, vh) {
  const r = list[l][2];
  return x >= r && x <= vw - r && y >= TOP + r - 1 && y <= vh - r + 1
    && list.every(([a, b, q], i) => i === l || Math.hypot(x - a, y - b) >= CLOSE * (r + q))
    && KEEP.slice(0, vw < WIDE ? 2 : 1).every(([a, b]) => Math.hypot(x - vw + a, Math.max(0, y - b)) >= r + FINGER);
}
/** Leva o botão l para perto de (x, y), até onde der: esbarrou em algo, desliza por um dos lados. Devolve se saiu do lugar. */
export function move(list, l, x, y, vw, vh) {
  const [px, py, r] = list[l], ny = Math.round(Math.max(TOP + r, Math.min(vh - r, y)));
  let nx = Math.max(r, Math.min(vw - r, x));
  nx = nx > vw / 2 ? vw + Math.round(nx - vw) : Math.round(nx);      // em ponto inteiro, como write guarda: senão, encostado no vizinho, o lugar guardado não caberia mais
  const to = [[nx, ny], [nx, py], [px, ny]].find(([a, b]) => (a !== px || b !== py) && fits(list, l, a, b, vw, vh));
  if (to) list[l] = [...to, r];
  return !!to;
}

/* ------------------------------------------------ a tela */

const el = (tag, text = '') => { const e = document.createElement(tag); e.textContent = text; return e; };

export class Arranjo {
  #from = 'menu'; #play = null; #held = -1; #finger = null; #off = [0, 0]; #list = []; #moved = false;
  /** home: { opt, store(), show(tela), lend() deixa a esteira livre, leave(para onde), calm() } */
  constructor(home) {
    this.home = home;
    this.box = document.querySelector('#arranjo');
    addEventListener('keydown', e => { if (document.body.dataset.tela === 'arranjo' && e.key === 'Escape' && !e.repeat) { e.preventDefault(); this.back(); } });      // sem preventDefault, o mesmo Esc fecha as Opções que reabrem
  }
  get #n() { return this.home.opt.lanes; }
  open(from) {
    const { home } = this, chart = { beats: [0, 500, 1000, 1500, 2000, 2500, 3000, 3500], bars: [0, 4], notes: [[], [], [], []] };
    this.#from = from; this.#held = -1; this.#finger = null; this.#moved = false;
    this.chart = chart; this.#play = new Play(chart, 1, this.#n);
    home.lend(); home.show('arranjo');
    this.#draw(); this.box.querySelector('.principal').focus({ preventScroll: true });
  }
  back() { this.#drop(); this.#play = null; this.home.leave(this.#from); }
  #keep(at) { const { opt, store } = this.home; opt.lugares = { ...opt.lugares, [this.#n]: at }; store(); }
  #drop() { if (this.#moved) { this.#moved = false; this.#keep(write(this.#list, spread())); } this.#held = -1; this.#finger = null; }
  #pick(kind) {
    const { opt, store } = this.home;
    if (kind === FREE && !opt.lugares[this.#n]) this.#keep(write(this.#list, spread()));      // começa de onde está
    opt.botoes = kind; store(); this.#draw();
  }
  #draw() {
    const { opt } = this.home, free = opt.botoes === FREE, row = el('div'), group = el('div'), done = el('button', 'Pronto'), title = el('p'), reset = el('button', 'Voltar ao padrão');
    title.append(el('b', `Botões na tela, com ${this.#n} notas`), el('span', free ? 'Arraste cada um para onde quiser' : 'Para arrastar cada um, toque em Livre'));
    group.className = 'opcoes'; group.setAttribute('role', 'group'); group.setAttribute('aria-label', 'Arranjo dos botões');
    NAMES.forEach((name, i) => { const b = el('button', name); b.type = 'button'; b.setAttribute('aria-pressed', i === opt.botoes); b.onclick = () => { this.#pick(i); this.box.querySelectorAll('.opcoes button')[i].focus({ preventScroll: true }); }; group.append(b); });
    reset.type = done.type = 'button'; reset.hidden = !free; reset.onclick = () => { this.#keep(''); this.#pick(STACK); this.box.querySelector('.opcoes button').focus({ preventScroll: true }); };
    done.className = 'principal'; done.onclick = () => this.back();
    row.className = 'fila'; row.append(group, done);
    const top = el('div'); top.className = 'fila'; top.append(title, reset);
    this.box.replaceChildren(top, row);
  }
  /** Um dedo, na medida da esteira: down encosta, move arrasta, up solta. x a contar da beira esquerda da tela. */
  touch(what, id, x, y) {
    if (what === 'down') {
      if (this.#finger !== null || this.home.opt.botoes !== FREE) return;
      const l = this.#list.findIndex(([a, b, r]) => Math.hypot(x - a, y - b) < r + 4);
      if (l >= 0) { this.#finger = id; this.#held = l; this.#off = [this.#list[l][0] - x, this.#list[l][1] - y]; }
    } else if (id !== this.#finger) return;
    else if (what === 'move') this.#moved = move(this.#list, this.#held, x + this.#off[0], y + this.#off[1], spread(), 360) || this.#moved;
    else this.#drop();
  }
  /** Um quadro, por cima do quintal. */
  frame(c, list) {
    if (this.#held < 0) this.#list = list.map(p => [...p]);
    setPads(this.#list);
    this.#play.held = this.#held < 0 ? 0 : 1 << this.#held;
    drawBoard(c, this.#play, this.chart, 0, 1);
    drawHud(c, this.#play, 0, 60000, null, null, { calm: this.home.calm(), fall: 1, open: 1, words: true });
  }
}
