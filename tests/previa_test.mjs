// O tocador da prévia (#184). Uso: node tests/previa_test.mjs [roteiro.json]; o Android repete o roteiro em PreviewCheck.java.
import assert from 'node:assert';
import fs from 'node:fs';
import { BAD, IDLE, ON, OPEN, PAUSED, Previa, REST, sheet, WAIT, verses } from '../web/js/previa.js';

/** Um tocador de mentira: o que foi pedido, em ordem, e um som que anda com o relógio. */
function rig() {
  const log = [], r = { t: 0, from: 0, since: null, log };
  r.p = new Previa({
    open: (id, n) => log.push(`abre ${id} ${n}`), start: ms => { log.push(`toca ${ms}`); r.from = ms; r.since = r.t; },
    pause: () => { log.push('pausa'); r.from = r.p.pos(); r.since = null; }, close: () => { if (r.since !== null) log.push('fecha'); r.since = null; r.from = 0; }, pos: () => (r.since === null ? r.from : r.from + r.t - r.since), night: on => log.push(on ? 'noite' : 'silêncio'),
  });
  return r;
}
const script = [];
/** steps: [o que, valor]. Cada roteiro anda de 100 em 100 ms, chamando turn e step como a tela. */
function run(auto, steps) {
  const r = rig(), p = r.p;
  let id = null;
  const seen = [];
  for (const [what, v] of steps) {
    if (what === 'música') id = v;
    if (what === 'abriu') p.opened(p.turnOf + (v < 0 ? v : 0), v !== 0);
    if (what === 'botão') p.toggle();
    if (what === 'vai') p.seek(v);
    if (what === 'some') p.away();
    for (let i = 0; i < (what === 'espera' ? v / 100 : 1); i++) { p.turn(id, 40000, r.t, auto); p.step(r.t); if (what === 'espera') r.t += 100; }
    seen.push([p.state, p.pos()]);
  }
  script.push([auto ? 1 : 0, steps, seen, [...r.log]]);
  return { ...r, seen, opens: r.log.filter(x => x.startsWith('abre')), last: seen.at(-1) };
}
// Rolar a lista não abre nada; parada, abre uma vez só
let r = run(true, [['música', 'a'], ['espera', 300], ['música', 'b'], ['espera', 300], ['música', 'c'], ['espera', 800]]);
assert.deepStrictEqual([r.opens, r.last[0]], [[], WAIT]);
// Três trocas seguidas, com os arquivos chegando atrasados: só a última toca
r = run(true, [['música', 'a'], ['espera', REST + 200], ['música', 'b'], ['espera', REST + 200], ['música', 'c'], ['espera', REST + 200], ['abriu', -4], ['abriu', -2], ['abriu', 1], ['espera', 1000]]);
assert.equal(r.opens.length, 3); assert.deepStrictEqual(r.log.filter(x => x.startsWith('toca')), ['toca 0']); assert.deepStrictEqual(r.last, [ON, 1000]);
// Pausar guarda o ponto e devolve a noite; andar na barra parada vale ao voltar
r = run(true, [['música', 'a'], ['espera', REST + 100], ['abriu', 1], ['espera', 5000], ['botão'], ['espera', 2000], ['vai', 30000], ['botão'], ['espera', 1000]]);
assert.deepStrictEqual([r.seen[4], r.last], [[PAUSED, 5000], [ON, 31000]]); assert.deepStrictEqual(r.log.filter(x => x === 'noite' || x === 'silêncio'), ['silêncio', 'noite', 'silêncio']);
// Chega ao fim e para no começo; passar do fim na barra não escapa
r = run(true, [['música', 'a'], ['espera', REST + 100], ['abriu', 1], ['vai', 99999], ['espera', 300]]);
assert.deepStrictEqual(r.last, [PAUSED, 0]);
// Sem tocar sozinha: só no botão; e quem já ouve segue ouvindo ao trocar
r = run(false, [['música', 'a'], ['espera', 5000]]); assert.deepStrictEqual([r.last[0], r.log], [IDLE, []]);
r = run(false, [['música', 'a'], ['botão'], ['abriu', 1], ['espera', 500], ['música', 'b'], ['espera', REST], ['abriu', 1], ['espera', 100]]); assert.deepStrictEqual([r.opens.length, r.last[0]], [2, ON]);
// Sair da lista, começar a partida ou sumir da tela param na hora, também com o arquivo a caminho; ao voltar para a mesma, fica parada
r = run(true, [['música', 'a'], ['espera', REST + 100], ['abriu', 1], ['espera', 500], ['música', null], ['espera', 3000]]); assert.equal(r.last[0], IDLE); assert.deepStrictEqual(r.log.slice(-2), ['noite', 'fecha']);
r = run(true, [['música', 'a'], ['espera', REST + 100], ['some'], ['abriu', 1], ['espera', 3000]]); assert.equal(r.last[0], IDLE); assert(!r.log.some(x => x.startsWith('toca')));
// Apertar de novo com o arquivo a caminho desiste; o que não abre diz, e tenta outra vez no botão
r = run(true, [['música', 'a'], ['espera', REST + 100], ['botão'], ['abriu', -1], ['espera', 3000]]); assert.equal(r.last[0], IDLE);
r = run(true, [['música', 'a'], ['espera', REST + 100], ['abriu', 0], ['espera', 3000], ['botão']]); assert.deepStrictEqual([r.seen[2][0], r.last[0], r.opens.length], [BAD, OPEN, 2]);

const lines = [[1000, 3000, 'um'], [3000, 5000, 'dois'], [9000, 9500, 'três']], said = [[0, 'um,dois', -1], [1000, 'um,dois', 0], [2999, 'um,dois', 0], [3000, 'dois,três', 0], [6000, 'dois,três', -1], [9100, 'três,', 0], [9600, 'três,', -1]];
for (const [t, want, on] of said) assert.deepStrictEqual([verses(lines, t)[0].join(), verses(lines, t)[1]], [want, on], `${t}`);
assert.deepStrictEqual(verses([], 5), [['', ''], -1]);

// A folha: nada da letra nem da cifra se perde, e cada acorde cai na palavra da hora dele
const song = [[1000, 3000, 'bate o pé'], [3000, 5000, 'entra não'], [20000, 21000, 'amanheceu']], cases = [
  [song, []], [[], [[0, 'C'], [500, 'G'], [900, 'Am'], [1300, 'F'], [1700, 'C']]], [[], []],
  [song, [[0, 'C'], [800, 'G'], [2400, 'F'], [2500, 'C'], [2990, 'Am'], [3900, 'E'], [6000, 'A'], [7000, 'B'], [8000, 'C'], [9000, 'D'], [10000, 'E'], [19800, 'F'], [21000, 'G']]],
], leaves = cases.map(([l, c]) => sheet(l, c));
for (const [k, [l, c]] of cases.entries()) {
  const parts = leaves[k].flatMap(r => r[1]);
  assert.deepStrictEqual([parts.map(p => p[1]).filter(Boolean).join(' '), parts.map(p => p[0]).filter(Boolean)], [l.map(x => x[2]).join(' '), c.map(x => x[1])]);
  assert(leaves[k].every((r, i, a) => !i || a[i - 1][0] <= r[0]), 'fora de ordem');
}
assert.deepStrictEqual(leaves[3].slice(0, 3), [[0, [['C', '']]], [1000, [['G', 'bate'], ['', 'o'], ['F', 'pé'], ['C', ''], ['Am', '']]], [3000, [['', 'entra'], ['E', 'não']]]]);
assert.deepStrictEqual(leaves[3].slice(3).map(r => r[1].map(p => p.join(':')).join(' ')), ['A: B: C: D:', 'E:', 'F:amanheceu', 'G:']);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ script, lines, said, sheets: cases.map((c, i) => [...c, leaves[i]]) }));
console.log(`prévia: ${script.length} roteiros; três trocas seguidas, só a última toca`);
