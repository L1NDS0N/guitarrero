// Setas de quem toca na tela: variedade, folga, sorteio igual a cada vez e regra de cada dificuldade.
//   node tests/thumbs_test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { thumbs, sideOf, swipe, toward, IN, UP, OUT, DOWN } from '../web/js/thumbs.js';
import { Play, LANES, masks } from '../web/js/game.js';

const load = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url))), DIR = new URL('songs/charts/', import.meta.url);
const SONGS = [['gruta', load('../shared/charts/na-gruta-do-rei-da-montanha.json')], ...fs.readdirSync(DIR).map(f => [f, load('songs/charts/' + f)])];
const fit = (c, d, lanes, touch, late = 0) => { const m = masks(c.notes[d], lanes); return thumbs(c.notes[d].map((n, i) => ({ ms: n[0] + late, sus: n[1], mask: m[i] })), lanes, d, touch); };
const arrows = l => l.filter(n => n.pull).map(n => [n.pull, !!n.soft]), dirs = l => l.flatMap(n => n.pull?.filter(d => d) ?? []);

export function check() {
  let loose = 0;
  for (const [name, c] of SONGS) for (const lanes of LANES) for (let d = 0; d < 4; d++) for (const split of [true, false]) {
    const at = `${name}, dificuldade ${d}, ${lanes} botões`, l = fit(c, d, lanes, { split, easy: true });
    assert.deepStrictEqual(arrows(fit(c, d, lanes, { split, easy: true })), arrows(l), `${at}: mudou de uma vez para outra`);
    assert.deepStrictEqual(arrows(fit(c, d, lanes, { split, easy: true }, 731)), arrows(l), `${at}: a gravação de outra pessoa começa em outro ponto e muda as setas`);
    if (d > 1) assert.deepStrictEqual(arrows(l.filter(n => !n.soft)), arrows(fit(c, d, lanes, { split: !split }).filter(n => !n.soft)), `${at}: a opção de um muda a combinação do outro`);
    if (d > 1 && !split) assert(!l.some(n => n.soft), `${at}: seta em nota solta sem os polegares`);
    if (d < 2) { assert(l.every(n => !n.pull || n.soft || n.pull.every(p => p < 2)), `${at}: combinação para outro lado`); assert(!fit(c, d, lanes, { split }).some(n => n.soft), `${at}: nota solta com a opção desligada`); }
    let last = -1e9;
    l.forEach((n, i) => {
      if (!n.pull) return;
      if (n.soft) {
        const s = n.pull[0] ? 0 : 1, next = l.slice(i + 1).find(m => [...Array(lanes).keys()].some(k => m.mask >> k & 1 && sideOf(k, lanes) === s));
        assert(n.worth === 1 && !n.sus && n.ms - last >= 5000, `${at}: seta colada ou em nota longa`);
        assert(!next || next.ms - n.ms >= 200, `${at}: o polegar não tem tempo de voltar`);
        if (d > 1) loose++;
      }
      last = n.ms;
    });
  }
  assert(loose > 40, `só ${loose} setas em nota solta no Difícil e no Expert`);

  // O jeito do dono: Difícil, 4 botões. As quatro direções, equilibradas entre elas e entre os polegares
  const hard = fit(SONGS[0][1], 2, 4, { split: true }), three = hard.filter(n => n.worth === 3), all = dirs(three), count = d => all.filter(x => x === d).length;
  for (const d of [IN, UP, OUT, DOWN]) assert(count(d) >= Math.floor(all.length / 4) && count(d) <= Math.ceil(all.length / 4), `direção ${d}: ${count(d)} de ${all.length}`);
  assert(all.every((d, i) => d !== all[i - 1]), 'a mesma seta duas vezes seguidas');
  const left = three.filter(n => n.pull[0]).length; assert(Math.abs(left * 2 - three.length) <= 3, `polegar esquerdo em ${left} de ${three.length}`);
  assert(hard.some(n => n.soft), 'nenhuma nota solta com seta');
  assert(new Set(SONGS.map(([, c]) => dirs(fit(c, 2, 4, { split: true })).slice(0, 4).join())).size > 2, 'músicas diferentes, o mesmo desenho');

  // O gesto, dos dois lados e perto da beira
  for (const s of [0, 1]) for (const d of [IN, UP, OUT, DOWN]) { const [x, y] = toward(d, s); assert.strictEqual(swipe(s, x * 34, y * 34), 1 << s * 4 + d - 1); assert.strictEqual(swipe(s, x * 20, y * 20), 0); assert.strictEqual(swipe(s, x * 20, y * 20, [true, true]), d === OUT || d === DOWN ? 1 << s * 4 + d - 1 : 0); }

  // Difícil: a combinação arrastada para outro lado erra; a nota solta já valeu, e arrastar não rende nada
  const play = (row, d, bits) => { const p = new Play({ notes: [[], [], [row], [row]] }, d, 4, { touch: { split: true } }); p.step(row[0], 15, p.notes[0].mask); const want = p.notes[0].pull; p.step(row[0] + 50, 15, 0, bits(want)); return p; };
  const bits = turn => want => want.reduce((a, d, s) => a | (d && 1 << s * 4 + (d - 1 + turn) % 4), 0);
  for (let ms = 5000; ms < 5040; ms++) {
    const row = [ms, 0, 0, 3, 7, 7, 7], ok = play(row, 2, bits(0)), bad = play(row, 2, bits(1)), one = [ms, 0, 0, 1, 1, 1, 1], did = play(one, 2, bits(0)), not = play(one, 2, bits(2));
    assert.deepStrictEqual([ok.hits, ok.misses, ok.score, bad.hits, bad.misses], [1, 0, 150, 0, 1]);
    assert.deepStrictEqual([did.hits, did.misses, did.score, did.sp, did.gone.length], [1, 0, not.score, not.sp, 1]); assert.deepStrictEqual([not.hits, not.misses, not.gone.length], [1, 0, 0]);
  }
  return loose;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) console.log(`  ok   setas: quatro direções, sorteio igual a cada vez, ${check()} em notas soltas com folga`);
