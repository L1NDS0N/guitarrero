// A sílaba acesa na letra (#10). Uso: node tests/silaba_test.mjs [roteiro.json]; o Android repete o roteiro em SilabaCheck.java.
import assert from 'node:assert';
import fs from 'node:fs';
import { light, lit, syllables } from '../web/js/silaba.js';

const parts = s => { let a = 0; return syllables(s).map(e => { const x = s.slice(a, e); a = e; return x; }); };
const WORDS = `co-ra-ção Ma-ri-a sau-da-de prai-a fo-guei-ra a-que-la gui-tar-ra á-gua lin-gui-ça pão põe mãe céu sa-í-da ba-ú vi-o-la vi-o-lão ruim viu car-ro nas-cer trans-por-te quan-do lu-a
  boi-a-dei-ro chu-va abs-tra-to oh hm Bra-sil, tra-ba-lhar mei-o ca-í-a po-e-ta Lam-pi-ão GRI-TA`.split(/\s+/);
for (const w of WORDS) assert.strictEqual(parts(w.replaceAll('-', '')).join('-'), w);
assert.deepStrictEqual(parts('Pisa leve, ó gente'), ['Pi', 'sa ', 'le', 've, ', 'ó ', 'gen', 'te']);
assert.deepStrictEqual([syllables(''), light([[0, 10, 'oi']], undefined), light([[0, 4000, 'oi']], [[9000, 300, 60]])], [[], [null], [null]]);

let seed = 5;
const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, POOL = WORDS.map(w => w.replaceAll('-', ''));
/** Um canto inventado, em que se sabe a hora de cada sílaba: umas compridas, umas em várias notas (melisma), umas emendadas na de antes, e o verso marcado um pouco fora, como nos .lrc. */
function song(n) {
  const lines = [], melody = [], truth = [];
  let t = 2000;
  for (let k = 0; k < n; k++) {
    const text = Array.from({ length: 2 + rnd() * 5 | 0 }, () => POOL[rnd() * POOL.length | 0]).join(' '), all = syllables(text), at = [], from = t;
    all.forEach((_, i) => {
      const long = Math.round((130 + 260 * rnd()) * (i === all.length - 1 ? 2 : 1));
      at.push(t);
      if (i && rnd() < 0.15) melody.at(-1)[1] = t + long - 20 - melody.at(-1)[0];
      else if (rnd() < 0.15) { const half = long >> 1; melody.push([t, half, 60], [t + half, long - half - 20, 62]); }
      else melody.push([t, long - 20, 60]);
      t += long;
    });
    t += 300 + 1500 * rnd() | 0;
    truth.push(at); lines.push([from + ((rnd() - 0.5) * 300 | 0), t, text]);
  }
  lines.forEach((l, k) => { if (lines[k + 1]) l[1] = lines[k + 1][0]; });
  return { lines, melody, truth };
}
const songs = Array.from({ length: 12 }, () => song(20)), off = [];
let near = 0, time = 0;
for (const { lines, melody, truth } of songs) light(lines, melody).forEach((row, k) => {
  assert(row && row.at(-1)[0] === lines[k][2].length && row.every((r, i) => !i || r[1] >= row[i - 1][1] && r[0] > row[i - 1][0]), `fora de ordem: ${JSON.stringify(row)}`);
  truth[k].forEach((t, i) => off.push(Math.abs(row[i][1] - t)));
  const end = truth[k].at(-1) + 300, which = (l, now) => l.reduce((n, t) => n + (t <= now), 0);
  for (let now = truth[k][0]; now < end; now += 20) { time++; if (Math.abs(which(row.map(r => r[1]), now) - which(truth[k], now)) <= 1) near++; }
});
off.sort((a, b) => a - b);
const half = off[off.length >> 1];
assert(half < 60 && near / time > 0.93, `sílaba fora da hora: meio ${half} ms, ${near / time}`);
const row = [[3, 100], [5, 200]];
assert.deepStrictEqual([lit(row, 99), lit(row, 100), lit(row, 250)], [[0, 0], [0, 3], [3, 5]]);

if (process.argv[2]) {
  const all = [...songs, { lines: [[0, 4000, 'oi, minha gente'], [9000, 9500, 'só isso aqui não dá']], melody: [[100, 900, 60], [9100, 200, 60]] }, { lines: songs[0].lines, melody: [] }];
  fs.writeFileSync(process.argv[2], JSON.stringify(all.map(({ lines, melody }) => { const rows = light(lines, melody); return { lines, melody, rows, lit: rows.map((r, k) => (r ? [0, 400, 900, 1700].map(d => [lines[k][0] + d, ...lit(r, lines[k][0] + d)]) : [])) }; })));
}
console.log(`  ok   sílabas: ${WORDS.length} palavras separadas; em ${off.length} sílabas de cantos inventados, metade a menos de ${half + 1} ms, e a acesa é a certa ou a vizinha em ${(100 * near / time).toFixed(1)}% do tempo`);
