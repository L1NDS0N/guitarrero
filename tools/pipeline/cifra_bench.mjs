// Separa as músicas de cifra_bench.py (guarda as faixas na pasta de cada uma) e mede os acordes contra a resposta, em %. Uma linha de JSON por música.
//   node cifra_bench.mjs pasta...      cada pasta com mix.f32 (44100 Hz, dois canais) e acordes.json: [[ms, nome]...], com X onde não se mede
import fs from 'node:fs';
import path from 'node:path';
import { listen } from '../../web/js/ear.js';
import { Engine, NETS, Sound } from '../../web/js/separa.js';

const at = new URL('../../web/assets/ouvido/', import.meta.url), read = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, kind = k => (k === '5' ? '5' : k === 'dim' ? 'dim' : k[0] === 'm' ? 'm' : 'M');
export const split = n => { const m = /^([A-G])([#b]?)(.*)$/.exec(n ?? ''); return m ? [(PC[m[1]] + (m[2] === '#' ? 1 : m[2] ? 11 : 0)) % 12, kind(m[3])] : [-1, '']; };
/** raiz e tipo: parte do tempo com a nota e com maior, menor ou quinta certos; achadas: trocas de raiz com par a menos de meia segundo; no_tempo: a até 120 ms; sobram: trocas a mais. */
export function grade(got, want) {
  const now = (l, t) => { let v; for (const [a, n] of l) { if (a > t) break; v = n; } return v; }, end = want[want.length - 1][0], gaps = [];
  let all = 0, root = 0, type = 0, made = 0, turns = 0;
  for (let t = want[0][0]; t < end; t += 20) {
    const w = now(want, t);
    if (w === 'X') continue;
    const [r, k] = split(w), [s, q] = split(now(got, t));
    all++; root += r === s; type += r === s && k === q;
  }
  const turn = l => l.filter(([, n], i) => i && n !== 'X' && l[i - 1][1] !== 'X' && split(n)[0] !== split(l[i - 1][1])[0]).map(([t, n]) => [t, split(n)[0]]), mine = turn(got).filter(([t]) => t >= want[0][0] && t < end && now(want, t) !== 'X');
  for (const [t, r] of turn(want)) { turns++; const d = mine.filter(x => x[1] === r && Math.abs(x[0] - t) <= 500).map(x => x[0] - t).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; if (d !== undefined) { made++; gaps.push(d); } }
  gaps.sort((a, b) => a - b);
  const pct = (a, b) => Math.round(100 * a / Math.max(1, b));
  return { raiz: pct(root, all), tipo: pct(type, all), achadas: pct(made, turns), no_tempo: pct(gaps.filter(d => Math.abs(d) <= 120).length, turns), sobram: pct(Math.max(0, mine.length - turns), turns), lado: gaps[gaps.length >> 1] ?? 0 };
}
if (process.argv[1]?.endsWith('cifra_bench.mjs')) {
  const module = new WebAssembly.Module(read(new URL('motor.wasm', at))), engine = new Engine(module);
  for (const dir of process.argv.slice(2)) {
    const all = new Float32Array(read(`${dir}/mix.f32`)), n = all.length >> 1, left = Float32Array.from({ length: n }, (_, i) => all[2 * i]), right = Float32Array.from({ length: n }, (_, i) => all[2 * i + 1]);
    const mix = Float32Array.from({ length: n >> 1 }, (_, i) => (left[2 * i] + left[2 * i + 1] + right[2 * i] + right[2 * i + 1]) / 4), files = NETS.map(k => `${dir}/faixa_${k}.f32`);
    if (!files.every(f => fs.existsSync(f))) {
      for (const k of NETS) engine.load(k, read(new URL(`${k}.net`, at)));
      const sound = new Sound(module, left, right), out = NETS.map(() => new Float32Array(n >> 1));
      for (let s = 0; s < sound.count; s++) { const mag = sound.piece(s); sound.give(s, NETS.map(k => engine.run(k, mag)), out); }
      files.forEach((f, i) => fs.writeFileSync(f, out[i]));
    }
    const stems = Object.fromEntries(NETS.map((k, i) => [k, new Float32Array(read(files[i]))])), got = Object.values(listen(mix, stems, ['guitarra', 'baixo'])).find(c => c);
    if (process.env.VER) console.error(JSON.stringify(got.chords));
    console.log(JSON.stringify({ song: path.basename(dir), ...grade(got.chords, JSON.parse(fs.readFileSync(`${dir}/acordes.json`))) }));
  }
}
