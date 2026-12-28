// Seis letras do alfabeto manual de Libras viram as seis cores: a primeira letra livre, e parada, do nome de cada cor.
// As seis não têm movimento (Souza, UFPR 2023: só H, J, K, X, Y e Z têm) e valem com qualquer uma das mãos (Diniz, UFRJ 2020).
// Uma letra em cada mão ao mesmo tempo é invenção do jogo: em Libras, soletra-se com uma mão só. Fontes em docs/libras.md.
import { Hands } from './hands.js';
export const SIGNS = [
  { key: 'V', color: 'verde', how: 'Indicador e médio para cima, separados. O polegar segura os outros dois.' },
  { key: 'E', color: 'vermelho', how: 'Os quatro dedos dobrados, com as pontas perto do polegar.' },
  { key: 'A', color: 'amarelo', how: 'Mão fechada, com o polegar encostado ao lado do indicador.' },
  { key: 'U', color: 'azul', how: 'Indicador e médio para cima, juntos. O polegar segura os outros dois.' },
  { key: 'L', color: 'laranja', how: 'Indicador para cima e polegar aberto para o lado. Os outros, fechados.' },
  { key: 'O', color: 'roxo', how: 'As pontas dos dedos encontram o polegar e fecham um círculo. Vire um pouco a mão de lado.' },
];
const V = 0, E = 1, A = 2, U = 3, L = 4, O = 5;
/** Medidas da mão que separam as letras, todas pelo tamanho dela. */
export function shape(p, wide) {
  const d = (a, b) => Math.hypot((p[a][0] - p[b][0]) * wide, p[a][1] - p[b][1]), size = Math.max(d(0, 9), d(5, 17) * 1.2) || 1;
  const v = (a, b) => [(p[b][0] - p[a][0]) * wide, p[b][1] - p[a][1]], angle = (a, b) => Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])) * 57.3;
  return {
    up: [8, 12, 16, 20].map(t => d(t, 0) / d(t - 2, 0)),    // acima de 1, o dedo está esticado
    fork: angle(v(5, 8), v(9, 12)), tips: d(8, 12) / size,  // indicador e médio: separados ou juntos
    thumb: angle(v(2, 4), v(5, 8)), out: d(4, 5) / size,    // polegar aberto para o lado
    ring: [8, 12, 16, 20].map(t => d(4, t) / size),         // cada ponta até o polegar
    bend: [8, 12, 16, 20].map(t => d(t, t - 3) / size),     // ponta até a base do próprio dedo: curta com a mão fechada
    side: d(4, 6) / size, cross: d(4, 13) / size,           // polegar ao lado do indicador, ou por cima da palma
  };
}
/** A letra que a mão mostra, ou -1. Na dúvida, nenhuma: na escolinha é melhor pedir de novo do que ensinar errado. */
export function sign(p, wide) {
  const m = shape(p, wide), [i, j, a, n] = m.up.map((u, f) => u > 1.12 && m.bend[f] > (f < 3 ? 0.62 : 0.5)), [r1, r2, r3, r4] = m.ring;
  if (i && j && !a && !n) return m.fork > 13 && m.tips > 0.44 ? V : m.fork < 11 && m.tips < 0.42 ? U : -1;
  if (i && !j && !a && !n) return m.thumb > 35 && m.out > 0.7 ? L : -1;
  if (n && !i && !j && !a) return -1;                        // só o mínimo para cima: é o I
  if (m.out > 0.68 && Math.max(r1, r2) < 0.42 && r3 < 0.5 && m.bend[1] > 0.45) return O;       // de lado, como se faz; de frente, a câmera a confunde com o E
  if (m.up.some(u => u > 1.36)) return -1;
  if (m.out > 0.68) return Math.max(...m.bend) < 0.35 && m.cross < 0.4 ? E : -1;      // o E de mão inclinada: tudo dobrado, e o polegar por baixo
  if (m.side < 0.45 && m.cross > 0.48 && r3 > 0.55 && r4 > r3 && Math.max(...m.up) < 1.12) return A;
  if (m.cross < 0.44 && r3 < 0.72 && m.out < 0.66) return E;
  return -1;
}

/** Lê as letras no lugar das pinças. Só vale a letra vista em duas imagens seguidas, com a hora da primeira: no caminho entre uma e outra a mão passa por várias. */
export class Signs extends Hands {
  touch(s, k, p, t, wide) {
    const now = sign(p, wide), same = now === s.maybe;
    if (!same) { s.maybe = now; s.since = t; }
    if (same || now === s.lane) return [now, s.since];
    return [s.lane, t];
  }
}

/** Um sinal por compasso, ou mais espaçado, conforme a dificuldade: ms entre um e outro. */
const REST = [3400, 2600, 2000, 1700];
export const LATE = 350;                                    // ms depois da nota em que o sinal ainda vale; antes, pode ficar pronto à vontade
/** As notas da música viram sinais, só com as letras que a pessoa já aprendeu (known: pistas). Nunca a mesma letra seguida: bastaria deixar a mão parada.
 *  No Difícil e no Expert, de vez em quando, uma letra em cada mão. Libras.java é igual, conferido por roteiro. */
export function signChart(chart, diff, known) {
  const all = chart.notes[diff], from = all[0]?.[0] ?? 0, till = all.at(-1)?.[0] ?? 0, out = [];
  let i = 0, was = -1, last = -1e9;
  for (const b of chart.bars) {
    const ms = Math.round(chart.beats[b]);
    if (ms < from || ms > till || ms - last < REST[diff]) continue;
    while (i + 1 < all.length && Math.abs(all[i + 1][0] - ms) <= Math.abs(all[i][0] - ms)) i++;
    let k = Math.log2(all[i][6] & -all[i][6]) % known.length;
    if (k === was) k = (k + 1) % known.length;
    let mask = 1 << known[k];
    if (diff > 1 && known.length > 2 && out.length % 4 === 3) mask |= 1 << known[(k + 1) % known.length];
    out.push([ms, 0, 0, mask, mask, mask, mask]);
    was = k; last = ms;
  }
  return { ...chart, notes: chart.notes.map((_, d) => (d === diff ? out : [])) };
}
/** O que as regras recebem: só conta como aperto o sinal da vez, inteiro e a partir da hora dele. Letra a mais ou no caminho não custa nada. */
export function due(play, now, held) {
  const n = play.notes.slice(play.first, play.first + 2).find(n => !n.st && n.ms <= now && n.ms >= now - LATE);
  return n && (held & n.mask) === n.mask ? n.mask : 0;
}
