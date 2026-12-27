// Notas para quem toca na tela. Dois polegares fazem dois botões: de três notas juntas em diante, o resto vira um arrastar.
// Thumbs.java é igual, conferido por roteiro em tests/android_test.sh.
export const IN = 1, UP = 2, OUT = 3, DOWN = 4;            // para o meio da tela, para cima, para fora e para baixo
const PAIRS = [[IN, IN], [UP, UP], [OUT, OUT], [DOWN, DOWN], [IN, UP], [UP, IN], [IN, OUT], [OUT, IN]];      // os dois polegares; 5 notas, só os quatro primeiros
/** Para onde a seta vai na tela: [x, y]. */
export const toward = (dir, side) => dir === UP ? [0, -1] : dir === DOWN ? [0, 1] : [(dir === IN) === (side === 0) ? 1 : -1, 0];
export const sideOf = (lane, lanes) => lane < (lanes + 1 >> 1) ? 0 : 1;

/** Saquinho: tira uma de cada até acabar, sem repetir a última quando dá. A semente vem das notas: a mesma música sorteia sempre igual, aqui e no Android. */
function sack(seed, all) {
  let x = seed || 1, last = null, bag = [];
  return () => {
    if (!bag.length) bag = [...all];
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    let k = (x >>> 8) % bag.length;
    if (bag[k] === last) k = (k + 1) % bag.length;
    return last = bag.splice(k, 1)[0];
  };
}
/** Nota solta com tempo para arrastar: o polegar chega descansado e não volta logo a apertar. */
function room(notes, i, s, lanes, diff, free) {
  const n = notes[i], next = notes[i + 1]?.ms - n.ms;
  if (diff < 2) return (!i || n.ms - notes[i - 1].ms >= 600) && !(next < 600);
  if (n.ms - free < 250 || next < 200) return false;
  for (let k = i + 1; k < notes.length && notes[k].ms - n.ms < 380; k++) if (notes[k].mask & notes[k].mask - 1 || sideOf(31 - Math.clz32(notes[k].mask), lanes) === s) return false;
  return true;
}

/** notes: { ms, sus, mask }. split: "Só com os polegares", que no Difícil e no Expert traz seta também em nota solta. easy: notas de arrastar no Fácil e no Médio.
 *  flat: sem seta nenhuma, para a sala que joga sem elas; a combinação continua em dois botões.
 *  Muda mask e sus e põe worth (quantas notas vale), pull ([esquerdo, direito]) e soft (não arrastar não custa nada). */
export function thumbs(notes, lanes, diff, { split = false, easy = false, flat = false } = {}) {
  const left = lanes + 1 >> 1, end = [-1, -1], who = [null, null], seed = notes.reduce((h, n) => Math.imul(Math.imul(h ^ n.ms - notes[0].ms, 16777619) ^ n.mask, 16777619), diff * 8 + lanes);
  const thumb = sack(seed, [0, 0, 1, 1]), way = sack(seed + 1, [IN, UP, OUT, DOWN]), alone = sack(seed + 2, [IN, UP, OUT, DOWN]), both = sack(seed + 3, PAIRS), five = sack(seed + 4, PAIRS.slice(0, 4));
  let last = -8000;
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
    if (flat) { /* sala sem setas */ } else if (many) {
      const t = ls.length === 3 && thumb();
      n.pull = ls.length > 3 ? diff < 2 ? PAIRS[0] : ls.length > 4 ? five() : both() : [0, 1].map(k => k !== t ? 0 : diff < 2 ? IN : way());
      last = n.ms;
    } else if ((diff < 2 ? easy : split) && ls.length === 1 && !n.sus && n.ms - last >= (diff < 2 ? 8000 : 5000) && room(notes, i, sideOf(a, lanes), lanes, diff, end[sideOf(a, lanes)])) {
      const dir = alone();
      n.pull = [0, 1].map(t => t === sideOf(a, lanes) ? dir : 0);
      n.soft = true;
      last = n.ms;
    }
    for (const l of [a, b]) { const t = sideOf(l, lanes); end[t] = n.ms + n.sus; who[t] = n; }
  });
  return notes;
}
/** Arrastar de um dedo nos últimos HOLD ms -> bits para Play.step, quatro por lado (os das voltas vêm depois, do 8º em diante, dois por lado); 0 se ainda não valeu. Na diagonal valem as duas direções.
 *  brink: [para fora, para baixo], o dedo chegou à beira da tela; ali não há mais para onde ir, e o caminho curto vale. */
export const HOLD = 300;
export function swipe(side, dx, dy, brink = [false, false]) {
  const across = side ? -dx : dx, far = Math.hypot(dx, dy);
  const go = (m, o, dir, short) => m > 0 && m > Math.abs(o) * 0.6 && far >= (short ? 12 : 30) ? 1 << dir - 1 : 0;
  return (go(across, dy, IN) | go(-dy, across, UP) | go(-across, dy, OUT, brink[0]) | go(dy, across, DOWN, brink[1])) << side * 4;
}
/** Seta no manche: o manche apontado para onde ela vai na tela, qualquer um dos dois -> os mesmos bits. Só conta a favor: apontar para outro lado não custa nada. */
export const AIM = 600;                                    // ms para apontar depois de apertar: com um manche só, são duas setas em seguida
export const aim = (pull, x, y) => {
  const far = Math.hypot(x, y);
  let bits = 0;
  if (far >= 0.6) pull.forEach((d, s) => { if (!d) return; const [a, b] = toward(d, s); if (x * a + y * b >= far * 0.8) bits |= 1 << s * 4 + d - 1; });
  return bits;
};
/** A volta do dedo (luas no toque): soma o quanto o rumo dele virou, em radianos. Não importa onde fica o centro nem o tamanho da roda; ir e voltar não é girar.
 *  TURNS: com folga, porque o polegar cobre o botão: 115 graus na meia-lua e 285 na inteira. */
export const TURNS = [0, 2, 5];
export class Curl {
  constructor(x, y) { this.x = x; this.y = y; this.dir = null; this.sum = this.way = 0; }
  add(x, y) {
    const dx = x - this.x, dy = y - this.y, d = Math.hypot(dx, dy);
    if (d < 7) return this.sum;                              // tremor do dedo não tem rumo
    const a = Math.atan2(dy, dx), gap = a - (this.dir ?? a), t = gap - (gap > Math.PI ? 2 * Math.PI : gap < -Math.PI ? -2 * Math.PI : 0);
    this.sum = Math.abs(t) < 2.2 ? this.sum + t : 0;
    this.dir = a; this.x = x; this.y = y; this.way += d;
    return this.sum;
  }
  /** Bits para Play.step: 1, meia volta; 2, a volta inteira. */
  get did() { const s = Math.abs(this.sum); return (s >= TURNS[1] && this.way >= 45 ? 1 : 0) | (s >= TURNS[2] && this.way >= 90 ? 2 : 0); }
}
