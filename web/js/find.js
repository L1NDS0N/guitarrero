// Procurar e letras na escolha da música (#192): só contas sobre os nomes. Igual a Find.java, conferido por tests/home_test.mjs.
import { fold, lead } from './tags.js';

/** Sem acento nem maiúscula, e com um espaço no lugar de cada sinal. */
export const plain = s => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const starts = (s, q) => (' ' + s).includes(' ' + q), tight = s => s.replaceAll(' ', '');
/** 0: o texto começa assim; 1: uma palavra dele; 2: está no meio; 3: não está. Sinais e espaços não atrapalham: "acdc" acha AC/DC. */
const rank = (s, q) => (s.startsWith(q) ? 0 : starts(s, q) ? 1 : s.includes(q) || tight(s).includes(tight(q)) ? 2 : 3);

/**
 * O que combina com o que se escreveu, do mais para o menos parecido. songs: [{ title, artist }].
 * Devolve primeiro os artistas de duas músicas ou mais, { artist, of: [posições] }, e depois as músicas, { at }.
 */
export function find(songs, text) {
  const q = plain(text), words = q.split(' ');
  if (!q) return [];
  const names = songs.map(s => plain(s.title)), whose = songs.map(s => plain(s.artist)), by = new Map(), l = [];
  songs.forEach((s, i) => { const n = lead(s.artist ?? ''), k = fold(n); if (!k) return; if (!by.has(k)) by.set(k, { artist: n, of: [] }); by.get(k).of.push(i); });
  const people = [...by.values()].filter(p => p.of.length > 1 && rank(plain(p.artist), q) < 2);
  people.sort((a, b) => rank(plain(a.artist), q) - rank(plain(b.artist), q) || a.of[0] - b.of[0]);
  names.forEach((n, i) => {
    const a = rank(n, q), b = rank(whose[i], q), all = `${n} ${whose[i]}`;
    if (Math.min(a, b) < 3) l.push([Math.min(a, 2 + b), i]);
    else if (words.every(w => all.includes(w))) l.push([5, i]);
  });
  l.sort((a, b) => a[0] - b[0] || (names[a[1]] < names[b[1]] ? -1 : names[a[1]] > names[b[1]] ? 1 : a[1] - b[1]));
  return [...people, ...l.map(([, at]) => ({ at }))];
}
/** A letra em que o nome começa, como está escrito; número, sinal e outros alfabetos são #. */
export function initial(title) { const c = plain(title)[0]; return c >= 'a' && c <= 'z' ? c.toUpperCase() : '#'; }
/** As letras que existem em todas as músicas, cada uma com a posição da primeira na fileira de agora; -1: nenhuma ali, e ela fica apagada. */
export function letters(all, row) {
  const at = row.map(initial);
  return [...new Set(all.map(initial))].sort().map(c => [c, at.indexOf(c)]);
}
