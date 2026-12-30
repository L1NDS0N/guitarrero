// O segundo gerador (#159, web/js/cura.js): sem pedi-lo, as notas são as de sempre; pedido, o fim da música é tocado, o mapa cabe nos polegares e serve de 2 a 6 trilhas.
//   node tests/cura_test.mjs
import assert from 'node:assert';
import { MAKER, STEPS } from '../web/js/cura.js';
import { listen } from '../web/js/ear.js';
import { band, song } from './ear_test.mjs';

const half = v => Float32Array.from({ length: v.length >> 1 }, (_, i) => (v[2 * i] + v[2 * i + 1]) / 2), many = m => (m & m - 1) !== 0, bits = m => m.toString(2).replaceAll('0', '').length;
const { S, want } = band(126, 40), size = S.guitarra.length, beat = 60000 / 126, close = Math.floor(40000 / beat / 4) - 1;      // uma banda que termina em três golpes juntos, com a guitarra segurando
const quiet = new Float32Array(size >> 1), stems = { voz: quiet, bateria: half(S.bateria), baixo: half(S.baixo), guitarra: half(S.guitarra) }, mix = stems.guitarra.map((v, i) => 0.6 * (v + stems.baixo[i] + stems.bateria[i]));
const hear = by => listen(mix, stems, ['guitarra', 'baixo', 'bateria'], 0, undefined, null, null, null, by), base = hear(), other = hear({ guitarra: MAKER, baixo: MAKER, bateria: MAKER });

assert.deepStrictEqual(hear({}), base, 'sem pedir, tudo como sempre');
assert.deepStrictEqual(hear({ guitarra: 1 }), base, 'um gerador que não existe é o de sempre');
assert.deepStrictEqual(hear({ baixo: MAKER }).guitarra.notes, base.guitarra.notes, 'o mapa novo do baixo mexeu na guitarra');
assert.deepStrictEqual(other.bateria.notes, base.bateria.notes, 'a bateria não tem segundo gerador');
assert.deepStrictEqual(other.guitarra.beats.slice(0, 60), base.guitarra.beats.slice(0, 60), 'as batidas são da música, não do gerador');
assert.notDeepStrictEqual(other.guitarra.notes, base.guitarra.notes);

for (const [who, c] of Object.entries({ guitarra: other.guitarra, baixo: other.baixo })) {
  const [easy, medium, hard, expert] = c.notes.map(n => n.length);
  assert(easy < medium && medium < hard && hard <= expert, `${who}: ${[easy, medium, hard, expert]} notas`);
  c.notes.forEach((list, d) => list.forEach(([t, len, , two, four, five, six], i) => {
    const next = list[i + 1], at = `${who}, dificuldade ${d}, ${t} ms`;
    assert(!next || next[0] > t && t + len <= next[0], `${at}: em cima da próxima`);
    for (const [m, width] of [[two, 2], [four, 4], [five, 5], [six, 6]]) assert(m > 0 && m < 1 << width && bits(m) <= 2, `${at}: ${m} em ${width} trilhas`);
    if (d === 0 || who === 'baixo') assert(![two, four, five, six].some(many), `${at}: dupla no Fácil ou no baixo`);
  }));
  const gap = d => Math.min(...c.notes[d].slice(1).map((n, i) => n[0] - c.notes[d][i][0]));
  STEPS.forEach((s, d) => assert(gap(d) >= Math.min(s.least, s.quick) * 0.9, `${who}, dificuldade ${d}: notas a ${gap(d)} ms`));
}
assert(other.guitarra.notes[3].some(n => many(n[4])), 'guitarra em quintas sem nenhuma dupla');

// O fim: a corda segura no último compasso, e a banda bate; o mapa de sempre segura uma nota só
const hits = want.bateria.map(([t]) => t).filter(t => t > (close - 1) * 4 * beat && Math.abs(t / beat - Math.round(t / beat)) < 0.01), caught = c => hits.filter(t => c.guitarra.notes[3].some(n => Math.abs(n[0] - t) <= 60)).length;
assert(caught(other) > caught(base) && caught(other) >= hits.length - 1, `golpes do fim: ${caught(other)} de ${hits.length}, e ${caught(base)} no de sempre`);

// O solo de semicolcheias: nenhuma sumiu, e o mesmo polegar pula menos de um botão a outro
{ const { g } = song(112), solo = half(g), none = new Float32Array(solo.length), run = by => listen(solo, { guitarra: solo, voz: none, bateria: none, baixo: none }, ['guitarra'], 0, undefined, null, null, null, by).guitarra.notes[3];
  const old = run(), now = run({ guitarra: MAKER }), jumps = l => l.filter((n, i) => i && n[0] - l[i - 1][0] < 170 && ![n[4], l[i - 1][4]].some(many) && n[4] !== l[i - 1][4] && n[4] < 4 === l[i - 1][4] < 4).length;
  assert(now.length >= old.length && jumps(now) < jumps(old) / 2, `pulos do polegar: ${jumps(now)}, e ${jumps(old)} no de sempre; ${now.length} e ${old.length} notas`);
  console.log(`  ok   segundo gerador: o de sempre intacto; fim ${caught(other)} de ${hits.length} golpes (${caught(base)} no de sempre), pulos do polegar ${jumps(now)} (${jumps(old)})`); }
