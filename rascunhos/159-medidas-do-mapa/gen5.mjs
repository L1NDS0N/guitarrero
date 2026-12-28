// gen5.mjs MODO JSDIR SAIDA pasta...   MODO: sep (separado) | mix (sem separar)
import fs from 'node:fs'; import path from 'node:path';
const [mode, js, out, ...dirs] = process.argv.slice(2), R = path.resolve(js);
const T = await import(`${R}/transcribe.js`), E = mode === 'sep' ? await import(`${R}/ear.js`) : null;
const read = f => { const b = fs.readFileSync(f); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
for (const d of dirs) {
  const mix = read(`${d}/mono.f32`);
  let c;
  if (mode === 'mix') c = await T.transcribe(mix, 0, () => {});
  else { const stems = Object.fromEntries(['voz', 'bateria', 'baixo', 'guitarra'].map(k => [k, read(`${d}/faixa_${k}.f32`)])); const want = (process.env.PARTS || 'guitarra,baixo').split(','); const r = E.listen(mix, stems, want, 0); for (const k of want) if (k !== 'guitarra') fs.writeFileSync(`${d}/${out}.${k}.json`, JSON.stringify(r[k])); c = r.guitarra; }
  fs.writeFileSync(`${d}/${out}.json`, JSON.stringify(c));
}
