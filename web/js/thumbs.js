// Notas para quem toca na tela. Dois polegares fazem dois botões: de três notas juntas em diante, o resto vira um arrastar.
// Thumbs.java é igual, conferido por roteiro em tests/android_test.sh.
export const IN = 1, UP = 2;                                // para o meio da tela e para cima; para fora não há espaço
const FOUR = [[IN, IN], [UP, UP], [IN, UP], [UP, IN]];
export const sideOf = (lane, lanes) => lane < (lanes + 1 >> 1) ? 0 : 1;

/** notes: { ms, sus, mask }. split: "Só com os polegares". easy: notas de arrastar no Fácil e no Médio.
 *  Muda mask e sus e põe worth (quantas notas vale), pull ([esquerdo, direito]) e soft (não arrastar não custa nada). */
export function thumbs(notes, lanes, diff, { split = false, easy = false } = {}) {
  const left = lanes + 1 >> 1, end = [-1, -1], who = [null, null];
  let turn = 0, last = -8000;
  notes.forEach((n, i) => {
    const ls = [0, 1, 2, 3, 4, 5].filter(l => n.mask >> l & 1), many = ls.length > 2;
    let a = ls[0], b = ls[ls.length - 1];
    n.worth = ls.length;
    if (split || many) {
      const s = sideOf(a, lanes);
      if (ls.length === 1) { if (n.ms < end[s] && n.ms >= end[1 - s]) a = b = s ? left - 1 : left; }      // polegar preso na nota longa: vai para o outro
      else if (s === sideOf(b, lanes)) { if (s) a = left - 1; else b = left; }
      for (const t of new Set([sideOf(a, lanes), sideOf(b, lanes)])) if (n.ms < end[t]) {                 // os dois presos: a longa acaba antes
        const h = who[t], room = n.ms - h.ms - 120;
        h.sus = room >= 120 ? room : 0;
        end.forEach((_, k) => { if (who[k] === h) end[k] = h.ms + h.sus; });
      }
      n.mask = 1 << a | 1 << b;
    }
    if (many) {
      n.pull = ls.length > 4 ? [UP, UP] : ls.length === 4 ? FOUR[turn % 4] : [0, 1].map(t => t !== turn % 2 ? 0 : diff > 2 && turn & 2 ? UP : IN);
      turn++;
    } else if (easy && diff < 2 && ls.length === 1 && !n.sus && n.ms - last >= 8000 && (!i || n.ms - notes[i - 1].ms >= 600) && (i + 1 === notes.length || notes[i + 1].ms - n.ms >= 600)) {
      n.pull = [0, 1].map(t => t === sideOf(a, lanes) ? IN : 0);
      n.soft = true;
      last = n.ms;
    }
    for (const l of [a, b]) { const t = sideOf(l, lanes); end[t] = n.ms + n.sus; who[t] = n; }
  });
  return notes;
}
/** Arrastar de um dedo nos últimos HOLD ms -> bits para Play.step; 0 se ainda não valeu. Na diagonal valem as duas direções. */
export const HOLD = 300;
export function swipe(side, dx, dy) {
  const across = side ? -dx : dx, up = -dy;
  if (Math.hypot(dx, dy) < 30) return 0;
  return ((across > 0 && across > Math.abs(up) * 0.6 ? IN : 0) | (up > 0 && up > Math.abs(across) * 0.6 ? UP : 0)) << side * 2;
}
