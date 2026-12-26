// A vida de quem joga: o que cada partida ensina (sum) e o resumo guardado por dia e por música (record). Só conta, sem tela nem relógio.
// Igual a Life.java, conferido por tests/life_test.mjs. O resumo tem teto de tamanho e só listas em ordem: o texto sai o mesmo nos dois,
// pronto para ir numa linha só para a conta da pessoa. O histórico (LAST partidas) fica só no aparelho.
export const DAYS = 60, SONGS = 60, LAST = 100, PARTS = 10, EDGE = 30;       // EDGE: até quantos ms ainda é "na hora"
const grid = (n, m) => Array.from({ length: n }, () => Array(m).fill(0)), pct = (a, b) => (b ? Math.floor(a * 100 / b) : 0);
/** Cor da pista, de 0 (verde) a 5 (roxo): com 2 trilhas são as do meio. */
export const color = (l, lanes) => (lanes === 2 ? l + 1 : l);

/* ------------------------------------------------ uma partida */

/**
 * notes: as da partida ({ ms, mask, st, off }), com off = quantos ms o aperto saiu da hora. Só contam as que já passaram.
 * parts: a música em dez pedaços; hard: o pedaço com menos acerto, { a, b, pct } em ms, ou null.
 */
export function sum(notes, lanes) {
  const o = { hits: 0, seen: 0, lane: grid(6, 2), early: 0, just: 0, late: 0, off: 0, parts: grid(PARTS, 2), hard: null };
  if (!notes.length) return o;
  const a = notes[0].ms, len = notes[notes.length - 1].ms - a + 1;
  let all = 0;
  for (const n of notes) if (n.st === 1 || n.st === 2) {
    const ok = n.st === 1 ? 1 : 0, p = o.parts[Math.floor((n.ms - a) * PARTS / len)];
    o.seen++; o.hits += ok; p[0] += ok; p[1]++;
    for (let l = 0; l < lanes; l++) if (n.mask >> l & 1) { const c = o.lane[color(l, lanes)]; c[0] += ok; c[1]++; }
    if (ok) { all += n.off; if (n.off < -EDGE) o.early++; else if (n.off > EDGE) o.late++; else o.just++; }
  }
  if (o.hits) o.off = Math.round(all / o.hits);
  let worst = -1;
  o.parts.forEach(([h, t], i) => { if (t >= 4 && h < t && (worst < 0 || h * o.parts[worst][1] < o.parts[worst][0] * t)) worst = i; });
  if (worst >= 0) o.hard = { a: a + Math.floor(len * worst / PARTS), b: a + Math.floor(len * (worst + 1) / PARTS), pct: pct(...o.parts[worst]) };
  return o;
}

/* ------------------------------------------------ a vida toda */

/**
 * ms tocados, n partidas, done terminadas, full com 100%, hits de notes, best a maior sequência.
 * diff e cords, por dificuldade e por número de trilhas: [n, hits, notes, done]; lane, por cor: [hits, notes]; part, por instrumento: [nome, n, hits, notes].
 * days, do mais novo ao mais velho: [dia, ms, n, hits, notes, best, done, top, full]; songs, da última tocada em diante: [id, nome, n, ms, hits, notes, dia, top].
 * top: a melhor precisão de uma partida terminada. dia: dias desde 1970, no fuso da pessoa.
 */
export const fresh = () => ({ v: 1, ms: 0, n: 0, done: 0, full: 0, hits: 0, notes: 0, best: 0, diff: grid(4, 4), cords: grid(5, 4), lane: grid(6, 2), part: [], days: [], songs: [] });
export const dayOf = (ms, offset) => Math.floor((ms - offset * 60000) / 86400000);     // offset: Date.getTimezoneOffset()
export const CORDS = [2, 4, 5, 6, 3];                       // o 3 chegou depois: no fim, para valer o que já estava guardado
const add = (t, i, ...v) => v.forEach((x, k) => { t[i + k] += x; });

/** m: { id, title, part, diff, lanes, day, ms, all, hits, seen, lane, best, done }; all: notas da música; seen: as que passaram. */
export function record(l, m) {
  const done = m.done ? 1 : 0, full = done && m.all && m.hits === m.all ? 1 : 0, top = done * pct(m.hits, m.all), title = [...m.title].slice(0, 40).join('');
  l.ms += m.ms; l.n++; l.done += done; l.full += full; l.hits += m.hits; l.notes += m.seen; l.best = Math.max(l.best, m.best);
  add(l.diff[m.diff], 0, 1, m.hits, m.seen, done);
  add(l.cords[CORDS.indexOf(m.lanes)], 0, 1, m.hits, m.seen, done);
  m.lane.forEach(([h, t], i) => add(l.lane[i], 0, h, t));
  let p = l.part.find(x => x[0] === m.part);
  if (!p) l.part.push(p = [m.part, 0, 0, 0]);
  add(p, 1, 1, m.hits, m.seen);
  let d = l.days.find(x => x[0] === m.day);
  if (!d) { l.days.push(d = [m.day, 0, 0, 0, 0, 0, 0, 0, 0]); l.days.sort((a, b) => b[0] - a[0]); l.days.length = Math.min(l.days.length, DAYS); }
  add(d, 1, m.ms, 1, m.hits, m.seen); d[5] = Math.max(d[5], m.best); d[6] += done; d[7] = Math.max(d[7], top); d[8] += full;
  const i = l.songs.findIndex(x => x[0] === m.id), s = i < 0 ? [m.id, title, 0, 0, 0, 0, 0, 0] : l.songs.splice(i, 1)[0];
  s[1] = title; add(s, 2, 1, m.ms, m.hits, m.seen); s[6] = m.day; s[7] = Math.max(s[7], top);
  l.songs.unshift(s); l.songs.length = Math.min(l.songs.length, SONGS);
  return l;
}
/** O que veio guardado; estragado ou de outro formato, começa de novo. */
export function read(o) {
  if (Array.isArray(o?.cords) && o.cords.length === 4) o = { ...o, cords: [...o.cords, [0, 0, 0, 0]] };       // de antes das 3 trilhas
  const l = fresh(), nums = (a, n) => Array.isArray(a) && a.length === n && a.every(x => Number.isInteger(x) && x >= 0), list = (a, ok) => Array.isArray(a) && a.every(ok);
  const good = o?.v === 1 && nums([o.ms, o.n, o.done, o.full, o.hits, o.notes, o.best], 7) && list(o.diff, x => nums(x, 4)) && o.diff.length === 4 && list(o.cords, x => nums(x, 4)) && o.cords.length === 5
    && list(o.lane, x => nums(x, 2)) && o.lane.length === 6 && list(o.part, x => typeof x?.[0] === 'string' && nums(x.slice(1), 3)) && list(o.days, x => nums(x, 9)) && list(o.songs, x => typeof x?.[0] === 'string' && typeof x[1] === 'string' && nums(x.slice(2), 6));
  if (good) for (const k in l) l[k] = o[k];
  return l;
}

/* ------------------------------------------------ o que se tira dela */

/** Precisão média numa dificuldade; -1 se nunca tocou nela. */
export const mean = (l, diff) => (l.diff[diff][2] ? pct(l.diff[diff][1], l.diff[diff][2]) : -1);
/** Os últimos n dias, do mais velho a hoje: [ms, hits, notes]. */
export const curve = (l, today, n) => Array.from({ length: n }, (_, i) => { const d = l.days.find(x => x[0] === today - n + 1 + i); return d ? [d[1], d[3], d[4]] : [0, 0, 0]; });
/** Precisão nesta semana e na anterior, [agora, antes]; null se falta nota em uma delas. */
export function trend(l, today) {
  const week = back => { let h = 0, t = 0; for (const d of l.days) if (d[0] <= today - back && d[0] > today - back - 7) { h += d[3]; t += d[4]; } return t < 50 ? -1 : pct(h, t); }, a = week(0), b = week(7);
  return a < 0 || b < 0 ? null : [a, b];
}
/** Uma partida do histórico: [quando, id, nome, dificuldade, trilhas, precisão, pontos, sequência, terminou, fora da hora em ms]. */
export const push = (last, x) => { last.unshift(x); last.length = Math.min(last.length, LAST); return last; };
/** O que treinar: ['cedo' | 'tarde', ms], ['corda', cor] ou ['pouco', 0]. */
export function lesson(l, last) {
  const lately = last.slice(0, 10), off = lately.length < 3 ? 0 : Math.round(lately.reduce((a, x) => a + x[9], 0) / lately.length);
  if (Math.abs(off) >= 25) return [off < 0 ? 'cedo' : 'tarde', Math.abs(off)];
  let h = 0, t = 0, worst = -1;
  l.lane.forEach(([a, b], i) => { if (b < 50) return; h += a; t += b; if (worst < 0 || a * l.lane[worst][1] < l.lane[worst][0] * b) worst = i; });
  return worst >= 0 && pct(h, t) - pct(...l.lane[worst]) >= 5 ? ['corda', worst] : ['pouco', 0];
}
