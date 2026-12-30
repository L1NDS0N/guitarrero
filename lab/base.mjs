// onde o tempo vai, num núcleo só: node base.mjs som.f32 [motor|rapido]
import fs from 'node:fs';
const R = process.env.REPO ?? '/home/claude/guitarrero';
const { Engine, NETS, Sound } = await import(`${R}/web/js/separa.js`), { listen } = await import(`${R}/web/js/ear.js`);
const rd = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const [f, m = 'rapido', all] = process.argv.slice(2), a = new Float32Array(rd(f)), n = a.length >> 1, L = new Float32Array(n), Rr = new Float32Array(n);
for (let i = 0; i < n; i++) { L[i] = a[2 * i]; Rr[i] = a[2 * i + 1]; }
const mod = new WebAssembly.Module(rd(`${R}/web/assets/ouvido/${m}.wasm`)), e = new Engine(mod), s = new Sound(mod, L, Rr), T = { load: 0, piece: 0, run: 0, give: 0, listen: 0 }, t = (k, g) => { const a = performance.now(), r = g(); T[k] += performance.now() - a; return r; };
t('load', () => NETS.forEach(k => e.load(k, rd(`${R}/web/assets/ouvido/${k}.net`))));
e.run('voz', new Float32Array(2 * 512 * 1024)); e.run('voz', new Float32Array(2 * 512 * 1024));      // o V8 troca o código aos poucos
const out = NETS.map(() => new Float32Array(n >> 1)); let k = 0, best = 1e9;
for (let i = 0; i < s.count; i++) { const mag = t('piece', () => s.piece(i)); const o = NETS.map(q => { const a = performance.now(), r = e.run(q, mag), d = performance.now() - a; T.run += d; best = Math.min(best, d); k++; return r; }); t('give', () => s.give(i, o, out)); }
const mix = Float32Array.from({ length: n >> 1 }, (_, i) => (L[2 * i] + L[2 * i + 1] + Rr[2 * i] + Rr[2 * i + 1]) / 4);
const c = t('listen', () => listen(mix, Object.fromEntries(NETS.map((q, i) => [q, out[i]])), ['guitarra', 'baixo', 'bateria', 'voz'], 1500));
console.log(m, process.arch, `${(n / 44100).toFixed(0)} s, ${s.count} trechos`, Object.fromEntries(Object.entries(T).map(([k, v]) => [k, +(v / 1000).toFixed(2)])), `uma rede: ${(T.run / k).toFixed(0)} ms (melhor ${best.toFixed(0)}), memória das redes ${(e.x.memory.buffer.byteLength / 1e6).toFixed(0)} MB`, Object.values(c).map(x => x?.notes[3].length));
