// Frases sorteadas de shared/phrases.json, sem repetir a última de cada grupo.
let all = {};
const last = {};
export const setPhrases = p => { all = p; };
export function phrase(kind) {
  const list = all[kind].filter(s => s !== last[kind]);
  return last[kind] = list[Math.random() * list.length | 0];
}
export const rate = pct => phrase(pct >= 95 ? 'legend' : pct >= 80 ? 'good' : pct >= 60 ? 'fair' : 'bad');
