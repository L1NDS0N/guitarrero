// O separador nativo do Android (#172) dá, nota por nota, o mesmo que o WebAssembly: com qualquer número de núcleos e de trechos por lote, continuando do meio e com alguém jogando. Precisa de clang e javac.
//   node tests/motor_test.mjs [som.f32: 44100 Hz, dois canais intercalados]
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { listen } from '../web/js/ear.js';
import { Engine, NETS, Sound, pour, spans } from '../web/js/separa.js';
import { band } from './ear_test.mjs';

const R = new URL('..', import.meta.url).pathname, D = `${R}build/motor`, P = 'android/src/br/guitarrero', ran = (c, ...a) => execFileSync(c, a, { cwd: R, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const read = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const sum = crypto.createHash('sha256').update(fs.readFileSync(`${R}shared/ouvido/nativo.c`)).update(fs.readFileSync(`${R}android/nativo/motor.c`)).digest('hex');
assert.strictEqual(fs.readFileSync(`${R}android/nativo/nativo.sum`, 'utf8').trim(), sum, 'mudou o motor nativo: rode tools/build_nativo.sh');
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
ran('tools/build_nativo.sh', 'aqui', D);
ran('javac', '-nowarn', '-encoding', 'UTF-8', '-d', D, `${P}/Motor.java`, 'tests/android/br/guitarrero/MotorCheck.java');

let left, right;
if (process.argv[2]) { const a = new Float32Array(read(process.argv[2])); left = a.filter((_, i) => !(i & 1)); right = a.filter((_, i) => i & 1); }
else { const { S } = band(100, 30); left = S.guitarra.map((v, i) => v + S.baixo[i] + S.bateria[i]); right = left.map((v, i) => v * 0.8 + (left[i - 40] ?? 0) * 0.2); }
const n = left.length, mix = Float32Array.from({ length: n >> 1 }, (_, i) => (left[2 * i] + left[2 * i + 1] + right[2 * i] + right[2 * i + 1]) / 4), net = k => `${R}web/assets/ouvido/${k}.net`;
let top = 1;
for (const c of [left, right]) for (const v of c) top = Math.max(top, Math.abs(v));
const pcm = new Int16Array(n * 2), by = 32767 / top;       // como em android/ouvido/pagina.js
for (let i = 0; i < n; i++) { pcm[2 * i] = Math.round(left[i] * by); pcm[2 * i + 1] = Math.round(right[i] * by); }
fs.writeFileSync(`${D}/som`, pcm);

const module = new WebAssembly.Module(read(`${R}web/assets/ouvido/motor.wasm`)), engine = new Engine(module), names = [...NETS, 'teclado'], sound = new Sound(module, left, right), before = names.map(() => new Float32Array(n >> 1));
let t = performance.now();
for (const k of names) engine.load(k, read(net(k)));
for (let s = 0; s < sound.count; s++) { const mag = sound.piece(s); sound.give(s, names.map(k => engine.run(k, mag)), before); }
const was = performance.now() - t;

const run = (name, threads, most, first, how) => ran('java', `-Djava.library.path=${D}`, '-cp', D, 'br.guitarrero.MotorCheck', `${D}/som`, String(1 / by), `${D}/${name}`, String(threads), String(most), String(first), how, ...names.map(net)).trim().split(' ').map(Number);
const [count, one] = run('um', 1, 1, 0, '-'), all = name => Buffer.concat(Array.from({ length: count }, (_, s) => fs.readFileSync(`${D}/${name}.${s}`)));
assert.strictEqual(count, sound.count);
const whole = all('um'), [, four] = run('quatro', 4, 2, 0, '-');
assert(whole.equals(all('quatro')), 'o número de núcleos mudou o som');
run('joga', 3, count, 0, 'joga'); assert(whole.equals(all('joga')), 'com alguém jogando, o som mudou');
run('quatro', 4, 2, 0, 'para');
run('quatro', 3, 2, 0, 'cai');                             // uma thread falhou: as outras não ficam esperando por ela, e o jogo cai logo no WebAssembly
if (count > 1) { fs.copyFileSync(`${D}/um.0`, `${D}/meio.0`); fs.copyFileSync(`${D}/um.0.16`, `${D}/meio.0.16`); run('meio', 2, 2, 1, '-'); }

const { until } = spans(n), after = names.map(() => new Float32Array(n >> 1)), again = after.map(a => a.slice());
for (let s = 0, at = 0; s < count; at = until(s++)) { pour(new Float32Array(read(`${D}/um.${s}`)), after, at); pour(new Float32Array(read(`${D}/meio.${s}`)), again, at); }
let far = 0, loud = 0;
for (const i in names) for (let k = 0; k < n >> 1; k++) { loud = Math.max(loud, Math.abs(before[i][k])); far = Math.max(far, Math.abs(before[i][k] - after[i][k])); assert(Math.abs(again[i][k] - after[i][k]) < 1e-4, 'continuar do meio mudou o som'); }
assert(far < loud * 2e-3, `diferença de ${far}, com o som em ${loud}`);
const hear = stems => listen(mix, Object.fromEntries(names.map((k, i) => [k, stems[i].slice()])), names, 1500);
assert.deepStrictEqual(hear(after), hear(before), 'o motor nativo mudou as notas');
console.log(`  ok   motor nativo: as mesmas notas do WebAssembly, diferença máxima ${(far / loud).toExponential(1)} do som; ${count} trechos, um núcleo: ${Math.round(was)} ms em WebAssembly, ${one} nativo; quatro núcleos: ${four}`);
