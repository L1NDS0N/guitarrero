// O desenho das notas de ear.js: que trechos da música se repetem, por onde anda a linha do solo, em que pista cai cada nota
// e quais ficam em cada dificuldade. Trecho que volta é ouvido somado com as outras vezes e escrito uma vez só: sai igual sempre.
import { RATE, RES, timeAt } from './transcribe.js';

const WIN = 2048, HIGH = 117;
export const LOW = 33, FINE = 3;                            // três faixas por semitom, de 55 Hz a 7 kHz
export const SPAN = 512, TONES = (HIGH - LOW) * FINE + 1;   // um quadro a cada 23 ms
export const STEP = 48;                                     // a semicolcheia, em ticks

/** Quanto cada faixa se destaca das vizinhas, quadro a quadro: as cordas aparecem, o chiado da distorção some. from (par), to e at: só esses quadros, com pcm da amostra at em diante. */
export function tones(pcm, fft, from = 0, to = Math.floor(pcm.length / SPAN), at = 0) {
  const n = to - from, all = new Float32Array(n * TONES), re = new Float64Array(WIN), im = new Float64Array(WIN), mag = new Float64Array(WIN / 2 + 2), row = new Float64Array(TONES), wide = 15;
  const win = Float64Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN)), edge = Array.from({ length: TONES + 1 }, (_, j) => 440 * 2 ** ((LOW + (j - 0.5) / FINE - 69) / 12) * WIN / RATE);
  for (let t = 0; t < n; t += 2) {
    for (let i = 0; i < WIN; i++) { const a = (from + t) * SPAN - WIN / 2 + i - at; re[i] = (pcm[a] || 0) * win[i]; im[i] = (pcm[a + SPAN] || 0) * win[i]; }
    fft(re, im);
    for (let f = 0; f < 2 && t + f < n; f++) {
      for (let k = 1; k <= WIN / 2; k++) { const j = WIN - k, p = f ? im[k] + im[j] : re[k] + re[j], q = f ? re[j] - re[k] : im[k] - im[j]; mag[k] = Math.sqrt(p * p + q * q) / 2; }
      for (let j = 0; j < TONES; j++) {
        const mid = (edge[j] + edge[j + 1]) / 2, i = Math.floor(mid);
        let v = mag[i] + (mag[i + 1] - mag[i]) * (mid - i);
        for (let k = Math.ceil(edge[j]); k < edge[j + 1]; k++) v = Math.max(v, mag[k]);
        row[j] = Math.log(v + 0.01);
      }
      let sum = 0, m = 0;
      for (let j = -wide; j < TONES; j++) {
        if (j + wide < TONES) { sum += row[j + wide]; m++; }
        if (j - wide - 1 >= 0) { sum -= row[j - wide - 1]; m--; }
        if (j >= 0) all[(t + f) * TONES + j] = Math.max(-1, Math.min(2, row[j] - sum / m));
      }
    }
  }
  return { n, all };
}
const far = x => Math.round(12 * FINE * Math.log2(x)), series = list => list.map(h => [far(h), h ** -0.5]);
const PARTIALS = series([1, 2, 3, 4, 5, 6, 7, 8]), HALF = [0.5, 1.5, 2.5].map(far), THIRD = [2 / 3, 4 / 3, 5 / 3].map(far);

/* ------------------------------------------------ a linha do solo */

const A = 52, B = 93, K = B - A + 1;                        // alturas da linha (MIDI)
const LINE = 0.68, HOP = 0.5, OPEN = 3;                     // força mínima da linha; custo de mudar de altura; e de começar ou acabar
/** Altura da linha aguda que manda no som, por quadro; 0 onde não há. É o caminho mais forte pela música inteira. */
export function line({ n, all }) {
  const back = new Uint8Array(n * (K + 1)), out = new Uint8Array(n), now = new Float64Array(K);
  let was = new Float64Array(K + 1), next = new Float64Array(K + 1);
  for (let t = 0; t < n; t++) {
    const row = t * TONES;
    let top = 0;
    for (let i = 0; i < K; i++) {
      const b = row + (A + i - LOW) * FINE, end = row + TONES, mean = list => { let v = 0; for (const j of list) v += all[b + j]; return Math.max(0, v / list.length); };
      let v = 0, w = 0;
      for (const [j, g] of PARTIALS) { if (b + j >= end) break; v += g * all[b + j]; w += g; }
      now[i] = v / w - 0.35 * Math.max(mean(HALF), mean(THIRD)) - LINE;      // som entre as parciais: a nota é outra, mais grave
      if (was[i] > was[top]) top = i;
    }
    for (let i = 0; i < K; i++) {
      let v = was[i], f = i;
      if (was[top] - HOP > v) { v = was[top] - HOP; f = top; }
      for (const j of [i - 1, i + 1]) if (j >= 0 && j < K && was[j] - HOP * 0.6 > v) { v = was[j] - HOP * 0.6; f = j; }
      if (was[K] - OPEN > v) { v = was[K] - OPEN; f = K; }
      next[i] = v + now[i]; back[t * (K + 1) + i] = f;
    }
    const shut = was[top] - OPEN > was[K];
    next[K] = shut ? was[top] - OPEN : was[K]; back[t * (K + 1) + K] = shut ? top : K;
    [was, next] = [next, was];
  }
  let s = 0;
  for (let i = 1; i <= K; i++) if (was[i] > was[s]) s = i;
  for (let t = n - 1; t >= 0; t--) { out[t] = s === K ? 0 : A + s; s = back[t * (K + 1) + s]; }
  return out;
}

const CHORD = series([1, 1.5, 2, 3, 4, 4.5, 5, 6, 7.5, 8, 9]);
/** Batidas de solo: aquelas em que a linha aguda ganha do acorde grave que também a explicaria. edges: quadro em que cada batida começa. */
export function solos({ all }, high, edges) {
  const good = high.map((m, t) => {
    if (!m) return 0;
    const best = (n, list) => { let v = 0, w = 0; for (const [j, g] of list) { const k = (n - LOW) * FINE + j; if (k >= TONES) break; v += g * all[t * TONES + k]; w += g; } return v / w; }, own = best(m, PARTIALS) - 0.25;
    for (let n = 34; n <= Math.min(57, m - 7); n++) if (best(n, CHORD) > own) return 0;
    return 1;
  }), n = edges.length - 1, near = Array.from({ length: n }, (_, b) => { const a = edges[Math.max(0, b - 2)], z = Math.min(high.length, edges[Math.min(n, b + 3)]); let v = 0; for (let t = a; t < z; t++) v += good[t]; return v > (z - a) * 0.5; });
  for (const on of [false, true]) for (let a = 0, b; a < n; a = b) {      // nem buraco de menos de quatro batidas nem solo de menos de oito: nota aguda no meio do riff ainda é riff
    for (b = a; b < n && near[b] === near[a]; b++);
    if (near[a] === on && b - a < (on ? 8 : 4) && (on || a && b < n)) near.fill(!on, a, b);
  }
  return near;
}
const NEW = 0.9;                                          // quanto a altura nova precisa crescer para ser nota
/** Quadros em que a linha do solo muda de altura e fica. Balanço de um tom que volta logo é vibrato, não é nota. */
export function turns({ all }, high) {
  const runs = [], out = [];
  for (let t = 0, e; t < high.length; t = e) { for (e = t; e < high.length && high[e] === high[t]; e++); runs.push({ t, m: high[t], n: e - t }); }
  const loud = (t, m) => { let v = 0; for (const j of [0, far(2), far(3)]) v += all[t * TONES + (m - LOW) * FINE + j] / 3; return v; };      // a altura m já soava no quadro t?
  let own = 0;
  runs.forEach((r, i) => {
    if (!r.m) { own = 0; return; }
    const next = runs[i + 1];
    if (r.n < 3 || r.m === own) return;                     // escorregão, ou a mesma altura de antes
    if (own && Math.abs(r.m - own) <= 2 && next?.m === own && r.n < 7) return;
    if (r.t > 4 && (loud(r.t + 1, r.m) + loud(r.t + 2, r.m) - loud(r.t - 3, r.m) - loud(r.t - 4, r.m)) / 2 < NEW) return;
    out.push(r.t); own = r.m;
  });
  return out;
}

/* ------------------------------------------------ trechos que se repetem */

const LIKE = 0.25, SUNG = 0.6;                               // semelhança que conta como repetição; e, no solo, parte da melodia que tem de ser a mesma
const PLAIN = 0.6;                                          // desconto de quem se parece também com as vizinhas: é só o mesmo acorde soando
const JUMP = 1.1, CUT = 0.5, KIN = 2;                       // custo de achar outra origem, e de deixar de repetir; menor distância, em batidas
const OTHER = -0.25, APART = 2;                             // batida tão diferente assim é variação de verdade, mesmo no meio de um trecho que volta; e o custo de a chamar de repetição
const MIXED = 0.5, ALIKE = 0.4;                             // desconto quando só uma das duas é solo; e entre duas de solo, quando o som é igual mas a melodia achada não
/** Para cada batida, a primeira batida da música que toca a mesma coisa (ela mesma, se é novidade): o caminho mais barato pela música inteira.
 *  looks: as medidas de cada batida, em grupos; solo: as batidas de solo; sung: a melodia do solo em cada uma. */
export function twins(looks, solo, sung) {
  const n = looks.length, unit = looks[0].map((_, g) => {   // cada grupo sem a média da música e com tamanho 1
    const size = looks[0][g].length, mean = new Float64Array(size);
    for (const l of looks) for (let i = 0; i < size; i++) mean[i] += l[g][i] / n;
    return looks.map(l => { const v = Float32Array.from(l[g], (x, i) => x - mean[i]); let s = 1e-9; for (const x of v) s += x * x; s = Math.sqrt(s); return v.map(x => x / s); });
  });
  const back = Array.from({ length: n }, (_, i) => new Int32Array(i + 1)), from = new Int32Array(n), likes = [];      // estado j < i: a batida i repete a j; estado i: novidade
  let was = Float64Array.of(0);
  for (let i = 1; i < n; i++) {
    const now = new Float64Array(i + 1);
    let top = 0;
    for (let j = 1; j < was.length; j++) if (was[j] > was[top]) top = j;
    const fresh = was[i - 1];
    if (was[top] - CUT > fresh) { now[i] = was[top] - CUT; back[i][i] = top; } else { now[i] = fresh; back[i][i] = i - 1; }
    const own = likes[i] = new Float32Array(i), same = new Float64Array(i);                       // semelhança com cada batida de antes
    for (const u of unit) for (let j = 0; j < i; j++) { const a = u[i], b = u[j]; let v = 0; for (let k = 0; k < a.length; k++) v += a[k] * b[k]; same[j] += v / unit.length; }
    for (let j = 0; j < i; j++) {
      if (i - j < KIN) { now[j] = -1e9; continue; }
      let like = same[j] - Math.max(0, (same[Math.max(0, j - 1)] + same[j + 1]) / 2) * PLAIN - LIKE;      // parecida também com as vizinhas dela: é só o mesmo acorde
      const other = like < OTHER;
      if (solo[i] !== solo[j]) like -= MIXED;
      else if (solo[i]) { let v = 0; for (let k = 0; k < sung[i].length; k++) v += sung[i][k] === sung[j][k] ? 1 / sung[i].length : 0; like = Math.max(v - SUNG, like - ALIKE); }
      own[j] = like -= other ? APART : 0;
      let v = Math.max(was[top], fresh) - JUMP, f = was[top] >= fresh ? top : i - 1;
      if (j && j - 1 < i - 1 && was[j - 1] > v) { v = was[j - 1]; f = j - 1; }
      now[j] = v + like; back[i][j] = f;
    }
    was = now;
  }
  let s = 0;
  for (let j = 1; j < was.length; j++) if (was[j] > was[s]) s = j;
  for (let i = n - 1; i >= 0; i--) { from[i] = s; s = back[i][s]; }
  const first = () => { for (let i = 0; i < n; i++) from[i] = from[from[i]]; };      // a origem da origem: todas apontam para a primeira vez
  first();
  const join = (i, j) => { if (from[i] === i && j >= 0 && likes[i]?.[j] > 0) from[i] = from[j]; };      // batida solta junto de um trecho que volta: quem ele repetia era outro, mas ela pode ser igual à da primeira vez
  for (let i = 1; i < n; i++) if (from[i - 1] !== i - 1) join(i, from[i - 1] + 1);
  for (let i = n - 2; i > 0; i--) if (from[i + 1] !== i + 1) join(i, from[i + 1] - 1);
  first();
  return [...from];
}

/* ------------------------------------------------ altura, acorde e pista */

const FIFTH = [1, 1.5, 2, 3, 4, 4.5, 6, 7.5].map(h => [far(h), 1]), ODD = [1.5, 4.5, 7.5].map(far), DEEP = [0.5, 2.5, 3.5].map(far);
/** look: quanto cada faixa se destaca, em média, enquanto a nota soa. Devolve a altura (MIDI), se é acorde (a quinta também soa, ou o meio-tom que a distorção cria) e a certeza. */
export function heard(look, low, high) {
  const at = (b, list) => { let v = 0, m = 0; for (const j of list) if (b + j >= 0 && b + j < TONES) { v += look[b + j]; m++; } return m ? v / m : 0; }, score = [];
  let most = -Infinity;
  for (let m = low; m <= high; m++) {
    const b = (m - LOW) * FINE;
    let v = 0, w = 0;
    for (const [j, g] of PARTIALS) { if (b + j >= TONES) break; v += g * look[b + j]; w += g; }
    score.push(v / w - 0.35 * Math.max(at(b, HALF), at(b, THIRD), 0));
    most = Math.max(most, score[m - low]);
  }
  const tall = low + score.indexOf(most), b = (tall - LOW) * FINE;
  return { tall, chord: at(b, ODD) > 0.25 || at(b, DEEP) > 0.4, sure: most };
}

const PLUCK = [0.055, 0.075], RISE = 0.25, TALL = 0.06, MANY = 0.2;      // s antes e depois do ataque; quanto do som é novo; o menor pico que conta; e o peso de quantas parciais subiram
/** Quantas cordas o ataque da amostra at pôs para soar juntas (#250). No acorde batido, o que sobe não cabe na série de uma nota só; no dedilhado as outras cordas também soam, mas já vinham soando. */
export function stir(pcm, fft, at) {
  const J = TONES, re = new Float64Array(WIN), im = new Float64Array(WIN), a = at + Math.round(PLUCK[1] * RATE) - WIN / 2, b = at - Math.round(PLUCK[0] * RATE) - WIN / 2;
  for (let i = 0; i < WIN; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN); re[i] = (pcm[a + i] || 0) * w; im[i] = (pcm[b + i] || 0) * w; }
  fft(re, im);
  const now = new Float64Array(J), was = new Float64Array(J), mag = (k, f) => { const j = WIN - k, p = f ? im[k] + im[j] : re[k] + re[j], q = f ? re[j] - re[k] : im[k] - im[j]; return Math.sqrt(p * p + q * q) / 2; }, edge = j => 440 * 2 ** ((LOW + (j - 0.5) / FINE - 69) / 12) * WIN / RATE;
  let top = 0;
  for (let j = 0; j < J; j++) for (const [v, f] of [[now, 0], [was, 1]]) {
    const lo = edge(j), hi = edge(j + 1), mid = (lo + hi) / 2, i = Math.floor(mid);
    v[j] = mag(i, f) + (mag(i + 1, f) - mag(i, f)) * (mid - i);
    for (let k = Math.ceil(lo); k < hi; k++) v[j] = Math.max(v[j], mag(k, f));
    if (!f) top = Math.max(top, v[j]);
  }
  const up = [], fresh = now.map((v, j) => Math.max(0, v - Math.max(was[j - 1] || 0, was[j], was[j + 1] || 0)));
  for (let j = 2; j < J - 2; j++) if (now[j] >= now[j - 1] && now[j] > now[j + 1] && now[j] > top * TALL && now[j] > 1.5 * Math.min(now[j - 2], now[j + 2]) && fresh[j] > RISE * now[j]) up.push([j, Math.sqrt(fresh[j])]);
  let all = 0, best = 0;
  for (const [, v] of up) all += v;
  for (let r = 0; r < J - 12 * FINE; r++) if (fresh[r] >= 0.02 * top) {
    let v = 0;
    for (const [j, e] of up) { const h = 2 ** ((j - r) / (12 * FINE)), n = Math.round(h); if (n && Math.abs(12 * FINE * Math.log2(h / n)) <= 1.01) v += e; }
    best = Math.max(best, v);
  }
  return (all ? 1 - best / all : 0) + MANY * Math.log2((up.length + 1) / 8);
}

/** Pista de cada nota, de 0 a width - 1: sobe quando a melodia sobe, desce quando ela desce, fica quando a nota se repete.
 *  notes: { q, tall }, na ordem. before: a pista da nota anterior à primeira, se houver. hard(a, b): quanto pesa ao polegar pular de um botão a outro do mesmo lado entre essas duas notas. */
function track(notes, width, before, hard) {
  if (!notes.length) return [];
  const n = notes.length, half = width + 1 >> 1, back = [], place = notes.map(({ q, tall }, i) => {       // lugar da altura entre as que tocam por perto
    const near = new Set();
    for (let j = i; j >= 0 && notes[j].q > q - RES * 8; j--) near.add(notes[j].tall);
    for (let j = i; j < n && notes[j].q < q + RES * 8; j++) near.add(notes[j].tall);
    const list = [...near].sort((a, b) => a - b);
    return list.length < 2 ? (width - 1) / 2 : list.indexOf(tall) * (width - 1) / (list.length - 1);
  });
  let was = null;
  for (let i = 0; i < n; i++) {
    const now = [], from = [], up = i ? notes[i].tall - notes[i - 1].tall : 0, near = i && notes[i].q - notes[i - 1].q <= RES * 2 ? 1 : 0.3, want = Math.sign(up) * (Math.abs(up) < 5 ? 1 : Math.abs(up) < 9 ? 2 : 3), heavy = i && hard ? hard(notes[i - 1], notes[i]) : 0;
    for (let l = 0; l < width; l++) {
      let best = i ? Infinity : before === undefined ? 0 : Math.abs(l - before) * 0.1, f = 0;
      if (i) for (let k = 0; k < width; k++) {
        const step = l - k, c = was[k] + near * (Math.sign(step) !== Math.sign(want) ? 3 : Math.abs(step - want) * 0.7) + (heavy && step && k < half === l < half ? heavy : 0);
        if (c < best) { best = c; f = k; }
      }
      now.push(best + Math.abs(l - place[i]) * 0.35); from.push(f);
    }
    back.push(from); was = now;
  }
  const out = Array(n);
  let l = was.indexOf(Math.min(...was));
  for (let i = n - 1; i >= 0; i--) { out[i] = l; l = back[i][l]; }
  return out;
}

/* ------------------------------------------------ dificuldades */

// least: menor distância, em ms. quick: a mesma, quando a nota muda de altura; run: quantas dessas seguidas (no solo, quantas houver). five e four: pistas de 5 e de 4 que se usam
const LEVELS = [
  { least: 650, quick: 650, run: 0, five: 3, four: 3, both: false }, { least: 340, quick: 340, run: 0, five: 4, four: 4, both: true },
  { least: 170, quick: 115, run: 3, five: 5, four: 4, both: true }, { least: 95, quick: 80, run: 3, five: 5, four: 4, both: true },
];
const RANK = q => (q % RES === 0 ? 1 : q % (RES / 2) === 0 ? 0.5 : 0);
/** As quatro dificuldades. A nota que fica, fica em todas as voltas do trecho; a que sai, sai de todas. Uma lista de [tick, duração, máscara de 5 pistas, máscara de 4] cada. ladder: outra escada de dificuldades, com hard de track (cura.js). */
/** As pistas de uma nota: duas com uma no meio, ou três e quatro seguidas. */
const spread = (l, n, width) => { if (n < 3) return 1 << l | (n > 1 ? 1 << (l + 2 < width ? l + 2 : l - 2) : 0); const k = Math.min(n, width); return (1 << k) - 1 << Math.min(l, width - k); };
export const levels = (all, ms, ladder = LEVELS) => ladder.map(({ least, quick, run, five, four, both, hard }) => {
  const slides = least < 300, notes = all.filter(x => (slides || !x.p.added) && !(least > 100 && x.p.extra > 1));      // no Fácil e no Médio não há slide: a chegada que ele criou não entra. E o ataque mais fraco da banda é só do Expert
  const worth = new Map(), times = new Map(), out = new Set();      // out: as que saem de todas as vezes, porque numa delas não cabem
  notes.forEach((x, i) => {
    times.set(x.p, (times.get(x.p) ?? 0) + 1);
    if (!worth.has(x.p)) worth.set(x.p, RANK(x.q) + (x.both ? 0.5 : 0) + (slides && x.p.slid ? 1 : 0) + (i && notes[i - 1].tall !== x.tall ? 0.6 : 0) + Math.max(-1, Math.min(1, x.p.proof / 4)));
  });
  let kept, done = false;
  while (!done) {                                           // de novo até ninguém mais sair: a que não cabe numa volta sai também das voltas de antes
    kept = []; done = true;
    let fast = 0;
    for (const x of notes) {
      const gap = y => (y ? timeAt(ms, x.q) - timeAt(ms, y.q) : Infinity);
      for (;;) {
        const was = kept[kept.length - 1], near = gap(was) < least - 1;
        if (out.has(x.p)) break;
        if (!near || gap(was) >= quick - 1 && was.tall !== x.tall && (x.solo || fast < run)) { fast = near ? fast + 1 : 0; kept.push(x); break; }
        const a = times.get(was.p) > 1, b = times.get(x.p) > 1;      // a do trecho que volta fica no lugar da que só toca uma vez; senão, a que vale mais, se couber
        done = false;
        if (a === b ? worth.get(x.p) > worth.get(was.p) + 0.4 && gap(kept[kept.length - 2]) >= least - 1 : b) { out.add(was.p); kept.pop(); fast = 0; } else out.add(x.p);
      }
    }
  }
  const lay = width => {                                    // pistas: escritas na primeira vez, copiadas nas outras
    const at = new Map();
    for (let a = 0, b; a < kept.length; a = b) {
      for (b = a; b < kept.length && at.has(kept[b].p) === at.has(kept[a].p) && (b === a || !kept.slice(a, b).some(x => x.p === kept[b].p)); b++);
      if (!at.has(kept[a].p)) { const list = kept.slice(a, b); track(list, width, at.get(kept[a - 1]?.p), hard && ((x, y) => hard(timeAt(ms, y.q) - timeAt(ms, x.q)))).forEach((l, i) => at.set(list[i].p, l)); }
    }
    return kept.map(x => { const l = at.get(x.p); return spread(l, both && x.both ? Math.max(2, Math.min(x.wide ?? 2, least < 100 ? 4 : least < 300 ? 3 : 2)) : 1, width); });
  }, wide = lay(five), narrow = five === four ? wide : lay(four);
  return kept.map((x, i) => [x.q, x.len, wide[i], narrow[i]]);
});
