// As letras de Libras sem câmera: pontos que o MediaPipe tirou de mãos sintéticas (tools/maos_sinteticas.py). Mede a leitura, não o sinal: isso é de quem usa Libras.
import fs from 'node:fs';
import assert from 'node:assert';
import { Signs, SIGNS, sign, signChart, due, LATE } from '../web/js/libras.js';
import { Play } from '../web/js/game.js';
const read = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url))), WIDE = 4 / 3, KEYS = SIGNS.map(s => s.key).join('');
const seen = {}, count = (name, p) => { const k = sign(p, WIDE), t = seen[name] ??= {}; t[k < 0 ? 'nenhuma' : KEYS[k]] = (t[k < 0 ? 'nenhuma' : KEYS[k]] ?? 0) + 1; };
for (const q of read('maos/letras.json')) count(q.pose === 'O' && Math.abs(q.turn) < 24 ? 'O de frente' : q.pose, q.points);
for (const q of read('maos/poses.json')) if (/^(aberta|relaxada|5|I|R|B|W|C)$/.test(q.pose)) count(`fora: ${q.pose}`, q.points);
console.table(seen);
for (const c of KEYS) { const t = seen[c], all = Object.values(t).reduce((a, b) => a + b); assert(t[c] / all >= 0.8, `${c}: ${t[c]} de ${all}`); for (const o of KEYS) assert(o === c || (t[o] ?? 0) / all <= 0.05, `${c} lida como ${o}`); }
for (const [n, t] of Object.entries(seen)) if (n.startsWith('fora')) assert((t.nenhuma ?? 0) >= 20, `${n}: ${JSON.stringify(t)}`);

// De uma letra para outra, só as duas; as formas do caminho não contam
{
  const hand = c => read('maos/letras.json').find(q => q.pose === c && q.side === 1 && sign(q.points, WIDE) === KEYS.indexOf(c) && (c !== 'O' || Math.abs(q.turn) > 24)).points, s = new Signs(6), got = [];
  let t = 0;
  for (const c of 'VEAULO') for (let i = 0; i < 6; i++, t += 33) for (const e of s.see(t, [hand(c).map(([x, y]) => [x / 2 + 0.5, y])], WIDE * 2).events) got.push(e.held);
  assert.deepStrictEqual(got, [1, 2, 4, 8, 16, 32]);
  const one = new Signs(6); one.see(0, [hand('V')], WIDE); assert.strictEqual(one.held, 0, 'uma imagem só não vale'); one.see(33, [hand('V')], WIDE); assert.strictEqual(one.held, 1);
}

// As notas viram sinais: só letras aprendidas, com folga, nunca a mesma seguida; e quem faz cada sinal até 300 ms depois acerta tudo, sem perder nada pelas letras do caminho
for (const f of fs.readdirSync(new URL('songs/charts', import.meta.url))) for (const diff of [0, 1, 2, 3]) for (const known of [[0, 4], [0, 2, 3], [0, 1, 2, 3, 4, 5]]) {
  const c = signChart(read(`songs/charts/${f}`), diff, known), l = c.notes[diff];
  assert(l.length >= 8, `${f}: ${l.length} sinais`);
  l.forEach((n, i) => { assert(known.reduce((m, k) => m & ~(1 << k), n[6]) === 0); if (i) { assert(n[0] - l[i - 1][0] >= 1700); assert(n[6] !== l[i - 1][6]); } });
  const p = new Play(c, diff, 6, { late: LATE }), len = l.at(-1)[0] + 2000;
  for (let t = 0, i = 0; t < len; t += 16) { while (i < l.length && t > l[i][0] + 300) i++; const was = l[i - 1]?.[6] ?? 0, held = l[i] && t > l[i][0] + (i % 3) * 140 - 40 ? l[i][6] : t % 5 ? was : 63 & ~(l[i]?.[6] ?? 0); p.step(t, held, due(p, t, held)); }
  assert.deepStrictEqual([p.hits, p.misses], [l.length, 0], `${f} ${diff}`);
  const idle = new Play(c, diff, 6, { late: LATE }); for (let t = 0; t < len; t += 16) idle.step(t, 0, 0); assert.strictEqual(idle.hits, 0);
}
console.log('LIBRAS OK');
