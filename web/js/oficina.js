// A coleção da Oficina (#208): estilos e selos que se ganham jogando, e o que cada botão da esteira usa (#210). Só conta; nomes, raridades e chances em
// shared/oficina.json. Igual a Oficina.java, conferido por tests/oficina_test.mjs. Nada aqui muda pontos nem ranking, e nada se compra.
export const LANES = 6;
const hash = x => { x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); return (x ^ x >>> 16) >>> 0; };

/** Todas as peças: "e." estilo, "s." selo. */
const known = new WeakMap();
export const pieces = T => { if (!known.has(T)) known.set(T, [...T.estilos.map(e => ({ ...e, id: `e.${e.id}` })), ...T.bichos.map(b => ({ ...b, id: `s.${b.id}` }))]); return known.get(T); };
export const piece = (T, id) => pieces(T).find(p => p.id === id);

/** seed e n: o sorteio e quantos já houve; dry: sorteios sem rara; day e run: até onde a sequência já rendeu hoje; tem: [peça, quantas]; use: por cor, [selo, estilo] ou 0, o botão da casa. */
export const fresh = (seed = 0) => ({ v: 1, seed: seed | 0, n: 0, dry: 0, day: 0, run: 0, tem: [], use: Array(LANES).fill(0) });
const nat = v => Number.isInteger(v) && v >= 0 && v < 1e9;
export function read(o, seed) {
  const good = o?.v === 1 && Number.isInteger(o.seed) && [o.n, o.dry, o.day, o.run].every(nat) && Array.isArray(o.tem) && o.tem.every(x => Array.isArray(x) && typeof x[0] === 'string' && nat(x[1]) && x[1] > 0)
    && Array.isArray(o.use) && o.use.length === LANES && o.use.every(u => u === 0 || Array.isArray(u) && u.length === 2 && u.every(x => typeof x === 'string'));
  return good ? Object.fromEntries(Object.keys(fresh()).map(k => [k, o[k]])) : fresh(seed);
}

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
export const spare = (o, T, rar) => o.tem.reduce((s, [id, n]) => s + (piece(T, id)?.rar === rar ? n - 1 : 0), 0);
/** Junta repetidas de uma raridade numa peça da seguinte, das que faltam enquanto faltar; as lendárias, em outra lendária. null: não há o bastante. */
export function melt(o, T, got, rar) {
  if (spare(o, T, rar) < T.junta) return null;
  let left = T.junta;
  for (const x of o.tem) if (piece(T, x[0])?.rar === rar) { const n = Math.min(left, x[1] - 1); x[1] -= n; left -= n; }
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
