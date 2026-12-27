// Acordes, letra e batidas no editor: contas puras, por cima do doc de edit.js. Track.java dá o mesmo resultado (tests/edit_test.mjs faz o roteiro).
//   chords: [ms, nome], vizinhos sempre diferentes. lyrics: [ms, fim, verso], em ordem; null: a pessoa não pôs letra, e na partida vale a da internet.
//   beats: ms de cada batida; bars: as batidas que abrem compasso. Como em edit.js, nada muda o que recebe, e quem nada muda devolve o mesmo doc.
import { chordAt, merged } from './chords.js';
import { same, tickOf, tidy } from './edit.js';
import { parseLrc } from './lyrics.js';
import { RES, tickAt, timeAt } from './transcribe.js';

export const GAP = 100;                                      // ms entre dois começos de acorde ou de verso
const NEAR = 60, FAST = 240, SLOW = 1500, MAX = 200, LINES = 400;       // NEAR: ms entre duas batidas; FAST e SLOW: a batida mais curta e a mais longa que ainda se dobram ou cortam ao meio
export const last = doc => doc.beats[doc.beats.length - 1];
const put = (doc, k, v) => (same(doc[k], v) ? doc : { ...doc, [k]: v });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------ acordes */

export { chordAt };
/** O acorde que começa a menos de GAP dali, ou -1. */
export const chordNear = (doc, ms) => doc.chords.findIndex(c => Math.abs(c[0] - ms) < GAP);
/** Põe um acorde; em cima do começo de outro, troca aquele. */
export function putChord(doc, ms, name) {
  if (ms < 0 || ms > last(doc)) return doc;
  const i = chordNear(doc, ms);
  return i < 0 ? put(doc, 'chords', merged([...doc.chords, [ms, name]].sort((a, b) => a[0] - b[0]))) : nameChord(doc, i, name);
}
export const nameChord = (doc, i, name) => put(doc, 'chords', merged(doc.chords.map((c, k) => (k === i ? [c[0], name] : c))));
/** Tira um acorde: o de antes segue até o próximo. */
export const takeChord = (doc, i) => put(doc, 'chords', merged(doc.chords.filter((_, k) => k !== i)));
/** Muda a hora em que ele entra, sem passar dos vizinhos. */
export function moveChord(doc, i, ms) {
  const l = doc.chords, a = i > 0 ? l[i - 1][0] + GAP : 0, b = i + 1 < l.length ? l[i + 1][0] - GAP : last(doc);
  return i < 0 || a > b ? doc : put(doc, 'chords', l.map((c, k) => (k === i ? [clamp(ms, a, b), c[1]] : c)));
}

/* ------------------------------------------------ letra */

const span = s => Math.max(4000, 160 * s.length);            // quanto um verso fica na tela, se outro não vier antes; igual ao do .lrc
export const clean = s => s.split(/\s+/).filter(Boolean).join(' ').slice(0, MAX).trim();
const until = (list, i) => Math.min(list[i][0] + span(list[i][2]), i + 1 < list.length ? list[i + 1][0] : Infinity);
/** O verso que está na tela em ms, ou -1. */
export function verseAt(doc, ms) {
  const i = chordAt(doc.lyrics ?? [], ms);
  return i >= 0 && ms < doc.lyrics[i][1] ? i : -1;
}
/** O verso de agora ou, entre dois, o que vem; passado o último, o número de versos. */
export const verseNext = (doc, ms) => { const i = verseAt(doc, ms); return i < 0 ? chordAt(doc.lyrics ?? [], ms) + 1 : i; };
// Verso i com outro começo: o fim dele e o do anterior, que ia até ele, acompanham
function settle(list, i, was) {
  list[i][1] = until(list, i);
  if (i) list[i - 1][1] = list[i - 1][1] === was ? until(list, i - 1) : Math.min(list[i - 1][1], list[i][0]);
  return list;
}
const own = doc => (doc.lyrics ?? []).map(v => [...v]);
export function putVerse(doc, ms, text) {
  const s = clean(text), l = own(doc);
  if (!s || ms < 0 || ms >= last(doc) || l.some(v => Math.abs(v[0] - ms) < GAP)) return doc;
  const i = chordAt(l, ms) + 1;
  l.splice(i, 0, [ms, 0, s]);
  return put(doc, 'lyrics', settle(l, i, -1));
}
/** Troca as palavras; sem nenhuma, o verso sai. */
export function textVerse(doc, i, text) {
  const s = clean(text), l = own(doc);
  if (!s) return takeVerse(doc, i);
  if (l[i][2] === s) return doc;
  l[i][2] = s; l[i][1] = until(l, i);
  return put(doc, 'lyrics', l);
}
export function takeVerse(doc, i) {
  const l = own(doc), was = l[i]?.[0];
  if (i < 0) return doc;
  l.splice(i, 1);
  if (i && l[i - 1][1] === was) l[i - 1][1] = until(l, i - 1);
  return put(doc, 'lyrics', l);
}
/** Muda o começo do verso, sem passar dos vizinhos. */
export function moveVerse(doc, i, ms) {
  const l = own(doc), was = l[i]?.[0], a = i > 0 ? l[i - 1][0] + GAP : 0, b = (i + 1 < l.length ? l[i + 1][0] : last(doc)) - GAP;
  if (i < 0 || a > b || was === clamp(ms, a, b)) return doc;
  l[i][0] = clamp(ms, a, b);
  return put(doc, 'lyrics', settle(l, i, was));
}
/** O verso i começa agora. Os seguintes que ficariam para trás se apertam entre ele e o fim da música, na mesma ordem. */
export function markVerse(doc, i, ms) {
  const l = own(doc), n = l.length - i - 1, end = last(doc), was = l[i]?.[0];
  if (!l[i] || ms < (i ? l[i - 1][0] + GAP : 0) || ms > end - GAP * (n + 1)) return doc;
  l[i][0] = ms;
  if (n && l[i + 1][0] < ms + GAP) {
    const from = l[i + 1][0], room = Math.max(1, end - from), to = ms + span(l[i][2]) + GAP * n > end ? ms + GAP : ms + span(l[i][2]), left = end - to - GAP * n;
    for (let k = i + 1; k < l.length; k++) l[k][0] = to + GAP * (k - i - 1) + Math.floor(Math.max(0, Math.min(room, l[k][0] - from)) * left / room);
    for (let k = i + 1; k < l.length; k++) l[k][1] = until(l, k);
  }
  return put(doc, 'lyrics', settle(l, i, was));
}
/** A letra toda, by ms para depois; se não couber na música, nada muda. */
export function slide(doc, by) {
  const l = doc.lyrics ?? [];
  return !l.length || l[0][0] + by < 0 || l[l.length - 1][0] + by >= last(doc) ? doc : put(doc, 'lyrics', l.map(([a, b, s]) => [a + by, b + by, s]));
}
export const timed = text => parseLrc(text).length > 0;
/** Texto de fora no lugar da letra: com tempos (.lrc), como está, contado de lead; sem tempos, um verso por linha, espalhados por igual, para a pessoa marcar. */
export function bring(doc, text, lead) {
  if (timed(text)) { const l = parseLrc(text, lead).filter(v => v[0] < last(doc)).map(([a, b, s]) => [a, b, clean(s)]); return l.length ? put(doc, 'lyrics', l) : doc; }
  const l = text.split(/\r\n|\r|\n/).map(clean).filter(s => s && !/^\[.*\]$/.test(s)), from = clamp(lead, 0, last(doc)), step = Math.floor((last(doc) - from) / l.length);       // [Refrão] é placa, não verso
  return !l.length || l.length > LINES || step < GAP ? doc : put(doc, 'lyrics', l.map((s, i) => { const a = from + i * step; return [a, a + Math.min(step, span(s)), s]; }));
}
export const mute = doc => put(doc, 'lyrics', []);

/* ------------------------------------------------ batidas */

/** A batida mais perto de ms. */
export function beatAt(doc, ms) {
  const i = chordAt(doc.beats.map(b => [b]), ms), b = doc.beats;
  return i < 0 ? 0 : i + 1 < b.length && b[i + 1] - ms < ms - b[i] ? i + 1 : i;
}
/** Quantas batidas tem o compasso da batida k. */
export function per(doc, k) {
  const i = doc.bars.filter(b => b <= k).length - 1, l = doc.bars;
  return i < 0 || l.length < 2 ? 4 : i + 1 < l.length ? l[i + 1] - l[i] : l[i] - l[i - 1];
}
const every = (from, n, count) => { const l = []; for (let i = from; i < count; i += n) l.push(i); return l; };
/** Da batida k em diante, compassos de n batidas; os de antes ficam. */
export const meter = (doc, k, n) => put(doc, 'bars', [...doc.bars.filter(b => b < k), ...every(k, n, doc.beats.length)]);

// Batidas noutros instantes, e as notas vão com elas: a nota da terceira batida continua na terceira batida. O acorde também
function carry(doc, beats) {
  const old = doc.beats, n = old.length - 1;
  if (same(old, beats)) return doc;
  const at = ms => (ms <= old[0] ? Math.max(0, ms + beats[0] - old[0]) : ms >= old[n] ? ms + beats[n] - old[n] : Math.round(timeAt(beats, tickAt(old, ms))));
  return { ...doc, beats, chords: doc.chords.map(([ms, s]) => [at(ms), s]) };
}
/** Uma batida só, sem passar das vizinhas. */
export function moveBeat(doc, k, ms) {
  const b = doc.beats, lo = k ? b[k - 1] + NEAR : 0, hi = k + 1 < b.length ? b[k + 1] - NEAR : b[k] + 1000;
  return lo > hi ? doc : carry(doc, b.map((v, i) => (i === k ? clamp(ms, lo, hi) : v)));
}
/** Todas, by ms para depois. */
export const shiftBeats = (doc, by) => (doc.beats[0] + by < 0 ? doc : carry(doc, doc.beats.map(b => b + by)));

// Outra grade por baixo das mesmas notas: cada uma continua no instante em que estava
function regrid(doc, beats, bars) {
  const to = t => tickOf(beats, Math.round(timeAt(doc.beats, t))), end = (beats.length - 1) * RES;
  return { ...doc, beats, bars, notes: doc.notes.map(d => tidy(d.map(([t, len, m]) => { const a = to(t); return [a, len ? to(t + len) - a : 0, m]; }), end)) };
}
const middle = beats => [...beats.slice(1).map((b, i) => b - beats[i])].sort((a, b) => a - b)[beats.length - 1 >> 1];
/** O dobro de batidas: uma no meio de cada duas. Cada compasso vira dois. */
export function twice(doc) {
  const b = doc.beats;
  if (middle(b) < FAST) return doc;
  const beats = b.flatMap((v, i) => (i ? [Math.floor((b[i - 1] + v) / 2), v] : [v]));
  return regrid(doc, beats, doc.bars.flatMap((v, i) => { const n = per(doc, v), z = i + 1 < doc.bars.length ? doc.bars[i + 1] : Infinity; return [2 * v, 2 * v + n].filter(x => x < beats.length && x < 2 * z); }));
}
/** Metade: fica uma sim, outra não, contando do primeiro compasso. A primeira e a última da música ficam sempre. */
export function half(doc) {
  const b = doc.beats, one = doc.bars[0] ?? 0, n = per(doc, one);
  if (middle(b) > SLOW || b.length < 5) return doc;
  const keep = b.map((_, i) => i).filter(i => (i - one) % 2 === 0 || !i || i === b.length - 1), beats = keep.map(i => b[i]);
  return regrid(doc, beats, every(keep.indexOf(one), n, beats.length));
}
/** O andamento que a pessoa bateu: { from, step, n }, reta que passa mais perto dos toques; batida pulada não atrapalha. null: poucos toques, ou rápidos ou lentos demais. */
export function pace(taps) {
  const t = taps.filter((v, i) => !i || v - taps[i - 1] >= 150), gaps = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b), mid = gaps[gaps.length >> 1];
  if (t.length < 4 || mid > 2000) return null;
  const at = [0];
  for (let i = 1; i < t.length; i++) at.push(at[i - 1] + Math.max(1, Math.round((t[i] - t[i - 1]) / mid)));
  let si = 0, st = 0, sii = 0, sit = 0;
  for (let i = 0; i < t.length; i++) { si += at[i]; st += t[i]; sii += at[i] * at[i]; sit += at[i] * t[i]; }
  const step = (t.length * sit - si * st) / (t.length * sii - si * si);
  return step < 200 || step > 2000 ? null : { from: (st - step * si) / t.length, step, n: at[at.length - 1] + 1 };
}
/** Batidas no andamento batido, só no trecho dos toques ou na música toda (all). O primeiro toque é o 1 do compasso. */
export function tempo(doc, taps, all) {
  const p = pace(taps), b = doc.beats, z = last(doc);
  if (!p) return doc;
  const at = k => Math.round(p.from + k * p.step), n = per(doc, beatAt(doc, taps[0])), mid = [];
  let k0 = 0, k1 = p.n - 1;
  if (all) { k0 = Math.ceil((b[0] - p.from) / p.step); k1 = Math.floor((z - p.from) / p.step); }
  while (at(k0) < 0) k0++;
  for (let k = k0; k <= k1; k++) mid.push(at(k));
  if (mid.length < 2) return doc;
  const near = p.step / 2, pre = all ? (mid[0] - b[0] >= 30 ? [b[0]] : []) : b.filter((v, i) => v <= mid[0] - near || (!i && v <= mid[0] - 30));      // as pontas ficam, senão as notas de fora da grade se amontoariam nelas
  const post = all ? (z - mid[mid.length - 1] >= 30 ? [z] : []) : b.filter((v, i) => v >= mid[mid.length - 1] + near || (i === b.length - 1 && v >= mid[mid.length - 1] + 30));
  const beats = [...pre, ...mid, ...post], one = pre.length - k0, wrap = (one % n + n) % n;       // one: onde caiu o primeiro toque
  return same(beats, b) ? doc : regrid(doc, beats, all || one < 0 ? every(wrap, n, beats.length) : [...doc.bars.filter(v => v < one), ...every(one, n, beats.length)]);
}
