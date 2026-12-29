// O segundo gerador de mapas (#159), para comparar com o de sempre. Ouve as mesmas provas de ear.js, mas escolhe de outro jeito: o que a banda bate junto entra no mapa, acorde vira dupla,
// a nota segura não atravessa o auge, o fim da música é tocado, e as pistas poupam o polegar. O porquê de cada regra, com as medidas: docs/mapas.md.
import { RES, percentile, smooth, timeAt } from './transcribe.js';
import { FINE, LOW, STEP } from './riff.js';

export const MAKER = 2;                                     // o número dele em listen (ear.js) e na ficha da música; sem número, é o de sempre
const BLOW = 1.55, KNELL = 1.2, FULL = 0.6;                 // golpe da banda, em vezes o ataque de costume em volta: no meio da música, e no fim ou na corda segura; e o quanto a música tem de estar cheia (power), de 0 a 1
const TAIL = 0.15, ROOM = 0.95;                             // menor volume do instrumento para receber nota; folga nas distâncias, porque a batida não é um relógio
const HOLD = [2600, 1000], NEAR = [230, 150], LAST = 6;     // em ms, da música calma à cheia: quanto uma nota pode atravessar sem nada, e a menor distância de um golpe às vizinhas; e as batidas do fim em que todo golpe vira nota

const mix = ([a, z], v) => a + (z - a) * v;
/** Põe em on, nas casas de origem, as notas que faltam: os golpes da banda enquanto o instrumento soa. Devolve blow: a força do golpe em cada casa de origem; e full(casa): o quanto a música está cheia ali. */
export function pick({ on, rate, root, times, led, mean, ms, slots, frame, vol, loud, wall }, { hits, at }) {
  const sounds = q => vol[Math.min(vol.length - 1, frame(q * STEP) + 4)] > TAIL * loud;
  let end = slots - 1;
  while (end > 0 && !sounds(end)) end--;
  const tail = Math.max(1, (end >> 2) + 1 - LAST);          // o fim da música toca o que é só dele: deixa de copiar os trechos que ele repete
  for (let b = tail; b < root.length; b++) if (root[b] !== b) {
    const r = root[b];
    for (let k = 0; k < 4; k++) { on[b * 4 + k] = on[r * 4 + k]; rate[b * 4 + k] = rate[r * 4 + k]; }
    times[r] = times[r].filter(x => x !== b); times[b] = [b]; led[b] = led[r]; root[b] = b;
  }
  const raw = Float64Array.from({ length: slots }, (_, q) => { const t = frame(q * STEP); let v = 0; for (let k = Math.max(0, t - 3); k <= t + 3; k++) v = Math.max(v, hits[k] || 0); return v; }), usual = smooth(raw, 65), floor = percentile(raw, 50) * 0.5;
  const rel = raw.map((v, q) => v / Math.max(usual[q], floor, 1e-9)), src = q => root[q >> 2] * 4 + (q & 3), blow = Float64Array.from({ length: slots }, (_, q) => (src(q) === q ? mean(rel, q) : 0));
  const time = q => timeAt(ms, q * STEP), full = q => at[Math.min(at.length - 1, q >> 2)] || 0, is = q => on[src(q)];
  const all = o => times[o >> 2].map(b => b * 4 + (o & 3)), sides = q => { let a = q - 1, z = q + 1; while (a > 0 && !is(a)) a--; while (z < slots && !is(z)) z++; return [a, z]; };
  // O que se repete sai igual: o golpe só entra se couber em todas as vezes, e se fizer falta em quase todas
  const fits = (o, need) => { let miss = 0; const list = all(o); return list.every(q => { const [a, z] = sides(q), gap = mix(NEAR, full(q)) * ROOM; miss += need(q, a, z); return (a < 1 || time(q) - time(a) >= gap) && (z >= slots || time(z) - time(q) >= gap); }) && miss * 3 >= list.length * 2; };
  const add = (from, to, least, need) => {                  // entre from e to, do golpe mais forte ao mais fraco, enquanto couberem
    for (;;) {
      let best = -1, top = 0;
      for (let q = from; q < to; q++) {
        const o = src(q), v = blow[o] * (q & 3 ? q & 1 ? 0.75 : 0.95 : 1.1);
        if (!on[o] && v > top && blow[o] >= least && sounds(q) && fits(o, need)) { top = v; best = o; }
      }
      if (best < 0) return;
      on[best] = 1;
    }
  };
  const long = (q, a, z) => !led[root[q >> 2]] && a > 0 && time(z) - time(a) > mix(HOLD, full(q)) * ROOM && full(q) >= FULL;
  if (wall) add(4, slots, BLOW, (q, a, z) => long(q, a, z) && !!wall[src(q)]);
  add(4, slots, KNELL, (q, a, z) => long(q, a, z) && (q - a) % 8 === 0);      // corda que só soa: um toque novo de duas em duas batidas, e ela continua longa
  add(tail * 4, Math.min(slots, end + 1), KNELL, () => true);
  return { blow, full };
}

const PAIR = { ring: 0.5, blow: 0.35, full: 0.3, beat: 0.15 }, WANT = 0.25, TIGHT = 140;      // o que pede dupla num acorde: soar mais de uma batida, golpe da banda, música cheia, cabeça do tempo; o que basta; e, em ms, a corrida em que não cabe
const STACK = { bias: -1.46, tall: -1.15, at: [[0.5, 0.77], [1.5, 0.56], [2.5, -0.62], [3.5, -0.3], [4.5, 0.61], [7.5, 0.75]].map(([h, w]) => [Math.round(12 * FINE * Math.log2(h)), w]) }, SURE = 1;
/** Acorde no meio do que ear.js chama de solo: som onde uma nota só não teria. Pesos tirados das bandas com resposta conhecida; acima de SURE, 1 em 40 está errado. */
function stack(p) {
  const b = (p.tall - LOW) * FINE, n = p.lens.length;
  return STACK.at.reduce((v, [j, w]) => v + w * Math.max(-1, Math.min(2, (p.look[b + j] ?? 0) / n)), STACK.bias + STACK.tall * (p.tall - 60) / 12);
}
/** Duplas nos acordes, também nos que passaram por solo; no auge, no golpe em que a distorção esconde a quinta. Nunca no baixo. */
export function dress(notes, ms, { full }, key) {
  const at = notes.map(x => timeAt(ms, x.q));
  notes.forEach((x, i) => {
    const q = x.q / STEP, near = Math.min(at[i] - (at[i - 1] ?? -1e9), (at[i + 1] ?? 1e9) - at[i]), { p } = x;
    const v = (x.len >= RES ? PAIR.ring : 0) + PAIR.blow * Math.max(0, Math.min(1.5, p.blow - 1)) + PAIR.full * full(q) + (q % 4 === 0 ? PAIR.beat : 0) - (near < TIGHT ? 0.5 : 0);
    x.both = key !== 'baixo' && (x.solo ? near >= TIGHT && stack(p) > SURE : p.chord ? v > WANT : p.thick && full(q) >= FULL && p.blow > 1.9 && near > 200);
  });
}

const SKIP = 175, HEAVY = 2.4;                              // ms em que um polegar só não pula bem de um botão a outro; e o quanto isso pesa contra seguir a melodia
const hard = gap => (gap < SKIP ? HEAVY * Math.min(1, (SKIP - gap) / 45 + 0.4) : 0);
/** As dificuldades: o Difícil aceita semicolcheia em andamento médio, e o Expert, tudo o que se ouve. Campos de LEVELS, em riff.js. */
export const STEPS = [
  { least: 600, quick: 600, run: 0, five: 3, four: 3, both: false }, { least: 300, quick: 300, run: 0, five: 4, four: 4, both: true },
  { least: 140, quick: 105, run: 4, five: 5, four: 4, both: true, hard }, { least: 85, quick: 70, run: 6, five: 5, four: 4, both: true, hard },
];
