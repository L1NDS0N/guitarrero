// node tests/libras_test.mjs [saida.json], o roteiro que Libras.sign, Signs e Escola.java repetem (HandCheck)
// As letras de Libras sem câmera: pontos que o leitor do jogo tirou de mãos sintéticas (tools/maos_sinteticas.py e ler_maos.mjs). Mede a leitura, não o sinal: isso é de quem usa Libras.
import fs from 'node:fs';
import assert from 'node:assert';
import { Signs, SIGNS, sign, signChart, due, LATE } from '../web/js/libras.js';
import { Play } from '../web/js/game.js';
const read = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url))), WIDE = 4 / 3, KEYS = SIGNS.map(s => s.key).join('');
const seen = {}, count = (name, p) => { const k = sign(p, WIDE), t = seen[name] ??= {}; t[k < 0 ? 'nenhuma' : KEYS[k]] = (t[k < 0 ? 'nenhuma' : KEYS[k]] ?? 0) + 1; };
for (const q of read('maos/letras.json')) count(q.pose === 'O' && Math.abs(q.turn) < 24 ? 'O de frente' : q.pose, q.points);
console.table(seen);
for (const c of KEYS) { const t = seen[c], all = Object.values(t).reduce((a, b) => a + b); assert(t[c] / all >= 0.8, `${c}: ${t[c]} de ${all}`); for (const o of KEYS) assert(o === c || (t[o] ?? 0) / all <= 0.05, `${c} lida como ${o}`); }
for (const [n, t] of Object.entries(seen)) if (n.startsWith('fora')) assert((t.nenhuma ?? 0) >= 20, `${n}: ${JSON.stringify(t)}`);

// De uma letra para outra, só as duas; as formas do caminho não contam
{
  const hand = c => read('maos/letras.json').find(q => q.pose === c && q.side === 1 && sign(q.points, WIDE) === KEYS.indexOf(c) && (c !== 'O' || Math.abs(q.turn) > 24)).points, s = new Signs(6), got = [];
  let t = 0;
  for (const c of 'VEAULO') for (let i = 0; i < 6; i++, t += 33) for (const e of s.see(t, [, hand(c).map(([x, y]) => [x / 2 + 0.5, y])], WIDE * 2).events) got.push(e.held);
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

// A escolinha: quem acerta, quem troca de letra e quem larga no meio. O DOM é de mentira: aqui só interessa a conta
{
  const fake = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, children: [], append(...l) { this.children.push(...l); }, setAttribute() {} });
  globalThis.document ??= { createElement: fake };
  const { Escola } = await import('../web/js/escola.js');
  let seed = 5;
  const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, runs = [], mask = l => l.reduce((m, k) => m | 1 << k, 0), words = new Set();
  for (const known of [[], [0, 2], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]]) {
    const e = new Escola(known, () => {}), steps = [];
    let held = 0, hands = 1, till = 0;
    for (let t = 1000; t < 120000; t += 30 + Math.floor(rnd() * 90)) {
      if (t > till) { const r = rnd(); hands = r < 0.1 ? 0 : 1 + (r > 0.7); held = !hands ? 0 : r < 0.45 ? 0 : r < 0.9 ? 1 << e.at : 1 << Math.floor(rnd() * 6); till = t + 150 + rnd() * 900; }
      const pick = rnd() < (e.known.includes(e.at) && !e.next ? 0.05 : 0.004) ? Math.floor(rnd() * 6) : -1;
      if (pick >= 0) e.pick(pick);
      const say = e.step(t, held, hands);
      words.add(say); steps.push([t, pick, held, hands, say, e.at, e.good, mask(e.known)]);
    }
    assert.strictEqual(e.known.length, 6, 'aprendeu todas');
    runs.push([mask(known), steps]);
  }
  assert(words.size > 15, 'recados da escolinha');
  if (process.argv[2]) {
    const cut = p => p.map(q => q.map(v => Math.round(v * 1e4) / 1e4)), all = read('maos/letras.json').map(q => cut(q.points)), s = new Signs(6), seen = [];
    for (let i = 0, t = 0; i < 900; i++, t += 20 + Math.floor(rnd() * 120)) {      // cada imagem repetida algumas vezes, uma mão por notícia, e às vezes nenhuma
      const k = i & 1, p = rnd() < 0.08 ? null : all[(i >> 4) * 7 % all.length].map(([x, y]) => [x / 2 + (k ? 0.5 : 0), y]);
      seen.push([t, k, p && cut(p), s.see(t, k ? [, p && cut(p)] : [p && cut(p)], WIDE * 2).events.map(e => [e.t, e.held])]);
    }
    assert(seen.filter(x => x[3].length).length > 40, 'letras no roteiro');
    fs.writeFileSync(process.argv[2], JSON.stringify({ wide: WIDE, signs: SIGNS, hands: all.map(p => [p, sign(p, WIDE)]), seen, runs }));
  }
}
console.log('LIBRAS OK');
