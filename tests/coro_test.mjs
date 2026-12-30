// A segunda voz (web/js/coro.js) sem navegador: as notas escolhidas, o tom que sai, os estalos e o volume.
// Grava as contas para o Android conferir as dele (tests/android_test.sh): node tests/coro_test.mjs [arquivo.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { Choir, LOUD, second, tones } from '../web/js/coro.js';

const RATE = 24000, TAU = 2 * Math.PI;
/** Alguém cantando: harmônicos com o corpo de uma voz, e vibrato. */
const voice = (note, sec, rate = RATE, shake = 0.35) => { let p = 0; return Float64Array.from({ length: sec * rate }, (_, i) => { const t = i / rate, f = 440 * 2 ** ((note + shake * Math.sin(TAU * 5.4 * t) - 69) / 12); p += f / rate; let s = 0; for (let h = 1; h * f < 5000; h++) s += Math.sin(TAU * h * p + h) / h * (0.3 + Math.exp(-(((h * f - 600) / 300) ** 2)) + 0.7 * Math.exp(-(((h * f - 1500) / 400) ** 2))); return 0.15 * s * Math.min(1, t / 0.03); }); };
const loud = (y, a, b) => { let s = 0; for (let i = Math.round(a * RATE); i < b * RATE; i++) s += y[i] ** 2; return Math.sqrt(s / ((b - a) * RATE)); }, dB = (a, b) => 20 * Math.log10(a / b);
const height = (y, at, near) => {                           // em semitons, a partir de near, pelos quatro primeiros harmônicos
  let best = -1, got = 0; const n = 0.2 * RATE, a = Math.round(at * RATE);
  for (let c = -7; c <= 7; c += 0.05) {
    const f = 440 * 2 ** ((near + c - 69) / 12); let p = 0;
    for (let h = 1; h <= 4; h++) { let re = 0, im = 0; for (let i = 0; i < n; i += 2) { const w = 0.5 - 0.5 * Math.cos(TAU * i / n), v = y[a + i] * w; re += v * Math.cos(TAU * h * f * i / RATE); im += v * Math.sin(TAU * h * f * i / RATE); } p += Math.hypot(re, im) / h; }
    if (p > best) { best = p; got = c; }
  }
  return got;
};
const jump = (y, a, b) => { let m = 0; for (let i = Math.round(a * RATE); i < b * RATE; i++) m = Math.max(m, Math.abs(y[i] - 2 * y[i - 1] + y[i - 2])); return m; };

/* as notas: em dó maior, terças do acorde; no trecho falado, nada; voz aguda, por baixo */
assert.deepStrictEqual([tones('Am'), tones('F#7'), tones('Bb5'), tones('?')], [[9, 0, 4], [6, 10, 1, 4], [10, 5], []]);
const chords = [[0, 'C'], [2000, 'F'], [4000, 'G'], [6000, 'Am']], tune = [[0, 900, 60], [1000, 900, 64], [2000, 900, 65], [3000, 900, 0], [4000, 900, 67], [5000, 900, 62], [6000, 900, 69]];
assert.deepStrictEqual(second(tune, chords), [4, 3, 4, 0, 4, 5, 3]);
assert(second(tune.map(([a, b, t]) => [a, b, t && t + 12]), chords).every((v, i) => (tune[i][2] ? v < 0 && v >= -5 : v === 0)));
assert.deepStrictEqual(second([], []), []); assert(second(tune, []).every((v, i) => !!v === !!tune[i][2]), 'sem acorde, vale a escala');
let off = 0, all = 0;
for (let k = 0; k < 12; k++) { const t = tune.map(([a, b, v]) => [a, b, v && v + k - 6]), names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], up = (n, m = '') => names[(names.indexOf(n) + k + 6) % 12] + m, c = [[0, up('C')], [2000, up('F')], [4000, up('G')], [6000, up('A', 'm')]]; second(t, c).forEach((v, i) => { all++; if (v !== second(tune, chords)[i]) off++; }); }
assert.strictEqual(off, 0, `${off} de ${all} mudam com o tom da música`);

/* o som */
const said = [], out = { rate: RATE, runs: [] };
for (const note of [45, 52, 57, 64, 69, 74]) for (const semi of [3, 4, 5, -3, -4, -5]) {
  const x = voice(note, 2.2), c = new Choir(RATE), y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) { if (i === 0.5 * RATE) c.set(semi); if (i === 1.5 * RATE) c.set(0); y[i] = c.step(x[i]); }
  const at = `${semi} semitons a partir de ${note}`, got = height(y, 0.9, note), level = dB(loud(y, 0.7, 1.4), loud(x, 0.7, 1.4) * LOUD), crack = jump(y, 0.5, 1.9) / jump(x, 0.5, 1.9);
  assert(Math.abs(got - semi) < 0.3, `${at}: saiu ${got.toFixed(2)}`); assert(level > -2.5 && level < 1.5, `${at}: ${level.toFixed(1)} dB`);
  assert(crack < 2.2, `${at}: estala ${crack.toFixed(1)}`); said.push([Math.abs(got - semi), Math.abs(level), crack]);
  for (let i = 0; i < y.length; i++) if (i < 0.5 * RATE || i > 1.82 * RATE) assert(y[i] === 0, `${at}: soou calada`);
  if (note % 2 === 0 || semi === 4) out.runs.push({ note, semi, sum: [...Array(22).keys()].map(k => +y.slice(k * 2400, k * 2400 + 2400).reduce((s, v) => s + Math.abs(v), 0).toFixed(6)) });
}
{ // trocar de nota no meio não estala, e o silêncio da faixa é silêncio
  const x = Float64Array.from([...voice(60, 0.8, RATE, 0), ...voice(64, 0.8, RATE, 0)]), c = new Choir(RATE), y = x.map((v, i) => { if (i === 0) c.set(4); if (i === 0.8 * RATE) c.set(3); return c.step(v); });
  assert(Math.abs(height(y, 1.1, 64) - 3) < 0.3); assert(jump(y, 0.1, 1.6) / jump(x, 0.1, 1.6) < 2.2);
  const none = new Choir(RATE); none.set(3); for (let i = 0; i < RATE; i++) assert.strictEqual(none.step(0), 0);
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ ...out, tune, chords, second: second(tune, chords), high: second(tune.map(([a, b, t]) => [a, b, t && t + 12]), chords), free: second(tune, []) }));
const worst = k => Math.max(...said.map(v => v[k]));
{ const c = new Choir(48000), x = voice(60, 4, 48000), t = performance.now(); c.set(4); for (const v of x) c.step(v); console.log(`  ok   segunda voz: terças do acorde nos 12 tons; ${said.length} vozes a menos de ${worst(0).toFixed(2)} semitom e ${worst(1).toFixed(1)} dB, sem estalo (${worst(2).toFixed(1)}); ${((performance.now() - t) / 40).toFixed(1)}% de um núcleo`); }
