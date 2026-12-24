// Frases montadas dos moldes de shared/phrases.json: ^ abertura, * intensidade, @ chamamento. Igual a Phrases.java e phrases.c.
let all = {}, used = {};
export const setPhrases = p => { all = p; used = {}; };
const dice = n => Math.random() * n | 0;

// Baralho: nenhuma volta antes de saírem todas do grupo, e a última não abre a rodada seguinte
function draw(kind) {
  const was = used[kind] ??= new Set(), left = all[kind].map((_, i) => i).filter(i => !was.has(i)), i = left[dice(left.length)];
  if (left.length === 1) was.clear();
  was.add(i);
  return all[kind][i];
}
export function phrase(kind) {
  let named = false;
  return draw(kind).replace(/[\^*@]/g, t => {
    if (t === '*') return draw('punch');
    if (t === '@') return !named && dice(3) ? `, ${draw('voc')}` : '';
    const d = dice(8);                                      // 2 em 8 sem abertura, 2 em 8 já chamando a pessoa
    named = d > 5;
    return d > 1 ? `${draw(named ? 'hail' : 'open')}, ` : '';
  });
}
export const rate = pct => phrase(pct >= 95 ? 'legend' : pct >= 80 ? 'good' : pct >= 60 ? 'fair' : 'bad');
