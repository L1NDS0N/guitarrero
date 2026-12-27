// Setas de quem toca na tela: variedade, folga, sorteio igual a cada vez e regra de cada dificuldade.
//   node tests/thumbs_test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { thumbs, sideOf, swipe, toward, aim, Curl, IN, UP, OUT, DOWN } from '../web/js/thumbs.js';
import { FULL } from '../web/js/moons.js';
import { Play, LANES, masks } from '../web/js/game.js';

const load = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url))), DIR = new URL('songs/charts/', import.meta.url);
const SONGS = [['gruta', load('../shared/charts/na-gruta-do-rei-da-montanha.json')], ...fs.readdirSync(DIR).map(f => [f, load('songs/charts/' + f)])];
const fit = (c, d, lanes, touch, late = 0) => { const m = masks(c.notes[d], lanes); return thumbs(c.notes[d].map((n, i) => ({ ms: n[0] + late, sus: n[1], mask: m[i] })), lanes, d, touch); };
const arrows = l => l.filter(n => n.pull).map(n => [n.pull, !!n.soft]), dirs = l => l.flatMap(n => n.pull?.filter(d => d) ?? []);

export function check() {
  let worst = 0;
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
  // Luas no toque: só no Difícil e no Expert com os polegares; uma por frase, em nota solta, com o polegar livre até o fim da volta
  let moons = 0, whole = 0;
  for (const [name, c] of SONGS) for (const lanes of LANES) for (let d = 0; d < 4; d++) {
    const at = `${name}, dificuldade ${d}, ${lanes} botões`, l = new Play(c, d, lanes, { touch: { split: true, moons: true } }).notes, m = l.filter(n => n.moon);
    assert(!new Play(c, d, lanes, { touch: { split: false, moons: true } }).notes.some(n => n.moon), `${at}: lua sem os polegares`);
    if (d < 2) assert(!m.length, `${at}: lua no Fácil ou no Médio`);
    assert.deepStrictEqual(new Play(c, d, lanes, { touch: { split: true, moons: true } }).notes.map(n => n.moon), l.map(n => n.moon), `${at}: a lua mudou de lugar`);
    m.forEach((n, i) => {
      const s = sideOf(31 - Math.clz32(n.mask), lanes), after = l.slice(l.indexOf(n) + 1), next = after.find(o => [...Array(lanes).keys()].some(k => o.mask >> k & 1 && sideOf(k, lanes) === s));
      assert(n.worth === 1 && !n.pull && !(n.flags & 6), `${at}: lua em combinação, seta ou nota de cachaça`);
      assert(n.till - n.ms >= (n.moon === FULL ? 900 : 700) && (!next || next.ms > n.till), `${at}: sem tempo para a volta`);
      assert(!after.some(o => o.pull && o.ms < n.till + (o.soft ? 110 : 0)), `${at}: seta no meio da volta`);
      assert(!i || n.ms - m[i - 1].ms >= 4000 && (n.moon !== FULL || m[i - 1].moon !== FULL), `${at}: luas coladas`);
      moons++; whole += n.moon === FULL;
    });
  }
  assert(moons > 40 && whole > 10, `${moons} luas no toque, ${whole} inteiras`);

  // A volta: qualquer tamanho, lado e começo; reta, vaivém e tremor não giram
  const spin = (deg, r, way = 1, from = 0, n = 24) => { const c = new Curl(r * Math.cos(from), r * Math.sin(from)); for (let i = 1; i <= n; i++) { const a = from + way * deg * Math.PI / 180 * i / n; c.add(r * Math.cos(a), r * Math.sin(a)); } return c.did; };
  for (const r of [26, 40, 70]) for (const way of [1, -1]) for (const from of [0, 1.3, 4]) { assert.strictEqual(spin(180, r, way, from), 1, `meia volta de raio ${r}`); assert.strictEqual(spin(345, r, way, from), 3, `volta de raio ${r}`); assert.strictEqual(spin(70, r, way, from), 0, 'pedaço de volta'); }
  const line = new Curl(0, 0); for (let i = 1; i < 30; i++) line.add(i * 8, i % 2); assert.strictEqual(line.did, 0);
  const saw = new Curl(0, 0); for (let i = 1; i < 40; i++) saw.add(i % 2 * 30, 0); assert.strictEqual(saw.did, 0);

  // Só apertar, soltar antes ou dar meia volta na inteira: a nota se perde. A volta certa vale o mesmo de sempre
  const chart = { beats: Array.from({ length: 40 }, (_, i) => i * 500), bars: Array.from({ length: 10 }, (_, i) => i * 4), notes: [[], [], [[6000, 0, 0, 1, 1, 1, 1]], []] };
  const turn = (bits, off = 9000) => { const p = new Play(chart, 2, 4, { touch: { split: true, moons: true } }); assert.strictEqual(p.notes[0].moon, FULL); for (let t = 5900; t < 8000; t += 10) p.step(t, t >= 6000 && t < off ? 1 : 0, t === 6000 ? 1 : 0, t === 6500 ? bits : 0); return [p.hits, p.misses, p.score]; };
  assert.deepStrictEqual([turn(3 << 8), turn(1 << 8), turn(0), turn(3 << 8, 6300), turn(3 << 10)], [[1, 0, 50], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);

  // Sala: com setas, tela e manche recebem as mesmas; sem setas, ninguém; os pontos são os da combinação original
  const room = (c, d, lanes, touch) => new Play(c, d, lanes, { mode: 'duelo', touch });
  for (const [name, c] of SONGS) for (const lanes of LANES) for (let d = 0; d < 4; d++) {
    const at = `${name}, dificuldade ${d}, ${lanes} botões`, flat = room(c, d, lanes, { split: true, flat: true }).notes, plain = room(c, d, lanes, null), full = o => {
      const p = room(c, d, lanes, o.none ? null : { split: true, easy: true }); Object.assign(p, { stick: !!o.stick, bare: !!o.bare });
      const N = p.notes; let i = 0, at = 0, step = 0;
      for (let t = N[0].ms - 50; t < N.at(-1).ms + 700; t += 5) {
        let down = 0, bits = 0;
        while (i < N.length && N[i].ms <= t) down |= N[i++].mask;
        if (p.armed?.pull && o.stick) {                       // um manche só, uma seta por vez, com 90 ms entre elas
          if (p.armed !== step) { step = p.armed; at = t; }
          const s = p.armed.pull[0] && t - at < 90 ? 0 : p.armed.pull[1] ? 1 : 0, [x, y] = toward(p.armed.pull[s], s); bits = aim(p.armed.pull, x * 0.9 + 0.05, y * 0.9);
        }
        p.step(t, 0, down, bits);
      }
      return p;
    };
    assert(!flat.some(n => n.pull), `${at}: seta na sala sem setas`);
    if (lanes > 2) assert.deepStrictEqual(flat.map(n => n.mask), room(c, d, lanes, { split: true }).notes.map(n => n.mask), `${at}: sem setas muda os botões`);
    const keys = full({ none: true }), bare = full({ bare: true });
    assert.strictEqual(keys.misses, 0, `${at}: teclado`); assert.strictEqual(bare.misses, 0, `${at}: trocou para o teclado no meio`);
    assert.strictEqual(plain.notes.length, flat.length);
    if (lanes === 4) { const p = full({ stick: true }); assert(p.misses <= p.notes.length * 0.1, `${at}: manche errou ${p.misses} de ${p.notes.length}`); worst = Math.max(worst, p.misses / p.notes.length); }
  }
  for (const s of [0, 1]) for (const d of [IN, UP, OUT, DOWN]) { const pull = s ? [0, d] : [d, 0], [x, y] = toward(d, s); assert.strictEqual(aim(pull, x, y), 1 << s * 4 + d - 1); assert.strictEqual(aim(pull, -x, -y), 0); assert.strictEqual(aim(pull, x * 0.4, y * 0.4), 0); }
  return `${loose} em notas soltas com folga; ${moons} luas no toque, ${whole} inteiras; manche, um só, erra no máximo ${Math.round(worst * 100)}%`;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) console.log(`  ok   setas: quatro direções, sorteio igual a cada vez, ${check()}`);
