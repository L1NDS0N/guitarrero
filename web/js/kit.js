// Esteira de bateria (#75): uma pista por peça e o bumbo atravessado. Kit.java é igual, conferido por roteiro em tests/kit_test.mjs.
// A máscara de 5 pistas das notas de bateria já diz a peça (drumsOf, em ear.js), em qualquer música guardada: aqui as pistas são as peças.
export const PIECES = ['Bumbo', 'Caixa', 'Chimbal', 'Tambor', 'Prato'];
const FIRST = [1, 4, 0, 3, 2], MOST = [1, 2, 3, 5];        // o que fica quando não cabem todas, e quantas juntas em cada dificuldade
const few = (m, most) => { let out = 0; for (const l of FIRST) if (m >> l & 1 && most-- > 0) out |= 1 << l; return out; };

/** As peças de cada nota da dificuldade. Do Fácil ao Difícil as pistas foram espremidas, e a peça de verdade está na nota de mesma hora do Expert. */
export function pieces(notes, diff) {
  const real = new Map(notes[3].map(n => [n[0], n[5]]));
  return notes[diff].map(n => few(real.get(n[0]) ?? n[5], MOST[diff]));
}
/** Só para quem toca na tela, com dois polegares: uma peça de cada lado, e o bumbo no polegar que sobrar. worth: quantas a nota vale. */
export function hands(notes) {
  for (const n of notes) {
    const left = few(n.mask & 6, 1), right = few(n.mask & 24, 1);
    n.worth = [0, 1, 2, 3, 4].filter(l => n.mask >> l & 1).length;
    n.mask = left | right | (left && right ? 0 : n.mask & 1);
  }
  return notes;
}

/* ------------------------------------------------ os pedais da bateria (#205): ela não tem nota longa. Cada acerto abre o efeito por um instante, e a virada fechada sem erro o segura mais */

const OPEN = 300, ECHO = 1400, TOMS = 3, NEAR = 400, CLOSE = 700;       // ms aberto num acerto e no fim da virada; tambores que fazem uma virada; ms entre as notas dela, e até a que a fecha
/** As viradas, [primeira, última]: tambores seguidos, com ou sem caixa no meio, até a nota que as fecha. notes: [{ ms, mask }], com a máscara das peças. */
export function fills(notes) {
  const out = [], roll = m => m & 8 || m & 2 && !(m & 20);
  for (let i = 0; i < notes.length; i++) {
    if (!roll(notes[i].mask)) continue;
    let k = i, toms = 0;
    for (; k < notes.length && roll(notes[k].mask) && (k === i || notes[k].ms - notes[k - 1].ms <= NEAR); k++) if (notes[k].mask & 8) toms++;
    const end = k < notes.length && !roll(notes[k].mask) && notes[k].ms - notes[k - 1].ms <= CLOSE ? k : k - 1;
    if (toms >= TOMS) out.push([i, end]);
    i = k - 1;
  }
  return out;
}
/** Quando o efeito soa. step, a cada quadro, com as notas julgadas (st: 1 acerto, 2 erro) e os acertos até agora: held e bend são os da nota longa, em pedal.js. */
export class Strike {
  held = false; bend = 0;
  #fills; #next = 0; #hits = 0; #open = -1; #echo = -1;
  constructor(notes) { this.#fills = fills(notes); }
  step(now, notes, hits) {
    if (hits > this.#hits) this.#open = now + OPEN;
    this.#hits = hits;
    for (let f; (f = this.#fills[this.#next]) && notes[f[1]].st; this.#next++) if (notes.slice(f[0], f[1] + 1).every(n => n.st === 1)) this.#echo = now + ECHO;
    this.bend = now < this.#echo ? 1 : 0; this.held = now < this.#open || this.bend > 0;
  }
}
