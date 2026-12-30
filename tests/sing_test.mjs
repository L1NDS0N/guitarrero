// Cantar durante a música (#76): vozes de mentira, com nota, hora e atraso conhecidos, julgadas na web, e o roteiro que Sing.java repete.
//   node tests/sing_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Sing, sheet, range, LEAK, QUIET } from '../web/js/sing.js';
import { Play } from '../web/js/game.js';
import { sing as voice, pack, pcm } from './pitch_test.mjs';

let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, runs = [];
const beats = Array.from({ length: 60 }, (_, i) => 1000 + i * 400), bars = beats.map((_, i) => i).filter(i => i % 4 === 0);
// Três alturas de voz, notas de 160 a 900 ms, coladas e com respiro, e um trecho falado
const melody = [];
for (let k = 0, t = 1200; t < 17000; k++) { const sus = [380, 160, 240, 900, 300, 200][k % 6]; melody.push([t, sus, k % 13 === 12 ? 0 : [57, 59, 62, 64, 66, 69, 62][k % 7]]); t += sus + (k % 4 === 3 ? 350 : 0); }
const end = melody.at(-1)[0] + melody.at(-1)[1] + 700;

/** Canta a melodia e julga. how: { by: semitons para fora, late: atraso de verdade, lag: o que o jogo desconta, quiet, music: volume da música que vaza } */
function run(diff, { by = 0, late = 215, lag = late, mute = false, rate = 16000, vib = 0.2, amp = 0.2, least = QUIET, music = 0, skip = () => false } = {}) {
  const at = t => { const k = melody.findIndex(([a, d]) => t >= a && t < a + d); return k < 0 || mute || skip(k) ? NaN : (melody[k][2] || 55) + by; };
  const x = pcm(voice(rate, end, t => at(t - late), { vib, breath: 0.1, amp }));
  if (music) for (const m of [45, 52, 64]) voice(rate, end, () => m, { amp: music }).forEach((v, i) => { x[i] = Math.max(-32768, Math.min(32767, x[i] + v * 32768)); });
  const f = Float32Array.from(x, v => v / 32768), play = new Play({ notes: [0, 1, 2, 3].map(() => sheet(melody, beats, bars)), beats, bars }, diff, 2), s = new Sing(melody, diff, lag, least), when = [], want = [], step = Math.round(rate / 100);
  for (let i = 0, n = 0; i < f.length; i += step, n++) {
    const k = Math.min(step, f.length - i), now = (i + k) * 1000 / rate, hour = now + rnd() * 16 - 8;        // o relógio é lido aos trancos
    when.push(hour); s.listen(f.subarray(i, i + k), k, rate, hour);
    if (n % 2) { s.step(now, play); if (n === 901) play.star(); }
    if (n % 100 === 99) want.push([play.hits, play.misses, play.score, play.rock, play.sp, play.mult, play.combo, +play.spOn, s.trail.length]);
  }
  s.step(end, play, true);
  want.push([play.hits, play.misses, play.score, play.rock, play.sp, play.mult, play.combo, +play.spOn, s.trail.length]);
  if (rate === 16000) runs.push({ diff, lag, least, rate, pcm: pack(x), when, want, tuned: s.notes.map(n => n.tuned), lit: s.notes.map(n => n.lit.flat()) });
  return { play, s };
}

export function check() {
  const n = melody.length, say = [], share = r => r.play.hits / n;
  assert(sheet(melody, beats, bars).some(x => x[2] === 6) && sheet(melody, beats, bars).some(x => x[2] === 0), 'nenhuma frase enche a garrafa');
  // Na nota, em qualquer oitava e em qualquer dificuldade, com o atraso descontado
  const starts = [];
  for (const diff of [0, 1, 2, 3]) for (const by of [0, -12, 12]) {
    const r = run(diff, { by, rate: by ? 16000 : 44100, late: [35, 215, 480][(by + 12) / 12] });
    assert(share(r) >= 0.97, `afinado, dificuldade ${diff}, ${by}: ${r.play.hits} de ${n}`);
    if (!by) r.s.notes.forEach((x, k) => { if (x.lit.length && x.tall && !(k && melody[k - 1][0] + melody[k - 1][1] === x.ms)) starts.push(x.lit[0][0] - x.ms); });
  }
  starts.sort((a, b) => a - b); assert(starts.at(-1) < 60, `começo dos trechos: ${starts}`);
  say.push(`afinado em qualquer oitava acerta tudo, e o trecho acende até ${starts.at(-1).toFixed(0)} ms depois do começo`);
  // A margem aperta: um semitom e um quarto para fora
  const out = [0, 1, 2, 3].map(diff => share(run(diff, { by: 1.25, vib: 0 })));
  assert(out[0] > 0.95 && out[1] > 0.9 && out[2] > 0.8 && out[3] < 0.5, `um pouco fora: ${out}`);
  assert(share(run(0, { by: 4, vib: 0 })) < 0.5, 'bem fora, no Fácil');
  say.push(`1,25 semitom fora: ${out.map(v => `${Math.round(v * 100)}%`).join(', ')} do Fácil ao Expert`);
  // Calado perde tudo, e a fogueira apaga; sem calibrar, quem canta certo perde muito
  const hush = run(1, { mute: true }); assert(hush.play.hits === 0 && hush.play.misses === n && hush.play.failed, 'calado');
  const raw = share(run(2, { late: 480, lag: 0 })); assert(raw < 0.6, `sem descontar o atraso: ${raw}`);
  say.push(`com 480 ms de atraso, ${Math.round(raw * 100)}% sem calibrar`);
  // Cantar por mais tempo dá mais ouro; pular trechos custa
  const some = run(1, { skip: k => k % 3 === 1 }), all = run(1); assert(some.play.score < all.play.score && some.play.misses >= n / 3 - 2 && some.play.hits > n / 2, 'pular trechos');
  assert(all.play.notes.some(x => x.worth > 3) && all.play.notes.some(x => x.worth === 1), 'trecho longo vale mais');
  // A música que sobra no alto-falante, sozinha, não canta por ninguém
  const leak = run(1, { mute: true, music: 0.003, least: LEAK }); assert.strictEqual(leak.play.hits, 0, 'a música do alto-falante virou voz');
  assert(share(run(1, { music: 0.012 })) > 0.9, 'com música por baixo');
  // Microfone que para de responder não trava a música
  const p = new Play({ notes: [0, 1, 2, 3].map(() => sheet(melody, beats, bars)), beats, bars }, 1, 2), s = new Sing(melody, 1, 100); s.step(melody[0][0] + melody[0][1] + 650, p); assert.strictEqual(p.misses, 0); s.step(melody[0][0] + melody[0][1] + 701, p); assert.strictEqual(p.misses, 1);
  const q = new Play({ notes: [0, 1, 2, 3].map(() => sheet(melody, beats, bars)), beats, bars }, 3, 2), robot = new Sing(melody, 3, 0); for (let t = 0; t < end; t += 16) { robot.robot(t); robot.step(t, q); } robot.step(end, q, true); assert.strictEqual(q.hits, n, 'o robô');
  // Cantoria: as faixas acendem com a hora, e nada conta
  const c = new Play({ notes: [0, 1, 2, 3].map(() => sheet(melody, beats, bars)), beats, bars }, 3, 2), free = new Sing(melody, 3, 0); for (let t = 0; t < end / 2; t += 16) free.guide(t, c);
  assert.deepStrictEqual([c.hits, c.misses, c.score, c.failed, c.now > end / 2 - 32], [0, 0, 0, false, true]); for (const n of free.notes) assert(n.end < end / 2 - 32 ? n.lit[0]?.[1] === n.end : n.ms > end / 2 ? !n.lit.length : true, 'faixa da Cantoria');
  assert.deepStrictEqual(range([[0, 1, 60], [0, 1, 62], [0, 1, 0]]), [54, 68]); assert.deepStrictEqual(range([[0, 1, 50], [0, 1, 70]]), [48, 72]);
  return say.join('; ');
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const text = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ melody, beats, bars, end, runs: runs.filter((_, i) => i % 3 === 1) }));
  console.log(`  ok   cantar: ${text}`);
}
