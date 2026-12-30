// Cantar durante a música (#76): a melodia, e a voz do microfone virando acerto e erro. Contas puras, sem guardar som; Sing.java é igual, conferido por tests/sing_test.mjs.
// Quem conta pontos, balança e garrafa é game.js, pelos mesmos eventos da plateia (tape.js): cada trecho da melodia é uma nota.
import { Pitch, off } from './pitch.js';
import { DARK, HIT, MISS } from './tape.js';
const WIDE = [2.5, 2, 1.5, 1], NEED = [0.25, 0.35, 0.45, 0.55];    // por dificuldade: quantos semitons a voz pode sair, e que parte do trecho precisa estar afinada
const EDGE = 80, LATE = 600, WORTH = 250;                   // ms: folga em volta de cada trecho; quanto esperar por um microfone que não responde; tempo afinado que vale mais uma nota
const TALK = -38, BASES = 64, KEEP = 4000;                  // dB que bastam no trecho falado; blocos do microfone de que sai a hora; ms do risco
/** Abaixo disto, em dB, não é a pessoa: sem fone, é o que sobra da música no microfone. */
export const QUIET = -50, LEAK = -40;
/** Atraso de quem ainda não mediu, em ms, além do que o próprio aparelho diz. */
export const GUESS = 60;

/** As notas para game.js, uma por trecho da melodia [ms, duração, altura]. Enche a garrafa um compasso a cada quatro: mais comprido, raro é quem não perde nenhuma sílaba. beats e bars: os do arquivo das notas. */
export function sheet(melody, beats, bars) {
  let bar = 0;
  const spot = melody.map(([ms]) => { while (bar < bars.length && beats[bars[bar]] <= ms + 1) bar++; return bar >= 4 && bar % 4 === 0 ? bar : -1; });
  return melody.map(([ms], i) => [ms, 0, spot[i] < 0 ? 0 : 2 | (spot[i + 1] === spot[i] ? 0 : 4), 1, 1, 1, 1]);
}

export class Sing {
  /** lag: atraso da voz, em ms; least: QUIET ou LEAK. */
  constructor(melody, diff, lag, least = QUIET) {
    Object.assign(this, { diff, lag, least, wide: WIDE[diff], i: 0, near: 0, heard: -1e9 });
    this.notes = melody.map(([ms, sus, tall]) => ({ ms, end: ms + sus, tall, tuned: 0, lit: [], st: 0 }));      // lit: os pedaços afinados, para acender
    this.trail = [];                                        // [ms, altura na oitava da melodia, afinada?]; NaN: calada
    this.rest();
  }
  /** Parou de ouvir: ao voltar, a hora se acerta de novo. */
  rest() { this.pitch = null; this.fed = 0; this.bases = []; }
  /** n amostras de -1 a 1; at: em que ponto da música, em ms, a última chegou. O microfone entrega aos trancos: vale a hora do meio. */
  listen(pcm, n, rate, at) {
    this.pitch ??= new Pitch(rate);
    this.fed += n * 1000 / rate;
    this.bases.push(at - this.fed);
    if (this.bases.length > BASES) this.bases.shift();
    const base = [...this.bases].sort((a, b) => a - b)[this.bases.length >> 1] - this.lag;
    this.pitch.feed(pcm, n, (ms, note, db) => this.hear(base + ms, note, db));
  }
  /** Uma leitura da voz no ponto ms da música, com o atraso já descontado. */
  hear(ms, note, db) {
    if (ms <= this.heard) return;
    const l = this.notes, dt = Math.min(20, ms - this.heard);
    if (db < this.least) note = NaN;
    this.heard = ms;
    while (this.near + 1 < l.length && l[this.near + 1].ms - ms < ms - l[this.near].end) this.near++;
    let good = false;
    const fits = n => (n.tall ? Math.abs(off(note, n.tall)) <= this.wide : db >= TALK), inside = l.find((n, k) => k >= this.i && ms >= n.ms && ms < n.end && fits(n));
    for (let k = this.i; k < l.length && l[k].ms - EDGE <= ms; k++) {
      const n = l[k];
      if (inside ? n !== inside : ms > n.end + EDGE || !fits(n)) continue;       // a folga é de quem entra cedo ou tarde: a vizinha bem cantada não vale por esta
      good = true; n.tuned += dt;
      const a = Math.max(n.ms, ms - dt), b = Math.min(n.end, ms), last = n.lit[n.lit.length - 1];
      if (b > a) { if (last && a - last[1] < 25) last[1] = b; else n.lit.push([a, b]); }
    }
    const to = l[this.near]?.tall;
    this.trail.push([ms, to ? to + off(note, to) : NaN, good]);
    while (this.trail[0][0] < ms - KEEP) this.trail.shift();
  }
  /** Julga o que já passou e conta em play (Play). all: acabou a música, julga o resto com o que se ouviu. */
  step(now, play, all = false) {
    const l = this.notes, out = [], t = Math.floor(now);
    for (; this.i < l.length; this.i++) {
      const n = l[this.i], long = n.end - n.ms;
      if (!all && this.heard < n.end + EDGE && now < n.end + this.lag + LATE) break;
      n.st = n.tuned >= long * NEED[this.diff] ? 1 : 2;
      play.notes[this.i].worth = 1 + Math.floor(Math.min(n.tuned, long) / WORTH);      // afinado por mais tempo, mais ouro
      out.push(t, n.st === 1 ? HIT : MISS, this.i);
    }
    if (play.spOn && play.sp <= 0) out.push(t, DARK, 0);
    play.replay(t, [...out, t, -1, 0], 0);                  // -1: só faz o tempo andar
  }
  /** Cantoria: ninguém julga. Cada trecho acende com a hora, e a partida só anda. */
  guide(now, play) {
    const l = this.notes, t = Math.floor(now);
    for (let k = this.i; k < l.length && l[k].ms < now; k++) l[k].lit = [[l[k].ms, Math.min(l[k].end, now)]];
    while (this.i < l.length && l[this.i].end <= now) this.i++;
    play.replay(t, [t, -1, 0], 0);
  }
  /** Canta sozinho, na nota: o robô. */
  robot(now) { for (let ms = Math.max(this.heard + 10, now - 200); ms <= now; ms += 10) { this.hear(ms, this.notes.find(n => n.end > ms)?.tall || 60, -20); } }
}

/** Por onde a tela anda: da nota mais grave à mais aguda da música, com folga, e uma oitava pelo menos. */
export function range(melody) {
  const l = melody.map(n => n[2]).filter(v => v).sort((a, b) => a - b), out = Math.floor(l.length / 50);      // sem as pontas: uma nota perdida não encolhe as outras
  let lo = (l[out] ?? 60) - 2, hi = (l[l.length - 1 - out] ?? 60) + 2;
  if (hi - lo < 14) { const c = (hi + lo) / 2; lo = c - 7; hi = c + 7; }
  return [lo, hi];
}
