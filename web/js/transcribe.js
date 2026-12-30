// Escuta uma gravação e cria as notas das quatro dificuldades. É tools/pipeline/mp3_transpiler.py e chart_reducer.py
// no navegador; Transcriber.java dá o mesmo resultado (conferido em tests/android_test.sh).
import { harmony, changes } from './harmony.js';

export const RATE = 22050;
export const GEN = 8;                                     // número do gerador, igual em Transcriber.java: 1 ouve a banda toda junta (este arquivo), 2 separa os instrumentos antes (ear.js), 3 escreve igual o que se repete e segue o solo (riff.js), 4 marca os solos de guitarra e de voz (moments), 5 acha a volta do riff também com agudas por cima e respeita o fim trocado (#137), 6 marca slides, bends e ligadas (moves.js, #152), 7 acompanha a força da música (power e fill) e o andamento que muda (#171), 8 escreve o violão batido em duplas ou mais e o slide de acorde em dupla (#250). Mudou o mapa que sai, some 1, e o Estúdio oferece refazer
export const RES = 192;                                     // partes de uma batida
const HOP = 256, WIN = 1024, FPS = RATE / HOP, LO = 5, HI = 120, BINS = HI - LO;
const STILL = 0.27, HOLD = 2;                               // acorde parado: menos de 27% de som novo, por dois segundos
const TONE = 0.08, LEFT = 0.2, NEAR = 344;                  // nota: parte do ataque que é som afinado, e quanto sobra dele perto do comum em 4 s
const EDGES = [4, 5, 6, 7, 8, 9, 11, 12, 14, 17, 20, 23, 28, 32, 38, 45, 52, 62, 72, 85, 100, 117, 138, 162, 190];     // limites das faixas, de 86 Hz a 4 kHz

/* ------------------------------------------------ som */

export function spectrum(pcm, step) {
  const n = Math.floor((pcm.length + WIN / 2) / HOP), sum = new Float64Array(n), wide = new Float64Array(n), high = new Float64Array(n), flux = new Float64Array(n), low = new Float32Array(n * BINS);
  const win = new Float64Array(WIN), rev = new Uint16Array(WIN), co = new Float64Array(WIN / 2), si = new Float64Array(WIN / 2);
  for (let i = 0; i < WIN; i++) { win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1)); rev[i] = rev[i >> 1] >> 1 | (i & 1 ? WIN / 2 : 0); }
  for (let i = 0; i < WIN / 2; i++) { co[i] = Math.cos(2 * Math.PI * i / WIN); si[i] = -Math.sin(2 * Math.PI * i / WIN); }
  let peak = 1e-9;
  for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  const re = new Float64Array(WIN), im = new Float64Array(WIN), mag = new Float64Array(WIN / 2 + 1), log = new Float64Array(190), old = new Float64Array(190);
  const B = EDGES.length - 1, now = new Float64Array(B), was = [new Float64Array(B), new Float64Array(B)];      // faixas deste quadro e dos dois anteriores
  for (let t = 0; t < n; t += 2) {                          // dois quadros por transformada: um na parte real, outro na imaginária
    for (let i = 0; i < WIN; i++) {
      const a = t * HOP - WIN / 2 + i, b = a + HOP, r = rev[i];
      re[r] = a >= 0 && a < pcm.length ? pcm[a] / peak * win[i] : 0;
      im[r] = b >= 0 && b < pcm.length ? pcm[b] / peak * win[i] : 0;
    }
    for (let size = 2; size <= WIN; size *= 2) {
      const half = size / 2, by = WIN / size;
      for (let s = 0; s < WIN; s += size) for (let k = 0; k < half; k++) {
        const p = s + k, q = p + half, wr = co[k * by], wi = si[k * by], xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr;
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
      }
    }
    for (let f = 0; f < 2 && t + f < n; f++) {
      const at = t + f;
      let all = 0, up = 0, rise = 0, top = 0;
      for (let k = 0; k <= WIN / 2; k++) {
        const j = (WIN - k) % WIN, a = f ? im[k] + im[j] : re[k] + re[j], b = f ? re[j] - re[k] : im[k] - im[j], m = Math.sqrt(a * a + b * b) / 2;
        mag[k] = m;
        all += m;
        if (k >= 190) top += m;
        if (k >= 4 && k < 190) { log[k] = Math.log(1 + m * 10); if (at) up += Math.max(0, log[k] - old[k]); old[k] = log[k]; }
      }
      for (let k = 0; k < BINS; k++) low[at * BINS + k] = mag[k + LO];
      for (let b = 0; b < B; b++) {
        let x = 0;
        for (let k = EDGES[b]; k < EDGES[b + 1]; k++) x += mag[k];
        now[b] = Math.log(1 + x * 10);
        const w = was[at & 1];                              // o de dois quadros atrás; a faixa vizinha entra por causa do vibrato
        rise += Math.max(0, now[b] - Math.max(w[b], b ? w[b - 1] : 0, b + 1 < B ? w[b + 1] : 0));
      }
      was[at & 1].set(now);
      sum[at] = all; high[at] = top; flux[at] = up; wide[at] = at > 1 ? rise : 0;
    }
    if (t % 512 === 0) step(0.9 * t / n);
  }
  return { n, sum, high, flux, wide, low };
}

export function smooth(v, n) {
  n = Math.min(n, v.length);
  const out = new Float64Array(v.length), acc = new Float64Array(v.length + 1), left = n >> 1;
  for (let i = 0; i < v.length; i++) acc[i + 1] = acc[i] + v[i];
  for (let i = 0; i < v.length; i++) out[i] = (acc[Math.min(v.length, i - left + n)] - acc[Math.max(0, i - left)]) / n;
  return out;
}
export function percentile(v, p) {
  const s = new Float64Array(v).sort(), at = (s.length - 1) * p / 100, i = Math.floor(at);
  return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (at - i);
}

function even(v) {                                          // alisa e tira o volume da música da conta
  v = smooth(v, 3);
  let top = 0;
  for (const x of v) top = Math.max(top, x);
  const wide = smooth(v, Math.floor(FPS * 8));
  return v.map((x, i) => x / (wide[i] + 1e-3 * top + 1e-9));
}

// Trechos em que nada novo começa: acorde parado ou sumindo. Compara os 140 ms depois com os 140 ms antes; sem isto, o tremor
// do próprio acorde vira nota, porque even() se ajusta ao trecho.
function held(s) {
  const W = 12, was = new Float64Array(BINS), now = new Float64Array(BINS), out = new Uint8Array(s.n);
  let from = 0, a = -1, b = -1;
  for (let t = 0; t <= s.n; t++) {
    let up = 0, all = 0;
    if (t < s.n) for (let k = 0; k < BINS; k++) {
      if (t < s.n - W) now[k] += s.low[(t + W) * BINS + k];
      now[k] = Math.max(0, now[k] - s.low[t * BINS + k]);
      if (t) was[k] += s.low[(t - 1) * BINS + k];
      if (t > W) was[k] = Math.max(0, was[k] - s.low[(t - W - 1) * BINS + k]);
      up += Math.max(0, now[k] - was[k]);
      all += now[k];
    }
    if (t < s.n && up < STILL * all + 1e-6) continue;
    if (t - from >= FPS * HOLD) {
      if (a < 0 || from - b >= FPS) a = from;               // um solavanco no meio não divide o trecho
      b = t;
      out.fill(1, a, b);
    }
    from = t + 1;
  }
  return out;
}

// Frequência por frequência (flux) ouve a nota delicada, mas ensurdece quando o som enche. Somado em faixas (wide), o chiado
// e a base sustentada se anulam, e aparecem os ataques que faltavam.
export function onsets(s) {
  const still = held(s);
  const flux = even(s.flux), wide = even(s.wide), near = smooth(s.sum, Math.floor(FPS * 8)), least = 0.004 * percentile(s.sum, 95);
  const tops = f => {
    const floor = smooth(f, 25), out = [];
    for (let t = 0; t < s.n; t++) {
      if (still[t] || !(s.sum[t] > Math.max(0.03 * near[t], least) && f[t] > floor[t] * 1.25 + 0.25)) continue;     // silêncio se mede pelo volume do trecho
      let best = true;
      for (let k = Math.max(0, t - 4); k <= Math.min(s.n - 1, t + 4); k++) if (f[k] > f[t]) best = false;
      if (best) out.push(t);
    }
    return out;
  };
  const first = tops(flux), has = new Uint8Array(s.n + 11);
  for (const t of first) has.fill(1, t, t + 11);            // cinco quadros para cada lado
  const peaks = [...first, ...tops(wide).filter(t => !has[t + 5])].sort((a, b) => a - b);
  return { flux, hit: flux.map((x, i) => x + wide[i]), peaks, still };
}

/* ------------------------------------------------ andamento */

export const findBeats = flux => follow(flux, period(flux));
/** O tempo de uma batida, em quadros. */
export function period(flux) {
  const n = flux.length, f = new Float64Array(n);
  let mean = 0;
  for (const x of flux) mean += x / n;
  for (let i = 0; i < n; i++) f[i] = flux[i] - mean;
  const ac = lag => {
    if (lag >= n) return 0;
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += f[i] * f[i + lag];
    return s / (n - lag);
  };
  let period = 0, top = -Infinity;
  for (let lag = Math.floor(FPS * 60 / 200); lag <= Math.floor(FPS); lag++) {
    const v = (ac(lag) + ac(lag * 2) / 2 + ac(lag * 4) / 4) * Math.exp(-0.5 * (Math.log2(lag / (FPS / 2)) / 0.7) ** 2);
    if (v > top) { top = v; period = lag; }
  }
  return FPS * 60 / period < 95 ? period / 2 : period;      // balada ou meio tempo: a colcheia vira batida
}
function follow(flux, period) {                             // as batidas, uma a uma, por cima dos ataques
  const n = flux.length;
  const lo = Math.floor(period * 0.75), hi = Math.floor(period * 1.33), cost = [];
  for (let d = lo; d <= hi; d++) cost.push(-600 * Math.log(d / period) ** 2);
  const score = new Float64Array(n), back = new Int32Array(n).fill(-1);
  for (let t = 0; t < n; t++) {
    score[t] = flux[t];
    if (t <= hi) continue;
    let k = 0, best = -Infinity;
    for (let i = 0; i < cost.length; i++) { const c = score[t - lo - i] + cost[i]; if (c > best) { best = c; k = i; } }
    score[t] += best;
    back[t] = t - lo - k;
  }
  let t = n - hi;
  for (let i = n - hi; i < n; i++) if (score[i] > score[t]) t = i;
  const b = [];
  for (; t >= 0; t = back[t]) b.push(t);
  return refine(b.reverse());
}

export function refine(b) {                                        // tira o tremor de um quadro sem perder a variação real
  const k = 8;
  if (b.length < 2 * k + 1) return b;
  return b.map((_, i) => {
    let m = 0, x = 0, y = 0, xx = 0, xy = 0;
    for (let j = Math.max(0, i - k); j <= Math.min(b.length - 1, i + k); j++) { const d = j - i; m++; x += d; y += b[j]; xx += d * d; xy += d * b[j]; }
    return (y * xx - x * xy) / (m * xx - x * x);
  });
}

export function grid(b) {                                          // instante de cada batida em ms; a primeira fica no zero
  const gaps = b.slice(1).map((x, i) => x - b[i]), per = percentile(gaps, 50), first = [];
  for (let x = b[0] - per; x > -per / 2; x -= per) first.unshift(x);
  const ms = [...first, ...b].map(x => Math.max(0, x * 1000 / FPS));
  if (ms[0] > 1) ms.unshift(0);
  return ms;
}
export function timeAt(ms, tick) {
  const i = Math.floor(tick / RES), last = ms.length - 1;
  return i >= last ? ms[last] + (tick - last * RES) * 500 / RES : ms[i] + (ms[i + 1] - ms[i]) * (tick / RES - i);
}
export function tickAt(ms, x) {
  if (x >= ms[ms.length - 1]) return (ms.length - 1) * RES;
  let a = 0, b = ms.length - 1;
  while (b - a > 1) { const m = a + b >> 1; if (ms[m] <= x) a = m; else b = m; }
  return ms[b] > ms[a] ? (a + Math.max(0, x - ms[a]) / (ms[b] - ms[a])) * RES : a * RES;
}

/* ------------------------------------------------ notas: [tick, duração, máscara de 5 trilhas] */

// O que surgiu no ataque: peso de cada parcial (w), som que sobra (left) e que parte ele é (tone). Nota continua soando 100 ms depois;
// batida de bateria some logo e espalha chiado pelos agudos. A nota que cai junto com a batida fica: o que sobra é som de nota.
function attack(s, t) {
  const mean = (v, a, b, by, k) => { let x = 0; for (let i = a; i < b; i++) x += v[i * by + k]; return x / (b - a); }, w = new Float64Array(BINS);
  const a = Math.max(0, t - 4), b = Math.max(1, t - 1), [c, d] = t + 6 < s.n ? [t + 1, t + 6] : [t, t + 1], [e, f] = t + 13 < s.n ? [t + 6, t + 13] : [c, d];
  let all = 0, kept = 0;
  for (let k = 0; k < BINS; k++) {
    const old = mean(s.low, a, b, BINS, k), x = Math.max(0, mean(s.low, c, d, BINS, k) - old);
    w[k] = x * x;
    all += x;
    kept += Math.min(x, Math.max(0, mean(s.low, e, f, BINS, k) - old));
  }
  return { w, left: kept, tone: kept / (all + Math.max(0, mean(s.high, c, d, 1, 0) - mean(s.high, a, b, 1, 0)) + 1e-9) };
}
function notesOnly(at, fr, born) {                          // tira a bateria; acima de dois tempos vazios voltam as notas fracas; a batida, só na cabeça do tempo e acima de um compasso
  const last = at.length - 1;
  const note = i => born[i].tone > TONE && born[i].left > LEFT * percentile(born.filter((_, j) => Math.abs(fr[j] - fr[i]) <= NEAR).map(b => b.left), 50);
  let keep = at.map((_, i) => i).filter(note);
  for (const [room, fits] of [[2, i => born[i].tone > TONE], [4, i => at[i] % RES === 0]]) {
    const out = [];
    let a = -1;
    for (const b of [...keep, at.length]) {
      if (at[Math.min(b, last)] - at[Math.max(a, 0)] > RES * room) for (let i = a + 1; i < b; i++) if (fits(i)) out.push(i);
      if (b <= last) out.push(b);
      a = b;
    }
    keep = out;
  }
  return keep.length < 8 ? at.map((_, i) => i) : keep;      // só percussão: melhor a batida do que nada
}
// Quantas notas juntas em cada ataque: 3 nos fortes e cheios, 4 nos mais fortes da cabeça do compasso, 5 no fecho; zero é a regra comum.
// Depois de 4 compassos, no máximo uma por compasso.
function bigChords(at, force, born) {
  const spread = born.map(w => { let a = 0, b = 0; for (const x of w) { a += x; b += x * x; } return a * a / (b + 1e-12); });
  const third = percentile(force, 90), fourth = percentile(force, 97), half = percentile(force, 50), wide = percentile(spread, 50);
  let was = 0;
  return at.map((q, i) => {
    const last = i === at.length - 1, free = q >= RES * 16 && q - was >= RES * 4;
    if (last && force[i] >= half) return 5;
    if (!(free && q % RES === 0 && spread[i] > wide && force[i] > third)) return 0;
    was = q;
    return force[i] > fourth && q % (RES * 4) === 0 ? 4 : 3;
  });
}
function pitch(w) {                                         // altura (log2 Hz)
  let sum = 0, all = 0;
  for (let k = 0; k < BINS; k++) { sum += Math.log2((k + LO) * RATE / WIN) * w[k]; all += w[k]; }
  return all > 0 ? sum / all : 8;
}
function ring(s, w, a, end) {                               // quadros em que as parciais do ataque continuam soando: o resto da banda não segura a nota
  const own = new Float64Array(Math.max(0, end - a)), mean = (i, j) => { let x = 0; for (let k = i; k < j; k++) x += own[k]; return x / (j - i); };
  for (let i = 0; i < own.length; i++) for (let k = 0; k < BINS; k++) own[i] += s.low[(a + i) * BINS + k] * w[k];
  const first = mean(0, Math.min(3, own.length));
  let i = 0;
  while (i < own.length && mean(Math.max(0, i - 2), Math.min(own.length, i + 3)) >= 0.45 * first) i++;
  return i;
}

function expertOf(s, hit, peaks, ms, still) {
  const best = new Map();                                   // ataques -> semicolcheias; na mesma casa fica o mais forte
  for (const p of peaks) {
    const q = Math.round(tickAt(ms, p * 1000 / FPS) / 48) * 48;
    if (q >= RES && (!best.has(q) || hit[p] > hit[best.get(q)])) best.set(q, p);
  }
  const all = [...best.keys()].sort((a, b) => a - b);
  if (all.length < 8) return null;
  const sounds = all.map(q => attack(s, best.get(q))), keep = notesOnly(all, all.map(q => best.get(q)), sounds);
  let at = keep.map(i => all[i]);
  let fr = at.map(q => best.get(q)), born = keep.map(i => sounds[i].w), alt = born.map(pitch), force = fr.map(t => hit[t]), big = bigChords(at, force, born);
  const strong = percentile(force, 78), when = at.map(q => timeAt(ms, q)), clear = v => v.filter((_, i) => free[i]);       // 300 ms livres em volta da combinação: é o tempo de armar a mão
  const free = at.map((_, i) => big[i] || !big.some((b, j) => b && Math.abs(j - i) < 5 && Math.abs(when[j] - when[i]) < 300));
  [at, fr, born, alt, force, big] = [at, fr, born, alt, force, big].map(clear);
  let from = 0, to = 0;
  return at.map((q, i) => {
    const bar = Math.floor(q / (RES * 4));
    while (Math.floor(at[from] / (RES * 4)) < bar - 2) from++;
    while (to < at.length && Math.floor(at[to] / (RES * 4)) <= bar + 2) to++;
    let below = 0;                                          // posição na altura do trecho: quanto mais agudo, mais à direita
    for (let j = from; j < to; j++) if (alt[j] < alt[i]) below++;
    const lane = Math.min(4, Math.floor(below * 5 / (to - from))), alone = still[Math.min(s.n - 1, fr[i] + 24)];
    const gap = (i + 1 < at.length ? at[i + 1] : q + RES * (alone ? 16 : 2)) - q;
    let len = 0;
    if (gap >= RES) {                                       // sustenta enquanto a própria nota soa, no máximo um compasso; sozinha, quatro
      const span = Math.min(gap, RES * (alone ? 16 : 4)), end = Math.min(s.n - 1, Math.floor(timeAt(ms, q + span) * FPS / 1000));
      len = Math.floor(span * ring(s, born[i], fr[i] + 3, end) / Math.max(1, end - fr[i]) / 24) * 24 - 24;
      if (len < RES / 2) len = 0;
    }
    if (big[i]) return [q, len, (1 << big[i]) - 1 << Math.min(lane, 5 - big[i])];      // seguidas, a partir da pista da nota
    return [q, len, 1 << lane | (hit[fr[i]] > strong && q % RES === 0 ? 1 << (lane + 2 < 5 ? lane + 2 : lane - 2) : 0)];
  });
}

/* ------------------------------------------------ dificuldades (chart_reducer.py) */

const lanes = m => [0, 1, 2, 3, 4, 5].filter(l => m >> l & 1);

function reduce(expert, ms, minMs, width, chord) {
  const tol = RES / 12, kept = [];
  let last = null;
  const gapAt = tick => {
    const long = g => timeAt(ms, tick + g) - timeAt(ms, tick) >= minMs;
    return [48, 96, 192, 384].find(long) ?? 768;
  };
  expert.forEach((n, i) => {
    const gap = gapAt(n[0]), rest = n[0] % gap;
    if (last !== null && n[0] - last < gap - tol) return;
    if (Math.min(rest, gap - rest) > tol && expert.slice(i + 1, i + 9).some(m => m[0] % gap <= tol && m[0] - n[0] < gap - tol)) return;   // a da cabeça do tempo vem logo
    kept.push(n);
    last = n[0];
  });
  let big = -RES * 16;
  const masks = squeeze(kept.map(([t, , m], i) => {         // no Difícil, combinação de 3 é rara: uma a cada 4 compassos, e a do fecho
    const ls = lanes(m);
    if (chord < 3 || ls.length < 3) return m;
    if (t - big >= RES * 16 || i === kept.length - 1) { big = t; return m; }
    return 1 << ls[0] | 1 << ls[ls.length - 1];
  }), width, chord);
  return kept.map(([t, len], i) => [t, i + 1 < kept.length ? Math.min(len, Math.max(0, kept[i + 1][0] - t - RES / 8)) : len, masks[i]]);
}

/** Fácil, Médio e Difícil a partir do Expert. ms: instante de cada batida. */
export const easier = (expert, ms) => [reduce(expert, ms, 650, 3, 1), reduce(expert, ms, 340, 4, 2), reduce(expert, ms, 170, 5, 3)];

function squeeze(masks, width, chord = 2) {                 // menos trilhas com o mesmo desenho da melodia
  let was = null, now = null;
  return masks.map(mask => {
    const all = lanes(mask);
    if (chord > 2 && all.length > 2) {                      // combinação grande: seguidas, quantas couberem
      const n = Math.min(all.length, chord, width);
      was = all; now = null;
      return (1 << n) - 1 << Math.min(all[0], width - n);
    }
    const ls = chord === 1 || all.length === 1 ? [all[0]] : [all[0], all[all.length - 1]];
    let dst = ls.map(l => Math.floor((l * (width - 1) * 2 + 4) / 8));
    if (dst.length === 2 && dst[0] === dst[1]) { if (dst[1]) dst[0]--; else dst[1]++; }
    if (dst.length === 1 && was?.length === 1 && ls[0] !== was[0] && now?.length === 1 && dst[0] === now[0]) {
      const up = ls[0] > was[0] ? 1 : -1;
      dst = [dst[0] + up >= 0 && dst[0] + up < width ? dst[0] + up : dst[0] - up];
    }
    was = ls; now = dst;
    return dst.reduce((m, l) => m | 1 << l, 0);
  });
}

function six(notes) {                                       // o laranja sobe para a roxa, e o azul vizinho dele para o laranja
  return notes.map(([, , mask], i) => {
    let near = mask >> 4 & 1;
    for (const step of [-1, 1]) {
      let j = i + step;
      const close = () => notes[j] && Math.abs(notes[j][0] - notes[j - step][0]) <= RES;
      while (notes[j] && notes[j][2] === mask && close()) j += step;
      if (close()) near |= notes[j][2] >> 4 & 1;
    }
    return mask & 7 | (mask & 8 ? (near ? 16 : 8) : 0) | (mask & 16 ? 32 : 0);
  });
}

/* ------------------------------------------------ resultado no formato de shared/README.md */

/** Uma dificuldade, de [tick, duração, máscara de 5 trilhas] para as linhas do arquivo. last: tick da última nota da música; time: tick -> ms. */
export function rows(set, last, time) {
  const five = set.map(n => n[2]), two = squeeze(five, 2), four = squeeze(five, 4, 5), sixth = six(set);
  const flags = set.map(([t, , m], i) => {                  // 1 HO-PO; 2 e 4 frase de Star Power: 2 compassos a cada 12
    const p = Math.floor((t - RES * 32) / (RES * 48)) * RES * 48 + RES * 32, star = t >= RES * 32 && p < last - RES * 8 && t < p + RES * 8;
    const hopo = i && t - set[i - 1][0] <= 65 && m !== set[i - 1][2] && (m & m - 1) === 0;
    return (hopo ? 1 : 0) | (star ? 2 | (i + 1 === set.length || set[i + 1][0] >= p + RES * 8 ? 4 : 0) : 0);
  });
  return set.map(([t, len], i) => {
    const a = time(t), d = len ? time(t + len) - a : 0;
    return [a, d >= 120 ? d : 0, flags[i], two[i], four[i], five[i], sixth[i]];
  });
}

/** pcm: mono a 22050 Hz, em qualquer escala. lead: silêncio antes da música, em ms. Erro com .code 'curta' ou 'muda'. */
export function transcribe(pcm, lead = 0, step = () => {}) {
  const fail = code => Object.assign(new Error(code), { code });
  if (pcm.length < RATE * 15) throw fail('curta');
  const s = spectrum(pcm, step), { flux, hit, peaks, still } = onsets(s);
  if (peaks.length < 8) throw fail('muda');
  const ms = grid(findBeats(flux)), expert = expertOf(s, hit, peaks, ms, still);
  if (!expert) throw fail('muda');
  step(0.97);
  const sets = [...easier(expert, ms), expert], last = expert[expert.length - 1][0], time = tick => Math.round(timeAt(ms, tick)) + lead;
  const notes = sets.map(set => rows(set, last, time)), end = sets.flat().reduce((n, [t, len]) => Math.max(n, t + len), 0);
  const beats = [];
  for (let t = 0; t <= end + RES * 8; t += RES) beats.push(time(t));
  const chords = changes(harmony(pcm, beats.map(b => b - lead)), beats);
  return { v: 1, beats, bars: beats.map((_, i) => i).filter(i => i % 4 === 0), solos: [], notes, chords };
}
