// Músicas do projeto e a maior pontuação possível de cada uma, para recusar resultado impossível.
import { readFileSync } from 'node:fs';

// GUITARRERO_SONGS é dos testes, que jogam com as músicas de tests/songs
const shared = new URL(process.env.GUITARRERO_SONGS ?? '../shared/', import.meta.url), read = f => JSON.parse(readFileSync(new URL(f, shared)));
const cat = read('catalog.json'), COLS = cat.lanes, LANES = [2, 3, 4, 5, 6];
const charts = new Map(cat.songs.map(s => [s.id, read(s.chart)])), limits = new Map();
export const songs = new Map(cat.songs.map(s => [s.id, s]));
export const LEAD = cat.lead_ms;
/** Instrumentos que a música tem além da guitarra, que é a de sempre: quem não manda part é de antes de haver outro. */
export const has = (song, part) => part === 'guitarra' || typeof part === 'string' && Object.hasOwn(songs.get(song)?.parts ?? {}, part);
/** Coluna song do ranking: a guitarra segue como sempre foi, e cada outro instrumento tem lista própria. */
export const board = w => (!w.part || w.part === 'guitarra' ? w.song : `${w.song}/${w.part}`);

// Teto: tudo certo e sempre no Fogo Assombrado, em que cada nota conta por duas e o multiplicador dobra (web/js/game.js)
/** Máscaras de uma dificuldade. A de 3 pistas não está no arquivo, sai da de 5: a mesma conta de web/js/game.js, conferida no teste. */
export function masks(notes, lanes) {
  if (lanes !== 3) return notes.map(n => n[3 + COLS.indexOf(lanes)]);
  const five = notes.map(n => n[5]);
  if (five.every(m => m < 8)) return five;
  let was = -1, now = -1;
  return five.map(m => {
    const a = 31 - Math.clz32(m & -m), b = 31 - Math.clz32(m), many = (m & m - 1 & (m & m - 1) - 1) !== 0;
    let x = a + 1 >> 1, y = b + 1 >> 1;
    if (a !== b) { was = now = -1; if (many) return 7; if (x === y) { if (y) x--; else y++; } return 1 << x | 1 << y; }
    if (was >= 0 && a !== was && x === now) { const up = a > was ? 1 : -1; x = x + up >= 0 && x + up < 3 ? x + up : x - up; }
    was = a; now = x;
    return 1 << x;
  });
}
const multAt = hits => { let k = 0; while (hits * 2 >= 10 * (2 ** (k + 1) - 1)) k++; return 2 ** (k + 1); };
export function limit(song, diff, lanes, part = 'guitarra') {
  const k = `${song}/${diff}/${lanes}/${part}`;
  if (!limits.has(k)) {
    const ch = charts.get(song), notes = (part === 'guitarra' ? ch : ch.parts[part]).notes[diff], mask = masks(notes, lanes);
    let score = 0;
    notes.forEach((n, i) => {
      const chord = mask[i].toString(2).replaceAll('0', '').length;
      let j = i;                                           // enquanto a nota longa soa, as que vêm no meio ainda dobram
      while (j + 1 < notes.length && notes[j + 1][0] <= n[0] + n[1] + 220) j++;
      score += 50 * chord * multAt(i + 1) + (n[1] + 100) / 1000 * 50 * chord * multAt(j + 1);
    });
    limits.set(k, { score: Math.ceil(score), notes: notes.length, mult: multAt(notes.length) });
  }
  return limits.get(k);
}

/**
 * Ficha de uma música que o servidor não conhece (Estúdio): cópia limpa, ou null. Uma do projeto é só { id }. A música nunca passa por aqui:
 * file e chart são as somas SHA-256 do áudio e das notas, e a id sai delas.
 */
export const LIST = 12, MAX_SIZE = 40e6;
const line = s => typeof s === 'string' ? s.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, 60) : '';
export function card(c) {
  if (!c || typeof c !== 'object') return null;
  if (songs.has(c.id)) return { id: c.id };
  const sum = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
  if (!sum(c.file) || !sum(c.chart) || c.id !== `x${c.file.slice(0, 12)}${c.chart.slice(0, 12)}` || !int(c.ms, 15000, 730000) || !int(c.size, 1, MAX_SIZE)
    || !Array.isArray(c.notes) || c.notes.length !== 4 || !c.notes.every(n => int(n, 1, 9999)) || !line(c.title)) return null;
  return { id: c.id, title: line(c.title), artist: line(c.artist), ms: c.ms, size: c.size, notes: [...c.notes], ...int(c.voz, 1, 9999) && { voz: c.voz }, file: c.file, chart: c.chart };
}
/** Quantos trechos tem a melodia da voz, para cantar; 0: não há. c: a ficha da música. */
export const sung = c => (c.file ? c.voz : charts.get(c.id)?.melody?.length) ?? 0;
/** Teto de quem canta: cada trecho é uma nota de um dedo só (sheet, em web/js/sing.js). */
export function sungLimit(n) {
  let score = 0;
  for (let i = 1; i <= n; i++) score += 55 * multAt(i);
  return { score, notes: n, mult: multAt(n) };
}
/** Teto do placar de uma ficha. Sem as notas à mão, supõe todas cheias e longas: folgado, mas esse placar só vale na sala. */
export function cardLimit(c, diff, lanes) {
  let score = c.ms / 1000 * 50 * lanes * multAt(c.notes[diff]);
  for (let i = 1; i <= c.notes[diff]; i++) score += 55 * lanes * multAt(i);
  return { score: Math.ceil(score), notes: c.notes[diff], mult: multAt(c.notes[diff]) };
}

const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export const validSong = m => songs.has(m.song) && int(m.diff, 0, 3) && LANES.includes(m.lanes) && (m.part === undefined || has(m.song, m.part));
export function validResult(m, where, top = limit(where.song, where.diff, where.lanes, where.part)) {
  return int(m.hits, 0, top.notes) && int(m.misses, 0, 1e5) && int(m.best, 0, m.hits) && int(m.score, 0, top.score)
    && (m.failed === true || m.hits + m.misses === top.notes) && m.score >= m.hits * 50 && (m.hits > 0 || m.score === 0);
}
export { LANES, int };
