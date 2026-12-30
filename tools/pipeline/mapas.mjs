// Mede os mapas dos dois geradores na mesma música, para mapas.py. Uma linha de JSON por pasta.
//   node mapas.mjs pasta...     cada pasta tem mix.f32 (estéreo, 44100 Hz) e, se houver resposta, partes.json (como em ear_fit.py); as faixas ficam guardadas nela
import fs from 'node:fs';
import path from 'node:path';
import { bands, listen, power } from '../../web/js/ear.js';
import { Engine, NETS, Sound } from '../../web/js/separa.js';

const at = new URL('../../web/assets/ouvido/', import.meta.url), read = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, wave = f => new Float32Array(read(f));
const FPS = 22050 / 256, NEAR = 60, many = m => (m & m - 1) !== 0, low = m => 31 - Math.clz32(m & -m), pct = (a, b) => (b ? Math.round(100 * a / b) : null);
let engine, module;
function split(dir) {                                       // separa uma vez só
  const files = NETS.map(k => `${dir}/faixa_${k}.f32`);
  if (![...files, `${dir}/mono.f32`].every(f => fs.existsSync(f))) {
    if (!engine) { module = new WebAssembly.Module(read(new URL('rapido.wasm', at))); engine = new Engine(module); for (const k of NETS) engine.load(k, read(new URL(`${k}.net`, at))); }
    const all = wave(`${dir}/mix.f32`), n = all.length >> 1, left = Float32Array.from({ length: n }, (_, i) => all[2 * i]), right = Float32Array.from({ length: n }, (_, i) => all[2 * i + 1]);
    const sound = new Sound(module, left, right), out = NETS.map(() => new Float32Array(n >> 1));
    for (let s = 0; s < sound.count; s++) { const mag = sound.piece(s); sound.give(s, NETS.map(k => engine.run(k, mag)), out); }
    files.forEach((f, i) => fs.writeFileSync(f, out[i]));
    fs.writeFileSync(`${dir}/mono.f32`, Float32Array.from({ length: n >> 1 }, (_, i) => (left[2 * i] + left[2 * i + 1] + right[2 * i] + right[2 * i + 1]) / 4));
  }
  return [wave(`${dir}/mono.f32`), Object.fromEntries(NETS.map((k, i) => [k, wave(files[i])]))];
}
/** Uma dificuldade de um mapa, em 4 trilhas. hits: as batidas fortes da banda, em ms; full: os trechos cheios; want: a resposta, se houver. */
function measure(notes, { hits, full, end, want, form }) {
  const s = end / 1000, within = t => full.some(([a, z]) => t >= a && t < z), loud = full.reduce((n, [a, z]) => n + Math.min(end, z) - a, 0) / 1000, hot = notes.filter(n => within(n[0])), calm = notes.length - hot.length, near = t => notes.some(n => Math.abs(n[0] - t) <= NEAR);
  const last = hits.filter(t => t > end - 4000), out = {
    notas: notes.length, porSegundo: notes.length / s, cheio: loud > 8 ? hot.length / loud : null, resto: s - loud > 8 ? calm / (s - loud) : null,
    duplas: pct(notes.filter(n => many(n[4])).length, notes.length), duplasNoCheio: pct(hot.filter(n => many(n[4])).length, hot.length), longas: pct(notes.filter(n => n[1]).length, notes.length), segurando: pct(notes.reduce((a, n) => a + n[1], 0), end), maior: Math.max(0, ...notes.map(n => n[1])),
    fortes: pct(hits.filter(near).length, hits.length), fim: last.length ? pct(last.filter(near).length, last.length) : null,
    // dois polegares: o mesmo tendo de pular de um botão para o outro em menos de 170 ms
    aperto: pct(notes.filter((n, i) => i && n[0] - notes[i - 1][0] < 170 && !many(n[4]) && !many(notes[i - 1][4]) && n[4] !== notes[i - 1][4] && (n[4] < 4) === (notes[i - 1][4] < 4)).length, notes.length),
  };
  if (want) {
    const hit = notes.map(n => want.reduce((b, g) => (Math.abs(g[0] - n[0]) <= NEAR && (!b || Math.abs(g[0] - n[0]) < Math.abs(b[0] - n[0])) ? g : b), null));
    let pairs = 0, way = 0, again = 0, same = 0;
    hit.forEach((g, i) => { const a = hit[i - 1]; if (g && a && a !== g && g[2].length === 1 && a[2].length === 1 && g[0] - a[0] <= 700) { pairs++; way += Math.sign(g[2][0] - a[2][0]) === Math.sign(low(notes[i][4]) - low(notes[i - 1][4])); } });
    if (form) for (const c of 'AB') {
      const all = [...form.form].flatMap((f, i) => (f === c ? [notes.filter(x => x[0] >= i * form.ms - 40 && x[0] < (i + 1) * form.ms - 40).map(x => [x[0] - i * form.ms, x[4]])] : []));
      for (const s of all.slice(1)) { again += Math.max(all[0].length, s.length); same += s.filter(x => all[0].some(y => Math.abs(x[0] - y[0]) <= 50 && x[1] === y[1])).length; }
    }
    const long = hit.flatMap((g, i) => (g?.[1] >= 700 ? [notes[i][1]] : []));
    Object.assign(out, { certas: pct(hit.filter(Boolean).length, notes.length), acha: pct(want.filter(g => near(g[0])).length, want.length), rumo: pct(way, pairs), volta: pct(same, again), longaCerta: pct(long.filter(v => v).length, long.length), duplaEmSolta: pct(hit.filter((g, i) => g?.[2].length === 1 && many(notes[i][4])).length, hit.filter(g => g?.[2].length === 1).length), duplaEmAcorde: pct(hit.filter((g, i) => g?.[2].length > 1 && many(notes[i][4])).length, hit.filter(g => g?.[2].length > 1).length) });
  }
  return out;
}
for (const dir of process.argv.slice(2)) {
  const [mix, stems] = split(dir), json = f => (fs.existsSync(`${dir}/${f}`) ? JSON.parse(fs.readFileSync(`${dir}/${f}`)) : null), want = json('partes.json')?.guitarra, form = json('forma.json'), parts = ['guitarra', 'baixo'], out = { song: path.basename(dir) }, maps = {};
  for (const [name, maker] of [['hoje', undefined], ['ia', 2]]) { const t = performance.now(); maps[name] = listen(mix, stems, parts, 0, undefined, null, null, null, maker && { guitarra: maker, baixo: maker }); out[`${name}_ms`] = Math.round(performance.now() - t); }
  const c = maps.hoje.guitarra;
  if (!c || !maps.ia.guitarra) { console.log(JSON.stringify({ ...out, nada: true })); continue; }
  // as batidas fortes: ataques da banda inteira, bem acima do costume em volta
  const heard = Object.fromEntries(NETS.map(k => [k, bands(stems[k])])), { hits: f, climax } = power(heard, c.beats), hits = [], force = heard.guitarra.all;
  for (let t = 4; t < f.length - 4; t++) { let top = true, usual = 0; for (let k = t - 8; k <= t + 8; k++) if (f[k] > f[t]) top = false; if (!top) continue; for (let k = Math.max(0, t - 170); k < t + 170; k++) usual += (f[k] || 0) / 340; if (f[t] > 3.2 * usual && force[Math.min(force.length - 1, t + 6)] > 0.12 * heard.guitarra.loud) hits.push(t * 1000 / FPS); }
  const end = mix.length / 22.05, full = climax.map(([a, b]) => [c.beats[a], c.beats[b] ?? end]);
  for (const name of ['hoje', 'ia']) { out[name] = maps[name].guitarra.notes.map(n => measure(n, { hits, full, end, want, form })); fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(maps[name].guitarra)); }
  out.baixo = Object.fromEntries(['hoje', 'ia'].map(n => [n, maps[n].baixo?.notes.map(x => x.length)]));
  console.log(JSON.stringify(out));
}
