// Pacote da conta e a junção de dois aparelhos. Contas puras, iguais às de Pack.java, conferidas por roteiro (tests/pack_test.mjs).
// O servidor confere de novo, com as tabelas dele (server/pack.js).
//   set   ajuste -> [valor, quando]          vale o mais recente, campo a campo
//   fav   música -> [0 ou 1, quando]         igual
//   best  música/dificuldade/cordas -> [pontos, estrelas, %]   maior placar e mais estrelas; 0 pontos: só as estrelas, da regra antiga
//   car   passo da carreira -> número        o maior
//   seen  dica ou apresentação -> 1          já vista em um, vista em todos
//   got   conquista ou suvenir -> quando     a primeira vez
//   sum   contador -> { aparelho: [números] }  cada aparelho só aumenta os seus; o total é a soma, e nada conta duas vezes
//         nomes: "tocou"; "d/20261226" por dia, ficam os 60 últimos; "s/musica" por música
const BYTES = { set: 2600, fav: 2500, best: 13000, car: 1200, seen: 800, got: 1500, sum: 11000 };       // cabe em 32 KB com folga para as vírgulas
export const DAYS = 60;
const TOP = 9e15, int = v => Number.isSafeInteger(v) && v >= 0 && v <= TOP;
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
const value = v => typeof v === 'boolean' || int(v) || typeof v === 'string' && /^[\p{L}\p{N} ._-]{0,40}$/u.test(v);
// Nunca só de algarismos: o JavaScript poria essas chaves fora de ordem
const slug = k => /^[a-z][a-z0-9.-]{0,23}$/.test(k), song = k => /^(?![0-9]+$)[a-z0-9-]{1,48}(~[0-9]{1,4}([.][a-z]{3,10})?)?$/.test(k);
const ints = (v, max) => Array.isArray(v) && v.length > 0 && v.length <= max && v.every(int);
const asc = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const latest = (a, b) => (a[1] !== b[1] ? (a[1] > b[1] ? a : b) : rank(a[0]) >= rank(b[0]) ? a : b);     // empate: qualquer um serve, desde que seja o mesmo dos dois lados
const rank = v => (typeof v === 'boolean' ? 'b' : typeof v === 'number' ? 'n' : 's') + v;
const most = (a, b) => Math.max(a, b);
const tail = (a, b) => (a.length > b.length ? a : b).map((_, i) => Math.max(a[i] ?? 0, b[i] ?? 0));
const own = k => (k.startsWith('meu-') ? 1 : 0), day = k => k.startsWith('d/'), shelf = k => (!k.includes('/') ? 0 : day(k) ? 1 : 2);
const bigger = (a, b) => b[1].reduce((s, n) => s + n, 0) - a[1].reduce((s, n) => s + n, 0) || asc(a[0], b[0]);
const byKey = (a, b) => asc(a[0], b[0]);
// seção: a chave serve, o valor serve, como juntar, e quem fica se não couber
const KINDS = {
  set: [k => /^[a-z]{1,12}$/.test(k), v => Array.isArray(v) && v.length === 2 && value(v[0]) && int(v[1]), latest, byKey],
  fav: [song, v => Array.isArray(v) && v.length === 2 && (v[0] === 0 || v[0] === 1) && int(v[1]), latest, (a, b) => b[1][1] - a[1][1] || asc(a[0], b[0])],
  best: [k => /\/[0-3]\/[2456]$/.test(k) && song(k.slice(0, -4)), v => ints(v, 3) && v.length === 3,
    (a, b) => { const w = a[0] !== b[0] ? (a[0] > b[0] ? a : b) : a[2] >= b[2] ? a : b; return [w[0], Math.max(a[1], b[1]), w[2]]; },
    (a, b) => own(a[0]) - own(b[0]) || b[1][0] - a[1][0] || asc(a[0], b[0])],
  car: [slug, int, most, byKey],
  seen: [slug, v => v === 1, most, byKey],
  got: [slug, v => int(v) && v > 0, (a, b) => Math.min(a, b), (a, b) => a[1] - b[1] || asc(a[0], b[0])],
  sum: [k => /^[a-z][a-z0-9./~-]{0,63}$/.test(k), plain,
    (a, b) => join(a, b, tail),
    (a, b) => shelf(a[0]) - shelf(b[0]) || (day(a[0]) ? asc(b[0], a[0]) : asc(a[0], b[0]))],
};
function join(a, b, how) {
  const out = new Map(Object.entries(a));
  for (const [k, v] of Object.entries(b)) out.set(k, out.has(k) ? how(out.get(k), v) : v);
  return Object.fromEntries(out);
}
const devices = v => Object.fromEntries(Object.entries(v).filter(([k, l]) => /^[a-z][a-z0-9]{5}$/.test(k) && ints(l, 8)).sort(bigger).slice(0, 8).sort(byKey));

/** Quanto ocupa em JSON, por cima; a mesma conta em Java. */
const size = v => (Array.isArray(v) ? v.reduce((s, x) => s + size(x) + 1, 1) : typeof v === 'boolean' ? 5 : typeof v === 'number' ? String(v).length : typeof v === 'string' ? 3 * v.length + 2
  : Object.entries(v).reduce((s, [k, x]) => s + k.length + 4 + size(x), 1));

export const empty = () => ({ v: 1 });
/** Só o que tem o formato certo, em ordem, e dentro do que cabe. Não exige conhecer cada nome: um aplicativo mais velho não apaga o que o novo guardou. */
export function clean(p) {
  const out = empty();
  for (const [s, [good, fits, , order]] of Object.entries(KINDS)) {
    if (!plain(p) || !Object.hasOwn(p, s) || !plain(p[s])) continue;
    let list = Object.entries(p[s]).filter(([k, v]) => good(k) && fits(v)), left = BYTES[s], days = 0;
    if (s === 'sum') list = list.map(([k, v]) => [k, devices(v)]).filter(([, v]) => Object.keys(v).length);
    list = list.sort(order).filter(([k, v]) => !(s === 'sum' && day(k) && ++days > DAYS) && (left -= k.length + 4 + size(v)) >= 0).sort(byKey);
    if (list.length) out[s] = Object.fromEntries(list);
  }
  return out;
}
/** Junta dois pacotes; a ordem deles não importa, e juntar de novo não muda nada. */
export function merge(a, b) {
  const x = clean(a), y = clean(b), out = empty();
  for (const [s, [, , how]] of Object.entries(KINDS)) if (x[s] || y[s]) out[s] = join(x[s] ?? {}, y[s] ?? {}, how);
  return clean(out);
}
export const text = p => JSON.stringify(clean(p));

/** Soma mais um tanto no contador deste aparelho. */
export function count(p, name, dev, ...by) {
  const s = p.sum ??= {}, l = (s[name] ??= {})[dev] ?? [];
  s[name][dev] = tail(l, by.map(() => 0)).map((n, i) => n + (by[i] ?? 0));
}
/** O total de um contador, somando os aparelhos. */
export const total = (p, name) => Object.values(p.sum?.[name] ?? {}).reduce((a, l) => tail(a, l.map(() => 0)).map((n, i) => n + (l[i] ?? 0)), []);
