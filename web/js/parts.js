// Guitarra ou baixo. Formato em shared/README.md: notes é a guitarra; parts.bass, o baixo, em algumas músicas. Android: Library.Song e Library.Chart.
export const PARTS = [['guitar', 'Guitarra'], ['bass', 'Baixo']];
export const nameOf = part => PARTS.find(p => p[0] === part)[1];
export const hasBass = song => !!song?.parts?.bass;
/** A parte que vale nesta música: sem baixo próprio, é guitarra. */
export const partIn = (song, part) => (part === 'bass' && hasBass(song) ? 'bass' : 'guitar');
/** Total de notas por dificuldade. */
export const notesIn = (song, part) => (partIn(song, part) === 'bass' ? song.parts.bass : song.notes);
/** O chart com as notas da parte no lugar de sempre: daí em diante o jogo não precisa saber qual é. */
export function chartIn(chart, part) {
  if (part !== 'bass') return chart;
  if (!chart.parts?.bass) throw new Error('sem a parte do baixo');
  return { ...chart, notes: chart.parts.bass.notes };
}
/** Recorde: a guitarra fica na chave de sempre. */
export const partKey = (key, part) => (part === 'bass' ? `${key}/bass` : key);
