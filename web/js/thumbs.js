// Notas para quem toca na tela. Dois polegares fazem dois botões: de três notas juntas em diante, o resto vira um arrastar.
// Thumbs.java é igual, conferido por roteiro em tests/android_test.sh.
export const IN = 1, UP = 2, OUT = 3, DOWN = 4;            // para o meio da tela, para cima, para fora e para baixo
const PAIRS = [[IN, IN], [UP, UP], [OUT, OUT], [DOWN, DOWN], [IN, UP], [UP, IN], [IN, OUT], [OUT, IN]];      // os dois polegares; 5 notas, só os quatro primeiros
/** Para onde a seta vai na tela: [x, y]. */
export const toward = (dir, side) => dir === UP ? [0, -1] : dir === DOWN ? [0, 1] : [(dir === IN) === (side === 0) ? 1 : -1, 0];
export const sideOf = (lane, lanes) => lane < (lanes + 1 >> 1) ? 0 : 1;

/** Saquinho: tira uma de cada até acabar, sem repetir a última quando dá. A semente vem das notas: a mesma música sorteia sempre igual, aqui e no Android. */
export function sack(seed, all) {
  let x = seed || 1, last = null, bag = [];
  return () => {
    if (!bag.length) bag = [...all];
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    let k = (x >>> 8) % bag.length;
    if (bag[k] === last) k = (k + 1) % bag.length;
    return last = bag.splice(k, 1)[0];
  };
}
/** Marcas da música (moves no arquivo das notas, #152): o que a mão do guitarrista fez, [saída, chegada, gesto, semitons]. A que vai da nota a até a b, ou undefined. Sem marcas no arquivo (null), vale o sorteio. */
export const SLIDE = 1, BEND = 2, TIED = 3;
export const told = (moves, how, a, b = a) => moves?.find(m => m[2] === how && Math.abs(m[0] - a.ms) <= 3 && Math.abs(m[1] - b.ms) <= 3);
/** Para onde vai a altura desta nota enquanto ela soa: a corda puxada, ou o slide que sai dela. */
const went = (moves, n) => moves.find(m => m[2] !== TIED && Math.abs(m[0] - n.ms) <= 3);
/** Nota solta com tempo para arrastar: o polegar chega descansado e não volta logo a apertar. */
function room(notes, i, s, lanes, diff, free) {
  const n = notes[i], next = notes[i + 1]?.ms - n.ms;
  if (diff < 2) return (!i || n.ms - notes[i - 1].ms >= 600) && !(next < 600);
  if (n.ms - free < 250 || next < 200) return false;
  for (let k = i + 1; k < notes.length && notes[k].ms - n.ms < 380; k++) if (notes[k].mask & notes[k].mask - 1 || sideOf(31 - Math.clz32(notes[k].mask), lanes) === s) return false;
  return true;
}

/** notes: { ms, sus, mask }. split: "Só com os polegares", que no Difícil e no Expert traz seta também em nota solta. easy: notas de arrastar no Fácil e no Médio.
 *  pins: o dedo aperta o próprio pino, e só a combinação de três ou mais sai do lugar. flat: sem seta nenhuma, para a sala que joga sem elas; a combinação continua em dois botões.
 *  moves: as marcas da música; com elas, a seta em nota solta só vem onde a altura anda (bend, ou slide que não coube nos dedos), e aponta para onde ela vai.
 *  Muda mask e sus e põe worth (quantas notas vale), pull ([esquerdo, direito]) e soft (não arrastar não custa nada). */
export function thumbs(notes, lanes, diff, { split = false, easy = false, flat = false, pins = false, moves = null } = {}) {
  const left = lanes + 1 >> 1, end = [-1, -1], who = [null, null], seed = notes.reduce((h, n) => Math.imul(Math.imul(h ^ n.ms - notes[0].ms, 16777619) ^ n.mask, 16777619), diff * 8 + lanes);
  const thumb = sack(seed, [0, 0, 1, 1]), way = sack(seed + 1, [IN, UP, OUT, DOWN]), alone = sack(seed + 2, [IN, UP, OUT, DOWN]), both = sack(seed + 3, PAIRS), five = sack(seed + 4, PAIRS.slice(0, 4));
  const real = moves && diff > 1;
  let last = -8000;
  notes.forEach((n, i) => {
    const ls = [0, 1, 2, 3, 4, 5].filter(l => n.mask >> l & 1), many = ls.length > 2;
    let a = ls[0], b = ls[ls.length - 1];
    n.worth = ls.length;
    if (split && !pins || many) {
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
    } else if ((diff < 2 ? easy : split) && ls.length === 1 && (real || !n.sus) && n.ms - last >= (real ? 800 : diff < 2 ? 8000 : 5000) && (!real || went(moves, n)) && room(notes, i, sideOf(a, lanes), lanes, diff, end[sideOf(a, lanes)])) {
      const dir = real ? went(moves, n)[3] > 0 ? UP : DOWN : alone();
      n.pull = [0, 1].map(t => t === sideOf(a, lanes) ? dir : 0);
      n.soft = true;
      last = n.ms;
    }
    for (const l of [a, b]) { const t = sideOf(l, lanes); end[t] = n.ms + n.sus; who[t] = n; }
  });
  return notes;
}
/** Slide (#126): uma nota só, que muda de trilho. O dedo aperta a primeira, segura e vai arrastando até o botão vizinho, sem apertar de novo; a chegada é a nota seguinte da música, que passa para esse vizinho.
 *  Depois de thumbs() e orbit(), só com os polegares, no Difícil e no Expert. Põe to na primeira e from na chegada, uma apontando para a outra.
 *  Com as marcas da música, só onde a guitarra escorrega de verdade, por mais perto que um esteja do outro, desde que o dedo consiga; sem elas, onde cabe, de vez em quando. */
export const GLIDE = [280, 1500], GLIDES = 3500, REAL = [170, 200];      // ms entre a saída e a chegada; ms entre dois slides; e, com as marcas, o mínimo de cada um
/** Por onde o slide anda, de 0 (na saída) a 1 (na chegada): fica, atravessa e chega. k: quanto do tempo já foi. */
export const bend = k => { const q = Math.min(1, Math.max(0, (k - 0.35) / 0.5)); return q * q * (3 - 2 * q); };
const one = n => !(n.mask & n.mask - 1) && !(n.worth > 1) && !n.pull && !n.moon && !(n.flags & ~1), lane = n => 31 - Math.clz32(n.mask);
const uses = (n, s, lanes) => [...Array(lanes).keys()].some(k => n.mask >> k & 1 && sideOf(k, lanes) === s);
export function glides(notes, lanes, moves = null) {
  const left = lanes + 1 >> 1, rest = [-1e9, -1e9], free = n => one(moves && n.soft ? { ...n, pull: undefined } : n);
  let last = -1e9, busy = -1e9;                              // até quando o polegar de cada lado está preso; fim do último slide; da última seta ou lua
  const two = (n, m = n.mask & n.mask - 1) => m && !(m & m - 1) && n.worth === 2 && !n.pull && !n.moon && !(n.flags & ~1);
  notes.forEach((a, i) => {
    const b = notes[i + 1], mark = b && told(moves, SLIDE, a, b);
    if (mark && two(a) && two(b) && left > 1 && lanes - left > 1 && !a.from && a.ms - last >= REAL[1] && b.ms - a.ms >= REAL[0] && a.ms - busy >= 300 && b.ms - a.ms <= GLIDE[1] && a.ms + a.sus <= b.ms) {      // acorde (#250): os dois polegares andam juntos, para o mesmo lado
      const up = mark[3] > 0, own = [0, 1].map(s => [...Array(lanes).keys()].find(k => a.mask >> k & 1 && sideOf(k, lanes) === s)), l = own.map((k, s) => up ? Math.min(k, (s ? lanes : left) - 2) : Math.max(k, s ? left + 1 : 1)), next = notes[i + 2];
      if (own.every(k => k >= 0) && !(next?.ms < b.ms + Math.max(250, b.sus + 100)) && a.ms - Math.max(...rest) >= 200) {
        for (const n of notes) if (n.soft && n.ms > a.ms - 300 && n.ms < b.ms + 300) { n.pull = undefined; n.soft = false; }
        a.mask = 1 << l[0] | 1 << l[1]; b.mask = up ? a.mask << 1 : a.mask >> 1; a.to = b; b.from = a; last = b.ms;
      }
    }
    if (b && (moves ? mark && !a.from && a.ms - last >= REAL[1] && b.ms - a.ms >= REAL[0] : a.mask !== b.mask && a.ms - last >= GLIDES && b.ms - a.ms >= GLIDE[0]) && free(a) && free(b) && a.ms - busy >= 300 && b.ms - a.ms <= GLIDE[1] && a.ms + a.sus <= b.ms) {
      const own = sideOf(lane(a), lanes), after = notes[i + 2], late = after && (after.pull && !(moves && after.soft) || after.moon) && after.ms < b.ms + 300;
      for (const s of mark ? [own, 1 - own] : [own]) {        // slide de verdade: se o polegar daquele lado não tem folga, vai o outro
        const l = s === own ? lane(a) : s ? left : left - 1, way = mark ? Math.sign(mark[3]) : sideOf(lane(b), lanes) === s ? Math.sign(lane(b) - l) : s ? -1 : 1, to = [l + way, l - way].find(k => k >= 0 && k < lanes && sideOf(k, lanes) === s);
        const next = notes.slice(i + 2, i + 40).find(n => uses(n, s, lanes));
        if (late || to === undefined || a.ms - rest[s] < 200 || next?.ms < b.ms + Math.max(250, b.sus + 100)) continue;
        if (mark) for (const n of notes) if (n.soft && n.ms > a.ms - 300 && n.ms < b.ms + 300) { n.pull = undefined; n.soft = false; }      // o slide vale mais que a seta
        a.mask = 1 << l; b.mask = 1 << to; a.to = b; b.from = a; last = b.ms;
        break;
      }
    }
    for (const t of [0, 1]) if (uses(a, t, lanes)) rest[t] = a.ms + a.sus;
    if (a.pull && !(moves && a.soft) || a.moon) busy = Math.max(a.ms, a.till ?? 0);
  });
  return notes;
}
/** Notas ligadas (#127), uma em cada mão. HAMMER: segura a primeira e bate na segunda, sem soltar. PULL: aperta as duas e solta a primeira, e a segunda soa sem aperto novo. Quando a música sobe é um; quando desce, o outro.
 *  Depois de glides(): to e from são os mesmos, e tie, na segunda nota, diz qual é. No PULL a primeira nota ganha os dois botões, mas continua valendo uma. */
/** Pista de onde a ligação sai: no PULL, a que se solta. */
export const source = b => 31 - Math.clz32(b.from.mask & ~b.mask);
/** Os caminhos de um slide, da esquerda para a direita: [pista de saída, pista de chegada]. Um, ou dois quando quem escorrega é um acorde. */
export const legs = b => { const on = m => [0, 1, 2, 3, 4, 5].filter(l => m >> l & 1), to = on(b.mask); return on(b.from.mask).map((l, i) => [l, to[i]]); };
export const HAMMER = 1, PULL = 2, TIE = [150, 460], TIES = 2500, NEXT = 900;      // ms entre as duas; ms entre uma ligada e outra; e, com as marcas da música, o mínimo
export function ties(notes, lanes, moves = null) {
  const left = lanes + 1 >> 1, rest = [-1e9, -1e9], busy = n => n.pull || n.moon || n.to || n.from;
  let last = -1e9, free = -1e9;                              // última ligada; último gesto de outro tipo
  notes.forEach((a, i) => {
    const b = notes[i + 1], gap = b?.ms - a.ms, mark = b && told(moves, TIED, a, b);
    if (b && (moves ? mark : a.mask !== b.mask) && one(a) && one(b) && !busy(a) && !busy(b) && gap >= TIE[0] && gap <= TIE[1] && a.ms + a.sus <= b.ms && a.ms - Math.max(...rest) >= 150 && a.ms - last >= (mark ? NEXT : TIES) && a.ms - free >= 300) {
      const s = sideOf(lane(a), lanes), next = notes.slice(i + 2, i + 40), up = mark ? mark[3] > 0 : b.mask > a.mask;
      if (!(next[0]?.ms < b.ms + Math.max(180, b.sus + 100)) && !next.some(n => busy(n) && n.ms < b.ms + 300)) {
        if (sideOf(lane(b), lanes) === s) b.mask = 1 << (s ? left - 1 : left);
        a.to = b; b.from = a; b.tie = up ? HAMMER : PULL;
        if (!up) a.mask |= b.mask;
        last = b.ms;
      }
    }
    for (const t of [0, 1]) if (uses(a, t, lanes)) rest[t] = a.ms + a.sus;
    if (busy(a) && !a.to?.tie && !a.tie) free = Math.max(a.ms, a.till ?? 0);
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
/** A volta do dedo (luas no toque): soma o quanto o rumo dele virou, em radianos, para cada lado. Não importa onde fica o centro nem o tamanho da roda; ir e voltar não é girar.
 *  TURNS: com folga, porque o polegar cobre o botão: 115 graus na meia-lua e 285 na inteira. */
export const TURNS = [0, 2, 5];
export class Curl {
  constructor(x, y) { this.x = x; this.y = y; this.dir = null; this.sum = this.lo = this.hi = this.way = 0; }
  add(x, y) {
    const dx = x - this.x, dy = y - this.y, d = Math.hypot(dx, dy);
    if (d < 7) return this.turned;                           // tremor do dedo não tem rumo
    const a = Math.atan2(dy, dx), gap = a - (this.dir ?? a), t = gap - (gap > Math.PI ? 2 * Math.PI : gap < -Math.PI ? -2 * Math.PI : 0);
    if (Math.abs(t) < 2.2) { this.sum += t; this.lo = Math.min(this.lo, this.sum); this.hi = Math.max(this.hi, this.sum); } else this.sum = this.lo = this.hi = 0;
    this.dir = a; this.x = x; this.y = y; this.way += d;
    return this.turned;
  }
  /** O que girou mais: positivo, como o relógio; negativo, ao contrário. Quem errou o lado e voltou começa a contar da virada. */
  get turned() { const a = this.sum - this.lo, b = this.hi - this.sum; return a >= b ? a : -b; }
  /** Quatro bits: meia volta e volta inteira como o relógio, e as duas ao contrário. spin os põe no lugar de cada lado. */
  get did() { const f = s => (s >= TURNS[1] && this.way >= 45 ? 1 : 0) | (s >= TURNS[2] && this.way >= 90 ? 2 : 0); return f(this.sum - this.lo) | f(this.hi - this.sum) << 2; }
}
/** Bits da volta para Play.step: como o relógio, do 8º em diante; ao contrário, do 18º, porque do 12º ao 17º são os do slide. */
export const spin = (side, did) => (did & 3) << 8 + side * 2 | did >> 2 << 18 + side * 2;
