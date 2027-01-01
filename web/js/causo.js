// A história da carreira (#168), só as contas: em que fala a cena está, quanto do texto já apareceu, a boca, o balanço dos bonecos e o que já foi aberto.
// Igual a Causo.java, conferido por tests/causo_test.mjs. Textos e marcação em shared/causo.json; a tela é causoview.js.

const TYPE = 34, STOP = 260, BREATH = 120, FLAP = 105, READ = 26, REST = 700;      // ms por letra; por ponto final; por vírgula; por abrir e fechar do queixo; e para ler com calma, por letra e por fala
export const PART = 5;                                      // cenas por capítulo (#33)
export const DROP = 420;                                    // o boneco desce pelas cordas ao entrar

/* ------------------------------------------------ o que já foi aberto: um número só, que só cresce */
// 0: a primeira cena espera; 1: já foi vista; 2: uma música vencida abriu a segunda; 3: vista... Cena k abre no passo 2k e está vista no 2k + 1.
export const tidy = (step, scenes) => (Number.isInteger(step) ? Math.min(2 * scenes - 1, Math.max(0, step)) : 0);
export const open = (step, k) => step >= 2 * k;
export const seen = (step, k) => step > 2 * k;
/** Depois de assistir (ou pular) a cena k. */
export const watched = (step, k) => (step === 2 * k ? step + 1 : step);
/** Na campanha (#167) as cenas de cada capítulo se espalham pela lista: antes de qual das n músicas vem a cena k; n: depois da última. */
export const place = (k, n) => Math.floor((k % PART * n + (PART - 1 >> 1)) / (PART - 1));
/** Venceu uma música: abre a cena seguinte, se a pessoa já viu todas as abertas. Na campanha de n músicas, parada na de número at, só se já é o lugar dela. */
export const won = (step, scenes, n = 0, at = 0) => (step % 2 && step < 2 * scenes - 1 && (!n || place(step + 1 >> 1, n) <= at) ? step + 1 : step);
/** A cena aberta e ainda não vista que passa antes da música i de n da campanha, ou -1. */
export const before = (step, n, i) => (step % 2 || place(step >> 1, n) > i ? -1 : step >> 1);

const words = s => s.say ?? s.note ?? s.verse.join('\n');
const pause = ch => ('.!?:'.includes(ch) ? STOP : ',;\n'.includes(ch) ? BREATH : 0);

export class Causo {
  at = 0; t = 0; over = false;
  #cast = new Map();                                        // quem está no palco: nome -> { x, pose, age }

  constructor(scene) { this.scene = scene; this.#enter(); }
  get step() { return this.scene.steps[this.at]; }
  get text() { return words(this.step); }
  /** Quem está no palco agora: [nome, x, pose, ms desde que entrou]. */
  get cast() { return [...this.#cast].map(([k, v]) => [k, v.x, k !== this.step.who ? v.pose : v.pose || 'fala', this.t + v.age]); }

  #enter() {
    this.t = 0;
    const on = this.step.on, old = this.#cast;
    if (this.step.verse) { this.#cast = new Map(); return; }                     // no cordel, só o narrador
    if (!on) { for (const v of old.values()) v.age = DROP; return; }
    this.#cast = new Map(Object.entries(on).sort((a, b) => a[1][0] - b[1][0]).map(([k, [x, pose = '']]) => [k, { x, pose, age: old.has(k) ? DROP : 0 }]));
  }
  tick(ms) { this.t += Math.max(0, ms); }
  /** Quanto tempo o texto leva para aparecer inteiro. */
  get length() { let n = 0; for (const ch of this.text) n += TYPE + pause(ch); return n; }
  /** Quantas letras já apareceram. */
  get shown() {
    let n = 0, i = 0;
    for (const ch of this.text) { if (n >= this.t) break; n += TYPE + pause(ch); i++; }
    return i;
  }
  get typing() { return this.t < this.length; }
  /** O queixo: abre e fecha enquanto as letras saem, e descansa nas vírgulas e nos pontos. */
  get mouth() {
    if (!this.step.say || !this.typing) return false;
    const n = this.shown, ch = this.text[n - 1] ?? ' ';
    return !pause(ch) && ch !== ' ' && Math.floor(this.t / FLAP) % 2 === 0;
  }
  /** Avançar: primeiro completa a fala; depois passa para a outra. Verdadeiro: a cena acabou. */
  next() {
    if (this.typing) { this.t = this.length; return false; }
    if (this.at === this.scene.steps.length - 1) { this.over = true; return true; }
    this.at++; this.#enter();
    return false;
  }
  /** A fala anterior, já inteira. */
  before() {
    if (!this.at) return;
    const to = this.at - 1;
    this.at = 0; this.#cast = new Map(); this.#enter();
    while (this.at < to) { this.at++; this.#enter(); }      // o palco é o que as falas até ali montaram
    for (const v of this.#cast.values()) v.age = DROP;
    this.t = this.length;
  }
}

/** Quanto a cena leva, lida com calma. */
export function lasts(scene) {
  const c = new Causo(scene);
  let ms = 0;
  do { ms += c.length + REST + c.text.length * READ; c.t = c.length; } while (!c.next());
  return ms;
}

/** O balanço de mamulengo: [dx, dy, giro]. seed separa os bonecos; talk: é a vez dele. */
export function sway(t, seed, talk, age) {
  const a = t / 1000 + seed * 1.7, k = Math.min(1, age / DROP), fall = (1 - k) ** 3;
  const hop = talk ? Math.max(0, Math.sin(t / 95)) * Math.max(0, Math.sin(t / 410)) * 5 : 0;
  return [Math.sin(a * 0.9) * 1.6, -330 * fall - hop, Math.sin(a * 1.3) * 0.012 + (talk ? Math.sin(t / 170) * 0.018 : 0) + (1 - k) * 0.12 * (seed % 2 ? 1 : -1)];
}
