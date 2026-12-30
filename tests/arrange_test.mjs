// Arranjo dos botões da tela (#157): as contas de web/js/arrange.js, e o roteiro com que ArrangeCheck.java confere as de Arrange.java. arrange_test.mjs [arquivo do roteiro]
import assert from 'node:assert';
import fs from 'node:fs';
import { pads, write, fits, move, NAMES, HIDDEN, STACK, ROW, FREE, TOP, CLOSE } from '../web/js/arrange.js';

const H = 360, WIDTH = [0, 0, 88, 76, 66, 60, 55], ANDROID = [0, 0, 74, 62, 54, 47, 42], out = { names: NAMES, hidden: HIDDEN, pads: [], moves: [] };
const apart = list => list.every(([x, y, r], l) => list.every(([a, b, q], i) => i >= l || Math.hypot(x - a, y - b) >= CLOSE * (r + q) - 1e-6));
const put = (kind, saved, n, vw, half) => { const list = pads(kind, saved, n, vw, H, half); out.pads.push([kind, saved, n, vw, half, list, write(list, vw)]); return list; };

for (const vw of [640, 720, 800, 806, 860, 960]) for (let n = 2; n < 7; n++) for (const [half, least] of [[WIDTH[n] * n / 2 + 13, 20], [ANDROID[n] * n / 2 + 11, 27]]) for (const kind of [STACK, ROW, FREE]) {
  const list = put(kind, '', n, vw, half), who = `${NAMES[kind]}, ${n} notas em ${vw}`;
  list.forEach(([x, y, r], l) => {
    assert(x >= r && x <= vw - r && y + r <= H && r >= least, `${who}: botão ${l} fora da tela ou pequeno: ${[x, y, r]}`);
    assert(!l || x > list[l - 1][0], `${who}: fora de ordem`);
    if (kind === ROW && n > 3) { assert.strictEqual(y, list[0][1], `${who}: não está em fileira`); assert(Math.abs(x - vw / 2) >= half + r, `${who}: por cima da esteira`); }
  });
  assert(apart(list), `${who}: um em cima do outro`);
  const back = put(FREE, write(list, vw), n, vw, half), near = list.every(([x, y], l) => Math.hypot(x - back[l][0], y - back[l][1]) < 1), whole = list.every(([, , r], l) => r === back[l][2]);
  assert(near || !whole && JSON.stringify(back) === JSON.stringify(pads(STACK, '', n, vw, H, half)), `${who}: guardado noutro lugar`);      // guardar e ler devolve o mesmo lugar; de uma fileira apertada, com botões menores que os do Livre, ele pode começar do padrão
}
// O padrão é o de sempre, e o lugar guardado conta da beira mais perto
const SPOTS = '60,300 250,170 -60,150 -240,310', base = pads(STACK, '', 4, 800, H, 119);
assert.deepStrictEqual(base, [[46, 226, 41], [112, 290, 41], [688, 290, 41], [754, 226, 41]]);
assert.deepStrictEqual(put(FREE, SPOTS, 4, 800, 119).map(p => p[0]), [60, 250, 740, 560]);
assert.deepStrictEqual(put(FREE, SPOTS, 4, 900, 119).map(p => p[0]), [60, 250, 840, 660]);
for (const bad of ['1', 'a,b c,d e,f g,h', 'NaN,300 250,170 -60,150 -240,310', '60,300 70,300 -60,150 -240,310', '60,3000 250,170 -60,150 -240,310', '60,300 250,170 -60,150', '60,300 250,170 -60,150 -167,150', ', , , ,'])
  assert.deepStrictEqual(put(FREE, bad, 4, 800, 119), base, `guardado estragado: ${bad}`);

// Mil arrastos ao acaso: nunca saem da tela, nem um por cima do outro, nem em cima dos botões das salas
let seed = 5, stuck = 0, went = 0;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (const vw of [640, 806.25]) for (let n = 2; n < 7; n++) {
  const list = pads(STACK, '', n, vw, H, 119), steps = [];
  for (let i = 0; i < 100; i++) {
    const l = Math.floor(rnd() * n), x = Math.round(rnd() * (vw + 200) * 4) / 4 - 100, y = Math.round(rnd() * 460 * 4) / 4 - 50, did = move(list, l, x, y, vw, H);
    if (did) went++; else stuck++;
    assert(apart(list) && list.every(([a, b, r]) => a >= r && a <= vw - r && b >= TOP + r - 1 && b <= H - r + 1), `arrasto ${i}`);
    assert(list.every(([a, b, r]) => Math.hypot(a - vw + 167, Math.max(0, b - 169)) >= r + 26), 'em cima do botão da voz');
    steps.push([l, x, y, +did, ...list[l]]);
    assert.deepStrictEqual(pads(FREE, write(list, vw), n, vw, H, 119), list, `arrasto ${i}, ${n} notas em ${vw}: guardar e abrir de novo mudou o lugar`);
  }
  out.moves.push([vw, n, steps]);
}
assert(went > 500 && stuck > 20, `arrastos: ${went} e ${stuck}`);
assert(fits(base, 0, 46, 226, 800, H) && !fits(base, 0, NaN, 226, 800, H));
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out));
console.log(`  ok   arranjo dos botões: três arranjos em 2 a 6 notas, e ${went} arrastos sem sair da tela nem cobrir outro`);
