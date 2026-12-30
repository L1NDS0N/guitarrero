// node compara.mjs som.f32 a.bin b.bin ... : quanto cada separação nativa difere da de hoje (wasm), e as notas
import fs from 'node:fs';
const R = process.env.REPO ?? '/home/claude/guitarrero';
const { Engine, NETS, Sound, pour } = await import(`${R}/web/js/separa.js`), { listen } = await import(`${R}/web/js/ear.js`);
const rd = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const [f, ...bins] = process.argv.slice(2), a = new Float32Array(rd(f)), n = a.length >> 1, L = new Float32Array(n), Rr = new Float32Array(n);
for (let i = 0; i < n; i++) { L[i] = a[2 * i]; Rr[i] = a[2 * i + 1]; }
const mod = new WebAssembly.Module(rd(`${R}/web/assets/ouvido/motor.wasm`)), s = new Sound(mod, L, Rr), cache = `${f}.ref`;
let ref = NETS.map(() => new Float32Array(n >> 1));
if (fs.existsSync(cache)) { const all = new Float32Array(rd(cache)); ref = ref.map((_, i) => all.slice(i * (n >> 1), (i + 1) * (n >> 1))); }
else { const e = new Engine(mod); NETS.forEach(k => e.load(k, rd(`${R}/web/assets/ouvido/${k}.net`))); for (let i = 0; i < s.count; i++) { const mag = s.piece(i); s.give(i, NETS.map(q => e.run(q, mag)), ref); } fs.writeFileSync(cache, Buffer.concat(ref.map(x => Buffer.from(x.buffer)))); }
const mix = Float32Array.from({ length: n >> 1 }, (_, i) => (L[2 * i] + L[2 * i + 1] + Rr[2 * i] + Rr[2 * i + 1]) / 4);
const hear = st => listen(mix, Object.fromEntries(NETS.map((q, i) => [q, st[i].slice()])), ['guitarra', 'baixo', 'bateria', 'voz'], 1500), base = hear(ref);
const near = (x, y) => { // por dificuldade: notas com a mesma hora (até 15 ms) e as mesmas pistas
  if (!x || !y) return x === y ? 'igual (sem notas)' : 'UM SEM NOTAS';
  return x.notes.map((p, d) => { const q = y.notes[d]; let j = 0, ok = 0, t = 0; for (const u of p) { while (j < q.length && q[j][0] < u[0] - 15) j++; for (let k = j; k < q.length && q[k][0] <= u[0] + 15; k++) if (Math.abs(q[k][0] - u[0]) <= 15) { t++; if (q[k][1] === u[1]) ok++; break; } } return `${p.length}/${q.length}:${(100 * t / Math.max(p.length, q.length, 1)).toFixed(1)}%,${(100 * ok / Math.max(p.length, q.length, 1)).toFixed(1)}%`; }).join(' ');
};
for (const b of bins) {
  const st = NETS.map(() => new Float32Array(n >> 1)), buf = rd(b); let p = 0, i = 0, at = 0;
  while (p < buf.byteLength) { const k = new DataView(buf).getInt32(p, true); const v = new Float32Array(buf, p + 4, k * 4); st.forEach((d, j) => d.set(v.subarray(j * k, (j + 1) * k), at)); at = s.until(i++); p += 4 + k * 16; }
  const db = NETS.map((_, i) => { let e = 0, g = 0; for (let k = 0; k < ref[i].length; k++) { g += ref[i][k] ** 2; e += (ref[i][k] - st[i][k]) ** 2; } return `${NETS[i]} ${(10 * Math.log10(g / e)).toFixed(1)}`; });
  console.log(f, b, 'sinal/diferença em dB:', db.join(', '));
  const c = hear(st); for (const k in base) console.log('  ', k.padEnd(9), near(base[k], c[k]), JSON.stringify(base[k]) === JSON.stringify(c[k]) ? 'IDÊNTICO' : '');
}
