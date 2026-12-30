// Um som pelo filtro de voz do jogo (web/js/filters.js): node tools/filtro.mjs <posição na lista> <segundos de sobra> <entrada.f32 >saída.f32, mono a 48 kHz. Quem chama é tools/gritos.py.
import { Mask } from '../web/js/filters.js';
import fs from 'node:fs';
const RATE = 48000, [f, tail] = process.argv.slice(2).map(Number), b = fs.readFileSync(0), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), y = new Float32Array(x.length + Math.round(tail * RATE)), m = new Mask(RATE, f);
for (let i = 0; i < y.length; i++) y[i] = m.step(x[i] ?? 0, true);
fs.writeSync(1, Buffer.from(y.buffer));
