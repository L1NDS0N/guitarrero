// O que a mão faz entre uma nota e outra: escorrega (slide), puxa a corda (bend) ou liga duas notas sem palhetar (hammer-on e pull-off).
// Procura no som do instrumento o desenho inteiro andando para o lado: todas as parciais sobem ou descem juntas. Trecho que volta é ouvido somado com as vezes mais parecidas.
// Quem decide é um ajuste pequeno (moves-fit.js), tirado de músicas inventadas com resposta conhecida e de marcas feitas à mão: tools/pipeline/moves_fit.py.
import { WEIGHTS } from './moves-fit.js';
import { RATE, RES, timeAt } from './transcribe.js';

const STEP = RES / 4, THIN = 4, HOP = 64, WIN = 320, SIZE = 512, FPS = RATE / THIN / HOP;      // basta o som até 1,8 kHz: um quarto das amostras, e as contas ficam cinco vezes mais leves
const LOW = 46, FINE = 4, J = 192, R = 40;                  // de 116 Hz a 1,8 kHz, quatro faixas por semitom; 40 quadros por batida
const KIN = 5, SOFT = 0.9, FLOOR = 0.2, STILL = 0.85;                     // vezes somadas; e o quanto o caminho tem de passar do que ficou parado
export const SLIDE = 1, BEND = 2, TIE = 3;
const PATHS = [[1, 0.08], [2, 0.06], [2, 0.1], [2, 0.15], [3, 0.08], [3, 0.13], [3, 0.2], [4, 0.08], [4, 0.13], [4, 0.2], [5, 0.1], [5, 0.17], [7, 0.13], [7, 0.2], [10, 0.17], [10, 0.25]]      // semitons e segundos
  .flatMap(([s, d]) => [[s, d], [-s, d]]);
const pitch = Float64Array.from({ length: J }, (_, j) => 440 * 2 ** ((LOW + j / FINE - 69) / 12));

/** Quanto cada altura se destaca das vizinhas a cada 12 ms. Janela mais curta que a das notas: um slide dura um décimo de segundo. */
function look(sound, fft) {
  const low = Float64Array.from({ length: 8 * THIN + 1 }, (_, i) => { const x = i - 4 * THIN, a = Math.PI * x / THIN * 0.9; return (x ? Math.sin(a) / a : 1) * (0.5 + 0.5 * Math.cos(Math.PI * x / (4 * THIN + 1))); }), unit = low.reduce((a, v) => a + v, 0), pcm = new Float32Array(Math.floor(sound.length / THIN));
  for (let i = 4; i < pcm.length - 4; i++) { let v = 0; for (let k = 0, a = (i - 4) * THIN; k < low.length; k++) v += low[k] * sound[a + k]; pcm[i] = v / unit; }
  const n = Math.floor(pcm.length / HOP), all = new Float32Array(n * J), vol = new Float32Array(n), re = new Float64Array(SIZE), im = new Float64Array(SIZE), mag = new Float64Array(SIZE / 2 + 2), row = new Float64Array(J), wide = 14;
  const win = Float64Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN)), at = pitch.map(f => f * SIZE * THIN / RATE), top = Math.ceil(at[J - 1]) + 1;
  for (let t = 0; t < n; t += 2) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < WIN; i++) { const a = t * HOP - WIN / 2 + i; re[i] = (pcm[a] || 0) * win[i]; im[i] = (pcm[a + HOP] || 0) * win[i]; }
    fft(re, im);
    for (let f = 0; f < 2 && t + f < n; f++) {
      for (let k = 0; k <= top; k++) { const j = SIZE - k & SIZE - 1, p = f ? im[k] + im[j] : re[k] + re[j], q = f ? re[j] - re[k] : im[k] - im[j]; mag[k] = Math.log(Math.sqrt(p * p + q * q) / 2 + 0.01 / THIN); }
      let loud = 0, sum = 0, m = 0;
      for (let j = 0; j < J; j++) { const i = Math.floor(at[j]), r = at[j] - i; row[j] = mag[i] * (1 - r) + mag[i + 1] * r; loud += Math.exp(row[j]) / J; }
      vol[t + f] = loud;
      for (let j = -wide; j < J; j++) {
        if (j + wide < J) { sum += row[j + wide]; m++; }
        if (j - wide - 1 >= 0) { sum -= row[j - wide - 1]; m--; }
        if (j >= 0) all[(t + f) * J + j] = Math.max(-0.2, Math.min(2.5, row[j] - sum / m));
      }
    }
  }
  return { n, all, vol };
}
/** Os quadros na régua das batidas, cada batida somada com as que mais se parecem com ela entre as que se repetem. */
function gather({ n, all, vol }, when, root) {
  const beats = root.length, one = R * J, warp = new Float32Array(beats * one), out = new Float32Array(beats * one), small = (R / 4) * (J / 2), looks = [], loud = [...vol].sort((a, b) => a - b)[Math.floor(n * 0.6)] || 1;
  for (let b = 0; b < beats; b++) {
    const sign = new Float32Array(small);
    for (let k = 0; k < R; k++) {
      const x = (when[b] + (when[b + 1] - when[b]) * k / R) * FPS / 1000, i = Math.min(n - 2, Math.floor(x)), r = Math.min(1, x - i), p = Math.min(1, vol[i] / loud) * (1 - r), q = Math.min(1, vol[i + 1] / loud) * r;
      for (let j = 0; j < J; j++) { const v = warp[b * one + k * J + j] = all[i * J + j] * p + all[(i + 1) * J + j] * q; sign[(k >> 2) * (J / 2) + (j >> 1)] += Math.max(0, Math.min(1.5, v)) / 8; }
    }
    let s = 1e-9;
    for (let k = 0; k < R / 4; k++) { const row = sign.subarray(k * J / 2, (k + 1) * J / 2); let mean = 0; for (const v of row) mean += v / row.length; for (let j = 0; j < row.length; j++) { row[j] -= mean; s += row[j] * row[j]; } }
    looks.push(sign.map(v => v / Math.sqrt(s)));
  }
  const groups = new Map();
  root.forEach((r, b) => groups.get(r)?.push(b) ?? groups.set(r, [b]));
  for (const list of groups.values()) for (const b of list) {
    let near = list.filter(k => k !== b).map(k => { let v = 0; for (let i = 0; i < small; i++) v += looks[b][i] * looks[k][i]; return [k, Math.max(0, Math.min(1, v)) ** 2]; }).sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, KIN - 1);
    near = [[b, Math.max(near[0]?.[1] ?? 1, 0.2)], ...near.filter(([, w]) => w >= 0.35 * near[0][1])];
    const sum = near.reduce((v, [, w]) => v + w, 0);
    for (const [k, w] of near) for (let i = 0, a = k * one, z = b * one; i < one; i++) out[z + i] += warp[a + i] * w / sum;
  }
  return out.map(v => Math.max(0, Math.min(1.2, v)));
}
/** Os pontos em que o desenho parece andar, com as medidas de cada um: { t (quadro), at (ms), s (semitons, para cima ou para baixo), d (segundos), x }. */
export function doubts(pcm, fft, { root, when, sense }) {
  const beats = root.length, X = gather(look(pcm, fft), when, root), n = beats * R, gaps = root.map((_, b) => when[b + 1] - when[b]).sort((a, b) => a - b), dt = gaps[beats >> 1] / 1000 / R, best = new Float32Array(n), who = new Uint8Array(n), bands = new Float32Array(n * 3);
  const time = t => { const b = Math.min(beats - 1, Math.floor(t / R)); return when[b] + (when[b + 1] - when[b]) * (t / R - b); };
  const four = new Float32Array((n + 1) * J);              // média de quatro quadros a partir de t
  for (let t = 0; t + 4 <= n; t++) for (let j = 0, i = t * J; j < J; j++, i++) four[i] = (X[i] + X[i + J] + X[i + 2 * J] + X[i + 3 * J]) / 4;
  const stay = new Uint8Array(n);                           // nada mudou de antes para depois: ninguém andou ali
  for (let t = 9; t < n - 9; t++) { let x = 0, y = 1e-6, z = 1e-6; for (let j = 0, a = (t - 9) * J, b = (t + 5) * J; j < J; j++, a++, b++) { x += four[a] * four[b]; y += four[a] * four[a]; z += four[b] * four[b]; } if (x > STILL * Math.sqrt(y * z)) stay[t] = 1; }
  PATHS.forEach(([s, d], c) => {
    const len = Math.max(4, Math.round(d / dt)), from = -Math.floor(len / 2), q = s * FINE, lo = Math.max(0, -q), hi = Math.min(J, J - q), parts = len >= 5 ? 5 : len;
    const steps = Array.from({ length: len }, (_, k) => (from + k) * J + Math.round(q * (k + 0.5) / len)), cut = Array.from({ length: parts + 1 }, (_, p) => Math.floor(p * len / parts));
    for (let t = 4 - from + (from & 1); t < n - len - from - 4; t += 2) {
      if (stay[t]) continue;
      const pre = (t + from - 4) * J, pos = (t + from + len) * J, base = t * J;
      let a = 0, b = 0, h = 0;
      for (let j = lo; j < hi; j++) {
        const x = four[pre + j], y = four[pos + j + q];
        if (x <= 0.2 && y <= 0.2) continue;
        const still = SOFT * Math.max(four[pos + j], four[pre + j + q]) + FLOOR;
        if (still >= 0.9) continue;
        let least = 0.9;
        for (let p = 0; p < parts && least > still; p++) { let v = 0; for (let k = cut[p]; k < cut[p + 1]; k++) v += X[base + j + steps[k]]; least = Math.min(least, v / (cut[p + 1] - cut[p])); }
        if (least > still) { const v = (least - still) / 4; if (j < 48) a += v; else if (j < 96) b += v; else h += v; }
      }
      const sum = a * 1.2 + b + h * 0.8;
      if (sum > best[t]) { best[t] = sum; who[t] = c; bands[t * 3] = a; bands[t * 3 + 1] = b; bands[t * 3 + 2] = h; }
    }
  });
  const out = [], mean = (a, z) => { const v = new Float64Array(J), x = Math.max(0, a), y = Math.min(n, z); for (let t = x; t < y; t++) for (let j = 0; j < J; j++) v[j] += X[t * J + j] / (z - a); return v; };
  for (let t = 8; t < n - 8; t += 2) {
    if (best[t] <= 0.15) continue;
    let top = true;
    for (let k = t - 8; top && k <= t + 8; k += 2) top = best[k] < best[t] || best[k] === best[t] && k >= t;
    if (!top) continue;
    const [s, d] = PATHS[who[t]], q = s * FINE, half = Math.floor(d / dt / 2), pre = mean(t - half - 6, t - half), pos = mean(t + half, t + half + 6), at = time(t);
    const like = m => { let x = 0, y = 0, z = 0; for (let j = Math.max(0, -m); j < Math.min(J, J - m); j++) { x += pre[j] * pos[j + m]; y += pre[j] * pre[j]; z += pos[j + m] * pos[j + m]; } return x / (Math.sqrt(y) + 1e-3) / (Math.sqrt(z) + 1e-3); };
    let loud = 0;
    for (let j = 0; j < J; j++) loud += X[t * J + j] / J;
    const hit = (a, z) => { let v = 0; for (let k = Math.floor((at / 1000 + a) * FPS); k <= (at / 1000 + z) * FPS; k++) v = Math.max(v, sense[k] ?? 0); return v; };
    // rampa ou degrau: no meio do caminho o som está entre as duas alturas, ou ainda nas duas pontas?
    const wide = Math.max(4, 2 * half), A = mean(t - wide, t - (wide >> 1)), Z = mean(t + (wide >> 1), t + wide), M = mean(t - 1, t + 2);
    let ramp = 0, step = 0, sum = 0;
    for (let j = Math.max(0, -q); j < Math.min(J, J - q); j++) if (pitch[j] * Math.abs(2 ** (s / 12) - 1) >= 60) {
      const w = Math.min(A[j], Z[j + q]), m = j + q / 2;
      sum += w; ramp += w * Math.max(M[Math.max(0, m - 1)], M[m], M[Math.min(J - 1, m + 1)]); step += w * Math.max(M[j], M[j + q]);
    }
    out.push({ t, at, s, d, x: [Math.log(bands[t * 3] + 0.05), Math.log(bands[t * 3 + 1] + 0.05), Math.log(bands[t * 3 + 2] + 0.05), like(0), like(q), Math.log(Math.abs(s)), Math.log(d), loud, Math.log(best[t]), hit(-0.035, 0.05), hit(-0.2, -0.045), hit(0.06, 0.15), ramp / (sum + 0.3), step / (sum + 0.3), Math.log(sum + 0.3)] });
  }
  return out;
}

/* ------------------------------------------------ do som para as notas */

const SURE = 0.7, DOUBT = 0.2, NEAR = 0.12;                 // certeza que basta, na média das vezes em que há alguma; e, em batidas, até onde é o mesmo gesto
const ROOM = 200, LATE = 150, HOLD = 1500;                  // ms: da saída à chegada, no mínimo; o quanto a nota de chegada pode atrasar; e o quanto uma nota soa antes de escorregar
const JOIN = [120, 600], SPAN = 5, PLUCK = 0.5, LOUDER = 0.1, PICKED = 0.8;     // ligada: ms entre as duas; semitons; e a segunda entra sem palhetada, nem mais forte que a primeira. PICKED: palhetada com certeza
const sure = x => { const { mean, dev, hide, bias, out, base } = WEIGHTS, z = x.map((v, i) => (v - mean[i]) / dev[i]); return 1 / (1 + Math.exp(-out.reduce((a, w, h) => a + w * Math.tanh(hide[h].reduce((b, v, i) => b + v * z[i], bias[h])), base))); };

/**
 * notes: as notas de expertOf ({ q, len, tall, p, both }), na ordem; muda a lista: slide sem nota de chegada ganha uma.
 * song: { root, times, when, ms, sense, at (q, o quadro do ataque), vol }. Devolve [tick da saída, tick da chegada, gesto, semitons].
 */
export function moves(notes, pcm, fft, song) {
  const { root, times, ms, sense, vol, at } = song, time = q => timeAt(ms, q), out = [], seen = new Map(), found = [];
  moves.last = doubts(pcm, fft, song);                      // guardadas para tools/pipeline/moves_bench.mjs
  for (const { t, at: mid, s, d, x } of moves.last) { const b = Math.floor(t / R), p = sure(x); if (p > DOUBT) seen.set(root[b], [...seen.get(root[b]) ?? [], { b, x: t / R - b, mid, s, d: d * 1000, p }]); }
  for (const list of seen.values()) {                       // o trecho volta com o gesto ou sem ele; a certeza é a mesma em todas as voltas em que ele aparece
    list.sort((a, b) => b.p - a.p || a.b - b.b || a.x - b.x);
    while (list.length) {
      const [e] = list, own = new Map();
      for (const o of list.filter(o => Math.abs(o.x - e.x) < NEAR && o.s * e.s > 0)) { if (!own.has(o.b)) own.set(o.b, o); list.splice(list.indexOf(o), 1); }
      const all = [...own.values()];
      if (all.reduce((v, o) => v + o.p, 0) / all.length >= SURE) for (const o of all) found.push({ ...e, b: o.b, mid: o.mid });
    }
  }
  const strike = q => { const t = at(q); let v = 0; for (let k = Math.max(0, t - 6); k < t + 6; k++) v = Math.max(v, sense[k] ?? 0); return v; };
  const spot = new Map(notes.map(x => [x.q, x])), fresh = new Map(), done = new Set();
  for (const e of found.sort((a, b) => a.mid - b.mid)) {
    const from = e.mid - e.d / 2, to = e.mid + e.d / 2, line = [...spot.values()].sort((a, b) => a.q - b.q), i = line.filter(x => time(x.q) <= from + 70).length - 1, a = line[i], z = line[i + 1];
    if (!a || from - time(a.q) > HOLD || done.has(a.q)) continue;
    let y = z;
    if (!z || time(z.q) > to + LATE) {
      let q = a.q + STEP;
      while (time(q) < Math.max(time(a.q) + ROOM, e.mid)) q += STEP;
      if (time(q) > to + ROOM + 50 || z && time(z.q) - time(q) < LATE || q >= root.length * RES) { out.push([a.q, a.q, BEND, e.s]); continue; }
      const key = `${root[Math.floor(q / RES)]} ${q % RES} ${e.s}`, p = fresh.get(key) ?? { ...a.p, tall: a.tall + e.s, slid: true, added: true }, rest = a.q + a.len - q;      // a nota nova é a mesma em todas as voltas
      fresh.set(key, p);
      spot.set(q, y = { q, p, tall: p.tall, len: rest >= RES ? rest : 0, both: false, full: a.full, solo: a.solo });
    } else if (strike(z.q) > PICKED) continue;               // a nota de chegada foi palhetada: não é slide
    done.add(a.q);
    for (const n of [a, y]) { n.both = !!a.full; n.wide = 0; n.p.slid = true; }      // acorde que escorrega: as duas pontas são duplas (#250)
    a.len = Math.min(a.len, y.q - a.q - RES / 8);
    out.push([a.q, y.q, SLIDE, e.s]);
  }
  notes.splice(0, Infinity, ...[...spot.values()].sort((a, b) => a.q - b.q));
  // Ligadas: a altura muda e a segunda nota entra sem palhetada, na média de todas as vezes
  const soft = new Map(), level = (a, z) => { let v = 0; for (let t = Math.max(0, a); t < z; t++) v += vol[Math.min(t, vol.length - 1)]; return v / (z - a) + 1e-6; };
  const added = new Set(fresh.values());
  for (const x of notes) if (!added.has(x.p)) {
    const t = at(x.q), m = soft.get(x.p) ?? soft.set(x.p, { hit: 0, up: 0, n: 0 }).get(x.p);
    m.hit += strike(x.q); m.up += Math.log(level(t + 2, t + 7) / level(t - 8, t - 2)); m.n++;
  }
  const busy = new Set(out.flatMap(([a, b]) => [a, b]));
  notes.forEach((x, i) => {
    const w = notes[i - 1], m = soft.get(x.p), gap = w && time(x.q) - time(w.q), s = w && x.tall - w.tall;
    if (w && m && !x.wide && !w.wide && !busy.has(x.q) && !busy.has(w.q) && gap >= JOIN[0] && gap <= JOIN[1] && s && Math.abs(s) <= SPAN && m.hit / m.n < PLUCK && m.up / m.n < LOUDER) { out.push([w.q, x.q, TIE, s]); w.both = x.both = false; busy.add(x.q); }
  });
  return out.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}
