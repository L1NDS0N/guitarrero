// A turma e a música: em que passo ela anda e onde é o solo vocal. Só contas; quem desenha é src/scene.c. Igual a Acts.java e a acts() em src/game.c.
const FAST = 600, GAP = 4000, LEAST = 2500;                // batida mais curta que isto, em ms, é depressa demais para um boneco; vazio das notas e trecho cantado que bastam

/** Batidas da música em cada passo da turma: 1, 2 ou 4. Ela anda de 50 a 100 passos por minuto, sempre no compasso. */
export function pace(beats) {
  const n = beats.length - 1, gap = n > 0 ? (beats[n] - beats[0]) / n : FAST;
  return gap * 2 < FAST ? 4 : gap < FAST ? 2 : 1;
}
/** Onde há voz, [início, fim] em ms: o que ear.js ouviu na faixa da voz ou, em notas sem essa marca, cada verso pelo tempo de cantá-lo, e não até o próximo. */
export const voices = (chart, lyrics) => chart.voice ?? lyrics.map(([a, b, s]) => [a, Math.min(b, a + Math.max(1200, 160 * s.length))]);
/**
 * A boca de quem canta (issue 162), { at, v }: o quanto abre a cada BEAT ms desde at, de 0 a 9. É o volume da voz, que ear.js mediu ao trazer a música; em notas
 * de antes dessa medida, cada sílaba da melodia; null: sem uma nem outra, e a boca segue voices, no tempo da música. Feita uma vez, ao abrir a música.
 */
export const BEAT = 50;
export function mouth(chart) {
  if (chart.mouth) return { at: chart.mouth[0], v: Uint8Array.from(chart.mouth[1], Number) };
  const m = chart.melody, last = m?.[m.length - 1];
  if (!last) return null;
  const v = new Uint8Array(Math.ceil((last[0] + last[1]) / BEAT) + 1);
  for (const [a, b] of chart.voice ?? []) for (let i = Math.ceil(a / BEAT); i * BEAT < b && i < v.length; i++) v[i] = 3;
  for (const [ms, len, tall] of m) {                        // abre no ataque, vai fechando, e quase fecha antes da próxima
    const a = Math.round(ms / BEAT), n = Math.max(1, Math.round(len / BEAT));
    for (let i = 0; i < n && a + i < v.length; i++) v[a + i] = n > 1 && i === n - 1 ? 2 : (tall ? 8 : 6) - Math.min(3, i >> 1);
  }
  return { at: 0, v };
}
/** Abertura da boca nesta hora, de 0 a 4096, sem degraus; -1: não se sabe. */
export function gape(m, now) {
  if (!m) return -1;
  const x = (now - m.at) / BEAT, i = Math.floor(x), a = m.v[i] ?? 0, b = m.v[i + 1] ?? 0, k = a + (b - a) * (x - i);
  return k > 0 ? Math.min(4096, Math.round(700 + 377 * k)) : 0;
}
/** Solo vocal, [início, fim] em ms: os trechos que ear.js marcou ou, em notas sem essa marca, os versos cantados num vazio das notas do Expert. */
export function vocals(chart, lyrics) {
  if (chart.vocals) return chart.vocals;
  const out = [];
  let from = 0;                                             // até onde a nota de antes soa
  for (const [ms, len] of [...chart.notes[3], [1e9, 0]]) {
    const near = ms - from < GAP ? [] : lyrics.filter(([a, b]) => b > from + 300 && a < ms - 900);
    if (near.length) {                                      // larga o violão depois da última nota e volta a ele antes da próxima
      const a = Math.max(from + 300, near[0][0] - 400), b = Math.min(ms - 900, near[near.length - 1][1] + 400);
      if (b - a >= LEAST) out.push([a, b]);
    }
    from = Math.max(from, ms + len);
  }
  return out;
}
