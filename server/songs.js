// Músicas do projeto e a maior pontuação possível de cada uma, para recusar resultado impossível.
import { readFileSync } from 'node:fs';

const shared = new URL('../shared/', import.meta.url), read = f => JSON.parse(readFileSync(new URL(f, shared)));
const cat = read('catalog.json'), LANES = cat.lanes;
const charts = new Map(cat.songs.map(s => [s.id, read(s.chart)])), limits = new Map();
export const songs = new Map(cat.songs.map(s => [s.id, s]));
export const LEAD = cat.lead_ms;

// Teto: tudo certo, com o multiplicador do combo sempre dobrado pelo Star Power
export function limit(song, diff, lanes) {
  const k = `${song}/${diff}/${lanes}`;
  if (!limits.has(k)) {
    const col = 3 + LANES.indexOf(lanes);
    let score = 0;
    charts.get(song).notes[diff].forEach((n, i) => {
      const chord = n[col].toString(2).replaceAll('0', '').length, mult = (i + 1 >= 30 ? 4 : i + 1 >= 20 ? 3 : i + 1 >= 10 ? 2 : 1) * 2;
      score += 50 * chord * mult + (n[1] + 100) / 1000 * 50 * chord * 8;
    });
    limits.set(k, { score: Math.ceil(score), notes: charts.get(song).notes[diff].length });
  }
  return limits.get(k);
}

const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export const validSong = m => songs.has(m.song) && int(m.diff, 0, 3) && LANES.includes(m.lanes);
export function validResult(m, where) {
  const top = limit(where.song, where.diff, where.lanes);
  return int(m.hits, 0, top.notes) && int(m.misses, 0, 1e5) && int(m.best, 0, m.hits) && int(m.score, 0, top.score)
    && (m.failed === true || m.hits + m.misses === top.notes) && m.score >= m.hits * 50 && (m.hits > 0 || m.score === 0);
}
export { LANES, int };
