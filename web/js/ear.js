// Notas de um instrumento só, a partir das faixas que separa.js entrega: guitarra, baixo, teclado, voz ou bateria.
// Cada subida do som do instrumento é uma dúvida; oito medidas dela dizem se é nota dele ou resto de outro (um ajuste
// por instrumento, em ear-fit.js, tirado de músicas de teste com a resposta conhecida). A nota dura enquanto o instrumento soa.
import { FIT } from './ear-fit.js';
import { RATE, RES, easier, findBeats, grid, onsets, percentile, rows, smooth, spectrum, tickAt, timeAt } from './transcribe.js';
import { changes, harmony } from './harmony.js';

const HOP = 256, WIN = 1024, FPS = RATE / HOP, STEPS = [3];
for (let k = 3; k < 400; STEPS.push(k)) k = Math.min(400, Math.max(k + 1, Math.round(k * 1.09)));
const B = STEPS.length - 1;                                 // faixas estreitas, de 65 Hz a 8,6 kHz
const HUSH = 0.03;                                          // abaixo de 3% da força da gravação, o que sobrou na faixa é resto dos outros
const SURE = 0.28, MAYBE = 0.1, ROOM = 4;                   // certeza que basta; dúvida que serve num vazio; e o vazio, em batidas
const END = 0.25, FAINT = 0.05;                             // a nota acaba com 25% da própria força, ou 5% da força do instrumento na música
/** Instrumentos, na ordem em que se oferecem, e as redes de cada um. low e high: alturas procuradas (MIDI). */
export const PARTS = {
  guitarra: { nets: ['guitarra', 'teclado'], low: 40, high: 88 }, baixo: { nets: ['baixo'], low: 26, high: 60 }, bateria: { nets: ['bateria'] },
  teclado: { nets: ['teclado'], low: 36, high: 96 }, voz: { nets: ['voz'], low: 45, high: 84 },
};

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) { const t = re[i], u = im[i]; re[i] = re[j]; im[i] = im[j]; re[j] = t; im[j] = u; }
  }
  for (let s = 2; s <= n; s *= 2) for (let k = 0; k < s / 2; k++) {
    const c = Math.cos(2 * Math.PI * k / s), d = -Math.sin(2 * Math.PI * k / s);
    for (let i = k; i < n; i += s) { const j = i + s / 2, x = re[j] * c - im[j] * d, y = re[j] * d + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; }
  }
}
const window = n => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));

/** Volume de cada faixa, quadro a quadro, na escala do próprio som: sem ajuste de volume, silêncio continua silêncio. */
export function bands(pcm) {
  const n = Math.floor((pcm.length + WIN / 2) / HOP), band = new Float32Array(n * B), all = new Float64Array(n), re = new Float64Array(WIN), im = new Float64Array(WIN), win = window(WIN);
  for (let t = 0; t < n; t += 2) {
    for (let i = 0; i < WIN; i++) { const a = t * HOP - WIN / 2 + i; re[i] = (pcm[a] || 0) * win[i]; im[i] = (pcm[a + HOP] || 0) * win[i]; }
    fft(re, im);
    for (let f = 0; f < 2 && t + f < n; f++) for (let b = 0; b < B; b++) {
      let x = 0;
      for (let k = STEPS[b]; k < STEPS[b + 1]; k++) { const j = WIN - k, p = f ? im[k] + im[j] : re[k] + re[j], q = f ? re[j] - re[k] : im[k] - im[j]; x += p * p + q * q; }
      band[(t + f) * B + b] = x = Math.sqrt(x) / 2;
      all[t + f] += x;
    }
  }
  return { n, band, all, loud: percentile(all, 95) + 1e-9 };
}
function flux(s, n) {                                       // quanto o som sobe em 35 ms; a faixa vizinha entra por causa do vibrato
  const ref = s.loud / B, log = Float32Array.from(s.band, x => Math.log(1 + 60 * x / ref)), f = new Float64Array(n);
  for (let t = 3; t < n; t++) {
    for (let b = 0; b < B; b++) { const o = (t - 3) * B + b; f[t] += Math.max(0, log[t * B + b] - Math.max(log[o], b ? log[o - 1] : 0, b + 1 < B ? log[o + 1] : 0)); }
    f[t] /= B;
  }
  return f;
}
function middle(f, w) {                                     // mediana em volta, de quatro em quatro quadros
  const out = new Float64Array(f.length);
  for (let t = 0; t < f.length; t += 4) out.fill(percentile(f.subarray(Math.max(0, t - w), t + w + 1), 50), t, t + 4);
  return out;
}

/** As dúvidas: cada subida do instrumento s, com as medidas dela. others: os outros instrumentos; hits: a bateria. */
export function doubts(s, others, hits) {
  const n = Math.min(s.n, ...others.map(o => o.n)), f = flux(s, n), mid = middle(f, 60), knock = hits ? flux(hits, n) : new Float64Array(n), out = [], loud = s.loud;
  const mean = (v, a, b, k) => { let x = 0, m = 0; for (let t = Math.max(0, a); t < Math.min(n, b); t++) { x += v.band[t * B + k]; m++; } return m ? x / m : 0; };
  const rise = (v, t) => {
    let up = 0, kept = 0, now = 0, was = 0;
    for (let k = 0; k < B; k++) { const a = mean(v, t - 6, t - 2, k), b = mean(v, t, t + 4, k), c = mean(v, t + 6, t + 12, k), x = Math.max(0, b - a); up += x; kept += Math.min(x, Math.max(0, c - a)); now += b; was += a; }
    return { up, kept, now, was };
  };
  for (let t = 4; t < n - 4; t++) {
    let top = f[t] > 0.05, near = 0;
    for (let k = t - 3; top && k <= t + 3; k++) { if (f[k] > f[t] || f[k] === f[t] && k < t) top = false; near = Math.max(near, knock[k]); }
    if (!top) continue;
    const g = rise(s, t), rest = others.map(o => rise(o, t)), all = g.up + rest.reduce((a, r) => a + r.up, 0) + 1e-9, kept = g.kept + rest.reduce((a, r) => a + r.kept, 0) + 1e-9;
    out.push({ t, x: [Math.log(f[t] + 0.02), Math.log((f[t] + 0.02) / (mid[t] + 0.02)), g.up / (g.now + 0.02 * loud), g.kept / (g.up + 0.01 * loud), Math.log(g.now / loud + 0.02), g.up / all, g.kept / kept, Math.log(near + 0.05), Math.log((g.now + 0.02 * loud) / (g.was + 0.02 * loud))] });
  }
  return out;
}
/** De 0 a 1: a certeza de que a dúvida é nota. */
export function sure({ mean, dev, w }, x) {
  const z = x.map((v, i) => (v - mean[i]) / dev[i]), all = [1, ...z, z[0] * z[5], z[2] * z[5], z[7] * z[5], ...z.map(v => v * v)];
  return 1 / (1 + Math.exp(-all.reduce((s, v, i) => s + v * w[i], 0)));
}

const LONG = 4096;
/** A altura (MIDI) que melhor explica o som de um trecho: soma das parciais. */
export function height(pcm, at, len, low, high) {
  const re = new Float64Array(LONG), im = new Float64Array(LONG), n = Math.max(1400, Math.min(LONG, len)), win = window(n), mag = new Float64Array(LONG / 2);
  for (let i = 0; i < n; i++) re[i] = (pcm[at + i] || 0) * win[i];
  fft(re, im);
  let top = 1e-9, most = 0;
  for (let k = 1; k < LONG / 2; k++) { mag[k] = Math.hypot(re[k], im[k]); if (k > 5) top = Math.max(top, mag[k]); }
  const near = f => { const k = Math.round(f * LONG / RATE); return (Math.max(mag[k - 1] || 0, mag[k] || 0, mag[k + 1] || 0) / top) ** 0.35; }, score = [];
  for (let m = low; m <= high; m++) {
    const f = 440 * 2 ** ((m - 69) / 12);
    let v = 0;
    for (let h = 1; h <= 10; h++) v += near(f * h) * 0.75 ** (h - 1);
    score.push(near(f) < 0.25 ? v / 2 : v);
    most = Math.max(most, score[m - low]);
  }
  return low + score.findIndex(v => v >= most * 0.85);      // a mais grave entre as boas: a oitava de cima quase empata
}

/** Notas do Expert de um instrumento: [tick, duração, máscara de 5 trilhas], ou null se ele quase não toca. */
function expertOf(key, pcm, stems, ms) {
  const part = PARTS[key], s = stems[key], others = Object.keys(stems).filter(k => k !== key).map(k => stems[k]), n = s.n, vol = smooth(s.all, 5);
  const good = new Map(), weak = new Map();
  for (const d of doubts(s, others, stems.bateria)) {
    d.p = sure(FIT[key] ?? FIT.guitarra, d.x);
    if (d.p < MAYBE) continue;
    const to = d.p < SURE ? weak : good, q = Math.round(tickAt(ms, d.t * 1000 / FPS) / 48) * 48;
    if (q >= RES && !(to.get(q)?.p >= d.p)) to.set(q, d);
  }
  // Instrumento soando e nada certo por um compasso: entram as dúvidas mais fortes, no máximo uma por batida
  const edge = [0, ...[...good.keys()].sort((a, b) => a - b), Math.floor(tickAt(ms, n * 1000 / FPS))];
  for (let i = 0; i + 1 < edge.length; i++) {
    const [a, b] = [edge[i], edge[i + 1]], put = [a, b];
    if (b - a <= RES * ROOM) continue;
    const fits = [...weak].filter(([q, d]) => q > a && q < b && q % (RES / 2) === 0 && vol[Math.min(n - 1, d.t + 4)] > s.loud * END).sort((x, y) => y[1].p - x[1].p || x[0] - y[0]);
    for (const [q, d] of fits) if (put.every(p => Math.abs(p - q) >= RES)) { put.push(q); good.set(q, d); }
  }
  const at = [...good.keys()].sort((a, b) => a - b), it = at.map(q => good.get(q));
  if (at.length < 8) return null;
  const next = i => it[i + 1]?.t ?? it[i].t + 16, tall = it.map((d, i) => height(pcm, d.t * HOP + 300, (next(i) - d.t) * HOP - 300, part.low, part.high));
  const force = it.map(d => Math.exp(d.x[4]) + d.x[2] * 0.3), strong = percentile(force, 70), track = lanes(at, tall);
  return at.map((q, i) => {
    const t = it[i].t, stop = Math.min(n - 1, it[i + 1]?.t ?? t + Math.round(16 * FPS)), lane = track[i];
    let peak = 0, e = t + 4;
    for (let k = t; k < Math.min(n, t + 12); k++) peak = Math.max(peak, vol[k]);
    while (e < stop && vol[e] > Math.max(peak * END, s.loud * FAINT)) e++;
    return [q, tail(ms, q, at[i + 1], e >= stop ? Infinity : e), 1 << lane | (key !== 'baixo' && force[i] > strong && q % (RES / 2) === 0 ? 1 << (lane + 2 < 5 ? lane + 2 : lane - 2) : 0)];
  });
}
function tail(ms, q, next, e) {                             // duração da nota da casa q que soa até o quadro e; next: a casa da seguinte
  const free = (next ?? Infinity) - RES / 8, last = Math.min(free, e === Infinity && next ? free : tickAt(ms, e * 1000 / FPS)), len = Math.min(RES * 16, Math.floor((last - q) / 24) * 24);
  return len < RES / 2 || timeAt(ms, q + len) - timeAt(ms, q) < 260 ? 0 : len;
}
function lanes(at, tall) {                                  // a pista é o lugar da altura entre as que tocam por perto: quanto mais agudo, mais à direita
  return at.map((q, i) => {
    const near = new Set();
    for (let j = i; j >= 0 && at[j] > q - RES * 8; j--) near.add(tall[j]);
    for (let j = i; j < at.length && at[j] < q + RES * 8; j++) near.add(tall[j]);
    const list = [...near].sort((a, b) => a - b), place = list.indexOf(tall[i]);
    return list.length < 3 ? 1 + 2 * place : Math.min(4, Math.floor(place * 5 / list.length));
  });
}

/* ------------------------------------------------ voz: uma nota por sílaba ou por altura nova */

function voiceOf(s, pcm, ms) {
  const size = 2048, hop = HOP * 2, n = Math.floor(pcm.length / hop), win = window(size), tall = new Float64Array(n), least = Math.floor(RATE / 1000), most = Math.floor(RATE / 75), vol = smooth(s.all, 5);
  const re = new Float64Array(size * 2), im = new Float64Array(size * 2), wide = win.map((_, k) => { let v = 0; for (let i = 0; i + k < size; i++) v += win[i] * win[i + k]; return v; });
  const loud = t => vol[Math.min(s.n - 1, t * 2)];
  for (let t = 0; t < n; t++) {                             // altura por autocorrelação; zero é sem voz
    if (loud(t) < 0.1 * s.loud) continue;
    re.fill(0); im.fill(0);
    for (let i = 0; i < size; i++) re[i] = (pcm[t * hop - size / 2 + i] || 0) * win[i];
    fft(re, im);
    for (let k = 0; k < size * 2; k++) { re[k] = re[k] * re[k] + im[k] * im[k]; im[k] = 0; }
    fft(re, im);
    const r = k => re[k] / wide[k] * wide[0] / (re[0] + 1e-12);
    let best = 0;
    for (let k = least; k <= most; k++) best = Math.max(best, r(k));
    if (best < 0.5) continue;
    for (let k = least; k <= most; k++) if (r(k) >= best * 0.88 && r(k) >= r(k - 1) && r(k) >= r(k + 1)) { tall[t] = 69 + 12 * Math.log2(RATE / k / 440); break; }
  }
  const flat = tall.map((v, t) => { const w = [...tall.subarray(Math.max(0, t - 2), t + 3)].filter(x => x).sort((a, b) => a - b); return v && w.length > 2 ? w[w.length >> 1] : 0; }), notes = [];
  for (let t = 0; t < n; t++) {
    if (!flat[t]) continue;
    const from = t, own = [flat[t]];
    let peak = loud(t), dip = Infinity, away = 0;
    for (t++; t < n && flat[t]; t++) {
      const mid = [...own].sort((a, b) => a - b)[own.length >> 1];
      away = Math.abs(flat[t] - mid) > 0.6 ? away + 1 : 0;
      if (away > 2) { t -= 2; break; }                      // mudou de altura e ficou
      if (loud(t) < peak * 0.6) dip = Math.min(dip, loud(t)); else if (dip === Infinity) peak = Math.max(peak, loud(t));
      if (loud(t) > dip * 1.5) break;                       // baixou e voltou: outra sílaba
      if (!away) own.push(flat[t]);
    }
    if (t - from > 3) notes.push({ from: from * 2, to: t * 2, tall: Math.round([...own].sort((a, b) => a - b)[own.length >> 1]) });
    t--;
  }
  const best = new Map();
  for (const x of notes) { const q = Math.round(tickAt(ms, x.from * 1000 / FPS) / 48) * 48; if (q >= RES && !(best.get(q)?.to - best.get(q)?.from >= x.to - x.from)) best.set(q, x); }
  const at = [...best.keys()].sort((a, b) => a - b), track = lanes(at, at.map(q => best.get(q).tall));
  return at.length < 8 ? null : at.map((q, i) => [q, tail(ms, q, at[i + 1], best.get(q).to), 1 << track[i]]);
}

/* ------------------------------------------------ bateria: verde bumbo, vermelho caixa, amarelo chimbal, azul tambor, laranja prato */

const span = (a, b) => [STEPS.findIndex(k => k * RATE / WIN >= a), STEPS.findIndex(k => k * RATE / WIN >= b)];
const DRUM = { bass: span(60, 115), body: span(170, 330), skin: span(60, 330), crack: span(1500, 4000), air: span(5500, 8500) };
function drumsOf(s, ms) {
  const n = s.n, f = flux(s, n), mid = middle(f, 40), hits = [];
  for (let t = 4; t < n - 4; t++) {
    if (f[t] < Math.max(0.12, mid[t] * 1.3 + 0.08)) continue;
    let top = true;
    for (let k = t - 3; top && k <= t + 3; k++) if (f[k] > f[t] || f[k] === f[t] && k < t) top = false;
    if (!top) continue;
    const up = {}, stay = {};
    for (const [name, [a, b]] of Object.entries(DRUM)) {
      let x = 0, y = 0;
      const mean = (i, j, k) => { let v = 0; for (let u = Math.max(0, i); u < Math.min(n, j); u++) v += s.band[u * B + k]; return v / (j - i); };
      for (let k = a; k < b; k++) { const was = mean(t - 5, t - 2, k); x += Math.max(0, mean(t, t + 4, k) - was); y += Math.max(0, mean(t + 8, t + 14, k) - was); }
      up[name] = x; stay[name] = y;
    }
    hits.push({ t, up, stay });
  }
  if (hits.length < 8) return null;
  const top = Object.fromEntries(Object.keys(DRUM).map(k => [k, percentile(hits.map(h => h.up[k]), 90) + 1e-9])), at = new Map();
  for (const { t, up, stay } of hits) {
    const v = k => up[k] / top[k], q = Math.round(tickAt(ms, t * 1000 / FPS) / 48) * 48;
    let m = 0;
    const tom = stay.skin > 0.35 * up.skin && v('skin') > 0.25;      // couro de tambor continua soando; bumbo e caixa secam
    if (tom) m |= 8; else if (v('bass') > 0.4) m |= 1;
    if (v('crack') > 0.45 && v('body') > 0.3 && !(tom && v('crack') < 0.7)) m |= 2;
    if (!(m & 2) && v('air') > 0.12) m |= v('air') > 0.8 && stay.air > 0.35 * up.air ? 16 : 4;
    if (m && q >= RES) at.set(q, (at.get(q) ?? 0) | m);
  }
  return at.size < 8 ? null : [...at].sort((a, b) => a[0] - b[0]).map(([q, m]) => [q, 0, m]);
}

/* ------------------------------------------------ tudo junto */

/** Confere o andamento com a bateria: a distância entre as batidas dela tem de cair nas semicolcheias. Senão, é outro parente do período. */
function pace(f, period) {
  const mid = middle(f, 40), hits = [];
  for (let t = 3; t < f.length - 3; t++) if (f[t] > mid[t] * 1.5 + 0.12 && f[t] >= f[t - 1] && f[t] > f[t + 1] && f[t] >= f[t - 2] && f[t] > f[t + 2] && f[t] >= f[t - 3] && f[t] > f[t + 3]) hits.push(t + (f[t - 1] - f[t + 1]) / (2 * (f[t - 1] - 2 * f[t] + f[t + 1]) || 1));
  if (hits.length < 40) return period;
  const fit = p => {                                        // parte das distâncias que encaixa, menos a que encaixaria por acaso
    let ok = 0, all = 0;
    for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length && hits[j] - hits[i] < p * 2.2; j++) { const x = (hits[j] - hits[i]) / (p / 4); all++; if (Math.abs(x - Math.round(x)) * p / 4 < 1.3) ok++; }
    return (ok / Math.max(1, all) - 2.6 / (p / 4)) / (1 - 2.6 / (p / 4));
  };
  const own = fit(period);
  let best = period, most = own + 0.15;
  for (const r of [2 / 3, 3 / 4, 4 / 3, 3 / 2]) { const p = period * r; if (p < FPS * 60 / 210 || p > FPS * 60 / 80) continue; const v = fit(p); if (v > most) { most = v; best = p; } }
  return best;
}

/**
 * mix: a gravação; stems: { voz, bateria, baixo, guitarra, teclado? }, tudo mono a 22050 Hz. want: instrumentos pedidos.
 * Devolve { instrumento: notas no formato de shared/README.md, ou null se ele quase não toca }. Erro com .code 'muda'.
 */
export function listen(mix, stems, want, lead = 0, step = () => {}) {
  const pcm = { ...stems, guitarra: stems.teclado ? stems.guitarra.map((x, i) => x + stems.teclado[i]) : stems.guitarra }, heard = {}, keys = ['voz', 'bateria', 'baixo', 'guitarra', ...want.includes('teclado') && stems.teclado ? ['teclado'] : []];
  keys.forEach((k, i) => { heard[k] = bands(k === 'teclado' ? stems.teclado : pcm[k]); step(0.3 * (i + 1) / keys.length); });
  const beat = onsets(spectrum(mix, v => step(0.3 + v * 0.3))), knock = stems.bateria.length ? flux(heard.bateria, Math.min(heard.bateria.n, beat.flux.length)) : null;
  if (beat.peaks.length < 8) throw Object.assign(new Error('muda'), { code: 'muda' });
  const ms = grid(findBeats(beat.flux, p => pace(knock, p))), time = tick => Math.round(timeAt(ms, tick)) + lead, sets = {}, out = {};
  const force = v => Math.sqrt(v.reduce((a, x) => a + x * x, 0) / v.length), full = force(mix);
  want.forEach((k, i) => {
    if (force(k === 'teclado' ? stems.teclado : pcm[k]) < HUSH * full) { sets[k] = null; return; }
    const alone = k === 'teclado' ? { ...heard, guitarra: bands(stems.guitarra) } : Object.fromEntries(Object.entries(heard).filter(([o]) => o !== 'teclado'));
    sets[k] = k === 'bateria' ? drumsOf(heard.bateria, ms) : k === 'voz' ? voiceOf(heard.voz, stems.voz, ms) : expertOf(k, k === 'teclado' ? stems.teclado : pcm[k], alone, ms);
    step(0.6 + 0.3 * (i + 1) / want.length);
  });
  const end = Math.max(RES * 8, ...Object.values(sets).map(s => (s ? s.reduce((n, [t, len]) => Math.max(n, t + len), 0) : 0))), beats = [];
  for (let t = 0; t <= end + RES * 8; t += RES) beats.push(time(t));
  const chords = changes(harmony(mix, beats.map(b => b - lead)), beats), bars = beats.map((_, i) => i).filter(i => i % 4 === 0);
  for (const k of want) {
    const top = sets[k];
    out[k] = top && { v: 1, beats, bars, solos: [], notes: [...easier(top, ms), top].map(s => rows(s, top[top.length - 1][0], time)), chords };
  }
  step(1);
  return out;
}
