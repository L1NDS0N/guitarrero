// Setas de quem toca na tela: variedade, folga, sorteio igual a cada vez e regra de cada dificuldade.
//   node tests/thumbs_test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { legs, thumbs, sideOf, spin as bitsOf, swipe, told, toward, aim, Curl, IN, UP, OUT, DOWN, HAMMER, PULL, SLIDE, BEND, TIED } from '../web/js/thumbs.js';
import { HALF, FULL, startOf, wayOf } from '../web/js/moons.js';
import { Play, LANES, masks } from '../web/js/game.js';

const load = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url))), DIR = new URL('songs/charts/', import.meta.url);
const SONGS = [['gruta', load('../shared/charts/na-gruta-do-rei-da-montanha.json')], ...fs.readdirSync(DIR).map(f => [f, load('songs/charts/' + f)])];
const fit = (c, d, lanes, touch, late = 0) => { const m = masks(c.notes[d], lanes); return thumbs(c.notes[d].map((n, i) => ({ ms: n[0] + late, sus: n[1], mask: m[i] })), lanes, d, touch); };
const arrows = l => l.filter(n => n.pull).map(n => [n.pull, !!n.soft]), dirs = l => l.flatMap(n => n.pull?.filter(d => d) ?? []);

/** Notas com marcas inventadas (moves), como as que o Estúdio acha na gravação: sorteio de rnd, sobre as notas da dificuldade d. */
export function marked(chart, d, rnd) {
  const moves = [], l = chart.notes[d];
  for (let i = 0; i + 1 < l.length; i++) {
    const how = Math.floor(rnd() * 5), gap = l[i + 1][0] - l[i][0], by = (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * 5));
    if (how === BEND) moves.push([l[i][0], l[i][0], how, by]); else if ((how === SLIDE || how === TIED) && gap <= 1500) moves.push([l[i][0], l[i + 1][0], how, by]);
  }
  return { ...chart, moves };
}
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
  // Cada gesto tem a sua chave (#145): desligada, some só ele; notas, tempos e pontos são os mesmos, com qualquer combinação das chaves
  const KEYS = { slide: n => n.to && !n.to.tie, tie: n => n.tie, moons: n => n.moon, flat: n => n.pull };
  for (const [name, c] of SONGS) for (const lanes of LANES) for (const d of [2, 3]) for (let off = 0; off < 16; off++) {
    const at = `${name}, dificuldade ${d}, ${lanes} botões, ${off}`, on = Object.keys(KEYS).map((k, i) => !(off >> i & 1)), l = new Play(c, d, lanes, { touch: { split: true, slide: on[0], tie: on[1], moons: on[2], flat: !on[3] } }).notes, all = new Play(c, d, lanes, { touch: { split: true, moons: true } }).notes;
    Object.values(KEYS).forEach((has, i) => { if (!on[i]) assert(!l.some(has), `${at}: ${Object.keys(KEYS)[i]} com a chave desligada`); });
    assert.deepStrictEqual(l.map(n => [n.ms, n.sus, n.worth]), all.map(n => [n.ms, n.sus, n.worth]), `${at}: a chave mudou as notas ou os pontos`);
    if (off === 15) { const p = new Play(c, d, lanes, { touch: { split: true, slide: false, tie: false, moons: false, flat: true }, auto: true }); for (let t = 0; t < l.at(-1).ms + 3000; t += 12) p.step(t, 0, 0); assert.strictEqual(p.hits, l.length, `${at}: robô`); }
  }
  // Com as marcas da música (#152), gesto só onde há marca, com o rumo dela; sem marca nenhuma, nada; e notas, tempos e pontos são os mesmos
  let seed = 3, seen = [0, 0, 0, 0];
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const [name, c] of SONGS) for (const lanes of LANES) for (const d of [2, 3]) {
    const at = `${name}, dificuldade ${d}, ${lanes} botões, com marcas`, touch = { split: true, moons: true }, m = marked(c, d, rnd), l = new Play(m, d, lanes, { touch }).notes, bare = new Play(c, d, lanes, { touch }).notes, none = new Play({ ...c, moves: [] }, d, lanes, { touch }).notes;
    assert.deepStrictEqual(l.map(n => [n.ms, n.sus, n.worth]), bare.map(n => [n.ms, n.sus, n.worth]), `${at}: as marcas mudaram as notas ou os pontos`);
    assert(!none.some(n => n.to || n.soft), `${at}: gesto em música sem marca`);
    for (const n of l) {
      if (n.to) { const how = n.to.tie ? TIED : SLIDE, go = told(m.moves, how, n, n.to); assert(go, `${at}: gesto fora da marca em ${n.ms}`); if (n.to.tie) assert.strictEqual(n.to.tie, go[3] > 0 ? HAMMER : PULL, at); else if (lanes > 3) seen[0]++; seen[how]++; }
      if (n.soft) { const go = m.moves.find(x => x[2] !== TIED && Math.abs(x[0] - n.ms) <= 3); assert(go && n.pull.includes(go[3] > 0 ? UP : DOWN) && !n.to && !n.from, `${at}: seta fora da marca em ${n.ms}`); seen[2]++; }
      if (n.moon) assert(!n.pull, `${at}: lua com seta`);
    }
  }
  assert(seen.every(v => v > 60), `poucos gestos com marca: ${seen}`);
  // Luas no toque: só no Difícil e no Expert com os polegares; com o polegar livre até o fim da volta, sem mexer em hora, duração ou pontos
  let moons = 0, whole = 0, twins = 0; const arcs = new Set();
  const both = n => n.turn.every(t => t), on = (n, s, lanes) => [...Array(lanes).keys()].some(k => n.mask >> k & 1 && sideOf(k, lanes) === s);
  const sound = (l, plain, lanes, at) => {                  // o que vale para qualquer música
    const m = l.filter(n => n.moon);
    assert.deepStrictEqual(l.map(n => [n.ms, n.sus, n.worth]), plain.map(n => [n.ms, n.sus, n.worth]), `${at}: a lua mudou as notas ou os pontos`);
    m.forEach((n, i) => {
      const after = l.slice(l.indexOf(n) + 1), before = l.slice(0, l.indexOf(n));
      assert(!n.pull && n.turn.length === 2 && n.turn.some(t => t) && n.turn.every((t, s) => !!t === on(n, s, lanes)), `${at}: a volta não está no botão da lua`);
      for (const s of [0, 1]) if (n.turn[s]) { const next = after.find(o => on(o, s, lanes)); assert(!next || next.ms > n.till, `${at}: o polegar que gira tem outra nota`); }
      assert(before.every(o => o.ms + o.sus <= n.ms), `${at}: lua com o polegar preso numa nota longa`);
      assert(n.till - n.ms >= (n.moon === FULL ? 890 : both(n) ? 430 : 560), `${at}: sem tempo para a volta: ${n.till - n.ms}`);
      assert(!after.some(o => o.pull && o.ms < n.till + (o.soft ? 110 : 0)), `${at}: seta no meio da volta`);
      const alone = after.filter(o => o.ms < n.till); assert(alone.every((o, k) => !(o.mask & o.mask - 1) && (!k || o.ms - alone[k - 1].ms >= 150)), `${at}: o outro polegar não dá conta`);
      assert(!i || n.ms - m[i - 1].ms >= 4000, `${at}: luas coladas`);
      if (both(n)) { assert(n.moon === HALF && n.turn.every(t => startOf(t) === 2), `${at}: dupla que não sobe de baixo`); twins++; } else if (n.moon === FULL) { assert(Math.max(...n.turn) === 5, `${at}: a inteira gira de um jeito só`); whole++; } else for (const s of [0, 1]) if (n.turn[s]) arcs.add(s * 8 + n.turn[s]);
      moons++;
    });
    return m;
  };
  for (const [name, c] of SONGS) for (const lanes of LANES) for (let d = 0; d < 4; d++) {
    const at = `${name}, dificuldade ${d}, ${lanes} botões`, touch = { split: true, moons: true }, l = new Play(c, d, lanes, { touch }).notes, m = sound(l, new Play(c, d, lanes, { touch: { split: true } }).notes, lanes, at);
    assert(!new Play(c, d, lanes, { touch: { split: false, moons: true } }).notes.some(n => n.moon), `${at}: lua sem os polegares`);
    if (d < 2) assert(!m.length, `${at}: lua no Fácil ou no Médio`); else if (lanes > 2) assert(m.length > 1, `${at}: ${m.length} luas`);
    assert.deepStrictEqual(new Play(c, d, lanes, { touch }).notes.map(n => [n.moon, n.turn, n.mask]), l.map(n => [n.moon, n.turn, n.mask]), `${at}: a lua mudou de lugar`);
  }
  // O caso do dono (#164): 4 notas, Difícil e Expert, rock cheio de acordes e com as marcas do Estúdio. A lua vem na entrada de cada refrão e só nele
  const rock = (bpm, chords, runs) => {
    const beat = 60000 / bpm, beats = Array.from({ length: 300 }, (_, i) => 2000 + Math.round(i * beat)), bars = beats.map((_, i) => i).filter(i => i % 4 === 0), climax = [[64, 128], [192, 256]].map(x => x.map(b => beats[b])), rows = [], moves = [];
    for (let b = 0; b < 290; b++) for (let k = 0; k < (runs && b % 8 > 5 ? 4 : 2); k++) {
      const ms = beats[b] + Math.round(k * beat / (runs && b % 8 > 5 ? 4 : 2)), a = Math.floor(rnd() * 4), long = b % 16 === 0, m = rnd() < chords ? 1 << a | 1 << (a + 1 + Math.floor(rnd() * 3)) % 4 : 1 << a;
      rows.push([ms, long ? Math.round(beat * 1.8) : 0, 0, 1, m, m, m]); if (rnd() < 0.1) moves.push([ms, ms, BEND, 2]);
      if (long) { b++; break; }
    }
    return { beats, bars, climax, moves, notes: [[], [], rows, rows] };
  };
  for (const bpm of [90, 120, 140, 170]) for (const chords of [0.1, 0.5, 0.9]) for (const runs of [false, true]) for (const d of [2, 3]) {
    const c = rock(bpm, chords, runs), at = `rock a ${bpm}, ${chords}, ${runs}, dificuldade ${d}`, touch = { split: true, moons: true }, p = new Play(c, d, 4, { touch, auto: true }), beat = 60000 / bpm, m = sound(p.notes, new Play(c, d, 4, { touch: { split: true } }).notes, 4, at);
    for (const [a, z] of c.climax) assert(m.some(n => n.ms >= a - beat * 1.2 && n.ms <= a + beat * 7.2), `${at}: refrão sem lua na entrada`);
    assert(m.every(n => c.climax.some(([a, z]) => n.ms >= a - beat * 1.2 && n.ms <= z + beat * 1.2)), `${at}: lua em lugar banal`);
    assert(m.every(n => n.ms >= p.notes[0].ms + 3000 && n.till - n.ms >= (both(n) ? 560 : 580)), `${at}: lua cedo demais, ou volta apertada`);
    assert(m.length >= 5 && m.some(both) && m.some(n => !both(n)), `${at}: ${m.length} luas, ${m.filter(both).length} duplas`);
    for (let t = 0; t < p.notes.at(-1).ms + 2000; t += 12) p.step(t, 0, 0); assert.strictEqual(p.hits, p.notes.length, `${at}: robô`);
  }
  assert(moons > 250 && whole >= 30 && twins > 60 && arcs.size === 16, `${moons} luas no toque, ${whole} inteiras, ${twins} duplas, ${arcs.size} meias diferentes`);

  // A volta: qualquer tamanho, lado e começo; reta, vaivém e tremor não giram
  const spin = (deg, r, way = 1, from = 0, n = 24) => { const c = new Curl(r * Math.cos(from), r * Math.sin(from)); for (let i = 1; i <= n; i++) { const a = from + way * deg * Math.PI / 180 * i / n; c.add(r * Math.cos(a), r * Math.sin(a)); } return c.did; };
  for (const r of [26, 40, 70]) for (const way of [1, -1]) for (const from of [0, 1.3, 4]) { const up = way > 0 ? 1 : 4; assert.strictEqual(spin(180, r, way, from), up, `meia volta de raio ${r}`); assert.strictEqual(spin(345, r, way, from), up * 3, `volta de raio ${r}`); assert.strictEqual(spin(70, r, way, from), 0, 'pedaço de volta'); }
  const line = new Curl(0, 0); for (let i = 1; i < 30; i++) line.add(i * 8, i % 2); assert.strictEqual(line.did, 0);
  const saw = new Curl(0, 0); for (let i = 1; i < 40; i++) saw.add(i % 2 * 30, 0); assert.strictEqual(saw.did, 0);

  const back = new Curl(26, 0); for (let i = 1; i <= 50; i++) { const a = (i < 16 ? i : 30 - i) * 0.16; back.add(26 * Math.cos(a), 26 * Math.sin(a)); } assert(back.did & 4, 'errou o lado, voltou e completou');

  // Só apertar, soltar antes, dar meia volta na inteira ou girar para o outro lado: a nota se perde. A volta certa vale o mesmo de sempre; nas duplas, as duas
  const chart = { beats: Array.from({ length: 40 }, (_, i) => i * 500), bars: Array.from({ length: 10 }, (_, i) => i * 4), climax: [[6000, 10000]], notes: [[], [], [[1000, 0, 0, 1, 1, 1, 1], [6000, 0, 0, 1, 1, 1, 1]], []] };
  assert.deepStrictEqual(new Play({ ...chart, climax: [[1000, 4000]] }, 2, 4, { touch: { split: true, moons: true } }).notes.map(n => !!n.moon), [false, false], 'a primeira nota da música não é lua');
  const go = (kind, turn, bits, off = 9000) => {
    const p = new Play(chart, 2, 4, { touch: { split: true, moons: true } }), n = (p.notes.shift(), p.notes[0]), mask = (turn[0] ? 1 : 0) | (turn[1] ? 8 : 0); assert(n.moon, 'lua no começo do refrão'); Object.assign(n, { moon: kind, turn, till: 7500, mask });
    for (let t = 5900; t < 8000; t += 10) p.step(t, t >= 6000 && t < off ? mask : 0, t === 6000 ? mask : 0, bits[t] ?? 0);
    return [p.hits, p.misses, p.score];
  }, YES = [1, 0, 50], NO = [0, 1, 0], one = [5, 0], R = bitsOf(0, 1), L = bitsOf(0, 4);
  assert.deepStrictEqual([go(FULL, one, { 6500: bitsOf(0, 3) }), go(FULL, one, { 6500: R }), go(FULL, one, {}), go(FULL, one, { 6500: bitsOf(0, 3) }, 6300), go(FULL, one, { 6500: bitsOf(1, 3) }), go(FULL, one, { 6500: bitsOf(0, 12) })], [YES, NO, NO, NO, NO, NO]);
  assert.deepStrictEqual([go(HALF, one, { 6500: R }), go(HALF, one, {}), go(HALF, one, { 6500: L }), go(HALF, [6, 0], { 6500: L }), go(HALF, one, { 6300: L, 6700: R })], [YES, NO, NO, YES, YES], 'o lado da meia-lua');
  assert.deepStrictEqual([go(HALF, [5, 6], { 6300: R, 6600: bitsOf(1, 4) }), go(HALF, [5, 6], { 6300: R }), go(HALF, [5, 6], { 6300: R | bitsOf(1, 1) }), go(HALF, [6, 6], { 6300: L | bitsOf(1, 4) })], [YES, NO, NO, YES], 'as duplas');

  // Sala: com setas, tela e manche recebem as mesmas; sem setas, ninguém; os pontos são os da combinação original
  const room = (c, d, lanes, touch) => new Play(c, d, lanes, { mode: 'duelo', touch });
  for (const [name, c] of SONGS) for (const lanes of LANES) for (let d = 0; d < 4; d++) {
    const at = `${name}, dificuldade ${d}, ${lanes} botões`, flat = room(c, d, lanes, { split: true, flat: true, fair: true }).notes, plain = room(c, d, lanes, null), full = o => {
      const p = room(c, d, lanes, o.none ? null : { split: true, easy: true, fair: true }); Object.assign(p, { stick: !!o.stick, bare: !!o.bare });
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
    assert(!flat.some(n => n.pull || n.to) && !room(c, d, lanes, { split: true, easy: true, fair: true }).notes.some(n => n.to || n.moon), `${at}: seta na sala sem setas`);
    if (lanes > 2) assert.deepStrictEqual(flat.map(n => n.mask), room(c, d, lanes, { split: true, fair: true }).notes.map(n => n.mask), `${at}: sem setas muda os botões`);
    const keys = full({ none: true }), bare = full({ bare: true });
    assert.strictEqual(keys.misses, 0, `${at}: teclado`); assert.strictEqual(bare.misses, 0, `${at}: trocou para o teclado no meio`);
    assert.strictEqual(plain.notes.length, flat.length);
    if (lanes === 4) { const p = full({ stick: true }); assert(p.misses <= p.notes.length * 0.1, `${at}: manche errou ${p.misses} de ${p.notes.length}`); worst = Math.max(worst, p.misses / p.notes.length); }
  }
  for (const s of [0, 1]) for (const d of [IN, UP, OUT, DOWN]) { const pull = s ? [0, d] : [d, 0], [x, y] = toward(d, s); assert.strictEqual(aim(pull, x, y), 1 << s * 4 + d - 1); assert.strictEqual(aim(pull, -x, -y), 0); assert.strictEqual(aim(pull, x * 0.4, y * 0.4), 0); }

  // Slides (#126): só com os polegares, no Difícil e no Expert; do botão para o vizinho do mesmo polegar, sem nada no meio, e o polegar livre depois
  let slides = 0; const tied = [0, 0, 0];
  for (const [name, c] of SONGS) for (const lanes of LANES) for (let d = 0; d < 4; d++) {
    const at = `${name}, dificuldade ${d}, ${lanes} botões`, l = new Play(c, d, lanes, { touch: { split: true, moons: true } }).notes, lane = n => 31 - Math.clz32(n.mask), from = l.filter(n => n.to && !n.to.tie);
    assert(![{ split: false }, { split: true, air: true }].some(touch => new Play(c, d, lanes, { touch }).notes.some(n => n.to)) && !new Play(c, d, lanes).notes.some(n => n.to), `${at}: slide sem os polegares`);
    if (d < 2 || lanes < 3) assert(!from.length, `${at}: slide onde não cabe`);
    from.forEach((a, i) => {
      const b = a.to, k = l.indexOf(a), s = sideOf(lane(a), lanes), gap = b.ms - a.ms, next = l.slice(k + 2).find(o => [...Array(lanes).keys()].some(x => o.mask >> x & 1 && sideOf(x, lanes) === s));
      assert(l[k + 1] === b && b.from === a && Math.abs(lane(b) - lane(a)) === 1 && sideOf(lane(b), lanes) === s, `${at}: a chegada não é o vizinho`);
      assert(!a.pull && !a.moon && !b.pull && !b.moon && !b.to && !(a.flags & 6) && !(b.flags & 6), `${at}: dois gestos na mesma nota`);
      assert(gap >= 280 && gap <= 1500 && (!next || next.ms >= b.ms + 250) && (!i || a.ms - from[i - 1].to.ms >= 3500), `${at}: slide sem folga`);
      slides++;
    });
    const pairs = l.filter(n => n.to?.tie);
    if (d < 2) assert(!pairs.length, `${at}: ligada no Fácil ou no Médio`);
    pairs.forEach((a, i) => {                               // ligadas (#127): uma em cada mão, com os dois polegares livres antes e depois
      const b = a.to, k = l.indexOf(a), own = b.tie === PULL ? a.mask & ~b.mask : a.mask, gap = b.ms - a.ms, bit = m => 31 - Math.clz32(m);
      assert(l[k + 1] === b && b.from === a && !b.to && sideOf(bit(own), lanes) !== sideOf(bit(b.mask), lanes) && !(own & own - 1) && !(b.mask & b.mask - 1), `${at}: ligada na mesma mão`);
      assert(a.worth === 1 && b.worth === 1 && ![a, b].some(n => n.pull || n.moon || n.flags & 6), `${at}: dois gestos na mesma nota`);
      assert(gap >= 150 && gap <= 460 && !(l[k + 2]?.ms < b.ms + 180) && (!k || a.ms - l[k - 1].ms - l[k - 1].sus >= 150) && (!i || a.ms - pairs[i - 1].to.ms >= 2500), `${at}: ligada sem folga`);
      tied[b.tie]++;
    });
  }
  assert(slides > 60, `só ${slides} slides`);
  // Chegar arrastando vale, cedo ou tarde; ficar parado, soltar no meio ou soltar e apertar de novo perdem só a chegada. O placar é o das duas notas de sempre
  const two = { beats: chart.beats, bars: chart.bars, notes: [[], [], [[6000, 500, 0, 1, 1, 1, 1], [6600, 0, 0, 2, 2, 2, 2]], []] };
  const carry = (arrive, off = 9000, tap = 0) => { const p = new Play(two, 2, 4, { touch: { split: true } }); assert(p.notes[0].to); for (let t = 5900; t < 7200; t += 10) p.step(t, t < 6000 ? 0 : t < off ? arrive && t >= arrive ? 2 : 1 : tap && t >= tap ? 2 : 0, t === 6000 ? 1 : t === tap ? 2 : 0, t === arrive ? 2 << 12 : 0); return p; };
  const plain = new Play(two, 2, 4); for (let t = 5900; t < 7200; t += 10) plain.step(t, t < 6000 ? 0 : t < 6500 ? 1 : 0, t === 6000 ? 1 : t === 6600 ? 2 : 0);
  for (const at of [6200, 6590, 6600, 6700]) { const p = carry(at); assert.deepStrictEqual([p.hits, p.misses, p.score, p.notes[1].off], [2, 0, plain.score, Math.max(0, at - 6600)], `chegada em ${at}`); }
  for (const p of [carry(0), carry(6720), carry(0, 6300), carry(6400, 6500), carry(0, 6300, 6600)]) assert.deepStrictEqual([p.hits, p.misses, p.combo], [1, 1, 0]);
  assert.strictEqual(carry(0, 6300, 6600).rock, carry(0, 6300).rock, 'apertar de novo na hora custou mais que a chegada');
  const late = new Play(two, 2, 4, { touch: { split: true } }); for (let t = 5900; t < 7200; t += 10) late.step(t, t === 6600 ? 2 : 0, t === 6600 ? 2 : 0); assert.deepStrictEqual([late.hits, late.misses], [1, 1], 'perdida a saída, a chegada é uma nota comum');
  const auto = new Play(two, 2, 4, { touch: { split: true }, auto: true }); for (let t = 5900; t < 7200; t += 10) auto.step(t, 0, 0); assert.strictEqual(auto.hits, 2);
  // Slide de acorde (#250): os dois polegares, cada um para o vizinho do seu lado, e só onde a música o marca
  const chord = (up, lanes = 4, mask = 5) => ({ beats: chart.beats, bars: chart.bars, moves: [[6000, 6600, 1, up ? 2 : -2]], notes: [[], [], [[6000, 500, 0, mask, mask, mask, mask], [6600, 0, 0, mask, mask, mask, mask]], []] });
  for (const lanes of [4, 5, 6]) for (const up of [true, false]) for (const mask of [3, 5, 6, 9, 10, 12]) { const [a, b] = new Play(chord(up, lanes, mask), 2, lanes, { touch: { split: true } }).notes, w = legs(b); assert(a.to === b && w.length === 2 && w.every(([f, t], s) => t - f === (up ? 1 : -1) && sideOf(f, lanes) === s && sideOf(t, lanes) === s) && a.worth === 2 && b.worth === 2, `slide duplo com ${lanes}, ${mask}, ${up}: ${a.mask} ${b.mask}`); }
  for (const lanes of [2, 3]) assert(!new Play(chord(true, lanes, 3), 2, lanes, { touch: { split: true } }).notes[0].to, `sem vizinho dos dois lados com ${lanes}`);
  assert(!new Play(chord(true), 2, 4, { touch: { split: true, slide: false } }).notes[0].to); assert(!new Play(chord(true), 2, 4).notes[0].to, 'no teclado são duas duplas');
  const twice = (l, r, off = [9000, 9000]) => { const p = new Play(chord(true), 2, 4, { touch: { split: true } }); for (let t = 5900; t < 7200; t += 10) p.step(t, t < 6000 ? 0 : (t < off[0] ? l && t >= l ? 2 : 1 : 0) | (t < off[1] ? r && t >= r ? 8 : 4 : 0), t === 6000 ? 5 : 0, (t === l && t < off[0] ? 2 << 12 : 0) | (t === r && t < off[1] ? 8 << 12 : 0)); return p; };
  const keys2 = new Play(chord(true), 2, 4); for (let t = 5900; t < 7200; t += 10) keys2.step(t, t >= 6000 && t < 6500 ? 5 : t >= 6600 ? 5 : 0, t === 6000 || t === 6600 ? 5 : 0);
  for (const [l, r] of [[6200, 6200], [6300, 6590], [6690, 6400]]) { const p = twice(l, r); assert.deepStrictEqual([p.hits, p.misses, p.score], [2, 0, keys2.score], `slide duplo em ${l} e ${r}`); }
  for (const p of [twice(6300, 0), twice(0, 6300), twice(0, 0), twice(6300, 6300, [6400, 9000]), twice(6300, 6500, [9000, 6400])]) assert.deepStrictEqual([p.hits, p.misses, p.combo], [1, 1, 0], 'um polegar só não chega');
  { const p = new Play(chord(true), 2, 4, { touch: { split: true }, auto: true }); for (let t = 5900; t < 7200; t += 10) p.step(t, 0, 0); assert.deepStrictEqual([p.hits, p.misses], [2, 0], 'robô no slide duplo'); }
  assert(tied[HAMMER] > 60 && tied[PULL] > 60, `ligadas: ${tied}`);
  // keys: [hora, pistas seguradas]; o que aperta sai da diferença. A música sobe (hammer-on) ou desce (pull-off)
  const pair = (up, sus = 200) => ({ ...two, notes: [[], [], [[6000, sus, 0, 1, up ? 1 : 2, 1, 1], [6260, 0, 0, 2, up ? 2 : 1, 2, 2]], []] });
  const tie = (up, keys, touch = { split: true }, auto = false) => { const p = new Play(pair(up), 2, 4, { touch, auto }); let was = 0; for (let t = 5900; t < 6800; t += 10) { const now = keys.findLast(k => k[0] <= t)?.[1] ?? 0; p.step(t, now, now & ~was); was = now; } return p; };
  const ham = tie(true, []).notes, off = tie(false, []).notes; assert.deepStrictEqual([ham[0].mask, ham[1].mask, ham[1].tie, off[0].mask, off[1].mask, off[1].tie], [1, 4, HAMMER, 6, 4, PULL]);
  const usual = tie(true, [[6000, 1], [6200, 0], [6260, 2], [6310, 0]], null).score, sum = p => [p.hits, p.misses];
  for (const keys of [[[6000, 1], [6260, 5], [6360, 0]], [[6000, 1], [6200, 0], [6260, 4], [6360, 0]], [[6000, 1], [6220, 0], [6350, 4]]]) assert.deepStrictEqual(sum(tie(true, keys)), [2, 0], 'hammer-on');
  assert.strictEqual(tie(true, [[6000, 1], [6260, 5], [6360, 0]]).score, usual); assert.strictEqual(tie(false, [[6000, 6], [6260, 4], [6360, 0]]).score, usual, 'o pull-off vale o mesmo');
  for (const keys of [[[6000, 1], [6100, 0], [6260, 4]], [[6000, 1]]]) assert.deepStrictEqual([...sum(tie(true, keys)), tie(true, keys).combo], [1, 1, 0], 'hammer-on solto antes, ou sem a batida');
  for (const [keys, late] of [[[[6000, 6], [6170, 4]], -90], [[[6000, 6], [6260, 4]], 0], [[[6000, 6], [6360, 4]], 100]]) { const p = tie(false, keys); assert.deepStrictEqual([...sum(p), p.notes[1].off], [2, 0, late], 'pull-off'); }
  for (const keys of [[[6000, 6], [6100, 4]], [[6000, 6]], [[6000, 6], [6260, 2]], [[6000, 6], [6260, 0]], [[6000, 6], [6100, 4], [6200, 0], [6260, 4]]]) assert.deepStrictEqual(sum(tie(false, keys)), [1, 1], `pull-off errado: ${keys}`);
  assert.deepStrictEqual(sum(tie(false, [[6000, 2], [6200, 0], [6260, 4]])), [1, 1], 'perdida a primeira, a segunda é uma nota comum');
  for (const up of [true, false]) assert.strictEqual(tie(up, [], { split: true }, true).hits, 2, 'robô');
  return `${loose} em notas soltas com folga; ${moons} luas no toque, ${whole} inteiras e ${twins} duplas; ${slides} slides, ${tied[HAMMER]} hammer-ons e ${tied[PULL]} pull-offs; manche, um só, erra no máximo ${Math.round(worst * 100)}%`;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) console.log(`  ok   setas: quatro direções, sorteio igual a cada vez, ${check()}`);
