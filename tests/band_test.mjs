// A fila que reparte a separação entre os trabalhadores (band.js) dá, nota por nota, o mesmo que o caminho direto do computador: redes em sequência e listen inteiro.
//   node tests/band_test.mjs [som.f32: 44100 Hz, dois canais intercalados] [trabalhadores]      com um som, só mede o tempo de cada etapa
import assert from 'node:assert';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker as Thread } from 'node:worker_threads';
import { from, hearBand, pick, separate, took } from '../web/js/band.js';
import { listen } from '../web/js/ear.js';
import { Engine, NETS, Sound, spans } from '../web/js/separa.js';
import { band } from './ear_test.mjs';

// O que o navegador tem e o Node não: fetch de arquivo e o Worker da web
const read = url => { const b = fs.readFileSync(fileURLToPath(new URL(url, 'file://'))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
globalThis.fetch = async url => new Response(read(String(url).split('?')[0]));
const SHELL = "const { parentPort: p, workerData } = require('node:worker_threads'); globalThis.onmessage = null; globalThis.postMessage = (v, move) => p.postMessage(v, move); import(workerData).then(() => p.on('message', data => globalThis.onmessage({ data })));";
let alive = 0, most = 0;
globalThis.Worker = class {
  constructor(url) { most = Math.max(most, ++alive); this.t = new Thread(SHELL, { eval: true, workerData: String(url) }); this.t.on('message', data => this.onmessage({ data })); this.t.on('error', e => this.onerror(e)); }
  postMessage(v, move) { this.t.postMessage(v, move); }
  terminate() { if (this.t) { alive--; this.t.terminate(); this.t = null; } }
};

assert.deepStrictEqual(pick([{ s: 0, todo: [2] }, { s: 1, todo: [0, 2] }], new Set([0])), { s: 1, i: 0 }, 'primeiro as redes que já abriu');
assert.deepStrictEqual(pick([{ s: 0, todo: [] }, { s: 1, todo: [3] }], new Set([0])), { s: 1, i: 3 }, 'depois ajuda quem está atrasado');
assert.strictEqual(pick([{ s: 0, todo: [] }], new Set([0])), null);
assert.deepStrictEqual(pick([{ s: 0, todo: [2] }, { s: 1, todo: [2, 3] }], new Set([0, 1]), i => i === 3), { s: 1, i: 3 }, 'só abre a rede que pode');

// Trabalhadores de mentira, cada um no seu ritmo: a fila nunca para, ninguém abre mais redes do que pode, e os trechos saem na ordem
for (let k = 0, seed = 7; k < 300; k++) {
  const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, names = NETS.slice(0, 4).concat(rnd(2) ? 'teclado' : []), count = 1 + rnd(7), runs = [], given = [], opened = [];
  const fake = () => { const pace = rnd(4); return { ask: async (op, d) => { for (let i = rnd(3) + pace * (op === 'run' ? 3 : 1); i > 0; i--) await null; if (op === 'run') { runs.push(`${d.mag}${d.name}`); return new Float32Array(1); } if (op === 'piece') return `${d.s}`; if (op === 'give') { given.push(d.s); return [{ kind: 'bands', key: 'voz', from: d.s, pcm: new Float32Array(1) }]; } return {}; } }; };
  const team = Array.from({ length: 1 + rnd(6) }, fake), busy = rnd(2);
  from.busy = () => !!busy;
  const got = await Promise.race([separate({ ear: fake(), team, count, names, mix: null, open: async (w, i) => { opened.push([team.indexOf(w), i].join()); }, step: () => {} }), new Promise(ok => setTimeout(ok, 2000))]);
  assert(got, `a fila parou: volta ${k}, ${team.length} trabalhadores, ${runs.length} de ${count * names.length}`);
  assert(new Set(runs).size === count * names.length && runs.length === count * names.length && new Set(opened).size === opened.length, 'cada rede em cada trecho, uma vez só');
  assert.deepStrictEqual([given, got.bands.voz.map(x => x.from)], [Array.from({ length: count }, (_, i) => i), given]);
  assert(team.length < names.length || team.every((_, w) => opened.filter(o => +o.split(',')[0] === w).length <= 2), 'redes demais abertas');
}

const [file, crew] = process.argv.slice(2);
let left, right;
if (file) { const a = new Float32Array(read(new URL(file, `file://${process.cwd()}/`))); left = Float32Array.from({ length: a.length >> 1 }, (_, i) => a[2 * i]); right = Float32Array.from({ length: a.length >> 1 }, (_, i) => a[2 * i + 1]); }
else { const { S } = band(100, 30); left = S.guitarra.map((v, i) => v + S.baixo[i] + S.bateria[i]); right = left.map((v, i) => v * 0.8 + (left[i - 40] ?? 0) * 0.2); }
const mix = Float32Array.from({ length: left.length >> 1 }, (_, i) => (left[2 * i] + left[2 * i + 1] + right[2 * i] + right[2 * i + 1]) / 4), run = (want, step, signal) => hearBand({ mix: mix.slice(), left: left.slice(), right: right.slice() }, want, 1500, step, signal);
if (file) {
  from.crew = +crew || 4;
  const t = performance.now(), out = await run(['guitarra']);
  console.log(`${(left.length / 44100).toFixed(0)} s de música em ${((performance.now() - t) / 1000).toFixed(1)} s`, took, `${out.charts.guitarra?.notes[3].length} notas`);
  process.exit();
}
const module = new WebAssembly.Module(read(new URL('../web/assets/ouvido/motor.wasm', import.meta.url))), engine = new Engine(module);
const done = new Map();                                     // as faixas do caminho direto, por quantidade de redes
for (const [want, n, busy] of [[['guitarra', 'baixo', 'bateria'], 3, false], [['teclado', 'guitarra'], 5, true], [['teclado'], 1, false]]) {
  const names = want.includes('teclado') ? [...NETS, 'teclado'] : NETS;
  if (!done.has(names.length)) {
    const sound = new Sound(module, left, right), out = names.map(() => new Float32Array(left.length >> 1));
    for (const k of names) if (!engine.nets[k]) engine.load(k, read(new URL(`../web/assets/ouvido/${k}.net`, import.meta.url)));
    for (let s = 0; s < sound.count; s++) { const mag = sound.piece(s); sound.give(s, names.map(k => engine.run(k, mag)), out); }
    done.set(names.length, Object.fromEntries(names.map((k, i) => [k, out[i]])));
  }
  const steps = [];
  most = 0; from.crew = n; from.busy = () => busy;
  const straight = listen(mix, done.get(names.length), want, 1500), got = await run(want, v => steps.push(v));
  assert.deepStrictEqual([got.charts, [...got.names].sort()], [straight, [...names].sort()], `${want}: a fila mudou as notas`);
  assert(steps.every((v, i) => v >= (steps[i - 1] ?? 0)) && steps.at(-1) === 1, `andamento: ${steps}`);
  assert(alive === 0 && most === n + 1, `trabalhadores: ${alive} vivos, ${most} no máximo`);
}
// Com as faixas guardadas, as mesmas notas, sem rede nem separação; e as batidas de antes, se vierem, ficam
{ const copy = () => Object.fromEntries(Object.entries(done.get(NETS.length)).map(([k, v]) => [k, v.slice()])), get = globalThis.fetch, fresh = listen(mix, done.get(NETS.length), ['baixo'], 1500);
  globalThis.fetch = async () => { throw new Error('foi à rede'); };
  assert.deepStrictEqual((await hearBand({ mix: mix.slice() }, ['baixo'], 1500, () => {}, undefined, null, null, copy())).charts, fresh, 'as faixas guardadas mudaram as notas');
  const held = fresh.baixo.beats.map(b => b - 1500 + 7), { baixo } = (await hearBand({ mix: mix.slice() }, ['baixo'], 1500, () => {}, undefined, null, null, copy(), held)).charts;
  assert.deepStrictEqual(baixo.beats.slice(0, 20), held.slice(0, 20).map(b => b + 1500), 'as batidas de antes não ficaram');
  globalThis.fetch = get; }
// Parada no meio e aberta de novo: só separa os trechos que faltavam, e as notas saem as mesmas (#172)
{ from.crew = 3; from.busy = () => false;
  const parts = [], halt = new AbortController(), want = ['guitarra', 'bateria'], turn = (half, signal, step = () => {}) => hearBand({ mix: mix.slice(), left: left.slice(), right: right.slice() }, want, 1500, step, signal, null, null, null, null, null, half);
  await assert.rejects(turn({ done: [], save: async (s, p) => { assert.strictEqual(s, parts.length, 'trecho fora de ordem'); parts.push(p.slice()); if (s) halt.abort(); } }, halt.signal), { code: 'cancelada' });
  assert.strictEqual(parts.length, 2);
  const later = [], steps = [], fresh = (await turn(null)).charts;
  assert.deepStrictEqual((await turn({ done: parts.map(p => p.slice()), save: async s => { later.push(s); } }, undefined, v => steps.push(v))).charts, fresh, 'continuar do meio mudou as notas');
  const total = new Sound(module, left, right).count;
  assert.deepStrictEqual(later, Array.from({ length: total - 2 }, (_, i) => i + 2), 'separou de novo o que já estava pronto');
  assert.deepStrictEqual((await turn({ done: [...parts, ...await (async () => { const l = []; await turn({ done: parts.map(p => p.slice()), save: async (s, p) => { l.push(p.slice()); } }); return l; })()] })).charts, fresh, 'com todos os trechos prontos, as notas mudaram'); }
// Com o separador nativo do Android (#172), que entrega cada trecho pronto: as mesmas notas, sem abrir rede nenhuma; se ele não serve, separa aqui; se cai, diz que foi ele. O motor de verdade está em motor_test.mjs
{ const stems = NETS.map(k => done.get(NETS.length)[k]), { until, count } = spans(left.length), log = [];
  const motor = (more = {}) => ({ has: () => true, begin: async (l, r, names) => (log.push(l.length, ...names), true), split: first => log.push(first), far: async s => {
    const at = s ? until(s - 1) : 0, end = Math.min(stems[0].length, until(s) + 2048), out = new Float32Array((end - at) * stems.length);
    stems.forEach((d, i) => out.set(d.subarray(at, end), i * (end - at)));
    return out;
  }, ...more }), hear = (m, half) => hearBand({ mix: mix.slice(), left: left.slice(), right: right.slice() }, ['guitarra', 'baixo'], 1500, () => {}, undefined, null, null, null, null, null, half, m);
  from.crew = 2; from.busy = () => false;
  const fresh = listen(mix, done.get(NETS.length), ['guitarra', 'baixo'], 1500);
  assert.deepStrictEqual((await hear(motor())).charts, fresh, 'com o motor nativo, as notas mudaram');
  assert.deepStrictEqual(log, [left.length, ...NETS, 0]);
  assert.deepStrictEqual((await hear(motor({ begin: async () => false, has: k => k !== 'voz' }))).charts, fresh, 'sem o motor, as notas mudaram');
  await assert.rejects(hear(motor({ far: async s => { if (s === count - 1) throw Object.assign(new Error('motor'), { code: 'motor' }); return motor().far(s); } })), { code: 'motor' });
  assert.strictEqual(alive, 0); }
const stop = new AbortController();
await assert.rejects(run(['guitarra'], v => { if (v > 0.4) stop.abort(); }, stop.signal), { code: 'cancelada' });
assert.strictEqual(alive, 0, 'parar larga todos os trabalhadores');
console.log('  ok   fila da separação: as mesmas notas do caminho direto, andamento, parada e continuar do meio');
