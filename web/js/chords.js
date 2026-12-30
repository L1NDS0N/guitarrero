// Acordes da música: [ms, nome]. Cada nota tem sempre a mesma cor; maior é claro, menor é escuro. O nome aparece junto.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, FADE = 180;

const colors = new Map();
export function chordColor(name) {                          // -> [r, g, b], feita uma vez por acorde; quem recebe não a muda
  let v = colors.get(name);
  if (!v) colors.set(name, v = mix(name));
  return v;
}
function mix(name) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name);
  if (!m) return [226, 140, 70];
  const h = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] ? 11 : 0)) % 12 / 12, minor = /^m/.test(m[3]), dim = m[3] === 'dim';
  const s = dim ? 0.4 : minor ? 0.7 : 0.9, l = dim ? 0.55 : minor ? 0.5 : 0.64, q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [1 / 3, 0, -1 / 3].map(d => { const t = (h + d + 1) % 1; return Math.round(255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p)); });
}

/** Posição do acorde de agora na lista, ou -1 antes do primeiro. */
export function chordAt(list, now) {
  let a = 0, b = list.length;
  while (a < b) { const m = (a + b) >> 1; if (list[m][0] <= now) a = m + 1; else b = m; }
  return a - 1;
}

/** Cor da esteira agora, 'r,g,b', trocando macio de um acorde para o outro. null sem acorde. */
export function boardColor(list, now) {
  const i = chordAt(list, now);
  if (i < 0) return null;
  const k = Math.min(1, (now - list[i][0]) / FADE), to = chordColor(list[i][1]), from = i ? chordColor(list[i - 1][1]) : to;
  return to.map((v, j) => Math.round(from[j] + (v - from[j]) * k)).join();
}

/** Da corda de mi até a tônica do acorde, pelo caminho mais curto: de -6 a 5 semitons. Sem acorde, 0. */
export function fromE(name) {
  const m = /^([A-G])([#b]?)/.exec(name ?? '');
  return m ? (PC[m[1]] + (m[2] === '#' ? 1 : m[2] ? 11 : 0) + 14) % 12 - 6 : 0;
}

const NOTE = 'C C# D Eb E F F# G Ab A Bb B'.split(' ');
export const KINDS = ['', 'm', '5', '7', 'm7', '7M', 'dim'], NOTES = NOTE;

/** Vizinhos iguais viram um só: é o que a tela mostra depois de uma correção. */
export const merged = list => list.filter((x, i) => !i || x[1] !== list[i - 1][1]);

/** Os seis palpites para corrigir o acorde i: trocar quinta por maior, maior por menor, o relativo, os mais usados na música e os vizinhos. */
export function guesses(list, i) {
  const now = list[i][1], m = /^([A-G])([#b]?)(.*)$/.exec(now), count = new Map();
  if (!m) return [];
  const root = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] ? 11 : 0)) % 12, minor = /^m/.test(m[3]), tail = minor ? 'm' : '';
  for (const [, n] of list) count.set(n, (count.get(n) ?? 0) + 1);
  const used = [...count].sort((a, b) => b[1] - a[1]).map(x => x[0]), at = (k, t) => NOTE[(root + k) % 12] + t;
  return [...new Set([...m[3] === '5' ? [at(0, '')] : [], at(0, minor ? '' : 'm'), minor ? at(3, '') : at(9, 'm'), ...used, at(7, tail), at(5, tail), at(2, 'm'), at(10, ''), at(0, '7')])].filter(n => n !== now).slice(0, 6);
}
