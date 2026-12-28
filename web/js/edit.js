// Edição das notas do Estúdio: contas puras, sem tela nem arquivo. Edit.java dá o mesmo resultado (tests/edit_test.mjs faz o roteiro).
//   doc: { beats, bars, chords, lyrics, notes: [Fácil, Médio, Difícil, Expert] }, cada nota [tick, duração, máscara de 5 trilhas], 192 ticks por batida.
//   Acordes, letra e batidas são de track.js; aqui eles só entram e saem do arquivo.
// Nenhuma função muda o que recebe: devolve um doc novo, ou o mesmo quando nada mudou. Desfazer é guardar o anterior.
import { merged } from './chords.js';
import { RES, easier, rows, tickAt, timeAt } from './transcribe.js';

export const LEAST = RES / 8;                                // menor distância entre duas notas; mais perto que isso, é uma combinação
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const endOf = beats => (beats.length - 1) * RES;

/* ------------------------------------------------ arquivo <-> doc */

// O arquivo guarda ms inteiros; na volta, o que está a até 2 ticks da grade é da grade
export function tickOf(beats, ms) {
  const t = Math.max(0, Math.round(tickAt(beats, ms))), g = Math.round(t / LEAST) * LEAST;
  return Math.abs(t - g) <= 2 ? g : t;
}
export const open = chart => ({ beats: chart.beats, bars: chart.bars, chords: merged(chart.chords ?? []), lyrics: chart.lyrics ?? null, notes: chart.notes.map(d => tidy(d.map(n => { const t = tickOf(chart.beats, n[0]); return [t, n[1] ? tickOf(chart.beats, n[0] + n[1]) - t : 0, n[5]]; }), endOf(chart.beats))) });
/** O chart com as notas do doc. Dificuldade em que ninguém mexeu sai igual, número por número, e o que não é nota de guitarra (parts, letra...) passa intacto. */
export function close(doc, chart) {
  const was = open(chart), last = lastOf(doc), grid = same(doc.beats, was.beats), out = { ...chart, notes: doc.notes.map((d, i) => (grid && same(d, was.notes[i]) ? chart.notes[i] : toRows(doc, d, last))) };
  for (const k of edits(doc, chart, was)) out[k] = k === 'tuned' ? 1 : doc[k] ?? undefined;
  return out;
}
/** O que mudou no arquivo além das notas, que vale para todos os instrumentos. tuned: as batidas são da pessoa, e refazer as notas não as troca. */
export function edits(doc, chart, was = open(chart)) {
  const grid = !same([doc.beats, doc.bars], [was.beats, was.bars]);
  return [...grid ? ['beats', 'bars', 'tuned'] : [], ...['chords', 'lyrics'].filter(k => !same(doc[k], was[k]))];
}
/** O que a pessoa pode ter corrigido e que continua valendo quando as notas são refeitas. */
export const keep = chart => ({ ...chart.lyrics && { lyrics: chart.lyrics }, ...chart.tuned && { beats: chart.beats, bars: chart.bars, tuned: 1 } });
/** A hora de cada acorde que é da pessoa: os que ela pôs, trocou ou moveu agora, e os que já eram dela. */
export const mended = (chords, was) => chords.filter(([t, n]) => was.mended?.includes(t) || !(was.chords ?? []).some(x => x[0] === t && x[1] === n)).map(x => x[0]);
const lastOf = doc => Math.max(0, ...doc.notes.map(d => (d.length ? d[d.length - 1][0] : 0)));
const toRows = (doc, d, last) => rows(d, last, t => Math.round(timeAt(doc.beats, t)));
/** Só batidas e acordes: as notas são da pessoa. */
export const blank = chart => ({ ...chart, notes: [[], [], [], []] });
/** Total por dificuldade, para a ficha da música. */
export const counts = chart => chart.notes.map(d => d.length);

const int = x => Number.isInteger(x);
/** O chart pode ser tocado e editado? Vale também para um sem notas. */
export function check(chart) {
  const b = chart?.beats, n = chart?.notes, c = chart?.chords ?? [], l = chart?.lyrics ?? [], m = chart?.melody ?? [];
  return Array.isArray(b) && b.length > 1 && b.every((x, i) => int(x) && x >= (i ? b[i - 1] : 0)) && Array.isArray(chart.bars) && chart.bars.every(x => int(x) && x >= 0 && x < b.length)
    && Array.isArray(n) && n.length === 4 && n.every(d => Array.isArray(d) && d.every((r, i) => Array.isArray(r) && r.length === 7 && r.every(int) && r[0] >= (i ? d[i - 1][0] : 0) && r[1] >= 0 && [2, 4, 5, 6].every((w, k) => r[3 + k] > 0 && r[3 + k] < 1 << w)))
    && Array.isArray(c) && c.every(x => Array.isArray(x) && x.length === 2 && int(x[0]) && typeof x[1] === 'string')
    && Array.isArray(l) && l.every(x => Array.isArray(x) && x.length === 3 && int(x[0]) && int(x[1]) && typeof x[2] === 'string')
    && Array.isArray(m) && m.every((x, i) => Array.isArray(x) && x.length === 3 && x.every(int) && x[0] >= (i ? m[i - 1][0] : 0) && x[1] > 0);
}

/* ------------------------------------------------ operações */

// Em ordem, sem duas no mesmo lugar, e a duração acaba antes da nota seguinte
export function tidy(list, end) {
  const out = [];
  for (const [t, len, m] of [...list].sort((a, b) => a[0] - b[0])) {
    const was = out[out.length - 1];
    if (was && t - was[0] < LEAST) { was[1] = Math.max(was[1], len); was[2] |= m; } else out.push([t, len, m]);
  }
  return out.map(([t, len, m], i) => [t, Math.max(0, Math.min(len, (i + 1 < out.length ? out[i + 1][0] : end) - t - LEAST)), m]);
}
function put1(doc, d, list) {
  const now = tidy(list, endOf(doc.beats));
  return same(now, doc.notes[d]) ? doc : { ...doc, notes: doc.notes.map((x, i) => (i === d ? now : x)) };
}
const find = (doc, d, tick) => doc.notes[d].findIndex(n => Math.abs(n[0] - tick) < LEAST);
const inside = (doc, tick, mask) => tick >= 0 && tick <= endOf(doc.beats) && mask > 0 && mask < 32;

/** Prende na grade: div 1 é a semibreve (4 batidas), 4 a batida, 16 a semicolcheia; 0 deixa livre. */
export function snap(tick, div) {
  const step = div ? RES * 4 / div : 1;
  return Math.max(0, Math.floor((tick + step / 2) / step) * step);
}
/** Põe uma nota; onde já há uma, as duas viram combinação. */
export function put(doc, d, tick, mask, len = 0) {
  if (!inside(doc, tick, mask) || len < 0) return doc;
  const i = find(doc, d, tick), l = doc.notes[d];
  return put1(doc, d, i < 0 ? [...l, [tick, len, mask]] : l.map((n, k) => (k === i ? [n[0], Math.max(n[1], len), n[2] | mask] : n)));
}
/** Tira a nota, ou só as trilhas de mask. */
export function take(doc, d, tick, mask = 31) {
  const i = find(doc, d, tick);
  return i < 0 ? doc : put1(doc, d, doc.notes[d].flatMap((n, k) => (k !== i ? [n] : n[2] & ~mask ? [[n[0], n[1], n[2] & ~mask]] : [])));
}
/** Leva a nota para outro instante e by trilhas para o lado; se não couber na esteira, nada muda. */
export function move(doc, d, tick, to, by = 0) {
  const i = find(doc, d, tick);
  if (i < 0 || Math.abs(by) > 4) return doc;
  const [, len, m] = doc.notes[d][i], mask = by < 0 ? m >> -by : m << by;
  if (!inside(doc, to, mask) || (by < 0 ? mask << -by : mask >> by) !== m) return doc;
  const next = put(put1(doc, d, doc.notes[d].filter((_, k) => k !== i)), d, to, mask, len);
  return same(next.notes[d], doc.notes[d]) ? doc : next;
}
/** Muda a duração, em ticks; para antes da nota seguinte. */
export function stretch(doc, d, tick, len) {
  const i = find(doc, d, tick);
  return i < 0 || len < 0 ? doc : put1(doc, d, doc.notes[d].map((n, k) => (k === i ? [n[0], len, n[2]] : n)));
}
/** As notas de from até antes de to, contadas de from; a longa não passa do fim do trecho. */
export const copy = (doc, d, from, to) => doc.notes[d].filter(n => n[0] >= from && n[0] < to).map(([t, len, m]) => [t - from, Math.min(len, to - t), m]);
/** Põe o trecho copiado em tick, no lugar do que havia nos len ticks dali em diante. */
export const paste = (doc, d, tick, len, clip) => put1(doc, d, [...doc.notes[d].filter(n => n[0] < tick || n[0] >= tick + len), ...clip.map(([t, l, m]) => [tick + t, l, m]).filter(n => n[0] <= endOf(doc.beats))]);
/** Refaz Fácil, Médio e Difícil a partir do Expert. */
export const ease = doc => ({ ...doc, notes: [...easier(doc.notes[3], doc.beats), doc.notes[3]] });

/* ------------------------------------------------ ajuda da tela (desk.js) */

/** A nota encostada em tick, ou null. */
export const at = (doc, d, tick) => doc.notes[d][find(doc, d, tick)] ?? null;
/** Onde cai um toque: na nota mais perto, até near ticks, primeiro nas que têm mask; longe de todas, na grade. */
export function aim(doc, d, tick, mask, near, div) {
  let best = null, far = Infinity;
  for (const [t, , m] of doc.notes[d]) {
    const off = Math.abs(t - tick), far2 = m & mask ? off : off + near + 1;
    if (off <= near && far2 < far) { best = t; far = far2; }
  }
  return best ?? Math.min(endOf(doc.beats), snap(tick, div));
}
/** Próxima linha da grade para um lado (by 1 ou -1). */
export function step(tick, div, by) {
  const w = RES * 4 / div;
  return by > 0 ? Math.floor(tick / w) * w + w : Math.max(0, Math.ceil(tick / w) * w - w);
}
/** Começo do compasso de antes ou do seguinte. Quem acabou de passar de um vai para o de trás dele. bars: índices de batida. */
export function leap(bars, tick, by) {
  if (by > 0) return (bars.find(b => b * RES > tick) ?? tick / RES) * RES;
  return bars.reduce((a, b) => (b * RES < tick - RES / 2 ? b * RES : a), 0);
}
/** O chart com as notas de ms em diante, para testar dali. */
export const since = (chart, ms) => ({ ...chart, notes: chart.notes.map(d => d.filter(n => n[0] >= ms)) });
/** As notas que iriam para o arquivo são outras? was: open(chart), para não refazer a conta. */
export function renoted(doc, chart, was = open(chart)) {
  const last = lastOf(doc), grid = same(doc.beats, was.beats);
  return doc.notes.some((d, i) => !(grid && same(d, was.notes[i])) && !same(toRows(doc, d, last), chart.notes[i]));
}
/** Há o que guardar? */
export const changed = (doc, chart, was = open(chart)) => edits(doc, chart, was).length > 0 || renoted(doc, chart, was);
