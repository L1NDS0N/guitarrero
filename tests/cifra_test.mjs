// Acordes das faixas separadas (web/js/cifra.js): guitarra e baixo inventados aqui, com cada acorde e a hora de cada troca conhecidos.
//   node tests/cifra_test.mjs
import assert from 'node:assert';
import { pathToFileURL } from 'node:url';
import { listen } from '../web/js/ear.js';
import { keep } from '../web/js/cifra.js';

const RATE = 22050, NAME = 'C C# D Eb E F F# G Ab A Bb B'.split(' '), TONES = { '': [0, 7, 12, 16, 19], m: [0, 7, 12, 15, 19], 5: [0, 7, 12] };
/** plan: [batida, nome]...; solo: [de, até], em batidas, onde a guitarra deixa os acordes e corre a escala. Contagem de pick batidas antes do compasso, para o começo dele não cair na conta de quatro em quatro. */
function band(plan, end, { bpm = 118, dirt = 0, solo = [0, 0], pick = 1 } = {}) {
  const beat = 60 / bpm, n = Math.round((end + 3) * beat * RATE), S = Object.fromEntries(['guitarra', 'baixo', 'bateria', 'voz'].map(k => [k, new Float32Array(n)]));
  let seed = 9;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const note = (out, q, len, midi, gain, fall) => {
    const f = 440 * 2 ** ((midi - 69) / 12), a = Math.round(q * beat * RATE), m = Math.round(len * beat * RATE);
    for (let i = 0; i < m && a + i < n; i++) { const x = i / RATE; let v = 0; for (let k = 1; k <= 9 && f * k < 6000; k++) v += Math.sin(2 * Math.PI * f * k * x + k) / k ** 1.2 * Math.exp(-x * fall * k); out[a + i] += v * gain * Math.min(1, i / 120, (m - i) / 400); }
  };
  plan.forEach(([q, name], i) => {
    const [, root, kind] = /^([A-G][b#]?)(.*)$/.exec(name), z = plan[i + 1]?.[0] ?? end, low = 40 + (NAME.indexOf(root) + 8) % 12;
    for (let h = q; h < z; h += 0.5) {
      if (h < solo[0] || h >= solo[1]) for (const t of TONES[kind]) note(S.guitarra, h, Math.min(0.5, z - h) * 0.95, low + t, 0.09, 1.5);
      note(S.baixo, h, Math.min(0.5, z - h) * 0.95, low - 12, 0.3, 1);
    }
  });
  for (let q = solo[0]; q < solo[1]; q += 0.5) note(S.guitarra, q, 0.48, 76 + [0, 3, 5, 7, 10, 12, 10, 7, 5, 3][Math.round(q * 2) % 10], 0.35, 0.6);
  for (let q = 0; q < end; q++) {                           // bateria e uma voz em notas que não são dos acordes: não podem mudar nada
    const a = Math.round(q * beat * RATE), snare = (q - pick) % 2;
    for (let i = 0; i < 4000 && a + i < n; i++) { const t = i / RATE; S.bateria[a + i] += snare ? (rnd() - 0.5) * Math.exp(-t * 25) : 0.8 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 18); }
    if (q % 8 < 5 && (q < solo[0] - 2 || q > solo[1] + 2)) note(S.voz, q, 0.9, 61 + (q * 5) % 11, 0.25, 0.5);
  }
  if (dirt) S.guitarra = S.guitarra.map(v => v && Math.tanh(v * dirt + (rnd() - 0.5) * 1.5) * 0.25);      // a distorção aumenta também o chiado da corda
  const mix = Float32Array.from(S.voz, (v, i) => v + S.guitarra[i] + S.baixo[i] + S.bateria[i]);
  return { mix, stems: S, want: plan.map(([q, name]) => [q * beat * 1000, name]) };
}
function hear(plan, end, opt, was) { const b = band(plan, end, opt), c = Object.values(listen(b.mix, b.stems, ['guitarra', 'baixo'], 0, undefined, was)).find(x => x); return { ...b, chart: c, got: c.chords }; }
function check({ got, want }, what, slack = 90) {
  const list = got.filter(([t]) => t > want[0][0] - 200), tell = `${what}: ${JSON.stringify(list)}, e era ${JSON.stringify(want.map(([t, n]) => [Math.round(t), n]))}`;
  assert.deepStrictEqual(list.map(x => x[1]), want.map(x => x[1]), tell);
  list.slice(1).forEach(([t], i) => assert(Math.abs(t - want[i + 1][0]) <= slack, `${tell}: ${t}`));
}

export function test(out = console.log) {
  // Compasso que começa na segunda batida do arquivo, e metade das trocas meia batida antes dele
  const turn = (a, list) => list.map((n, i) => [a + 1 + i * 4 - (i % 4 === 1 || i % 4 === 2 ? 0.5 : 0), n]), song = turn(0, ['Gm', 'F', 'Eb', 'Eb', 'Gm', 'F', 'Eb', 'Bb', 'Gm', 'F', 'Eb', 'Bb']).filter(([, n], i, l) => !i || n !== l[i - 1][1]);
  check(hear(song, 49), 'trocas no contratempo');
  check(hear(turn(0, ['E5', 'G5', 'A5', 'Bb5', 'E5', 'G5', 'A5', 'B5']), 33, { dirt: 6, bpm: 104 }), 'quintas com distorção');
  const lead = hear(turn(0, ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G']), 49, { solo: [16, 32] });
  check({ ...lead, got: lead.got.map(([t, n]) => [t, n.replace(/m$/, '')]), want: lead.want.map(([t, n]) => [t, n.replace(/m$/, '')]) }, 'solo: vale o baixo', 140);

  // O que a pessoa corrigiu passa para a lista nova: marcado, ou de nome diferente do que o jogo tinha achado na mesma hora
  const fresh = [[1000, 'Gm'], [2900, 'F'], [5000, 'Eb']], old = [[900, 'G'], [3100, 'F7'], [5200, 'Cm']];
  assert.deepStrictEqual(keep(fresh, { chords: old }), { chords: fresh, mended: [] });
  assert.deepStrictEqual(keep(fresh, { chords: old }, [[900, 'G'], [3100, 'F'], [5200, 'Cm']]), { chords: [[1000, 'Gm'], [2900, 'F7'], [5000, 'Eb']], mended: [2900] });
  assert.deepStrictEqual(keep(fresh, { chords: old, mended: [5200] }), { chords: [[1000, 'Gm'], [2900, 'F'], [5000, 'Cm']], mended: [5000] });
  assert.deepStrictEqual(keep(fresh, { chords: [[1000, 'Gm'], [2900, 'F'], [3500, 'Bb7'], [4100, 'F'], [5000, 'Eb']], mended: [3500] }), { chords: [[1000, 'Gm'], [2900, 'F'], [3500, 'Bb7'], [4100, 'F'], [5000, 'Eb']], mended: [3500] }, 'um acorde posto no meio de um trecho não troca o trecho');
  // e pelo caminho inteiro, com os acordes do gerador antigo guardados e um deles corrigido
  const first = hear(song, 49), kept = hear(song, 49, {}, { chords: first.got.map(([t, n], i) => [t, i === 2 ? 'Cm' : n]), beats: first.chart.beats, cifra: 1, mended: [first.got[2][0]] });
  assert.deepStrictEqual([kept.got[2][1], kept.chart.mended, kept.got.length], ['Cm', [kept.got[2][0]], first.got.length]);
  out('  ok   acordes: nota, tipo e hora da troca certos no contratempo, nas quintas e no solo; o corrigido pela pessoa fica');
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) test();
