// Edição das notas do Estúdio: contas puras, sem tela nem arquivo. Edit.java dá o mesmo resultado (tests/edit_test.mjs faz o roteiro).
//   Só a guitarra: as outras partes do chart (parts, em shared/README.md) atravessam open e close sem mudar.
//   doc: { beats, notes: [Fácil, Médio, Difícil, Expert] }, cada nota [tick, duração, máscara de 5 trilhas], 192 ticks por batida.
// Nenhuma função muda o que recebe: devolve um doc novo, ou o mesmo quando nada mudou. Desfazer é guardar o anterior.
import { RES, easier, rows, tickAt, timeAt } from './transcribe.js';

export const LEAST = RES / 8;                                // menor distância entre duas notas; mais perto que isso, é uma combinação
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const endOf = beats => (beats.length - 1) * RES;

/* ------------------------------------------------ arquivo <-> doc */

// O arquivo guarda ms inteiros; na volta, o que está a até 2 ticks da grade é da grade
function tickOf(beats, ms) {
  const t = Math.max(0, Math.round(tickAt(beats, ms))), g = Math.round(t / LEAST) * LEAST;
  return Math.abs(t - g) <= 2 ? g : t;
}
export const open = chart => ({ beats: chart.beats, notes: chart.notes.map(d => tidy(d.map(n => { const t = tickOf(chart.beats, n[0]); return [t, n[1] ? tickOf(chart.beats, n[0] + n[1]) - t : 0, n[5]]; }), endOf(chart.beats))) });
/** O chart com as notas do doc. Dificuldade em que ninguém mexeu sai igual, número por número. */
export function close(doc, chart) {
  const was = open(chart).notes, last = Math.max(0, ...doc.notes.map(d => (d.length ? d[d.length - 1][0] : 0)));
  return { ...chart, notes: doc.notes.map((d, i) => (same(d, was[i]) ? chart.notes[i] : rows(d, last, t => Math.round(timeAt(doc.beats, t))))) };
}
/** Só batidas e acordes: as notas são da pessoa. */
export const blank = ({ parts, ...chart }) => ({ ...chart, notes: [[], [], [], []] });
/** Total por dificuldade, para a ficha da música. */
export const counts = chart => chart.notes.map(d => d.length);
/** A parte do baixo ({ notes }), se houver e der para tocar. */
export const bass = chart => { const b = chart?.parts?.bass; return playable(b?.notes) && b.notes.every(d => d.length) ? b : undefined; };
/** O que vai na ficha além de counts: { parts: { bass: total por dificuldade } }, ou nada. */
export const extra = chart => (bass(chart) ? { parts: { bass: counts(bass(chart)) } } : {});
/** Quem troca uma parte não apaga a outra: o chart novo que veio sem o baixo fica com o que havia. */
export const keep = (chart, was) => (chart.parts || !bass(was) ? chart : { ...chart, parts: was.parts });

const int = x => Number.isInteger(x);
const playable = n => Array.isArray(n) && n.length === 4 && n.every(d => Array.isArray(d) && d.every((r, i) => Array.isArray(r) && r.length === 7 && r.every(int) && r[0] >= (i ? d[i - 1][0] : 0) && r[1] >= 0 && [2, 4, 5, 6].every((w, k) => r[3 + k] > 0 && r[3 + k] < 1 << w)));
/** O chart pode ser tocado e editado? Vale também para um sem notas. Do baixo quem fala é bass(). */
export function check(chart) {
  const b = chart?.beats, c = chart?.chords ?? [];
  return Array.isArray(b) && b.length > 1 && b.every((x, i) => int(x) && x >= (i ? b[i - 1] : 0)) && Array.isArray(chart.bars) && chart.bars.every(x => int(x) && x >= 0 && x < b.length)
    && playable(chart.notes)
    && Array.isArray(c) && c.every(x => Array.isArray(x) && x.length === 2 && int(x[0]) && typeof x[1] === 'string');
}

/* ------------------------------------------------ operações */

// Em ordem, sem duas no mesmo lugar, e a duração acaba antes da nota seguinte
function tidy(list, end) {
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
/** Refaz Fácil, Médio e Difícil a partir do Expert. */
export const ease = doc => ({ ...doc, notes: [...easier(doc.notes[3], doc.beats), doc.notes[3]] });
