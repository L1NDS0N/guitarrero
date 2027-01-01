// O miolo e a silhueta de cada botão da Oficina que o PS1 vende, para tools/ps1_pins.py. Uso: node tools/ps1_pins.mjs '[["xilo",["boi",...]],...]' pasta
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { LANES, Pintor, relief } from '../web/js/pintor.js';

const at = p => new URL(`../${p}`, import.meta.url), T = JSON.parse(fs.readFileSync(at('shared/oficina.json')));
const P = new Pintor((await WebAssembly.instantiate(fs.readFileSync(at('web/assets/oficina/tinta.wasm')))).instance.exports), [sets, out] = [JSON.parse(process.argv[2]), process.argv[3]];
for (const id of new Set(sets.flatMap(s => s[1]))) {
  const b = T.bichos.find(x => x.id === id);
  const raw = execFileSync('python3', ['-c', "import sys; from PIL import Image; i = Image.open(sys.argv[1]).convert('RGBA'); sys.stdout.buffer.write(i.width.to_bytes(4, 'little') + i.tobytes())", at(`web/assets/oficina/${id}.webp`).pathname], { maxBuffer: 1e8 });
  const planes = relief(raw.subarray(4), raw.readUInt32LE(0), b.w, b.h);
  P.use(b, planes);
  fs.writeFileSync(`${out}/${id}.gray`, planes.subarray(3 * b.w * b.h, 4 * b.w * b.h));
  for (const [style, list] of sets) list.forEach((x, i) => {
    if (x === id) for (const [n, c] of [['GEM', LANES[i]], ['GEM_SP', LANES[6]]]) fs.writeFileSync(`${out}/${style}_${n}${i}.rgba`, P.faces(T.estilos.findIndex(e => e.id === style), c)[1].px);
  });
}
