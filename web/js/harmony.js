// Acha os acordes de uma gravação, um por batida, sempre o mais simples que explica o som.
// Harmony.java dá o mesmo resultado e chord_finder.py é o do disco (conferidos nos testes).
const RATE = 11025, WIN = 4096, HOP = 1024, LO = 20, HI = 600;       // 54 a 1615 Hz, com 2,7 Hz por faixa
const NAME = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
// Tipo, notas acima da raiz com o peso de cada uma, e quanto ele precisa ganhar dos mais simples
const KIND = [
  ['', [[0, 1], [4, 1], [7, 0.9]], 0], ['m', [[0, 1], [3, 1], [7, 0.9]], 0], ['7', [[0, 1], [4, 0.9], [7, 0.7], [10, 0.8]], 0.04],
  ['m7', [[0, 1], [3, 0.9], [7, 0.7], [10, 0.8]], 0.04], ['7M', [[0, 1], [4, 0.9], [7, 0.7], [11, 0.8]], 0.07], ['dim', [[0, 1], [3, 1], [6, 1]], 0.01],
];

/** Picos do espectro de cada quadro: [quadro, faixa com fração, força]. from (par), to e at (par): só esses quadros, com pcm da amostra at em diante. */
export function frames(pcm, from = 0, to = Math.max(1, Math.floor((pcm.length >> 1) / HOP)), at = 0) {
  const half = pcm.length >> 1, n = to - from, peaks = [];
  const win = new Float64Array(WIN), rev = new Uint16Array(WIN), co = new Float64Array(WIN / 2), si = new Float64Array(WIN / 2);
  for (let i = 0; i < WIN; i++) { win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1)); rev[i] = rev[i >> 1] >> 1 | (i & 1 ? WIN / 2 : 0); }
  for (let i = 0; i < WIN / 2; i++) { co[i] = Math.cos(2 * Math.PI * i / WIN); si[i] = -Math.sin(2 * Math.PI * i / WIN); }
  const re = new Float64Array(WIN), im = new Float64Array(WIN), mag = new Float64Array(HI + 2);
  const x = i => i >= 0 && i < half ? (pcm[i * 2] + pcm[i * 2 + 1]) / 2 : 0;
  for (let t = 0; t < n; t += 2) {
    for (let i = 0; i < WIN; i++) { const a = (from + t) * HOP - WIN / 2 + i - at / 2, r = rev[i]; re[r] = x(a) * win[i]; im[r] = x(a + HOP) * win[i]; }
    for (let size = 2; size <= WIN; size *= 2) {
      const h = size / 2, by = WIN / size;
      for (let s = 0; s < WIN; s += size) for (let k = 0; k < h; k++) {
        const p = s + k, q = p + h, wr = co[k * by], wi = si[k * by], xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr;
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
      }
    }
    for (let f = 0; f < 2 && t + f < n; f++) {
      let top = 0;
      for (let k = LO - 1; k <= HI + 1; k++) {
        const j = WIN - k, a = f ? im[k] + im[j] : re[k] + re[j], b = f ? re[j] - re[k] : im[k] - im[j];
        mag[k] = Math.sqrt(a * a + b * b);
        top = Math.max(top, mag[k]);
      }
      for (let k = LO; k <= HI; k++) {
        const m = mag[k];
        if (m <= mag[k - 1] || m < mag[k + 1] || m < top * 0.04) continue;
        const d = (mag[k + 1] - mag[k - 1]) / (2 * (2 * m - mag[k - 1] - mag[k + 1]) + 1e-9);        // topo entre uma faixa e outra
        peaks.push([from + t + f, k + d, Math.sqrt(m)]);
      }
    }
  }
  return { n, peaks };
}

/** pcm mono a 22050 Hz; ms: instante de cada batida no arquivo. -> um nome por batida, '' onde não há som. */
export function harmony(pcm, ms) {
  const { n, peaks } = frames(pcm), beats = ms.length;
  let up = 0, side = 0;                                     // afinação da gravação, na volta de um semitom
  const semis = peaks.map(([, k]) => 12 * Math.log2(k * RATE / WIN / 440) + 69);
  peaks.forEach(([, , m], i) => { const a = 2 * Math.PI * semis[i]; up += m * Math.cos(a); side += m * Math.sin(a); });
  const tune = Math.atan2(side, up) / (2 * Math.PI);
  const all = new Float64Array(n * 12), bass = new Float64Array(n * 12);
  peaks.forEach(([t, , m], i) => {
    const s = semis[i] - tune, note = Math.round(s), off = Math.abs(s - note), c = note % 12;
    if (off > 0.35) return;                                 // entre duas notas: batuque ou voz escorregando
    const w = m * (1 - off);
    all[t * 12 + c] += w;
    if (note < 55) bass[t * 12 + c] += w * (55 - note) / 12;
  });
  const score = new Float64Array(beats * 72), loud = new Float64Array(beats);
  for (let b = 0; b < beats; b++) {
    const c = new Float64Array(12), g = new Float64Array(12), at = x => Math.min(n, Math.max(0, Math.round(x * RATE / 1000 / HOP)));
    const from = at(ms[b]), to = Math.max(from + 1, at(b + 1 < beats ? ms[b + 1] : ms[b] + 500));
    for (let t = from; t < Math.min(n, to); t++) for (let i = 0; i < 12; i++) { c[i] += all[t * 12 + i]; g[i] += bass[t * 12 + i]; }
    let len = 0, deep = 0;
    for (let i = 0; i < 12; i++) { len += c[i] * c[i]; deep = Math.max(deep, g[i]); }
    loud[b] = len = Math.sqrt(len);
    if (!len) continue;
    KIND.forEach(([, tones, price], k) => {
      let size = 0;
      for (const [, w] of tones) size += w * w;
      size = Math.sqrt(size);
      for (let r = 0; r < 12; r++) {
        let s = 0;
        for (const [d, w] of tones) s += c[(r + d) % 12] * w;
        score[b * 72 + k * 12 + r] = s / (len * size) - price + (deep > 0 ? 0.28 * g[r] / deep : 0);
      }
    });
  }
  // Caminho mais provável: trocar custa, e custa menos no começo do compasso
  const best = new Float64Array(72), back = new Int16Array(beats * 72);
  for (let b = 0; b < beats; b++) {
    let top = 0;
    for (let i = 1; i < 72; i++) if (best[i] > best[top]) top = i;
    const jump = best[top] - (b % 4 === 0 ? 0.12 : b % 2 === 0 ? 0.18 : 0.27);
    for (let i = 0; i < 72; i++) {
      const stay = best[i] >= jump;
      back[b * 72 + i] = stay ? i : top;
      best[i] = (stay ? best[i] : jump) + score[b * 72 + i];
    }
  }
  let i = 0, peak = 0;
  for (let k = 1; k < 72; k++) if (best[k] > best[i]) i = k;
  for (const x of loud) peak = Math.max(peak, x);
  const out = new Array(beats);
  for (let b = beats - 1; b >= 0; b--) { out[b] = loud[b] > peak * 0.05 ? NAME[i % 12] + KIND[Math.floor(i / 12)][0] : ''; i = back[b * 72 + i]; }
  return out;
}

/** Só as trocas: [[instante, nome]]. */
export function changes(names, times) {
  const out = [];
  names.forEach((n, b) => { if (n && n !== out[out.length - 1]?.[1]) out.push([times[b], n]); });
  return out;
}
