// Marcas de cada música neste aparelho: as minhas, com data, e as de quem já esteve numa sala comigo. Só conta, sem tela nem relógio.
// Igual a Scores.java, conferido por tests/scores_test.mjs. A chave é a impressão das notas (print), nunca o nome da música:
// notas mudadas são outra lista, e o mesmo mapa na web e no Android é a mesma.
import { sha } from './share.js';
import { masks } from './game.js';
export const MAPS = 150, TOP = 5, CREW = 10, ROWS = 30, SHEETS = 2, LETTERS = 8;          // músicas; minhas por jeito; da turma por jeito; linhas por mensagem; mensagens; quantas se aceita de cada pessoa
const MOST = 1e12;

/** As notas da partida: [ms, duração, sinais, cordas]. */
export const pick = (chart, diff, lanes) => { const m = masks(chart.notes[diff], lanes); return chart.notes[diff].map((n, i) => [n[0], n[1], n[2], m[i]]); };
/** Dificuldade, cordas e notas, com o tempo contado da primeira: outra gravação com as mesmas notas, só deslocadas, vale igual. */
export const written = (notes, diff, lanes) => `${diff}/${lanes}${notes.map(n => `;${n[0] - notes[0][0]},${n[1]},${n[2]},${n[3]}`).join('')}`;
export const print = async (notes, diff, lanes) => (await sha(new TextEncoder().encode(written(notes, diff, lanes)))).slice(0, 24);

const multAt = hits => { let k = 0; while (hits * 2 >= 10 * (2 ** (k + 1) - 1)) k++; return 2 ** (k + 1); };
/** A maior pontuação possível com estas notas; mesma conta de limit, em server/songs.js. */
export function cap(notes) {
  let score = 0;
  notes.forEach((n, i) => {
    const chord = n[3].toString(2).replaceAll('0', '').length;
    let j = i;
    while (j + 1 < notes.length && notes[j + 1][0] <= n[0] + n[1] + 220) j++;
    score += 50 * chord * multAt(i + 1) + (n[1] + 100) / 1000 * 50 * chord * multAt(j + 1);
  });
  return Math.ceil(score);
}

/**
 * maps, da última tocada em diante: [impressão, música, minhas, turma]. música: "id~rev.instrumento/dificuldade/cordas" de quem tocou aqui, ou "".
 * Uma marca é [pontos, precisão, estrelas, 1 se a dois, dia]; dia: dias desde 1970 no fuso da pessoa, 0 sem data; precisão 0: não se sabe.
 * Na turma, o nome e o rosto vêm antes. Cada pessoa tem uma marca por jeito, a melhor.
 */
export const fresh = () => ({ v: 1, maps: [] });
export const dayOf = (ms, offset) => Math.floor((ms - offset * 60000) / 86400000);     // offset: Date.getTimezoneOffset()
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const good = (r, today) => Array.isArray(r) && r.length === 5 && int(r[0], 1, MOST) && int(r[1], 0, 100) && int(r[2], 0, 5) && int(r[3], 0, 1) && (r[4] === 0 || int(r[4], 20000, today + 1));
const PRINT = /^[0-9a-f]{24}$/, SONG = /^[\w~.-]{1,80}\/[0-3]\/[2-6]$/;
const named = s => typeof s === 'string' && /^[\p{L}\p{N} ._-]{2,20}$/u.test(s), face = s => typeof s === 'string' && /^([a-z]{2,16})?$/.test(s);
const key = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const up = at => (a, b) => b[at] - a[at] || a[at + 4] - b[at + 4];
/** Os maiores de cada jeito, sozinho e a dois. */
const best = (l, n, at) => { const seen = [0, 0]; return l.sort(up(at)).filter(r => ++seen[r[at + 3]] <= n); };

/** O que veio guardado; o que não fecha fica de fora. */
export function read(text, today) {
  const b = fresh(), all = v => (Array.isArray(v) ? v : []);
  let o = null;
  try { o = JSON.parse(text); } catch { /* nada guardado, ou estragado */ }
  if (o?.v === 1) for (const m of all(o.maps)) if (Array.isArray(m) && PRINT.test(m[0]) && b.maps.length < MAPS && !find(b, m[0]))
    b.maps.push([m[0], SONG.test(m[1]) ? m[1] : '', best(all(m[2]).filter(r => good(r, today)), TOP, 0), best(all(m[3]).filter(r => Array.isArray(r) && named(r[0]) && face(r[1]) && good(r.slice(2), today)), CREW, 2)]);
  return b;
}
export const find = (b, id) => b.maps.find(m => m[0] === id);
function open(b, id, own) {
  let m = find(b, id);
  if (m) return m;
  b.maps.unshift(m = [id, '', [], []]);
  if (b.maps.length > MAPS) {                                // cheio: sai a mais velha que nunca toquei; marca dos outros não tira uma minha
    let i = MAPS;
    while (i > 0 && b.maps[i][2].length) i--;
    b.maps.splice(i || !own ? i : MAPS, 1);
  }
  return m;
}
/** Uma marca minha. song: "" na sala, onde a música pode ser da outra pessoa. */
export function mine(b, id, song, row) {
  const m = open(b, id, true);
  b.maps.splice(b.maps.indexOf(m), 1); b.maps.unshift(m);
  if (SONG.test(song)) m[1] = song;
  const same = m[2].find(r => r[0] === row[0] && r[3] === row[3]);
  if (same) { if (!same[4]) same.splice(0, 5, ...row); } else m[2].push(row);
  m[2] = best(m[2], TOP, 0);
}
/** O recorde de antes de haver datas, ou de outro aparelho da conta: entra sem data. O que já é marca de outras notas da mesma música não entra. */
export function older(b, id, song, score, pct, stars, most) {
  if (score > 0 && score <= most && !b.maps.some(m => (m[1] === song || m[0] === id) && m[2].some(r => !r[3] && r[0] === score))) mine(b, id, song, [score, pct, stars, 0, 0]);
}
/** Uma marca de quem está na sala. Vale a maior; nomes iguais, fora acento e maiúscula, são a mesma pessoa. */
export function friend(b, id, name, pic, row) {
  if (!named(name)) return;
  const m = open(b, id, false), i = m[3].findIndex(r => key(r[0]) === key(name) && r[5] === row[3]);
  if (i >= 0) { if (m[3][i][2] >= row[0]) return; m[3].splice(i, 1); }
  m[3].push([name, face(pic) ? pic : '', ...row]);
  m[3] = best(m[3], CREW, 2);
}
/** songs: "id~rev.instrumento" das músicas com notas que a pessoa editou, as de agora e as de antes. As marcas de outra versão delas somem, como o editor avisa. */
export function sweep(b, songs) {
  const cut = s => /^([\w-]*)(?:~(\d+))?(.*)$/.exec(s);
  for (const m of b.maps) {
    const [, id, rev, part] = cut(m[1].split('/')[0]), all = songs.map(cut).filter(([, i, , p]) => i === id && p === part);
    if (all.length && all.every(([, , r]) => (r ?? '0') !== (rev ?? '0'))) { m[1] = ''; m[2] = []; }
  }
}

/* ------------------------------------------------ troca na sala */

/** As minhas melhores, para quem está na sala, em até SHEETS mensagens: [impressão, ...marca]. */
export function tell(b) {
  const l = b.maps.flatMap(m => [0, 1].flatMap(two => { const r = m[2].find(r => r[3] === two); return r ? [[m[0], ...r]] : []; }));
  return Array.from({ length: Math.min(SHEETS, Math.ceil(l.length / ROWS)) }, (_, i) => l.slice(i * ROWS, (i + 1) * ROWS));
}
/** O que chegou, ou null se algo não fecha. */
export const heard = (l, today) => (Array.isArray(l) && l.length > 0 && l.length <= ROWS && l.every(r => Array.isArray(r) && typeof r[0] === 'string' && PRINT.test(r[0]) && good(r.slice(1), today)) ? l : null);

/* ------------------------------------------------ telas */

/** Linhas da aba: [nome, rosto, ...marca, 1 se sou eu]. me: [nome, rosto]; most: a maior pontuação que as notas dão. */
export function rows(b, id, crew, two, me, most) {
  const m = find(b, id), own = (m?.[2] ?? []).filter(r => r[3] === two && r[0] <= most).map(r => [...me, ...r, 1]);
  return crew ? [...(m?.[3] ?? []).filter(r => r[5] === two && r[2] <= most).map(r => [...r, 0]), ...own.slice(0, 1)].sort(up(2)) : own;
}
export const EMPTY = ['Você ainda não terminou esta música assim. A primeira marca está livre!', 'Ninguém da turma tocou assim ainda. Seja a primeira pessoa!'];
/** Quem só tem as estrelas da regra antiga (multiplicador até 4x). */
export const stale = stars => `Da contagem antiga você tem ${stars} ${stars === 1 ? 'estrela' : 'estrelas'} aqui. Os pontos começam de novo.`;
const dots = n => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
/** A linha do fim da partida. old: pontos do recorde de antes; had: já havia recorde, mesmo só com estrelas; crew: a melhor marca da turma, 0 se não há. */
export function cheer(score, old, had, crew, failed) {
  if (failed) return had || crew ? '' : 'Ninguém terminou esta música assim ainda. Seja a primeira pessoa!';
  if (score <= old) return '';
  const top = crew && old <= crew && score > crew ? ' E o primeiro lugar da turma é seu!' : '';
  return (old ? `Recorde novo: ${dots(score - old)} pontos a mais!` : had ? 'Recorde novo!' : crew ? 'Sua primeira marca nesta música!' : 'A primeira marca desta música é sua!') + top;
}
export function when(day, today) {
  if (!day) return 'sem data';
  if (day >= today) return 'hoje';
  return day === today - 1 ? 'ontem' : new Date(day * 86400000).toISOString().slice(0, 10).split('-').reverse().join('/');
}
