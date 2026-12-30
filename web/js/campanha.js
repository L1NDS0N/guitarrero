// A campanha com as músicas de quem joga (#167), só as contas: a lista escolhida, o que já foi vencido e qual é a próxima. Igual a Campanha.java, por roteiro em tests/campanha_test.mjs.
// O que se guarda: songs, os ids na ordem em que se toca, e won, id -> estrelas da melhor vitória. Mudar a lista, ou apagar a música do aparelho, não mexe em won.
export const MIN = 4;
const good = k => typeof k === 'string' && /^[^\s"\\]{1,80}$/.test(k), plain = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});

export function tidy(c) {
  const { songs, won } = plain(c);
  return { songs: [...new Set((Array.isArray(songs) ? songs : []).filter(good))], won: Object.fromEntries(Object.entries(plain(won)).filter(([k, n]) => good(k) && Number.isInteger(n) && n >= 1 && n <= 5)) };
}
/** As da lista que ainda estão no aparelho. here: os ids das músicas da pessoa que dá para tocar em toda dificuldade. */
export const list = (c, here) => c.songs.filter(k => here.includes(k));
/** Onde a campanha está: a primeira ainda não vencida; o tamanho da lista, se acabou. */
export function at(c, l) { const i = l.findIndex(k => !c.won[k]); return i < 0 ? l.length : i; }
export const open = (c, l, i) => i >= 0 && i < l.length && (!!c.won[l[i]] || i === at(c, l));
/** A próxima da campanha, se já está aberta; senão, null. */
export function after(c, l, id) { const i = l.indexOf(id) + 1; return i > 0 && open(c, l, i) ? l[i] : null; }
/** Marca ou desmarca: quem entra vai para o fim. */
export const toggle = (c, id) => ({ ...c, songs: c.songs.includes(id) ? c.songs.filter(k => k !== id) : [...c.songs, id] });
export const win = (c, id, stars) => ({ ...c, won: { ...c.won, [id]: Math.max(stars, c.won[id] ?? 0) } });
/** O que veio da conta: nunca volta atrás. */
export const join = (c, won) => Object.entries(tidy({ won }).won).reduce((all, [k, n]) => win(all, k, n), c);

/** Fora da campanha, a próxima da lista de músicas, que dá a volta; sem outra, null. */
export const follow = (ids, id) => (ids.length > 1 || ids[0] !== id ? ids[(ids.indexOf(id) + 1) % ids.length] ?? null : null);

/** O que falta para poder começar. */
export function need(l) { const n = MIN - l.length; return n > 0 ? `${n === 1 ? 'Falta 1 música' : `Faltam ${n} músicas`}` : `${l.length} músicas escolhidas`; }
export function far(c, l) { const n = l.filter(k => c.won[k]).length; return n === l.length ? 'Campanha completa!' : `${n} de ${l.length} ${n === 1 ? 'vencida' : 'vencidas'}`; }
