// Separa as músicas de ear_fit.py (guarda as faixas na pasta de cada uma) e mede as notas de cada instrumento contra a resposta. Uma linha de JSON por instrumento.
//   node ear_bench.mjs pasta...
import fs from 'node:fs';
import path from 'node:path';
import { bands, doubts, listen } from '../../web/js/ear.js';
import { Engine, NETS, Sound } from '../../web/js/separa.js';

const at = new URL('../../web/assets/ouvido/', import.meta.url), read = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const module = new WebAssembly.Module(read(new URL('motor.wasm', at))), engine = new Engine(module);
for (const k of NETS) engine.load(k, read(new URL(`${k}.net`, at)));
for (const dir of process.argv.slice(2)) {
  const all = new Float32Array(read(`${dir}/mix.f32`)), n = all.length >> 1, left = Float32Array.from({ length: n }, (_, i) => all[2 * i]), right = Float32Array.from({ length: n }, (_, i) => all[2 * i + 1]);
  const mix = Float32Array.from({ length: n >> 1 }, (_, i) => (left[2 * i] + left[2 * i + 1] + right[2 * i] + right[2 * i + 1]) / 4), files = NETS.map(k => `${dir}/faixa_${k}.f32`);
  if (!files.every(f => fs.existsSync(f))) {
    const sound = new Sound(module, left, right), out = NETS.map(() => new Float32Array(n >> 1));
    for (let s = 0; s < sound.count; s++) { const mag = sound.piece(s); sound.give(s, NETS.map(k => engine.run(k, mag)), out); }
    files.forEach((f, i) => fs.writeFileSync(f, out[i]));
  }
  const stems = Object.fromEntries(NETS.map((k, i) => [k, new Float32Array(read(files[i]))])), want = JSON.parse(fs.readFileSync(`${dir}/partes.json`)), parts = Object.keys(want), got = listen(mix, stems, parts), heard = Object.fromEntries(NETS.map(k => [k, bands(stems[k])]));
  for (const part of parts) {
    const notes = got[part]?.notes[3] ?? [], true_ = want[part], near = t => true_.reduce((b, g) => (Math.abs(g[0] - t) <= 60 && (!b || Math.abs(g[0] - t) < Math.abs(b[0] - t)) ? g : b), null), hit = notes.map(x => near(x[0])), long = hit.flatMap((g, i) => (g?.[1] >= 450 ? [notes[i][1]] : []));
    const score = { notes: notes.length, true: true_.length, right: hit.filter(Boolean).length, found: true_.filter(g => notes.some(x => Math.abs(g[0] - x[0]) <= 60)).length, long: long.length, cut: long.filter(v => !v).length };
    if (part === 'guitarra') {                              // o desenho, em 4 trilhas: duplas onde a nota é solta, o rumo da pista, e o riff igual quando volta
      const many = m => (m & m - 1) !== 0, low = m => 31 - Math.clz32(m & -m), form = fs.existsSync(`${dir}/forma.json`) && JSON.parse(fs.readFileSync(`${dir}/forma.json`));
      Object.assign(score, { single: 0, double: 0, pairs: 0, way: 0, again: 0, same: 0, end: 0, own: 0, mine: 0, got: 0 });
      hit.forEach((g, i) => {
        if (!g || g[2].length > 1) return;
        const a = hit[i - 1], m = notes[i][4];
        score.single++; score.double += many(m);
        if (a && a !== g && a[2].length === 1 && g[0] - a[0] <= 700) { score.pairs++; score.way += Math.sign(g[2][0] - a[2][0]) === Math.sign(low(m) - low(notes[i - 1][4])); }
      });
      Object.assign(score, { strums: 0, wide: 0 });
      if (hit.some(g => g?.[2].length > 3)) hit.forEach((g, i) => { if (g?.[2].length > 3) { score.strums++; score.wide += many(notes[i][4]); } });      // violão batido: em dupla ou mais?
      if (form) [...form.form].forEach((c, i) => {          // o fim trocado do riff: as notas são as dele, ou as de sempre?
        if (c !== 'a') return;
        const tail = list => list.map(x => x[0]).filter(t => t >= i * form.ms + form.cut - 30 && t < (i + 1) * form.ms - 30), a = tail(notes), b = tail(true_), hits = (x, y) => x.filter(t => y.some(u => Math.abs(t - u) <= 60)).length;
        score.end += a.length; score.own += hits(a, b); score.mine += b.length; score.got += hits(b, a);
      });
      if (form) for (const c of 'AB') {
        const all = [...form.form].flatMap((f, i) => (f === c ? [notes.filter(x => x[0] >= i * form.ms - 40 && x[0] < (i + 1) * form.ms - 40).map(x => [x[0] - i * form.ms, x[4]])] : []));
        for (const s of all.slice(1)) { score.again += Math.max(all[0].length, s.length); score.same += s.filter(x => all[0].some(y => Math.abs(x[0] - y[0]) <= 50 && x[1] === y[1])).length; }
      }
    }
    const list = part === 'bateria' ? null : doubts(heard[part], NETS.filter(k => k !== part).map(k => heard[k]), heard.bateria).map(d => [d.t * 256 / 22.05, ...d.x]);
    console.log(JSON.stringify({ song: path.basename(dir), part, score, true: true_.map(g => g[0]), doubts: list }));
  }
}
