// Conquistas, metas do dia, fragmentos, suvenires e adornos do rosto. Só conta; os textos e os números estão em shared/vida.json.
// Igual a Prize.java, conferido por tests/life_test.mjs. Nada aqui muda pontos nem ranking, e nada se compra.
export const EACH = 5, MEDAL = 2;                            // fragmentos por suvenir; fragmentos de cada conquista (cada meta dá um)
const DAY = { min: 1, n: 2, hits: 3, best: 5, done: 6, top: 7, full: 8 };        // onde está cada número no dia (life.js)

/** Quanto a pessoa já fez de um número da vida; "day.": só hoje. */
export function measure(l, stat, today) {
  if (stat.startsWith('day.')) { const k = stat.slice(4), v = l.days.find(d => d[0] === today)?.[DAY[k]] ?? 0; return k === 'min' ? Math.floor(v / 60000) : v; }
  if (stat.startsWith('cup.')) return 0;                   // de torneio: quem diz é o servidor (award)
  if (stat.startsWith('hits.')) return l.part.find(p => p[0] === stat.slice(5))?.[2] ?? 0;       // os acertos num instrumento
  if (stat === 'min') return Math.floor(l.ms / 60000);
  if (stat === 'songs' || stat === 'days') return l[stat].length;
  if (/^(diff|cords)\d$/.test(stat)) return l[stat.slice(0, -1)][+stat.slice(-1)][3];
  return l[stat];
}
/** As três metas de hoje, iguais em todos os aparelhos: uma de cada grupo, e nunca duas do mesmo número (20 seguidas e 50 seguidas): aí vale a seguinte do grupo. */
export const goals = (T, today) => T.metas.reduce((out, g, i) => {
  let k = (today + i * Math.floor(today / g.length)) % g.length;
  while (out.some(x => x.stat === g[k].stat)) k = (k + 1) % g.length;
  return [...out, g[k]];
}, []);

/** got: conquistas; day e met: metas já cumpridas hoje; frag: fragmentos ganhos na vida; wear: { lugar: adorno }. */
export const fresh = () => ({ v: 1, frag: 0, got: [], day: 0, met: [], wear: [] });
export function read(o) {
  const p = fresh(), words = a => Array.isArray(a) && a.every(x => typeof x === 'string');
  if (o?.v === 1 && Number.isInteger(o.frag) && o.frag >= 0 && Number.isInteger(o.day) && words(o.got) && words(o.met) && words(o.wear)) for (const k in p) p[k] = o[k];
  return p;
}
/** Depois de uma partida: o que ela rendeu, { got, met, made }. made: suvenires que se completaram, pelo número. */
export function earn(p, l, T, today) {
  if (p.day !== today) { p.day = today; p.met = []; }
  const old = whole(p, T), got = T.conquistas.filter(c => !p.got.includes(c.id) && measure(l, c.stat, today) >= c.need), met = goals(T, today).filter(g => !p.met.includes(g.id) && measure(l, g.stat, today) >= g.need);
  p.got.push(...got.map(c => c.id)); p.met.push(...met.map(g => g.id));
  p.frag += got.length * MEDAL + met.length;
  const made = [];
  for (let i = old; i < whole(p, T); i++) made.push(i);
  return { got, met, made };
}
/** Conquistas que vêm de fora da conta de cada partida, como as de torneio. -> as novas */
export function award(p, T, ids) {
  const got = T.conquistas.filter(c => ids.includes(c.id) && !p.got.includes(c.id));
  p.got.push(...got.map(c => c.id));
  p.frag += got.length * MEDAL;
  return got;
}
/** Suvenires inteiros, e quantos fragmentos tem o seguinte. */
export const whole = (p, T) => Math.min(T.suvenires.length, Math.floor(p.frag / EACH));
export const loose = (p, T) => (whole(p, T) === T.suvenires.length ? 0 : p.frag % EACH);
/** Adorno liberado: a conquista dele já veio. */
export const free = (p, a) => p.got.includes(a.by);
/** Põe ou tira; um por lugar. A lista guarda só as chaves. */
export function wear(p, T, id) {
  const a = T.adornos.find(x => x.id === id);
  if (!a || !free(p, a)) return false;
  const on = p.wear.includes(id);
  p.wear = p.wear.filter(x => T.adornos.find(y => y.id === x)?.slot !== a.slot);
  if (!on) p.wear.push(id);
  return true;
}
