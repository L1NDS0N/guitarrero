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
