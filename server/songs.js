// Músicas do projeto e a maior pontuação possível de cada uma, para recusar resultado impossível.
import { readFileSync } from 'node:fs';

// GUITARRERO_SONGS é dos testes, que jogam com as músicas de tests/songs
const shared = new URL(process.env.GUITARRERO_SONGS ?? '../shared/', import.meta.url), read = f => JSON.parse(readFileSync(new URL(f, shared)));
const cat = read('catalog.json'), LANES = cat.lanes;
const charts = new Map(cat.songs.map(s => [s.id, read(s.chart)])), limits = new Map();
export const songs = new Map(cat.songs.map(s => [s.id, s]));
export const LEAD = cat.lead_ms;
const notesOf = (song, part) => (part === 'bass' ? charts.get(song).parts?.bass.notes : charts.get(song).notes);
export const hasBass = song => !!songs.get(song)?.parts?.bass;
/** Coluna song do ranking: a guitarra segue como sempre foi; o baixo tem lista própria. */
export const board = w => (w.part === 'bass' ? `${w.song}/bass` : w.song);

// Teto: tudo certo e sempre no Fogo Assombrado, em que cada nota conta por duas e o multiplicador dobra (web/js/game.js)
const multAt = hits => { let k = 0; while (hits * 2 >= 10 * (2 ** (k + 1) - 1)) k++; return 2 ** (k + 1); };
export function limit(song, diff, lanes, part = 'guitar') {
  const k = `${song}/${diff}/${lanes}/${part}`;
  if (!limits.has(k)) {
    const col = 3 + LANES.indexOf(lanes);
    const notes = notesOf(song, part)[diff];
    let score = 0;
    notes.forEach((n, i) => {
      const chord = n[col].toString(2).replaceAll('0', '').length;
      let j = i;                                           // enquanto a nota longa soa, as que vêm no meio ainda dobram
      while (j + 1 < notes.length && notes[j + 1][0] <= n[0] + n[1] + 220) j++;
      score += 50 * chord * multAt(i + 1) + (n[1] + 100) / 1000 * 50 * chord * multAt(j + 1);
    });
    limits.set(k, { score: Math.ceil(score), notes: notes.length, mult: multAt(notes.length) });
  }
  return limits.get(k);
}

const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export const validSong = m => songs.has(m.song) && int(m.diff, 0, 3) && LANES.includes(m.lanes) && (m.part === undefined || m.part === 'guitar' || m.part === 'bass' && hasBass(m.song));
export function validResult(m, where) {
  const top = limit(where.song, where.diff, where.lanes, where.part);
  return int(m.hits, 0, top.notes) && int(m.misses, 0, 1e5) && int(m.best, 0, m.hits) && int(m.score, 0, top.score)
    && (m.failed === true || m.hits + m.misses === top.notes) && m.score >= m.hits * 50 && (m.hits > 0 || m.score === 0);
}
export { LANES, int };
