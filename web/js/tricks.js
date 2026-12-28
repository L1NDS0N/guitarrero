// Manobras do manche (#22): puxada, fole, empurrão e, no Expert, abre o fole. Só com um controle de manche em uso.
// Errar só perde o bônus: nem a nota nem a sequência mudam. Valer enche um pouco a garrafa, por qualquer um dos manches (trick, em game.js).
// Contas puras; Moves.java é igual, conferido por tests/moves_test.mjs.
export const LEAN = 1, PUMP = 2, FLICK = 3, WIDE = 4;        // puxada, fole, empurrão, abre o fole
export const SHOW = 900;                                    // ms antes da nota em que o aviso ao lado da esteira aparece
const BARS = [16, 12, 8, 6], APART = 4000, LONG = 600;       // por dificuldade, uma manobra a cada tantos compassos; ms entre duas; nota longa
const BEFORE = 900, AFTER = 1700;                           // folga até a lua que vem e desde a que passou: o manche faz uma coisa de cada vez
const OPEN = 250, SHUT = 400, KEEP = 250, REST = 500;        // ms antes da nota em que o empurrão já vale, e depois; quanto segurar de lado; o resto do gesto
const FAR = 0.6, TIMES = 3;                                  // quanto o manche anda para valer; idas do fole

const top = n => 31 - Math.clz32(n.mask);
/** Uma ida do fole: a batida, ou o dobro ou a metade dela, para caber na mão. */
function sway(beats, ms) {
  let b = 0;
  while (b + 2 < beats.length && beats[b + 1] <= ms) b++;
  let s = beats.length > 1 ? beats[b + 1] - beats[b] : 500;
  while (s > 0 && s < 300) s *= 2;
  while (s > 600) s /= 2;
  return s;
}
/** Para onde a melodia vai depois da nota; se ela não sai do lugar, para onde vinha, ou para fora. */
function way(notes, i, lanes) {
  const n = top(notes[i]);
  return Math.sign(i + 1 < notes.length ? top(notes[i + 1]) - n : 0) || Math.sign(i ? n - top(notes[i - 1]) : 0) || (n * 2 < lanes - 1 ? -1 : 1);
}
/** A manobra que cabe na nota i, ou 0; was: a anterior, porque fole e dois manches não vêm duas vezes seguidas. O polegar direito aperta o laranja e o roxo: perto deles, nada que peça os dois manches. */
function fit(notes, i, beats, lanes, diff, was) {
  const n = notes[i], gap = i + 1 < notes.length ? notes[i + 1].ms - n.ms : 1e9, len = Math.min(n.sus, gap), many = n.mask & n.mask - 1;
  if (n.pull || n.moon || n.to || n.from || n.flags & ~1) return 0;
  if (len >= LONG) {
    if (diff > 2 && was !== WIDE && many && !(many & many - 1) && !(lanes > 4 && notes.some(o => o.mask >> 4 && o.ms > n.ms - 400 && o.ms < n.ms + len + 400))) return WIDE;
    return diff > 1 && was !== PUMP && len >= 2 * sway(beats, n.ms) + 350 && (gap > 1e8 || top(notes[i + 1]) === top(n)) ? PUMP : LEAN;      // a melodia fica: fole; anda: puxada
  }
  return diff > 0 && !many && !n.sus && gap >= 300 && (!i || n.ms - notes[i - 1].ms >= 180) ? FLICK : 0;
}
/** Uma por trecho: de preferência diferente da anterior e em nota longa; entre as iguais, a última, na virada da frase. -> [{ n, kind, dir, beat }] */
export function pick(notes, beats, bars, lanes, diff, moons = []) {
  const out = [];
  for (let b = 0, i = 0, last = -APART, was = 0; b < bars.length; b += BARS[diff]) {
    const end = b + BARS[diff] < bars.length ? beats[bars[b + BARS[diff]]] : 1e9;
    let best = -1, kind = 0, high = -1;
    for (; i < notes.length && notes[i].ms < end; i++) {
      const n = notes[i], k = n.ms - last < APART ? 0 : fit(notes, i, beats, lanes, diff, was);
      if (!k || moons.some(m => m.n.ms > n.ms - AFTER && m.n.ms < n.ms + n.sus + BEFORE)) continue;
      const rank = (k !== was ? 2 : 0) + (k !== FLICK ? 1 : 0);
      if (rank >= high) { high = rank; best = i; kind = k; }
    }
    if (best < 0) continue;
    const n = notes[best];
    out.push({ n, kind, dir: kind === WIDE ? 0 : way(notes, best, lanes), beat: sway(beats, n.ms) }); last = n.ms + n.sus; was = kind;
  }
  return out;
}

export class Moves {
  /** moons: as luas da mesma partida (moons.js). */
  constructor(moons, beats, bars, lanes, diff, notes = moons.notes) {
    this.notes = notes; this.list = pick(notes, beats, bars, lanes, diff, moons.list);
    this.i = 0; this.on = false;                             // on: o manche está em uso e a opção, ligada
    this.x = [0, 0]; this.last = null; this.count = 0;       // onde estão os manches; last: { m, t, ok }, a última que passou
    this.#clear();
  }
  #clear() { this.at = this.side = this.swings = this.part = 0; this.free = [false, false]; }
  get next() { return this.on ? this.list[this.i] ?? null : null; }
  /** A manobra desta nota, para a esteira. */
  of(n) { return this.on ? this.list.find((m, k) => k >= this.i && m.n === n) ?? null : null; }
  /** O manche é da manobra: para cima não solta o Star Power. */
  busy(now) { const m = this.next; return this.on && !!this.last?.ok && now - this.last.t < REST || !!m && now > m.n.ms - OPEN - 300 && now < m.n.ms + Math.max(m.n.sus, SHUT); }
  /** Manche k (0 esquerdo, 1 direito), de -1 a 1, só de um lado para o outro. */
  stick(k, x) { this.x[k] = x; }

  /** Depois das regras, a cada quadro; hold: as notas longas na mão. -> a manobra que acabou de valer, ou null. */
  step(now, hold) {
    const m = this.list[this.i];
    if (!m) return null;
    const { n, kind, dir } = m, [a, b] = this.x.map(x => (x > FAR ? 1 : x < -FAR ? -1 : 0)), sounds = n.st === 1 && hold.includes(n);
    if (now < n.ms - OPEN) { this.#clear(); return null; }
    if (kind === FLICK) [a, b].forEach((s, k) => { if (s !== dir) this.free[k] = true; else if (this.free[k]) this.part = 1; });       // já estava empurrado antes: não vale
    else if (sounds && kind === PUMP) {
      const s = a || b, gap = now - this.at;
      if (s && s !== this.side) { this.swings = this.side && gap >= m.beat * 0.5 && gap <= m.beat * 1.7 ? this.swings + 1 : 1; this.side = s; this.at = now; }      // fora do ritmo, a conta recomeça
      this.part = this.swings / TIMES;
    } else if (sounds) {
      const yes = kind === WIDE ? a < 0 && b > 0 : a === dir || b === dir;
      if (!yes) this.side = 0; else if (!this.side) { this.side = 1; this.at = now; }
      this.part = yes ? Math.min(1, (now - this.at) / KEEP) : 0;
    }
    const ok = this.on && this.part >= 1 && n.st === 1;
    if (!ok && n.st !== 2 && (kind === FLICK ? now <= n.ms + SHUT : !n.st || sounds)) return null;
    this.last = { m, t: now, ok }; this.i++; this.#clear();
    if (ok) this.count++;
    return ok ? m : null;
  }
}
