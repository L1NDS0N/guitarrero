// Separa os instrumentos de uma gravação e escreve as notas de um deles: o mesmo ouvido da web e do Android, no computador. Quem chama é mp3_transpiler.py.
//   node ouvido.mjs som.f32 guitarra     (som.f32: 44100 Hz, dois canais intercalados)     ->  JSON na saída; {"nada":true} se o instrumento quase não toca
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { listen } from '../../web/js/ear.js';
import { able } from '../../web/js/band.js';
import { Engine, NETS, Sound } from '../../web/js/separa.js';
import { RES, timeAt } from '../../web/js/transcribe.js';

const at = new URL('../../web/assets/ouvido/', import.meta.url), read = f => { const b = fs.readFileSync(new URL(f, at)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const shared = n => new Float32Array(new SharedArrayBuffer(4 * n));
if (!isMainThread) {                                        // cada um faz um trecho seguido da música; as pontas se somam depois
  const { left, right, from, to, nets } = workerData, module = new WebAssembly.Module(read('motor.wasm')), engine = new Engine(module), sound = new Sound(module, left, right), out = nets.map(() => shared(left.length >> 1));
  for (const k of nets) engine.load(k, read(`${k}.net`));
  for (let s = from; s < to; s++) { const mag = sound.piece(s); sound.give(s, nets.map(k => engine.run(k, mag)), out); }
  parentPort.postMessage(out);
} else {
  const [file, part] = process.argv.slice(2), b = fs.readFileSync(file), n = b.length >> 3, left = shared(n), right = shared(n), mix = new Float32Array(n >> 1);
  if (!able()) throw new Error('este Node não entende SIMD');
  for (let i = 0; i < n; i++) { left[i] = b.readFloatLE(8 * i); right[i] = b.readFloatLE(8 * i + 4); }
  for (let i = 0; i < mix.length; i++) mix[i] = (left[2 * i] + left[2 * i + 1] + right[2 * i] + right[2 * i + 1]) / 4;
  const nets = [...NETS, ...part === 'teclado' ? ['teclado'] : []], count = new Sound(new WebAssembly.Module(read('motor.wasm')), left, right).count, crew = Math.max(1, Math.min(4, count, os.availableParallelism()));
  const parts = await Promise.all(Array.from({ length: crew }, (_, i) => new Promise((ok, no) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { left, right, nets, from: Math.floor(count * i / crew), to: Math.floor(count * (i + 1) / crew) } });
    w.on('message', ok); w.on('error', no);
  })));
  const stems = Object.fromEntries(nets.map((k, i) => [k, parts[0][i]]));
  for (const p of parts.slice(1)) nets.forEach((k, i) => { const a = stems[k], v = p[i]; for (let j = 0; j < a.length; j++) a[j] += v[j]; });
  const c = listen(mix, stems, [part], 0)[part];
  if (!c) console.log('{"nada":true}');
  else {                                                    // de volta aos ticks do notes.chart
    const ms = c.beats, tick = t => { let i = 0, j = ms.length - 1; while (j - i > 1) { const m = i + j >> 1; if (ms[m] <= t) i = m; else j = m; } return Math.round((i + (t - ms[i]) / (ms[i + 1] - ms[i])) * RES / 12) * 12; };
    const set = (rows, col) => rows.map(r => { const a = tick(r[0]); return [a, r[1] ? Math.max(0, tick(r[0] + r[1]) - a) : 0, r[col], 0]; });
    if (Math.abs(timeAt(ms, tick(c.notes[3][0][0])) - c.notes[3][0][0]) > 30) throw new Error('batidas e notas não se encaixam');
    console.log(JSON.stringify({ ms, chords: c.chords, Easy: set(c.notes[0], 5), Medium: set(c.notes[1], 5), Hard: set(c.notes[2], 5), Expert: set(c.notes[3], 5), Expert6: set(c.notes[3], 6) }));
  }
}
