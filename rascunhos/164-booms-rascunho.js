// Onde a música explode: a entrada do refrão, do riff pesado, da banda depois de uma parada. É onde caem as luas (moons.js). Não mexe em nota nenhuma.
const FPS_MS = 1000, BACK = 8, AHEAD = 16, LEAST = 0.16, APART = 24;      // batidas de antes e de depois que se comparam; quanto o som tem de crescer; batidas entre duas explosões
const PARTS = [['bateria', 1], ['guitarra', 1.2], ['baixo', 0.6], ['voz', 0.8]];

/** Quanto cada batida soa, de 0 a 1 ou pouco mais: a soma dos instrumentos, cada um medido pelo costume dele. heard: as faixas de ear.js; when: hora de cada batida, em ms; fps: quadros por segundo. */
export function might(heard, when, fps) {
  const n = when.length - 1, sum = new Float64Array(n), all = PARTS.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of PARTS) {
    const s = heard[k];
    if (!s?.n) continue;
    const beat = sum.map((_, b) => { const a = Math.round(when[b] * fps / FPS_MS), z = Math.min(s.n, Math.round(when[b + 1] * fps / FPS_MS)); let v = 0; for (let t = a; t < z; t++) v += s.all[t]; return z > a ? v / (z - a) : 0; }), full = [...beat].sort((a, b) => a - b)[Math.floor(n * 0.85)] || 1;
    for (let b = 0; b < n; b++) sum[b] += w / all * Math.min(1.3, beat[b] / full);
  }
  return sum;
}
/** Batidas em que a música explode, da primeira à última: [batida, tamanho]. */
export function booms(f) {
  const n = f.length, at = [0];
  for (let b = 0; b < n; b++) at.push(at[b] + f[b]);
  const mean = (a, b) => (a = Math.max(0, a), b = Math.min(n, b), b > a ? (at[b] - at[a]) / (b - a) : 0), grow = f.map((_, b) => (b < 4 || b > n - 8 ? 0 : mean(b, b + AHEAD) - mean(b - BACK, b) + 0.3 * (mean(b, b + 2) - mean(b - 2, b))));
  const out = [];
  for (const [v, b] of [...grow].map((v, b) => [v, b]).sort((a, b) => b[0] - a[0] || a[1] - b[1])) { if (v < LEAST) break; if (out.every(([o]) => Math.abs(o - b) >= APART)) out.push([b, v]); }
  return out.sort((a, b) => a[0] - b[0]);
}
