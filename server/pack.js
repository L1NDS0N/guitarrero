// Confere o pacote da conta, campo a campo: só passa o que está nas tabelas daqui. O formato e a junção estão em web/js/pack.js.
import { has, songs } from './songs.js';

export const MAX_PACK = 32768;                                                // bytes guardados por pessoa
const FAR = 9e15, bool = v => typeof v === 'boolean', whole = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi, one = list => v => list.includes(v), word = v => typeof v === 'string' && /^[a-z]{2,16}$/.test(v);
const name = v => typeof v === 'string' && v.length >= 2 && v.length <= 20 && v === v.normalize('NFC').trim() && /^[\p{L}\p{N} ._-]+$/u.test(v);
// Ajustes que sobem. Ficam no aparelho: atraso do som, microfone, nitidez, controles, "menos movimento" e as abas do Estúdio
export const SETTINGS = new Map(Object.entries({
  name, pic: word, vfx: word, diff: one([0, 1, 2, 3]), lanes: one([2, 3, 4, 5, 6]), speed: one([0, 1, 2]), vvol: v => whole(v, 0, 100),
  bar: bool, lyrics: bool, chords: bool, tint: bool, strings: bool, silent: bool, buzz: bool, hum: bool, cry: bool, wide: bool, split: bool, slide: bool, tie: bool, moon: bool, arrow: bool, pulls: bool, vroom: bool, vduck: bool,
}));
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
const PART = /^([a-z0-9-]{1,48})~0[.]([a-z]{3,10})$/;                          // música do jogo em outro instrumento
const known = id => songs.has(id) || /^meu-[a-z0-9]{1,24}(~\d{1,4}([.][a-z]{3,10})?)?$/.test(id) || PART.test(id) && has(...id.split('~0.'));        // música da pessoa: só o número sorteado, nunca o nome
const slug = k => /^[a-z][a-z0-9.-]{0,23}$/.test(k), amount = v => whole(v, 0, 1e12);
const list = (v, max) => Array.isArray(v) && v.length > 0 && v.length <= max && v.every(amount);

const SECTIONS = {                                                            // seção: [entradas, a chave serve, o valor limpo ou nada]
  set: [40, k => SETTINGS.has(k), (v, k, now) => Array.isArray(v) && v.length === 2 && SETTINGS.get(k)(v[0]) && whole(v[1], 0, FAR) && [v[0], Math.min(v[1], now)]],
  best: [600, k => /\/[0-3]\/[2-6]$/.test(k) && known(k.slice(0, -4)), v => list(v, 3) && v.length === 3 && v[1] <= 5 && v[2] <= 100 && v],
  fav: [200, known, (v, k, now) => Array.isArray(v) && v.length === 2 && one([0, 1])(v[0]) && whole(v[1], 0, FAR) && [v[0], Math.min(v[1], now)]],
  car: [100, slug, v => amount(v) && v],
  seen: [60, slug, v => v === 1 && v],
  got: [200, slug, v => whole(v, 1, FAR) && v],
  sum: [400, k => /^[a-z][a-z0-9./~-]{0,63}$/.test(k) && (!k.startsWith('s/') || known(k.slice(2).split('/')[0])), v => {
    const devs = plain(v) ? Object.entries(v) : [];
    return devs.length > 0 && devs.length <= 8 && devs.every(([d, n]) => /^[a-z][a-z0-9]{5}$/.test(d) && list(n, 8)) && Object.fromEntries(devs.sort(([a], [b]) => (a < b ? -1 : 1)));
  }],
};

/** O texto a guardar, com as chaves em ordem; null: não é um pacote. O que não se conhece some sem erro. */
export function check(p, now = Date.now()) {
  if (!plain(p) || p.v !== 1) return null;
  const out = { v: 1 };
  for (const [s, [max, good, tidy]] of Object.entries(SECTIONS)) {
    if (!Object.hasOwn(p, s)) continue;
    if (!plain(p[s])) return null;
    const got = [];
    for (const [k, v] of Object.entries(p[s])) {
      const x = good(k) ? tidy(v, k, now) : false;
      if (x === false || x === undefined) continue;
      if (got.push([k, x]) > max) return null;
    }
    if (got.length) out[s] = Object.fromEntries(got.sort(([a], [b]) => (a < b ? -1 : 1)));       // cria a propriedade: "__proto__" não chega aqui, e se chegasse não herdaria
  }
  return JSON.stringify(out);
}
