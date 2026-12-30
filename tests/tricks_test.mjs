// Manobras do manche no PS1 (#22): src/tricks.c, compilado aqui, escolhe e julga igual a web/js/tricks.js.
//   node tests/tricks_test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Moves, PUMP, WIDE, FLICK } from '../web/js/tricks.js';
import { Play } from '../web/js/game.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.join(HERE, 'songs/charts'), HOUSE = path.join(HERE, '../shared/charts/na-gruta-do-rei-da-montanha.json');
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, input = [], want = [], seen = [0, 0, 0, 0, 0], runs = [];
let won = 0, lost = 0;
for (const f of [...fs.readdirSync(DIR).map(f => path.join(DIR, f)), HOUSE]) for (const long of [0, 1]) for (const lanes of [5, 6]) for (const diff of [0, 1, 2, 3]) {
  const c = JSON.parse(fs.readFileSync(f));
  if (long) for (const l of c.notes) for (let i = 0; i + 4 < l.length; i++) if (i % 5 === 0) { l.splice(i + 1, 2); l[i][1] = Math.min(2600, Math.max(0, l[i + 1]?.[0] - l[i][0] - 60)); if (i % 10 && l[i + 1]) for (let k = 3; k < l[i].length; k++) l[i + 1][k] = l[i][k]; }       // as músicas de teste têm poucas notas longas
  const p = new Play(c, diff, lanes), m = new Moves({ notes: p.notes, list: [] }, c.beats, c.bars, lanes, diff), bars = new Set(c.bars), steps = [];
  m.list.forEach(x => seen[x.kind]++);
  input.push(diff, lanes, p.notes.length, ...p.notes.flatMap(n => [n.ms, n.sus, n.mask, n.flags]), c.beats.length, ...c.beats.flatMap((b, i) => [b, +bars.has(i)]));
  want.push([m.list.length, ...m.list.flatMap(x => [p.notes.indexOf(x.n), x.kind, x.dir, Math.trunc(x.beat * 16)])].join(' '));
  let x = [0, 0], till = 0;
  for (let t = 0; t < c.beats.at(-1) + 3000; t += 16 + (rnd() < 0.3)) {
    m.on = true;
    const w = m.next, on = +(rnd() < 0.999);
    if (w && !w.n.st && t >= w.n.ms) w.n.st = rnd() < 0.85 ? 1 : 2;
    const near = w && t > w.n.ms - 260, held = +!!(w && w.n.st === 1 && t < w.n.ms + w.n.sus * (m.i % 7 ? 1 : 0.3));
    if (t > till) {
      const good = near && rnd() < 0.85, s = rnd() < 0.5 ? -1 : 1;
      x = !good ? [s * rnd(), -s * rnd()] : w.kind === PUMP ? [x[0] > 0 ? -0.9 : 0.9, 0] : w.kind === WIDE ? [-0.9, 0.8] : m.i % 2 ? [w.dir * 0.9, 0] : [0, w.dir * 0.7];
      till = t + (good && w.kind === PUMP ? w.beat * (0.8 + rnd() * 0.5) : good && w.kind !== FLICK ? 420 : 60 + rnd() * 300);
      x = x.map(v => Math.round(v * 127));
      m.stick(0, x[0] / 127); m.stick(1, x[1] / 127);
    }
    m.on = !!on;
    steps.push([t, w?.n.st ?? 0, held, x[0], x[1], on]);
    const ok = m.step(t, held ? [w.n] : []);
    want.push(`${+!!ok} ${m.i} ${m.count}`);
  }
  input.push(steps.length, ...steps.flat()); won += m.count; lost += m.i - m.count; runs.push(m.list.length);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tricks-')), exe = path.join(dir, 'tricks');
execFileSync('cc', ['-O2', '-Wall', '-Wextra', '-fsanitize=undefined', '-fno-sanitize-recover', '-o', exe, path.join(HERE, 'tricks_test.c'), path.join(HERE, '../src/tricks.c')], { stdio: 'inherit' });
const got = execFileSync(exe, { input: `${runs.length} ${input.join(' ')}\n`, maxBuffer: 1 << 28 }).toString().trim().split('\n');
fs.rmSync(dir, { recursive: true });
assert.strictEqual(got.length, want.length); got.forEach((l, i) => assert.strictEqual(l, want[i], `linha ${i}`));
assert(seen.slice(1).every(n => n > 10) && won > 200 && lost > 50, `escolhidas ${seen}, certas ${won}, perdidas ${lost}`);
console.log(`  ok   manobras no PS1: ${runs.length} partidas iguais às da web, passo a passo; ${won} certas e ${lost} perdidas`);
