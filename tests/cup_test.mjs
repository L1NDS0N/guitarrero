// Falas da tela de torneios: as da web, e o roteiro que Cup.java repete.
//   node tests/cup_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { clock, phaseName, phases, words } from '../web/js/cup.js';

const HOUR = 36e5, DAY = Date.UTC(2026, 11, 27), hour = t => `${String(Math.floor(t / HOUR) % 24).padStart(2, '0')}:${String(Math.floor(t / 6e4) % 60).padStart(2, '0')}`;
export function check() {
  let seed = 9;
  const rnd = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; }, steps = [], said = new Set();
  assert.deepStrictEqual([0, 1, 1000, 59001, 187000, 3600000, 7500000, -5].map(clock), ['0:00', '0:01', '0:01', '1:00', '3:07', '1 h 00 min', '2 h 05 min', '0:00']);
  const info = { list: [12, 18, 21].map(h => DAY + h * HOUR), open: 600000, min: 2, max: 32, star: 4 };
  const add = (c, now, i = info) => { const w = words(i, c, now, hour); steps.push({ info: i, c, now, want: [w.title, w.say, w.more], phases: c ? phases(c).map(r => r.length) : [] }); said.add(w.say.replace(/\d+/g, '#').replace(/G#/g, 'G')); return w; };
  assert.strictEqual(add(null, DAY + 11 * HOUR).say, 'O próximo começa às 12:00, em 1 h 00 min. A inscrição abre 10 minutos antes.');
  assert.strictEqual(add(null, DAY + 22 * HOUR).say, '');
  const at = info.list[1], person = (i, o) => ({ name: `G${i}`, pic: 'saci', stars: 0, on: true, out: false, place: 0, ...o });
  for (let n = 0; n < 4; n++) for (const you of [-1, 0]) if (you < n) add({ at, phase: 'aberto', next: at, you, few: false, rounds: [], people: Array.from({ length: n }, (_, i) => person(i)) }, at - 65000, { ...info, min: 2 + rnd(3) });
  add({ at, phase: 'fim', next: at, you: 0, few: true, rounds: [], people: [person(0)] }, at + 1000);
  for (let k = 0; k < 400; k++) {                           // chaves inventadas, em qualquer altura
    const size = 1 << rnd(4), done = rnd(2), people = Array.from({ length: size * 2 }, (_, i) => person(i, { place: !rnd(3) ? size + 1 : 0, out: !rnd(6), points: 1 + 3 * rnd(3) })), you = rnd(people.length + 1) - 1;
    if (done) people[0].place = 1; else for (const p of people) if (p.place === 1) p.place = 0;
    const round = Array.from({ length: size }, (_, i) => ({ a: 2 * i, b: rnd(4) ? 2 * i + 1 : null, w: null, s: null, on: false }));
    for (const m of round) if (m.b === null) m.w = m.a; else if (!rnd(3)) m.w = m[rnd(2) ? 'a' : 'b'];
    const rounds = [round];
    if (size > 1 && rnd(2)) rounds.unshift(Array.from({ length: size * 2 }, (_, i) => ({ a: 0, b: 1, w: 0, s: [1, 2], on: false })));
    add({ at, phase: done ? 'fim' : 'jogando', next: rnd(2) ? at + 90000 : 0, you, few: false, rounds, people }, at + 70000 + rnd(20000));
  }
  assert(said.size > 18, `poucas falas diferentes: ${[...said].join(' | ')}`);
  assert.deepStrictEqual([1, 2, 4, 8, 16].map(phaseName), ['Final', 'Semifinal', 'Quartas', 'Oitavas', 'Primeira fase']);
  assert(steps.every(s => !/undefined|null|NaN/.test(s.want.join())), 'fala com buraco');
  return steps;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(s));
  console.log(`  ok   torneios: ${s.length} situações com a mesma fala`);
}
