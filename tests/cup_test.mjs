// Falas da tela de torneios, o entre amigos e o da semana: as da web, e o roteiro que Cup.java repete.
//   node tests/cup_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { clock, doneWords, phaseName, phases, rules, weekWords, words } from '../web/js/cup.js';

const HOUR = 36e5, DAY = 24 * HOUR, START = Date.UTC(2027, 0, 4, 3), hour = t => `${String(Math.floor(t / HOUR) % 24).padStart(2, '0')}:${String(Math.floor(t / 6e4) % 60).padStart(2, '0')}`;
export function check() {
  let seed = 9;
  const rnd = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; }, steps = [], said = [new Set(), new Set()];
  assert.deepStrictEqual([0, 1, 1000, 59001, 187000, 3600000, 7500000, -5].map(clock), ['0:00', '0:01', '0:01', '1:00', '3:07', '1 h 00 min', '2 h 05 min', '0:00']);
  assert.deepStrictEqual([1, 2, 4, 8, 16].map(phaseName), ['Final', 'Semifinal', 'Quartas', 'Oitavas', 'Primeira fase']);
  const keep = (kind, w, step) => { steps.push({ kind, ...step, want: [w.title, w.say, w.more] }); said[+(kind === 'semana')].add(w.say.replace(/\d+/g, '#').replace(/G#/g, 'G')); return w; };

  const friends = (c, now) => keep('amigos', words(c, now), { c, now, phases: c ? phases(c).map(r => r.length) : [] });
  const person = (i, o) => ({ name: `G${i}`, pic: 'saci', on: true, out: false, place: 0, ...o }), base = { code: 'SACI', max: 16, boss: 0, song: 'x', diff: 1, lanes: 4 };
  friends(null, 0);
  for (let n = 1; n < 5; n++) for (const you of [-1, 0, n - 1]) friends({ ...base, phase: 'aberto', next: 0, you, rounds: [], people: Array.from({ length: n }, (_, i) => person(i)) }, START);
  const bracket = (size, first) => { const r = Array.from({ length: size }, (_, i) => ({ a: 2 * i, b: rnd(4) ? 2 * i + 1 : null, w: null, s: null, on: false })); for (const m of r) if (m.b === null) m.w = m.a; else if (!rnd(first)) m.w = m[rnd(2) ? 'a' : 'b']; return r; };
  for (let k = 0; k < 300; k++) {                           // chaves inventadas, em qualquer altura
    const size = 1 << rnd(4), done = rnd(2), people = Array.from({ length: size * 2 }, (_, i) => person(i, { place: !rnd(3) ? size + 1 : 0, out: !rnd(6) })), you = rnd(people.length + 1) - 1;
    if (done) people[0].place = 1; else for (const p of people) if (p.place === 1) p.place = 0;
    const rounds = [bracket(size, 3)];
    if (size > 1 && rnd(2)) rounds.unshift(Array.from({ length: size * 2 }, () => ({ a: 0, b: 1, w: 0, s: [1, 2], on: false })));
    friends({ ...base, phase: done ? 'fim' : 'jogando', next: rnd(2) ? START + 90000 : 0, you, rounds, people }, START + 70000 + rnd(20000));
  }

  const end = START + 6 * DAY + 17 * HOUR, info = { tries: 3, spots: 3, star: 4, count: 3, midnight: START + DAY, end, next: START + 7 * DAY, last: null };
  const week = (w, now) => keep('semana', weekWords(w, now, hour), { w, now });
  week(null, 0);
  const list = [0, 1, 2].map(diff => ({ song: 'x', diff, lanes: 4, many: 0, close: 0, top: [], left: 3 })), day = o => ({ ...info, t: 'week', phase: 'dias', day: 0, until: START + DAY, list, people: [person(0)], you: -1, ...o });
  assert.strictEqual(week(day(), START + 9 * HOUR).say, 'Toque na hora que quiser: os de hoje fecham às 03:00, em 15 h 00 min.');
  assert.strictEqual(week(day(), START + 9 * HOUR).more, 'Vale a melhor de 3 tentativas. Quem vencer cada um vai para a final de domingo.');
  week(day({ you: 0 }), START + 23.5 * HOUR); week(day({ spots: 1, tries: 1 }), START + HOUR); week(day({ spots: 5 }), START + HOUR);
  for (const phase of ['final', 'fim']) for (const people of [[], [person(0)]]) for (const you of [-1, people.length - 1]) week({ ...info, phase, day: 6, people, you, rounds: [], limits: [], champion: phase === 'fim' && people.length ? 0 : null }, phase === 'fim' ? end + HOUR : end - 5 * HOUR);
  for (let k = 0; k < 300; k++) {
    const size = 1 << rnd(4), people = Array.from({ length: size * 2 }, (_, i) => person(i)), you = rnd(people.length + 1) - 1, rounds = [bracket(size, 4)], over = !rnd(5), n = Math.log2(size) + 1;
    while (rounds.length < n) { const was = rounds[rounds.length - 1]; rounds.push(Array.from({ length: was.length / 2 }, (_, i) => ({ a: was[2 * i].w, b: was[2 * i + 1].w, w: null, s: null, direct: false }))); }
    const limits = rounds.map((_, r) => end - (n - 1 - r) * 2 * HOUR), r = you < 0 ? -1 : rounds.findIndex(l => l.some(m => m.w === null && (m.a === you || m.b === you))), close = r < 0 ? 0 : limits[r] - 160000;
    week({ ...info, phase: over ? 'fim' : 'final', day: 6, people, you, rounds, limits, champion: over ? rnd(people.length) : null, ...(r >= 0 && !over && { turn: { song: 'x', diff: 1, lanes: 4, round: r, close, left: rnd(4) } }) }, over ? end + rnd(6) * HOUR : (r >= 0 ? close : end) + (rnd(4) ? -rnd(5 * HOUR) : r >= 0 ? 1000 : 0));
  }
  for (const d of [{ ok: false, text: 'Tarde demais.' }, ...[0, 1, 2].flatMap(left => [true, false].flatMap(best => [true, false].map(final => ({ ok: true, best, left, final, place: 2 }))))]) steps.push({ kind: 'feito', d, want: doneWords(d) });
  for (const o of [{}, { spots: 1, tries: 1, star: 1 }]) steps.push({ kind: 'regras', w: { ...info, ...o }, want: rules({ ...info, ...o }, hour) });
  assert(said[0].size > 14 && said[1].size > 14, `poucas falas diferentes: ${said.map(s => [...s].join(' | ')).join('\n')}`);
  for (const s of steps) assert(!/undefined|null|NaN|1 pessoas|1 tentativas/.test(s.want.join(' ').replace(/[1-9]1 /g, '')), `fala com buraco: ${s.want.join(' / ')}`);
  return steps;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(s));
  console.log(`  ok   torneios: ${s.length} situações com a mesma fala`);
}
