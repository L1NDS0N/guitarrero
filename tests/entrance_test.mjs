// Largada: quando a primeira nota aparece na esteira, praça, cortina, placar caindo e contador já saíram. O roteiro é repetido por EntranceCheck.java.
//   node tests/entrance_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { FULL, AGAIN, NONE, FADE, OPENS, entryOf, stageAt, countAt } from '../web/js/entrance.js';
import { ahead } from '../web/js/view.js';

const SPEEDS = [1, 1.25, 1.5], ROOM = 3500;                  // ROOM: a largada combinada das salas (countdown em server/rooms.js)
export function check() {
  const runs = [];
  for (const kind of [FULL, AGAIN, FADE, NONE]) for (let diff = 0; diff < 4; diff++) for (const speed of SPEEDS) for (const first of [2000, 2400, 9000]) for (const skip of [null, 500, 1900]) {
    if (skip !== null && kind !== FULL) continue;
    const near = ahead(diff, speed), entry = entryOf(kind, first, near, 2000), who = `entrada ${kind}, dificuldade ${diff}, ${speed}x, nota em ${first}`, seen = [];
    assert(entry.clear <= first - near && entry.clear <= 2000, `${who}: a esteira fica livre só em ${entry.clear}`);
    // sozinho, pular adianta a música; na sala, o relógio é dos dois e só a imagem pula
    for (const room of [false, true]) {
      const from = room ? -ROOM : skip === null ? -entry.pre : OPENS - entry.pre, jump = room && skip !== null ? skip - ROOM : null, counts = new Set();
      for (let now = from; now < entry.clear + 400; now += 10) {
        const st = stageAt(entry, now, jump !== null && now >= jump ? jump : null), n = countAt(entry, now);
        if (now >= entry.clear) assert(!st.plaza && st.open === 1 && st.fall === 1 && !st.dark && st.words && !n, `${who}, ${room ? 'sala' : 'sozinho'}: em ${now} ainda há ${JSON.stringify(st)} e contador ${n}`);
        if (n) { counts.add(n); assert(st.plaza === 0 && st.open > 0 || kind === FADE || kind === AGAIN, `${who}: contador na praça`); }
        if (now % 50 === 0) seen.push([now, jump, st.plaza, st.open, st.fall, st.dark, st.words, n]);
      }
      assert.strictEqual([...counts].join(), kind === NONE ? '' : '3,2,1', `${who}: contagem ${[...counts]}`);
    }
    runs.push({ kind, diff, speed, first, clear: entry.clear, pre: entry.pre, seen });
  }
  return { say: `largada: esteira livre antes da primeira nota em ${runs.length} casos, sozinho e na sala`, runs };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { say, runs } = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(runs));
  console.log(`  ok   ${say}`);
}
