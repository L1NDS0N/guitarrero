// Gritos do erro e a fala do lobisomem (#187): os arquivos de tools/gritos.py e o sorteio de sound.js. Precisa do ffmpeg.
//   node tests/gritos_test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { scream } from '../web/js/sound.js';
import { FILTERS } from '../web/js/filters.js';

const HZ = 16000, DIR = fileURLToPath(new URL('../web/assets/', import.meta.url));
const read = f => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', `${DIR}${f}.mp3`, '-ac', '1', '-ar', `${HZ}`, '-f', 'f32le', '-'], { maxBuffer: 1 << 26 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const loud = (x, a, z) => { let s = 0; const i = Math.round(a * HZ), j = Math.min(x.length, Math.round(z * HZ)); for (let k = i; k < j; k++) s += x[k] * x[k]; return 10 * Math.log10(s / (j - i) + 1e-10); };
/** O quanto do som está acima de uns 3 kHz: caco de vidro, muito; lobo, quase nada. */
const sharp = (x, a, z) => { let hi = 0, all = 1e-9; for (let k = Math.round(a * HZ) + 1; k < z * HZ; k++) { hi += (x[k] - x[k - 1]) ** 2; all += x[k] ** 2; } return hi / all; };
/** Onde a fala y começa dentro de x, pelo desenho do volume, em s, e o quanto se parecem. */
const find = (x, y) => {
  const env = v => { const o = []; for (let i = 0; i + 80 <= v.length; i += 80) o.push(Math.sqrt(v.subarray(i, i + 80).reduce((s, q) => s + q * q, 0))); return o; }, a = env(x), b = env(y).slice(0, 200), at = [0, -1];
  for (let k = 0; k < 200; k++) { let ab = 0, aa = 0, bb = 0, ma = 0, mb = 0; b.forEach((v, i) => { ma += a[k + i] / b.length; mb += v / b.length; }); b.forEach((v, i) => { ab += (a[k + i] - ma) * (v - mb); aa += (a[k + i] - ma) ** 2; bb += (v - mb) ** 2; }); const c = ab / Math.sqrt(aa * bb); if (c > at[1]) { at[0] = k * 80 / HZ; at[1] = c; } }
  return at;
};
export function check() {
  // O sorteio: os três gritos e cada um em cada filtro; nunca o mesmo duas vezes seguidas, e o sem filtro em metade
  let seed = 5, was = '', plain = 0; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, seen = new Set();
  for (let i = 0; i < 3000; i++) { const s = scream(rnd); assert.notStrictEqual(s.split('-')[0], was.split('-')[0], 'o mesmo grito duas vezes'); seen.add(was = s); if (!s.includes('-')) plain++; }
  assert.deepStrictEqual([...seen].sort(), fs.readdirSync(`${DIR}gritos`).map(f => f.slice(0, -4)).sort(), 'grito sem arquivo, ou arquivo que ninguém sorteia');
  assert(seen.size === 3 * FILTERS.length && plain > 1350 && plain < 1650, `${seen.size} gritos, ${plain} sem filtro`);
  // Todos no volume de sempre, e nenhum vazio
  const base = [...seen].map(s => { const x = read(`gritos/${s}`); return [s, loud(x, 0.05, 1), x.length / HZ]; });
  for (const [s, v, len] of base) assert(Math.abs(v + 27.4) < 2.5 && len > 1 && len < 2, `${s}: ${v.toFixed(1)} dB, ${len.toFixed(2)} s`);
  // O fogo roxo da garrafa: o vidro abre, e a fala e o uivo começam juntos. Tirando a fala, o que sobra embaixo dela é o uivo: ouve-se, e não a cobre
  let from, end;
  for (const [fire, who] of [['roxo', 'lobisomem']]) {
    const x = read(fire), say = read(`taca-${who}`), [near, like] = find(x, say);
    let at = 0, gain = 0, best = 0;
    for (let k = Math.round((near - 0.02) * HZ); k < (near + 0.02) * HZ; k++) { let ab = 0, bb = 0; for (let i = 0; i < say.length; i++) { ab += x[k + i] * say[i]; bb += say[i] ** 2; } if (ab ** 2 / bb > best) { best = ab ** 2 / bb; at = k; gain = ab / bb; } }
    const left = x.slice(at, at + say.length).map((v, i) => v - gain * say[i]), voice = say.map(v => v * gain);
    from = at / HZ; end = from + say.length / HZ;
    assert(sharp(x, 0, 0.05) > 0.5 && sharp(x, end + 0.2, end + 1.5) < 0.2, 'o vidro abre, e o uivo fecha');
    assert(like > 0.7 && at / HZ > 0.05 && at / HZ < 0.3, `a fala começa em ${(at / HZ).toFixed(2)} s, parecida em ${like.toFixed(2)}`);
    for (let t = 0.1; t < 0.94; t += 0.2) { const v = loud(voice, t, t + 0.3), h = loud(left, t, t + 0.3); assert(h > -34 && v - h > 3, `aos ${t.toFixed(1)} s da fala: voz ${v.toFixed(0)} dB, uivo ${h.toFixed(0)} dB`); }
    for (let t = 0; t < end + 2; t += 0.02) assert(loud(x, t, t + 0.06) > -36, `buraco em ${t.toFixed(2)} s: ${loud(x, t, t + 0.06).toFixed(0)} dB`);
  }
  // Os outros: a fala começa logo, o barulho daquele fogo a acompanha sem cobri-la, e segue depois dela
  const said = read('taca');
  for (const [f, soon, late] of [['taca-saci', 0.25, 0.45], ['taca-et', 0.15, 0.4], ['azul', 0.05, 0.3]]) {
    const x = read(f), [at, like] = find(x, said), talk = loud(x, at, at + 1.1), rest = loud(x, at + 1.5, at + 2.2);
    assert(like > 0.5 && at >= soon && at <= late, `${f}: a fala começa em ${at.toFixed(2)} s, parecida em ${like.toFixed(2)}`);
    assert(talk - rest > 3 && talk - rest < 12, `${f}: fala ${talk.toFixed(0)} dB, barulho depois dela ${rest.toFixed(0)} dB`);
  }
  assert(sharp(read('azul'), 0, 0.05) > 0.5, 'no azul, o vidro abre');
  return { n: seen.size, at: from, end };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) { const { n, at, end } = check(); console.log(`  ok   gritos: ${n} sons no mesmo volume, sem repetir; cada fogo com a sua voz e o seu barulho; no roxo, vidro, e a fala com o uivo de ${at.toFixed(2)} a ${end.toFixed(2)} s`); }
