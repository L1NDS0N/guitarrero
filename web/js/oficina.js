// A coleção da Oficina (#208): estilos, selos e adesivos que se ganham jogando, o que cada botão da esteira usa (#210) e o que se colou nos pedais e amplificadores (#206). Só conta; nomes, raridades e chances em
// shared/oficina.json. Igual a Oficina.java, conferido por tests/oficina_test.mjs. Nada aqui muda pontos nem ranking, e nada se compra.
export const LANES = 6;
const hash = x => { x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); return (x ^ x >>> 16) >>> 0; };

/** Todas as peças: "e." estilo, "s." selo, "a." adesivo. */
const known = new WeakMap();
export const pieces = T => { if (!known.has(T)) known.set(T, [...T.estilos.map(e => ({ ...e, id: `e.${e.id}` })), ...['s', 'a'].flatMap(k => T.bichos.map(b => ({ ...b, id: `${k}.${b.id}` })))]); return known.get(T); };
export const piece = (T, id) => pieces(T).find(p => p.id === id);

/** seed e n: o sorteio e quantos já houve; dry: sorteios sem rara; day e run: até onde a sequência já rendeu hoje; tem: [peça, quantas]; use: por cor, [selo, estilo] ou 0, o botão da casa; cola: por pedal ou amplificador ('p.brasa', 'c.avo'), [estilo ou '', [[bicho, x, y, tamanho, giro], ...]]. */
export const fresh = (seed = 0) => ({ v: 1, seed: seed | 0, n: 0, dry: 0, day: 0, run: 0, tem: [], use: Array(LANES).fill(0), cola: {} });
const nat = v => Number.isInteger(v) && v >= 0 && v < 1e9;
export function read(o, seed) {
  const good = o?.v === 1 && Number.isInteger(o.seed) && [o.n, o.dry, o.day, o.run].every(nat) && Array.isArray(o.tem) && o.tem.every(x => Array.isArray(x) && typeof x[0] === 'string' && nat(x[1]) && x[1] > 0)
    && Array.isArray(o.use) && o.use.length === LANES && o.use.every(u => u === 0 || Array.isArray(u) && u.length === 2 && u.every(x => typeof x === 'string'));
  if (!good) return fresh(seed);
  const cola = {}, spot = a => Array.isArray(a) && a.length === 5 && typeof a[0] === 'string' && a.slice(1).every(Number.isInteger);      // guardado de versão antiga não tem; o que não vale fica de fora
  for (const [k, v] of Object.entries(o.cola ?? {})) if (Array.isArray(v) && typeof v[0] === 'string' && Array.isArray(v[1]) && v[1].length <= STICK && v[1].every(spot)) cola[k] = [v[0], v[1].map(a => [a[0], ...within(a.slice(1))])];
  return { ...Object.fromEntries(Object.keys(fresh()).map(k => [k, o[k]])), cola };
}

/** Quantos adesivos cabem numa peça. */
export const STICK = 3;
/** O lugar de um adesivo, em inteiros: x e y em centésimos de raio, do meio da peça; tamanho em centésimos, de 30 a 180; giro em graus, de -180 a 179. */
export const within = ([x, y, size, turn]) => [clamp(x, -160, 160), clamp(y, -240, 240), clamp(size, 30, 180), ((turn + 180) % 360 + 360) % 360 - 180];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Tem a peça: caiu num sorteio, é da casa ou veio de uma conquista (got). */
export const has = (o, T, got, id) => T.casa.includes(id) || o.tem.some(x => x[0] === id) || got.some(g => T.certas[g] === id);
/** As peças certas que estas conquistas dão. */
export const sure = (T, ids) => ids.map(c => T.certas[c]).filter(Boolean);
function add(o, T, got, id) {                                // -> a peça e se é nova; a repetida fica guardada, para juntar
  const isNew = !has(o, T, got, id), x = o.tem.find(t => t[0] === id);
  if (x) x[1]++; else o.tem.push([id, isNew ? 1 : 2]);       // a primeira de uma peça da casa ou de conquista já é repetida
  return { id, isNew };
}
const roll = (o, m) => hash((o.seed ^ Math.imul(++o.n, 0x9e3779b1)) | 0) % m;
/** Um sorteio: a raridade, pelas chances da mesa, e uma peça dela. Passados tantos sem rara, a próxima é rara ou lendária. */
export function draw(o, T, got) {
  const sum = T.chances.reduce((a, b) => a + b, 0), safe = o.dry >= T.garantia - 1 ? T.chances[0] + T.chances[1] : 0;
  let k = safe + roll(o, sum - safe), r = 0;
  while (k >= T.chances[r]) k -= T.chances[r++];
  o.dry = r >= 2 ? 0 : o.dry + 1;
  const pool = pieces(T).filter(p => p.rar === r);
  return add(o, T, got, pool[roll(o, pool.length)].id);
}
/** Quantos sorteios as estrelas de uma música rendem: um por melhorar, dois por chegar às cinco. */
export const shine = (old, now) => (now <= old ? 0 : now >= 5 ? 2 : 1);
/** Depois de uma partida: quantos sorteios ela rende. met: metas cumpridas agora; stars: os das estrelas (shine); best: a maior sequência, que rende uma vez por dia em cada marca. */
export function rolls(o, T, today, { met, stars, best }) {
  if (o.day !== today) { o.day = today; o.run = 0; }
  const run = T.seguidas.filter(s => best >= s).length, more = Math.max(0, run - o.run);
  o.run = Math.max(o.run, run);
  return met + Math.max(0, stars) + more;
}
/** Quantas repetidas de uma raridade há para juntar. */
export const spare = (o, T, rar) => o.tem.reduce((s, [id, n]) => s + (piece(T, id)?.rar === rar ? extra(o, id, n) : 0), 0);
const extra = (o, id, n) => n - Math.max(1, id[0] === 'a' ? stuck(o, id.slice(2)) : 0);      // o que está colado não se junta
/** Junta repetidas de uma raridade numa peça da seguinte, das que faltam enquanto faltar; as lendárias, em outra lendária. null: não há o bastante. */
export function melt(o, T, got, rar) {
  if (spare(o, T, rar) < T.junta) return null;
  let left = T.junta;
  for (const x of o.tem) if (piece(T, x[0])?.rar === rar) { const n = Math.min(left, extra(o, x[0], x[1])); x[1] -= n; left -= n; }
  const all = pieces(T).filter(p => p.rar === Math.min(3, rar + 1)), lack = all.filter(p => !has(o, T, got, p.id)), pool = lack.length ? lack : all;
  return add(o, T, got, pool[roll(o, pool.length)].id);
}
/** Peças ganhas em outro aparelho da mesma conta. -> mudou algo */
export function join(o, T, ids) {
  const more = pieces(T).map(p => p.id).filter(id => ids.includes(id) && !o.tem.some(x => x[0] === id));
  o.tem.push(...more.map(id => [id, 1]));
  return more.length > 0;
}

/** O que cada cor usa de verdade: [selo, estilo], ou null, o botão da casa. Peça que a pessoa não tem não aparece. */
export const worn = (o, T, got) => o.use.map(u => (u && has(o, T, got, `s.${u[0]}`) && has(o, T, got, `e.${u[1]}`) ? u : null));
/** Põe selo ou estilo num botão; o que não se disse fica como está ou, no botão da casa, vem das peças da casa. all: o estilo vai para a fileira toda. */
export function put(o, T, got, lane, { seal, style, all = false }) {
  if (seal && !has(o, T, got, `s.${seal}`) || style && !has(o, T, got, `e.${style}`)) return false;
  const home = k => T.casa.find(c => c.startsWith(k)).slice(2);
  for (let i = 0; i < LANES; i++) {
    if (i !== lane && !(all && style)) continue;
    const u = o.use[i] || [home('s.'), home('e.')];
    o.use[i] = [i === lane && seal || u[0], style || u[1]];
  }
  return true;
}
/** Volta para o botão da casa: um, ou todos com lane -1. */
export function plain(o, lane) { for (let i = 0; i < LANES; i++) if (lane < 0 || lane === i) o.use[i] = 0; }

/* ------------------------------------------------ pedais e amplificadores (#206): o estilo e até STICK adesivos em cada um */

/** Quantos adesivos deste bicho estão colados, em todas as peças. */
export const stuck = (o, beast) => Object.values(o.cola).reduce((s, [, l]) => s + l.filter(a => a[0] === beast).length, 0);
/** Quantos sobram na coleção para colar: cada um só está num lugar por vez. */
export const loose = (o, T, got, beast) => (has(o, T, got, `a.${beast}`) ? Math.max(1, o.tem.find(x => x[0] === `a.${beast}`)?.[1] ?? 0) : 0) - stuck(o, beast);
/** Como a peça fica: { style, list }. look: [estilo, bicho, tamanho] da casa, que aparece enquanto nada foi colado. null: tudo como veio. */
export function dressed(o, T, got, key, look) {
  const c = o.cola[key], style = c?.[0] && has(o, T, got, `e.${c[0]}`) ? c[0] : '', list = (c?.[1] ?? []).filter(a => has(o, T, got, `a.${a[0]}`));
  return style || list.length ? { style: style || look[0], list: list.length ? list : [[look[1], 0, 0, look[2] ?? 100, 0]] } : null;
}
function slot(o, key) { return o.cola[key] ??= ['', []]; }
function tidy(o, key) { const c = o.cola[key]; if (c && !c[0] && !c[1].length) delete o.cola[key]; }
/** Troca o estilo da peça; '' volta ao da casa. */
export function coat(o, T, got, key, style) { if (style && !has(o, T, got, `e.${style}`)) return false; slot(o, key)[0] = style; tidy(o, key); return true; }
/** Cola um adesivo, por cima dos outros. -> o lugar dele na lista, ou -1: não coube ou não há solto. */
export function glue(o, T, got, key, beast, at) { const l = o.cola[key]?.[1] ?? []; return l.length >= STICK || loose(o, T, got, beast) < 1 ? -1 : slot(o, key)[1].push([beast, ...within(at)]) - 1; }
export function shift(o, key, i, at) { const l = o.cola[key]?.[1]; if (l?.[i]) l[i] = [l[i][0], ...within(at)]; }
/** Descola: ele volta para a coleção. */
export function peel(o, key, i) { if (o.cola[key]?.[1][i]) o.cola[key][1].splice(i, 1); tidy(o, key); }
/** Põe por cima dos outros. */
export function lift(o, key, i) { const l = o.cola[key]?.[1]; if (l?.[i]) l.push(...l.splice(i, 1)); }
