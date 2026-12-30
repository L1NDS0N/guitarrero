// Notas de um instrumento só, a partir das faixas que separa.js entrega: guitarra, baixo, teclado, voz ou bateria.
// Cada subida do som do instrumento é uma dúvida; oito medidas dela dizem se é nota dele ou resto de outro (um ajuste
// por instrumento, em ear-fit.js, tirado de músicas de teste com a resposta conhecida). A nota dura enquanto o instrumento soa.
// Repetição, linha do solo, pistas e dificuldades: riff.js.
import { FIT } from './ear-fit.js';
import { RATE, RES, easier, grid, onsets, percentile, period, refine, rows, smooth, spectrum, tickAt, timeAt } from './transcribe.js';
import { CIFRA, cifra, keep, pitches } from './cifra.js';
import { changes, frames, harmony } from './harmony.js';
import { moves } from './moves.js';
import { SPAN, STEP, TONES, heard, levels, line, solos, stir, tones, turns, twins } from './riff.js';
import { MAKER, STEPS as LADDER, dress, pick } from './cura.js';

const HOP = 256, WIN = 1024, FPS = RATE / HOP, STEPS = [3];
for (let k = 3; k < 400; STEPS.push(k)) k = Math.min(400, Math.max(k + 1, Math.round(k * 1.09)));
const B = STEPS.length - 1;                                 // faixas estreitas, de 65 Hz a 8,6 kHz
const HUSH = 0.03;                                          // abaixo de 3% da força da gravação, o que sobrou na faixa é resto dos outros
const SURE = 0.28;                                          // certeza que basta
const END = 0.25, FAINT = 0.05;                             // a nota acaba com 25% da própria força, ou 5% da força do instrumento na música
/** Instrumentos, na ordem em que se oferecem. low e high: alturas procuradas (MIDI). */
export const PARTS = {
  guitarra: { low: 36, high: 88 }, baixo: { low: 26, high: 60 }, bateria: { },
  teclado: { low: 36, high: 96 }, voz: { low: 45, high: 84 },
};

const spins = new Map();                                    // cosseno e seno de cada passo da transformada, por tamanho
function spin(n) {
  if (!spins.has(n)) { const c = new Float64Array(n), d = new Float64Array(n); for (let s = 2; s <= n; s *= 2) for (let k = 0; k < s / 2; k++) { c[s / 2 + k] = Math.cos(2 * Math.PI * k / s); d[s / 2 + k] = -Math.sin(2 * Math.PI * k / s); } spins.set(n, [c, d]); }
  return spins.get(n);
}
function fft(re, im) {
  const n = re.length, [co, si] = spin(n);
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) { const t = re[i], u = im[i]; re[i] = re[j]; im[i] = im[j]; re[j] = t; im[j] = u; }
  }
  for (let h = 1; h < n; h *= 2) for (let at = 0; at < n; at += h * 2) for (let k = 0; k < h; k++) {
    const i = at + k, j = i + h, c = co[h + k], d = si[h + k], x = re[j] * c - im[j] * d, y = re[j] * d + im[j] * c;
    re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y;
  }
}
const window = n => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));

/** Volume de cada faixa nos quadros de from (par) até to, na escala do próprio som: sem ajuste de volume, silêncio continua silêncio. pcm pode ser só um pedaço da gravação, da amostra at em diante. */
export function strip(pcm, from, to, at = 0) {
  const n = to - from, band = new Float32Array(n * B), all = new Float64Array(n), re = new Float64Array(WIN), im = new Float64Array(WIN), win = window(WIN);
  for (let t = 0; t < n; t += 2) {
    for (let i = 0; i < WIN; i++) { const a = (from + t) * HOP - WIN / 2 + i - at; re[i] = (pcm[a] || 0) * win[i]; im[i] = (pcm[a + HOP] || 0) * win[i]; }
    fft(re, im);
    for (let f = 0; f < 2 && t + f < n; f++) for (let b = 0; b < B; b++) {
      let x = 0;
      for (let k = STEPS[b]; k < STEPS[b + 1]; k++) { const j = WIN - k, p = f ? im[k] + im[j] : re[k] + re[j], q = f ? re[j] - re[k] : im[k] - im[j]; x += p * p + q * q; }
      band[(t + f) * B + b] = x = Math.sqrt(x) / 2;
      all[t + f] += x;
    }
  }
  return { band, all };
}
const glue = list => { const out = new list[0].constructor(list.reduce((n, a) => n + a.length, 0)); let n = 0; for (const a of list) { out.set(a, n); n += a.length; } return out; };
/** Os pedaços de strip, na ordem, viram a faixa inteira. */
export function whole(parts) { const all = glue(parts.map(p => p.all)); return { n: all.length, band: glue(parts.map(p => p.band)), all, loud: percentile(all, 95) + 1e-9 }; }
const framesIn = length => Math.floor((length + WIN / 2) / HOP);
export const bands = pcm => whole([strip(pcm, 0, framesIn(pcm.length))]);
/**
 * As medidas mais demoradas de listen, repartidas para outros trabalhadores enquanto as faixas ficam prontas: das amostras was a upto (as de antes já foram).
 * Cada tarefa vai inteira para measure, e listen recebe tudo junto em got. so: a guitarra sem o teclado, quando ele também é pedido.
 */
export function share(stems, want, was, upto) {
  const { guitarra, teclado } = stems, len = guitarra.length, keys = want.includes('teclado') && teclado, out = [];
  const cut = (key, a, z) => (key === 'so' ? guitarra.slice(a, z) : key === 'guitarra' && teclado ? guitarra.slice(a, z).map((x, i) => x + teclado[a + i]) : stems[key].slice(a, z));
  const add = (kind, list, hop, win, all) => {              // dois quadros por transformada: os limites são sempre pares
    const [from, to] = [was, upto].map(n => (n >= len ? all : Math.max(0, Math.floor((n - hop - win / 2) / hop)) & ~1)), at = Math.max(0, from * hop - win / 2);
    if (to > from) for (const key of list) out.push({ kind, key, from, to, at, pcm: cut(key, at, to * hop + win / 2 + hop) });
  };
  add('bands', ['voz', 'bateria', 'baixo', 'guitarra', ...keys ? ['teclado', 'so'] : []], HOP, WIN, framesIn(len));
  add('tones', ['guitarra', ...want.filter(k => k === 'baixo' || k === 'teclado')], SPAN, 2 * SPAN * 2, Math.floor(len / SPAN));
  add('peaks', ['guitarra'], 2048, 8192, Math.max(1, len >> 11));
  add('deeps', ['baixo'], SPAN, 4 * SPAN, len >> 9);
  return out;
}
export const measure = ({ kind, pcm, from, to, at }) => ({ bands: strip, tones: (...x) => tones(x[0], fft, ...x.slice(1)), peaks: frames, deeps: (...x) => pitches(x[0], fft, ...x.slice(1)) })[kind](pcm, from, to, at);
export const rhythm = (mix, step = () => {}) => onsets(spectrum(mix, step));
const logOf = s => (s.log ??= s.band.map(x => Math.log(1 + 60 * x / (s.loud / B))));
function flux(s, n) {                                       // quanto o som sobe em 35 ms; a faixa vizinha entra por causa do vibrato
  const log = logOf(s), f = new Float64Array(n);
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

/** O que cada batida tem de seu, para achar repetição: as alturas e os ataques das quatro semicolcheias dela. */
function looks(s, T, when) {
  const log = logOf(s), first = 7 * 3;
  return when.slice(1).map((end, b) => {
    const len = (end - when[b]) / 4, tall = new Float32Array(240), hit = new Float32Array(4 * B);
    for (let q = 0; q < 4; q++) {
      const from = Math.max(0, (when[b] + len * (q - 0.3)) * FPS / 1000), to = (when[b] + len * (q + 0.7)) * FPS / 1000, [x, y, u, v] = [from / 2, to / 2, Math.max(3, from), to].map(Math.round);
      for (let t = x; t < Math.min(y, T.n); t++) for (let m = 0; m < 60; m++) { const i = t * TONES + first + m * 3; tall[q * 60 + m] += Math.max(0, T.all[i - 1], T.all[i], T.all[i + 1]) / (y - x); }
      for (let t = u; t < Math.min(v, s.n); t++) for (let k = 0; k < B; k++) hit[q * B + k] += Math.max(0, log[t * B + k] - log[(t - 3) * B + k]) / (v - u);
    }
    return [tall, hit];
  });
}

const NONE = -4, MOST = 2.5;                                // prova de casa sem dúvida nenhuma, e a maior que uma vez só pode dar
const LEAK = 2, FEEL = 0.03;                                // desconto da subida que é quase toda dos outros; e a altura nova no solo só é nota com alguma subida por perto
const PASS = [Math.log(SURE / (1 - SURE)), -1, -1.4, -1.7], MANY = 8, ALWAYS = -1.9;       // média que basta: uma, duas, três, mais vezes, e de oito em diante. Subida que volta sempre no mesmo lugar é nota, mesmo fraca
const ROOM = 5, DOUBT = 1.2, MOVE = 0.35;                   // vazio em semicolcheias; quanto a prova pode ficar abaixo da média ali; e quanto as alturas têm de mudar
const HUM = 0.3;                                            // abaixo disto o som não tem altura: ruído não vira nota longa
/** A linha aguda do instrumento e as batidas em que ela manda (solo). */
function trace(T, n, ms, high = true) {
  const beats = Math.ceil(tickAt(ms, n * 1000 / FPS) / RES), when = Array.from({ length: beats + 1 }, (_, b) => timeAt(ms, b * RES)), top = high ? line(T) : new Uint8Array(T.n);
  return { T, beats, when, high: top, solo: solos(T, top, when.map(t => Math.round(t * FPS / 2000))) };
}
/** Notas do Expert de um instrumento, ou null se ele quase não toca: { q, len, tall, solo, both (é acorde), p (a casa de origem, a mesma em todas as repetições) }. */
function expertOf(key, stems, ms, { T, beats, when, high, solo }, pcm, band, maker) {
  const part = PARTS[key], s = stems[key], others = Object.keys(stems).filter(k => k !== key).map(k => stems[k]), n = s.n, vol = smooth(s.all, 5), slots = beats * 4, frame = q => Math.min(n - 1, Math.round(timeAt(ms, q) * FPS / 1000));
  // Provas de cada semicolcheia: o ataque e, no solo, a altura que muda
  const proof = new Float64Array(slots).fill(NONE), at = new Int32Array(slots), force = new Float64Array(slots);
  const put = (t, v, f = 0) => { const q = Math.round(tickAt(ms, t * 1000 / FPS) / STEP); if (q < 4 || q >= slots) return; force[q] = Math.max(force[q], f); if (v > proof[q]) { proof[q] = v; at[q] = t; } };
  const sense = new Float64Array(n);
  for (const { t, x } of doubts(s, others, stems.bateria)) {
    const p = sense[t] = sure(FIT[key] ?? FIT.guitarra, x);
    put(t, Math.max(NONE + 0.1, Math.min(MOST, Math.log(p / (1 - p)) - (x[5] < 0.1 ? LEAK : 0))), Math.exp(x[4]) + x[2] * 0.3);
  }
  for (const t of turns(T, high)) if (Math.max(...sense.subarray(Math.max(0, t * 2 - 5), t * 2 + 6)) > FEEL && solo[Math.floor(tickAt(ms, t * 2000 / FPS) / RES)]) put(t * 2, 2);
  // O que se repete se ouve junto: vale a média de todas as vezes, e a nota sai em todas ou em nenhuma
  const sung = solo.map((_, b) => Array.from({ length: 8 }, (_, k) => high[Math.min(T.n - 1, Math.round((when[b] + (when[b + 1] - when[b]) * (k + 0.6) / 8) * FPS / 2000))]));
  const root = twins(looks(s, T, when), solo, sung), times = root.map(() => []), plan = [], notes = [];
  root.forEach((r, b) => times[r].push(b));                 // times: as batidas que tocam o mesmo que cada origem
  const led = times.map(t => t.filter(b => solo[b]).length * 2 > t.length);      // é solo se é na maior parte das vezes
  const mean = (v, q) => { const all = times[root[q >> 2]]; return all.reduce((a, b) => a + v[b * 4 + (q & 3)], 0) / all.length; }, least = c => (c < MANY ? PASS[Math.min(PASS.length, c) - 1] : ALWAYS);
  const rate = Float64Array.from({ length: slots }, (_, q) => (root[q >> 2] === q >> 2 ? mean(proof, q) - least(times[q >> 2].length) : -9)), on = rate.map(v => (v > 0 ? 1 : 0));
  const moved = q => times[root[q >> 2]].reduce((sum, b, _, all) => {      // quanto as alturas mudam ali: corda segurada continua igual
    const t = (at[b * 4 + (q & 3)] || frame((b * 4 + (q & 3)) * STEP)) >> 1;
    let x = 0, y = 0, z = 0;
    for (let j = 0; j < TONES; j++) { let u = 0, v = 0; for (let k = 2; k < 6; k++) { u += T.all[Math.max(0, t - k) * TONES + j]; v += T.all[Math.min(T.n - 1, t + k) * TONES + j]; } x += u * v; y += u * u; z += v * v; }
    return sum + (1 - x / Math.sqrt(y * z + 1e-9)) / all.length;
  }, 0);
  for (let q = 1, last = 0; q < slots; q++) if (on[q]) {     // instrumento tocando e nada certo por mais de uma batida: entram as dúvidas mais fortes, com uma colcheia de folga
    if (q - last > ROOM) for (const c of Array.from({ length: q - last - 3 }, (_, i) => last + 2 + i).filter(c => rate[c] > -DOUBT && moved(c) > MOVE).sort((x, y) => rate[y] - rate[x] || x - y)) if (!on[c - 1] && !on[c + 1]) on[c] = 1;
    last = q;
  }
  const wide = key === 'guitarra' && band ? fill({ on, rate, root, mean, ms, slots, frame, vol, s, T, led }, band) : null;
  const cured = maker === MAKER && band ? pick({ on, rate, root, times, led, mean, ms, slots, frame, vol, loud: s.loud, wall: wide?.wall }, band) : null;      // o segundo gerador (#159) escolhe por cima das mesmas provas
  const fresh = root.map((r, b) => b).filter(b => root[b] === b);
  for (const r of fresh) plan[r] = [0, 1, 2, 3].filter(k => on[r * 4 + k]).map(k => ({ k, proof: rate[r * 4 + k], force: mean(force, r * 4 + k), extra: wide?.extra[r * 4 + k] || 0, blow: cured?.blow[r * 4 + k] ?? 0, beat: wide?.beat(r * 4 + k) ?? 0, thick: !!wide?.wall[r * 4 + k], look: new Float32Array(TONES), seen: new Map(), lens: [] }));
  root.forEach((r, b) => { for (const p of plan[r]) notes.push({ q: (b * 4 + p.k) * STEP, p, solo: led[r] }); });
  if (notes.length < 8) return null;
  // Altura e duração, também por todas as vezes
  notes.forEach((x, i) => {
    const { p } = x, next = notes[i + 1]?.q, from = at[x.q / STEP] || frame(x.q), to = next ? at[next / STEP] || frame(next) : Math.min(n - 1, from + Math.round(16 * FPS)), a = Math.min(T.n - 1, (from >> 1) + 2), z = Math.max(a + 1, Math.min(T.n, (to >> 1) - 1, a + 12));
    for (let t = a; t < z; t++) { for (let j = 0; j < TONES; j++) p.look[j] += T.all[t * TONES + j] / (z - a); if (high[t]) p.seen.set(high[t], (p.seen.get(high[t]) ?? 0) + 1); }
    let peak = 0, e = from + 4;
    for (let k = from; k < Math.min(n, from + 12); k++) peak = Math.max(peak, vol[k]);
    while (e < to && vol[e] > Math.max(peak * END, s.loud * FAINT)) e++;
    p.lens.push(tail(ms, x.q, next, e >= to ? Infinity : e));
  });
  for (const r of fresh) for (const p of plan[r]) {
    Object.assign(p, heard(p.look.map(v => v / times[r].length), part.low, part.high));
    if (led[r] && p.seen.size) p.tall = [...p.seen].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0][0];
    p.lens.sort((x, y) => x - y);
  }
  const strong = percentile(notes.map(x => x.p.force), 60);
  if (key !== 'baixo') for (const r of fresh) for (const p of plan[r]) { const some = times[r].slice(0, 4); p.stir = some.reduce((v, b) => v + stir(pcm, fft, (at[b * 4 + p.k] || frame((b * 4 + p.k) * STEP)) * RATE / FPS), 0) / some.length; }
  notes.forEach((x, i) => {
    const { p } = x;
    x.tall = p.tall;
    x.len = p.sure < HUM ? 0 : Math.min(p.lens[p.lens.length >> 1], (notes[i + 1]?.q ?? Infinity) - x.q - RES / 8);
    x.both = !x.solo && key !== 'baixo' && (x.q % (RES / 2) === 0 || timeAt(ms, x.q) - timeAt(ms, x.q - STEP) > 150) && (p.chord && (x.len >= RES || p.force > strong) || p.beat > (p.chord ? STAB : p.thick ? SLAM : Infinity));      // na parede de som não se ouve a quinta, mas é acorde
  });
  if (key !== 'baixo') strums(notes, ms);
  if (cured) dress(notes, ms, cured, key);
  if (key === 'guitarra') notes.moves = moves(notes, pcm, fft, { root, times, when, ms, sense, vol, at: q => at[q / STEP] || frame(q) });
  return notes;
}
const NEARBY = 4, WITHIN = 2000, ALIKE = 1.3, STRUM = 1.5, LEAST = 0.22, CHUG = [150, 0.45];      // notas de cada lado que contam, e até quantos ms; o peso de soarem iguais; a soma que basta; o mínimo de cordas novas; e esse mínimo nas notas mais coladas que isto, em ms: a palhetada abafada numa corda só também soa sempre igual
const FAT = 0.27;                                           // onde a linha aguda manda, o acorde tem de pôr mais de uma corda para soar
const BIG = [900, 240, 40], HUGE = [4000, 400, 90];         // em ms, da última e até a próxima; e quantas batidas da música são mais fracas (%): a tripla e a de quatro. No toque elas pedem seta, por isso a folga
/** Violão batido em todas as cordas (#250): muitas sobem juntas (stir), e uma batida soa como a vizinha. Num riff ou num solo cada nota soa de um jeito; no dedilhado sobe uma corda por vez.
 *  Põe wide em cada nota, quantas pistas ela pede (0: não é batida), igual em todas as voltas do trecho, e full: é acorde, batido ou não. */
function strums(notes, ms) {
  const time = notes.map(x => timeAt(ms, x.q)), size = x => Math.sqrt(x.p.look.reduce((a, v) => a + Math.max(0, v) ** 2, 0)) + 1e-9, norm = notes.map(size), sum = new Map(), wide = new Map(), yes = new Map();
  const same = (a, b) => { const u = notes[a].p.look, v = notes[b].p.look; let s = 0; for (let j = 0; j < TONES; j++) if (u[j] > 0 && v[j] > 0) s += u[j] * v[j]; return s / norm[a] / norm[b]; };
  notes.forEach((x, i) => {
    let up = 2 * x.p.stir, n = 2;
    const like = [];
    for (let j = Math.max(0, i - NEARBY); j <= Math.min(notes.length - 1, i + NEARBY); j++) if (j !== i && Math.abs(time[j] - time[i]) < WITHIN) { up += notes[j].p.stir; n++; like.push(same(i, j)); }
    like.sort((a, b) => b - a);                             // a metade mais parecida: na troca de acorde a outra metade é o acorde de antes
    const half = like.slice(0, like.length + 1 >> 1), s = sum.get(x.p) ?? sum.set(x.p, [0, 0, 0]).get(x.p);
    s[0] += up / n; s[1] += half.length ? half.reduce((a, v) => a + v, 0) / half.length : 0; s[2]++;
  });
  notes.forEach((x, i) => {
    if (yes.has(x.p)) return;
    const [up, like, n] = sum.get(x.p), tight = Math.min((time[i + 1] ?? 1e9) - time[i], time[i] - (time[i - 1] ?? -1e9)) < CHUG[0];
    yes.set(x.p, up / n > (tight ? CHUG[1] : LEAST) && up / n + ALIKE * like / n > STRUM);
  });
  const force = notes.filter(x => yes.get(x.p)).map(x => x.p.force), strong = force.length ? percentile(force, BIG[2]) : 0, top = force.length ? percentile(force, HUGE[2]) : 0;
  let big = -1e9, huge = -1e9;
  notes.forEach((x, i) => {
    if (!wide.has(x.p)) {
      const next = (time[i + 1] ?? 1e9) - time[i], t = time[i], on = yes.get(x.p);
      const three = on && x.q % RES === 0 && x.p.force >= strong && t - big >= BIG[0] && next >= BIG[1], four = three && x.p.force > top && t - huge >= HUGE[0] && next >= HUGE[1];
      wide.set(x.p, on ? four ? 4 : three ? 3 : 2 : 0);
    }
    x.wide = wide.get(x.p);
    if (x.wide > 2) big = time[i];
    if (x.wide > 3) huge = time[i];
    x.both ||= x.wide > 0;
    x.full = x.wide > 0 || x.p.chord && (!x.solo || x.p.stir > FAT);
  });
}
const HOLE = [1000, 270], GAP = [480, 140], STAB = 1.3, SLAM = 1.8, FELT = [0.75, 0.4], LED = 1.3, TAIL = 0.12, CALM = 40;      // em ms, da música calma à cheia: o vazio que se preenche e a menor distância; em vezes o ataque de costume: o que pede acorde, o que o pede mesmo sem se ouvir a quinta, e o que basta para ser nota, no Difícil e no Expert; quanto a mais o solo pode segurar; o menor volume da guitarra; e em quantos quadros se vê se ela está quieta
/** Onde a guitarra vira uma parede de som, o ataque dela não aparece: o ritmo está na banda. Preenche os vazios nos ataques mais fortes, tanto mais quanto mais cheia a música, e no mesmo desenho de um compasso para o outro. */
function fill({ on, rate, root, mean, ms, slots, frame, vol, s, T, led }, { hits, at }) {
  const raw = Float64Array.from({ length: slots }, (_, q) => { const t = frame(q * STEP); let v = 0; for (let k = Math.max(0, t - 3); k <= t + 3; k++) v = Math.max(v, hits[k] || 0); return v; }), usual = smooth(raw, 65), floor = percentile(raw, 50) * 0.5;
  const rel = raw.map((v, q) => v / Math.max(usual[q], floor, 1e-9)), src = q => root[q >> 2] * 4 + (q & 3), extra = new Float64Array(slots), hit = Float64Array.from({ length: slots }, (_, q) => (src(q) === q ? mean(rel, q) : 0));
  const own = q => Math.log(0.2 + hit[src(q)]) + 0.3 * Math.max(-3, Math.min(1, rate[src(q)])) + (q & 3 ? q & 1 ? -0.25 : 0 : 0.2), solo = Float64Array.from({ length: slots }, (_, q) => own(q));
  const want = solo.map((v, q) => { let sum = 0, n = 0; for (let k = -4; k <= 4; k++) { const j = q + 16 * k; if (k && j >= 0 && j < slots) { sum += solo[j]; n++; } } return n ? v * 0.6 + sum / n * 0.4 : v; });
  const is = q => on[src(q)], time = q => timeAt(ms, q * STEP), mix = ([a, z], v) => a + (z - a) * v;
  const wall = new Uint8Array(slots);                       // vazios em que a guitarra segue batendo: o som dela não para de mexer. Corda segurada fica quieta e igual a si mesma, e continua nota longa
  for (let a = 0, z, f = flux(s, s.n); a < slots; a = z) {
    for (z = a + 1; z < slots && !is(z); z++);
    if (z - a < 2) continue;
    let x = frame(a * STEP) + 8, y = z < slots ? frame(z * STEP) - 6 : s.n, same = 0, m = 0;
    while (y > x && vol[y - 1] < TAIL * s.loud) y--;       // só enquanto ela soa: no fim da música o silêncio não conta
    if (y - x < CALM) { x = Math.max(0, (x + y - CALM) >> 1); y = Math.min(s.n, x + CALM); }
    for (let t = x >> 1; t + 5 < Math.min(T.n, y >> 1); t += 2) {
      let u = 0, v = 0, w = 0;
      for (let j = 0; j < TONES; j++) { const g = T.all[t * TONES + j], h = T.all[(t + 5) * TONES + j]; u += g * h; v += g * g; w += h * h; }
      same += u / Math.sqrt(v * w + 1e-9); m++;
    }
    if ((percentile(f.subarray(x, y), 50) - 0.042) / 0.008 + (0.68 - same / Math.max(1, m)) / 0.05 > 0) wall.fill(1, a, z);
  }
  FELT.forEach((felt, i) => {                               // primeiro os mais fortes, que valem do Difícil para baixo; depois o resto, só para o Expert
    for (let again = true; again;) {
      again = false;
      for (let a = 0, z; a < slots; a = z) {
        for (z = a + 1; z < slots && !is(z); z++);
        if (!is(a)) continue;
        let best = -1, top = -Infinity;
        for (let q = a + 1; q < z; q++) {
          if (src(q) !== q || !wall[q] || hit[q] < felt || want[q] <= top || vol[Math.min(vol.length - 1, frame(q * STEP) + 4)] < TAIL * s.loud) continue;
          const v = at[Math.min(at.length - 1, q >> 2)] || 0, before = time(q) - time(a), after = z < slots ? time(z) - time(q) : 1e9;
          if (before + after < mix(HOLE, v) * (led[root[q >> 2]] ? LED : 1) || Math.min(before, after) < mix(GAP, v) * 0.95) continue;
          top = want[q]; best = q;
        }
        if (best >= 0) { on[best] = 1; extra[best] = i + 1; again = true; }
      }
    }
  });
  return { extra, wall, beat: q => hit[src(q)] };
}
function tail(ms, q, next, e, least = RES * 0.7, brief = 400) {      // duração da nota da casa q que soa até o quadro e; next: a casa da seguinte. Som curto não é nota longa
  const free = (next ?? Infinity) - RES / 8, last = Math.min(free, e === Infinity && next ? free : tickAt(ms, e * 1000 / FPS)), len = Math.min(RES * 16, Math.floor((last - q) / 24) * 24);
  return len < least || timeAt(ms, q + len) - timeAt(ms, q) < brief ? 0 : len;
}

/* ------------------------------------------------ voz, para cantar: uma nota por sílaba ou por altura nova */

/** Cada sílaba, com a altura que se cantou. */
function voiceOf(s, pcm) {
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
  return notes;
}
const CRUMB = 0.15, TOUCH = 0.05, LEAP = 8;                 // s: menor que isto é passagem de uma sílaba a outra; vazio que não separa. Semitons: pulo maior que isto, em volta das vizinhas, quase sempre é oitava trocada
/** Notas para cantar: cada altura na oitava das vizinhas (cantando, qualquer uma vale), e as migalhas juntas da nota que encostam. */
function neat(sung) {
  const all = sung.map((n, i) => { const m = percentile(sung.slice(Math.max(0, i - 5), i + 6).map(x => x.tall), 50), away = n.tall - m; return { ...n, tall: n.tall - (Math.abs(away) > LEAP ? 12 * Math.round(away / 12) : 0) }; });
  for (let i = 0; i < all.length; i++) {
    const n = all[i], long = x => x.to - x.from, near = [all[i - 1], all[i + 1]].filter(x => x && Math.max(x.from - n.to, n.from - x.to) <= TOUCH * FPS), to = near.sort((a, b) => Math.abs(a.tall - n.tall) - Math.abs(b.tall - n.tall) || long(b) - long(a))[0];
    if (long(n) >= CRUMB * FPS) continue;
    if (to) { if (long(to) < long(n)) to.tall = n.tall; to.from = Math.min(to.from, n.from); to.to = Math.max(to.to, n.to); }
    all.splice(i, 1); i = Math.max(-1, i - 2);
  }
  return all;
}
const TALK = 0.6, CHUNK = 0.8;                              // s: voz sem altura por mais que isto é trecho falado ou gritado, cortado em pedaços
/** A melodia para cantar (sing.js): [ms, duração, altura]. Altura 0: falado. voice: onde há voz, em quadros. */
function melodyOf(heard, voice, lead) {
  const sung = neat(heard), out = sung.map(n => [n.from, n.to, n.tall]);
  for (const [a, b] of voice) for (let from = a, i = 0; from < b; i++) {
    while (i < sung.length && sung[i].to <= from) i++;
    const to = Math.min(b, sung[i]?.from ?? b), n = Math.ceil((to - from) / FPS / CHUNK);
    if (to - from > TALK * FPS) for (let k = 0; k < n; k++) out.push([from + (to - from) * k / n, from + (to - from) * (k + 1) / n, 0]);
    from = Math.max(from + 1, sung[i]?.to ?? b);
  }
  return out.sort((x, y) => x[0] - y[0]).map(([a, b, tall]) => { const at = Math.round(a * 1000 / FPS); return [at + lead, Math.round(b * 1000 / FPS) - at, tall]; });
}

const BEAT = 50;                                            // o mesmo de acts.js, que a página do Android não carrega
/** A boca de quem canta (acts.js): o volume da voz a cada BEAT ms, em algarismos de 0 a 9, contra o mais forte dos segundos em volta, para o verso baixinho também abrir a boca. voice: onde há voz, em quadros. */
function mouthOf(s, voice, lead) {
  const vol = smooth(s.all, 5), size = Math.round(2 * FPS), tops = [], out = [], end = voice[voice.length - 1][1];
  for (let a = 0; a < s.n; a += size) tops.push(percentile(vol.slice(a, a + 2 * size), 95));      // cada janela pega metade da seguinte
  for (let k = 0, i = 0; k * BEAT <= end * 1000 / FPS + BEAT; k++) {
    const t = Math.min(s.n - 1, Math.round(k * BEAT * FPS / 1000)), w = Math.floor(t / size);
    while (i < voice.length && voice[i][1] <= t) i++;
    const top = Math.max(0.3 * s.loud, tops[w], tops[w - 1] ?? 0), on = i < voice.length && t >= voice[i][0];
    out.push(on ? Math.max(0, Math.min(9, Math.round(9 * (vol[t] / top - 0.06) / 0.8))) : 0);
  }
  return [lead, out.join('')];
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

/* ------------------------------------------------ a força da música, para as notas e para quem quiser saber onde é o refrão */

const RISE = 0.12, CLIMAX = 8, DIP = 4;                     // diferença mínima entre o cheio e o resto; em batidas: menor trecho cheio, e a queda que não o interrompe
/** Quanto a música está cheia em cada batida: todas as faixas somadas, dos graves aos pratos. O volume engana, porque a gravação já vem nivelada; o som que ocupa todas as alturas, não.
 *  Devolve at (0 a 1: 1 é o mais cheio que ela costuma ficar), hits, os ataques da banda junta, quadro a quadro, e climax, os trechos de refrão, ápice e explosão, [início, fim] em batidas. */
export function power(heard, when) {
  const list = Object.entries(heard).filter(([k]) => k !== 'teclado').map(([, v]) => v), n = Math.min(...list.map(s => s.n)), beats = when.length - 1, loud = list.reduce((a, s) => a + s.loud, 0) / B, full = new Float64Array(n);
  const band = new Float32Array(n * B);                     // a banda inteira, para achar também os ataques que são de todos
  for (let t = 0; t < n; t++) for (let k = 0; k < B; k++) { let v = 0; for (const s of list) v += s.band[t * B + k]; band[t * B + k] = v; full[t] += Math.log(1 + 20 * v / loud) / B; }
  const beat = Float64Array.from({ length: beats }, (_, b) => { const a = Math.round(when[b] * FPS / 1000), z = Math.min(n, Math.round(when[b + 1] * FPS / 1000)); let v = 0; for (let t = a; t < z; t++) v += full[t]; return z > a ? v / (z - a) : 0; });
  const near = beat.map((_, b) => { const w = beat.subarray(Math.max(0, b - 3), b + 4); return percentile(w, 50); }), top = percentile(near, 90);
  let line = (percentile(near, 20) + top) / 2;              // o limite entre o cheio e o resto: o meio dos dois grupos
  for (let i = 0; i < 20; i++) { const hi = near.filter(v => v > line), lo = near.filter(v => v <= line && v > top * 0.4), m = v => v.reduce((a, x) => a + x, 0) / Math.max(1, v.length); if (!hi.length || !lo.length) break; line = (m(hi) + m(lo)) / 2; }
  const on = Array.from(near, v => v > line), climax = [];
  if (top - percentile(near, 20) > RISE) for (let a = 0, b; a < beats; a = b) {
    for (b = a + 1; b < beats && on[b] === on[a]; b++);
    if (!on[a]) continue;
    const was = climax[climax.length - 1];
    if (was && a - was[1] <= DIP) was[1] = b; else climax.push([a, b]);
  }
  return { hits: flux({ n, band, loud: loud * B }, n), at: near.map(v => Math.max(0, Math.min(1, 1 + (v - top) / (0.4 * top)))), climax: climax.filter(([a, b]) => b - a >= CLIMAX) };
}

/* ------------------------------------------------ os momentos da música, para a turma da fogueira */

const SOLO = 8, BRIDGE = 24, BREATH = 4, ALONE = 2500, TOP = 60;      // em batidas: menor solo de guitarra, a base que não o interrompe, e o respiro que não interrompe a voz; em ms: menor solo vocal; e o dó do meio (MIDI): linha mais grave que ele é riff
/** Solo de guitarra: a linha aguda manda, com a banda junto e sem voz. Solo vocal: a voz canta e a guitarra quase para. Trechos [início, fim], em batidas; e voice, onde há voz, em quadros. */
export function moments(heard, { when, high, solo }) {
  const n = solo.length, level = s => {                     // volume em volta de cada batida, e o de costume na música
    const beat = Float64Array.from({ length: n }, (_, b) => { const a = Math.round(when[b] * FPS / 1000), z = Math.min(s.n, Math.round(when[b + 1] * FPS / 1000)); let v = 0; for (let t = a; t < z; t++) v += s.all[t]; return z > a ? v / (z - a) : 0; });
    return { at: beat.map((_, b) => { const near = beat.subarray(Math.max(0, b - 2), b + 3); return near.reduce((a, v) => a + v, 0) / near.length; }), full: percentile(beat, 80) };
  };
  const [voice, guitar, drums] = [heard.voz, heard.guitarra, heard.bateria].map(level), faint = 0.08 * (voice.full + guitar.full + drums.full + level(heard.baixo).full);      // voz mais fraca que isto é resto dos outros
  const spans = (on, free, gap, least) => {                 // junta o que só um vazio curto separa, se free deixar, e tira o que é curto
    const out = [];
    for (let a = 0, b; a < n; a = b) {
      for (b = a + 1; b < n && on[b] === on[a]; b++);
      if (!on[a]) continue;
      const was = out[out.length - 1];
      if (was && a - was[1] <= gap && free.slice(was[1], a).every(v => v)) was[1] = b; else out.push([a, b]);
    }
    return out.filter(([a, b]) => least(a, b));
  };
  const base = solo.map((_, b) => voice.at[b] < Math.max(faint, 0.35 * voice.full) && guitar.at[b] > 0.5 * guitar.full && drums.at[b] >= 0.25 * drums.full);
  const quiet = solo.map((_, b) => guitar.at[b] < Math.max(faint, 0.4 * guitar.full)), sung = quiet.map((v, b) => v && voice.at[b] > Math.max(faint, 0.35 * voice.full)), alone = sung.map((v, b) => v || quiet[b] && !!(sung[b + 1] || sung[b + 2]));      // a mão deixa o violão um pouco antes da voz
  const lead = solo.map((v, b) => { const l = high.slice(Math.round(when[b] * FPS / 2000), Math.round(when[b + 1] * FPS / 2000)).filter(m => m).sort(); return !!v && base[b] && l[l.length >> 1] >= TOP; });
  const vol = smooth(heard.voz.all, 9), voz = [];           // a voz, sílaba a sílaba: respiro de até 0,35 s não fecha a boca
  if (heard.voz.loud > 2 * faint) for (let t = 0, e; t < vol.length; t = e + 1) {
    for (e = t; e < vol.length && vol[e] > Math.max(faint / 2, heard.voz.loud * 0.1); e++);
    const was = voz[voz.length - 1];
    if (e > t) { if (was && t - was[1] < 0.35 * FPS) was[1] = e; else voz.push([t, e]); }
  }
  return { voice: voz.filter(([a, b]) => b - a > 0.15 * FPS), solos: spans(lead, base, BRIDGE, (a, b) => b - a >= SOLO), vocals: spans(alone, alone.map(() => true), BREATH, (a, b) => when[b] - when[a] >= ALONE) };
}

/* ------------------------------------------------ tudo junto */

const PIECE = 15, OFF = 0.2, GAIN = 0.15;                    // segundos de cada pedaço; encaixe que diz que o andamento está errado; e o que outro tem de ganhar para o trocar
/** Confere o andamento com a bateria: a distância entre as batidas dela tem de cair nas semicolcheias. Senão, é outro parente do período, ou outro qualquer.
 *  Mede pedaço a pedaço, porque a banda pode mudar de andamento quando o riff entra. Devolve o de cada quadro. */
export function pace(f, period) {
  const mid = middle(f, 40), hits = [], size = PIECE * FPS, pieces = [];
  for (let t = 3; t < f.length - 3; t++) if (f[t] > mid[t] * 1.5 + 0.12 && f[t] >= f[t - 1] && f[t] > f[t + 1] && f[t] >= f[t - 2] && f[t] > f[t + 2] && f[t] >= f[t - 3] && f[t] > f[t + 3]) hits.push(t + (f[t - 1] - f[t + 1]) / (2 * (f[t - 1] - 2 * f[t] + f[t + 1]) || 1));
  if (hits.length < 40) return new Float64Array(f.length).fill(period);
  const fit = (p, hits, far = 2.2) => {                                // parte das distâncias que encaixa, menos a que encaixaria por acaso
    let ok = 0, all = 0;
    for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length && hits[j] - hits[i] < p * far; j++) { const x = (hits[j] - hits[i]) / (p / 4); all++; if (Math.abs(x - Math.round(x)) * p / 4 < 1.3) ok++; }
    return (ok / Math.max(1, all) - 2.6 / (p / 4)) / (1 - 2.6 / (p / 4));
  };
  for (let a = 0; a < f.length; a += size) pieces.push(hits.filter(t => t >= a && t < a + size));
  const full = pieces.filter(p => p.length >= 12), each = p => full.reduce((sum, h) => sum + fit(p, h), 0) / Math.max(1, full.length), slow = FPS * 60 / 80, fast = FPS * 60 / 210;
  const own = fit(period, hits);
  let best = period, most = own + GAIN;
  for (const r of [2 / 3, 3 / 4, 4 / 3, 3 / 2]) { const p = period * r; if (p < fast || p > slow) continue; const v = fit(p, hits); if (v > most) { most = v; best = p; } }
  if (full.length && each(best) < OFF) {                    // nem ele nem os parentes explicam a bateria: procura entre todos
    most = each(best) + GAIN;
    for (let p = fast; p <= FPS * 60 / 95; p *= 1.004) { const v = each(p); if (v > most) { most = v; best = p; } }
  }
  const sharp = (p, by, hits, v = -1) => { let out = p; for (let q = p * (1 - by); q <= p * (1 + by); q *= 1.001) { const x = fit(q, hits, 4.2); if (x > v) { v = x; out = q; } } return out; };
  best = sharp(best, 0.02, hits);
  const local = pieces.map(h => (h.length < 12 ? best : sharp(best, 0.16, h, Math.max(OFF, fit(best, h, 4.2)) + GAIN)));      // e o de cada pedaço, se for claramente outro ali
  return Float64Array.from(f, (_, t) => local[Math.min(local.length - 1, Math.floor(t / size))]);
}
const FINE = 4, KNOCK = 2;                                  // partes de um quadro, porque a batida quase nunca tem um número inteiro deles; e o peso da bateria nos ataques
/** As batidas, uma a uma: o caminho que passa pelos ataques sem fugir do período. É a conta de transcribe.js, em passos menores e com a bateria junto. */
export function follow(flux, knock, own) {
  const n = flux.length, at = (v, t) => { const i = t / FINE | 0, k = t % FINE / FINE; return v ? (v[i] || 0) * (1 - k) + (v[i + 1] || 0) * k : 0; }, all = n * FINE;
  const near = new Map(), plan = p => { if (!near.has(p)) { const lo = Math.floor(p * FINE * 0.75), cost = []; for (let d = lo; d <= p * FINE * 1.33; d++) cost.push(-1000 * Math.log(d / p / FINE) ** 2); near.set(p, { lo, cost }); } return near.get(p); };
  const hi = Math.ceil(own.reduce((a, b) => Math.max(a, b)) * FINE * 1.33), score = new Float64Array(all), back = new Int32Array(all).fill(-1);
  for (let t = 0; t < all; t++) {
    score[t] = at(flux, t) + KNOCK * at(knock, t);
    if (t <= hi) continue;
    const { lo, cost } = plan(own[Math.min(own.length - 1, t / FINE | 0)]);
    let k = 0, best = -Infinity;
    for (let i = 0; i < cost.length; i++) { const c = score[t - lo - i] + cost[i]; if (c > best) { best = c; k = i; } }
    score[t] += best; back[t] = t - lo - k;
  }
  const b = [];
  let t = all - hi;
  for (let i = t; i < all; i++) if (score[i] > score[t]) t = i;
  for (; t >= 0; t = back[t]) b.push(t / FINE);
  return refine(b.reverse());
}

/** As faixas em que o instrumento quase não toca. */
export function hushed(mix, stems) { const force = v => v.reduce((a, x) => a + x * x, 0) / v.length, full = force(mix); return Object.keys(stems).filter(k => force(stems[k]) < HUSH * HUSH * full); }
const ready = ({ peaks: { guitarra: g }, deeps: { baixo: b } }) => ({ found: { n: g.reduce((n, x) => n + x.n, 0), peaks: g.flatMap(x => x.peaks) }, deeps: { loud: glue(b.map(x => x.loud)), tall: glue(b.map(x => x.tall)) } });
/**
 * mix: a gravação; stems: { voz, bateria, baixo, guitarra, teclado? }, tudo mono a 22050 Hz. want: instrumentos pedidos.
 * got: o que já foi medido fora daqui, { beat: rhythm(mix), bands, tones, peaks e deeps: { faixa: pedaços de measure, na ordem } }; o resultado é o mesmo.
 * was: os acordes guardados desta música, { chords, mended, beats, cifra }: o que a pessoa corrigiu neles passa para os novos.
 * held: as batidas já achadas nesta música, em ms do som: instrumento somado depois segue as mesmas dos outros.
 * A voz não vira notas para os dedos (#165): pedida, traz só o que é da música, com as listas de notas vazias.
 * by: { instrumento: MAKER } (cura.js) pede as notas dele ao segundo gerador, que não faz bateria; sem isso, vale o de sempre.
 * Devolve { instrumento: notas no formato de shared/README.md, ou null se ele quase não toca }. Erro com .code 'muda'.
 */
export function listen(mix, stems, want, lead = 0, step = () => {}, was = null, got = null, held = null, by = {}) {
  const parts = (k, v) => (got ? whole(got.bands[k]) : bands(v)), tall = (k, v) => { const p = got?.tones[k]; return p ? { n: p.reduce((n, x) => n + x.n, 0), all: glue(p.map(x => x.all)) } : tones(v, fft); };
  const pcm = { ...stems, guitarra: stems.teclado ? stems.guitarra.map((x, i) => x + stems.teclado[i]) : stems.guitarra }, heard = {}, keys = ['voz', 'bateria', 'baixo', 'guitarra', ...want.includes('teclado') && stems.teclado ? ['teclado'] : []];
  keys.forEach((k, i) => { heard[k] = parts(k, k === 'teclado' ? stems.teclado : pcm[k]); step(0.3 * (i + 1) / keys.length); });
  const beat = got?.beat ?? rhythm(mix, v => step(0.3 + v * 0.3)), knock = stems.bateria.length ? flux(heard.bateria, Math.min(heard.bateria.n, beat.flux.length)) : null;
  if (beat.peaks.length < 8) throw Object.assign(new Error('muda'), { code: 'muda' });
  const ms = held ?? grid(follow(beat.flux, knock, pace(knock, period(beat.flux)))), time = tick => Math.round(timeAt(ms, tick)) + lead, sets = {}, hands = {}, out = {};
  const force = v => Math.sqrt(v.reduce((a, x) => a + x * x, 0) / v.length), full = force(mix);
  const guide = trace(tall('guitarra', pcm.guitarra), heard.guitarra.n, ms), acts = moments(heard, guide), lift = power(heard, guide.when), span = list => list.map(([a, b]) => [time(a * RES), time(b * RES)]);
  const sing = force(stems.voz) < HUSH * full ? null : voiceOf(heard.voz, stems.voz), melody = sing ? melodyOf(sing, acts.voice, lead) : [], mouth = acts.voice.length ? mouthOf(heard.voz, acts.voice, lead) : null;      // a melodia é da música: vai com as notas de qualquer instrumento
  want.forEach((k, i) => {
    if (force(k === 'teclado' ? stems.teclado : pcm[k]) < HUSH * full) { sets[k] = null; return; }
    const alone = k === 'teclado' ? { ...heard, guitarra: parts('so', stems.guitarra) } : Object.fromEntries(Object.entries(heard).filter(([o]) => o !== 'teclado'));
    sets[k] = k === 'bateria' ? drumsOf(heard.bateria, ms) : k === 'voz' ? [[], [], [], []] : expertOf(k, alone, ms, k === 'guitarra' ? guide : trace(tall(k, k === 'teclado' ? stems.teclado : pcm[k]), alone[k].n, ms, k !== 'baixo'), pcm[k], lift, by?.[k]);
    if (sets[k]?.moves) hands[k] = sets[k].moves;
    if (sets[k] && k !== 'voz') sets[k] = Array.isArray(sets[k][0]) ? [...easier(sets[k], ms), sets[k]] : levels(sets[k], ms, by?.[k] === MAKER ? LADDER : undefined);
    step(0.6 + 0.3 * (i + 1) / want.length);
  });
  const last = Math.max(0, ...Object.values(sets).map(s => (s ? s[3].reduce((n, [t, len]) => Math.max(n, t + len), 0) : 0))), end = Math.max(RES * 8, last || (ms.length - 9) * RES), beats = [];
  for (let t = 0; t <= end + RES * 8; t += RES) beats.push(time(t));
  const solo = beats.map((_, b) => acts.solos.some(([a, z]) => b >= a && b < z)), found = cifra({ guitar: pcm.guitarra, bass: stems.baixo, T: guide.T, fft, ...got && ready(got) }, beats.map(b => b - lead), solo).map(([t, name]) => [t + lead, name]);
  const { chords, mended } = was ? keep(found, was, was.cifra ? [] : changes(harmony(mix, was.beats.map(b => b - lead)), was.beats)) : { chords: found }, bars = beats.map((_, i) => i).filter(i => i % 4 === 0);
  for (const k of want) {
    const all = sets[k];
    out[k] = all && { v: 1, cifra: CIFRA, beats, bars, solos: span(acts.solos), vocals: span(acts.vocals), climax: span(lift.climax), voice: acts.voice.map(s => s.map(t => Math.round(t * 1000 / FPS) + lead)), notes: all.map(s => rows(s, all[3].at(-1)?.[0], time).map((r, i) => { if (s[i][3]) r[4] = s[i][3]; return r; })), ...melody.length >= 8 && { melody }, ...mouth && { mouth }, chords, ...mended?.length && { mended }, ...hands[k] && { moves: hands[k].map(([a, b, how, by]) => [time(a), time(b), how, by]) } };
  }
  step(1);
  return out;
}
