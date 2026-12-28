// Afinar a voz (#76): vozes de mentira, com nota e hora conhecidas, na web, e o roteiro que Pitch.java e Lag.java repetem.
//   node tests/pitch_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Pitch, Trail, advice, hzOf, name, noteOf, off, tone } from '../web/js/pitch.js';
import { Lag, clicks, LENGTH } from '../web/js/lag.js';

let seed = 76;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, runs = [], lags = [];
const TIMBRE = { cheia: { tilt: 1 }, 'com pouco grave': { tilt: 1, first: 0.15 }, aberta: { tilt: 0.5 }, flauteada: { tilt: 2 }, soprada: { tilt: 1, breath: 0.5 }, baixinha: { tilt: 1, amp: 0.012 }, 'com vibrato': { tilt: 1, vib: 0.6 } };

/** Garganta de mentira: a corda vocal com 20 harmônicos, tremor e sopro. note(ms) diz a nota, NaN é calada. */
export function sing(rate, ms, note, { tilt = 1, first = 1, breath = 0, amp = 0.2, vib = 0 } = {}) {
  const o = new Float32Array(Math.floor(rate * ms / 1000)), w = Array.from({ length: 20 }, (_, h) => (h ? 1 : first) / (h + 1) ** tilt), loud = Math.sqrt(w.reduce((a, v) => a + v * v / 2, 0));
  let ph = 0, open = 0, last = 60;
  for (let i = 0; i < o.length; i++) {
    const t = i * 1000 / rate, n = note(t);
    open += ((Number.isNaN(n) ? 0 : 1) - open) * 600 / rate;      // a voz não abre nem fecha de estalo
    if (!Number.isNaN(n)) last = n;
    if (open < 1e-4) continue;
    const f = hzOf(last + vib * Math.sin(2 * Math.PI * 5.5 * t / 1000));
    ph += 2 * Math.PI * f / rate;
    let s = 0;
    for (let h = 1; h <= 20 && h * f < rate / 2; h++) s += w[h - 1] * Math.sin(h * ph);
    o[i] = amp * open * (s / loud + breath * (rnd() * 2 - 1));
  }
  return o;
}
const mix = (...l) => l[0].map((v, i) => l.reduce((s, x) => s + x[i], 0));
export const pcm = x => Int16Array.from(x, v => Math.max(-32768, Math.min(32767, Math.round(v * 32768))));      // como o microfone entrega
export const pack = s => Buffer.from(s.buffer, s.byteOffset, s.byteLength).toString('base64');

function hear(rate, x, keep = false) {
  const s = pcm(x), f = Float32Array.from(s, v => v / 32768), p = new Pitch(rate), l = [];
  for (let i = 0; i < f.length; i += 441) p.feed(f.subarray(i, i + 441), Math.min(441, f.length - i), (ms, note, db) => l.push([ms, note, db]));
  if (keep) runs.push({ rate, pcm: pack(s), want: l.map(([ms, n, db]) => [ms, Number.isNaN(n) ? -1 : n, db]) });
  return l;
}
function score(l, note, from = 80) {
  let right = 0, wrong = 0, worst = 0;
  l = l.filter(([t]) => t >= from);
  for (const [t, n] of l) { if (Number.isNaN(n)) continue; const d = Math.abs(n - note(t)); if (d <= 0.5) { right++; worst = Math.max(worst, d); } else wrong++; }
  return { right: right / l.length, wrong: wrong / l.length, cents: worst * 100 };
}
/** Aparelho de mentira: o que sai em ms de música volta late ms depois, com o eco da sala e barulho. O relógio é lido aos trancos. */
function echo(rate, late, { gain = 0.1, noise = 0.02, wall = 0.5 } = {}) {
  const src = clicks(48000), n = Math.floor(rate * (LENGTH + 800) / 1000), o = new Float32Array(n), at = ms => src[Math.round(ms * 48)] ?? 0;
  for (let i = 0, hum = 0; i < n; i++) { const ms = i * 1000 / rate - late; hum += 0.01 * (rnd() * 2 - 1 - hum); o[i] = gain * (at(ms) + wall * at(ms - 8) + wall * 0.7 * at(ms - 21)) + noise * ((rnd() * 2 - 1) * 0.5 + hum * 6); }
  return o;
}
function measure(rate, x) {
  const s = pcm(x), f = Float32Array.from(s, v => v / 32768), lag = new Lag(rate), at = [];
  for (let i = 0; i < f.length; i += 441) { const n = Math.min(441, f.length - i); at.push((i + n) * 1000 / rate + rnd() * 6 - 3); lag.add(f.subarray(i, i + n), n, at.at(-1)); }
  const got = lag.result();
  lags.push({ rate, pcm: pack(s), at, want: got });
  return got;
}

export function check() {
  const say = [];
  // Nota: de voz grave (68 Hz) a aguda (1047 Hz), em sete jeitos de cantar e nas taxas que os aparelhos usam
  let worst = 0, all = 0, right = 0;
  for (const rate of [48000, 44100, 16000]) for (const [k, how] of Object.entries(TIMBRE)) for (let n = 37; n <= (how.first ? 72 : 84); n += 3.9) {      // voz aguda não perde o primeiro harmônico
    const l = hear(rate, sing(rate, 500, () => n, how), rate === 44100 && Math.floor(n) % 9 === 0), r = score(l, t => n + (how.vib ?? 0) * Math.sin(2 * Math.PI * 5.5 * t / 1000));
    all++; right += r.right; worst = Math.max(worst, r.cents);
    assert(r.right > 0.93 && r.cents < 35, `voz ${k}, nota ${n.toFixed(1)}, ${rate}: ${JSON.stringify(r)}`);
  }
  say.push(`nota certa em ${(right / all * 100).toFixed(1)}% das leituras, erro máximo de ${worst.toFixed(0)} centésimos`);
  // Escorregar de uma oitava à outra acompanha
  const slide = t => 48 + 24 * Math.min(1, t / 1500);
  assert(score(hear(44100, sing(44100, 1600, slide), true), slide).right > 0.97, 'escorregar');
  // Barulho e silêncio não são nota
  for (const [k, f] of Object.entries({ silencio: () => 0, chiado: () => 0.3 * (rnd() * 2 - 1), fraquinho: i => 0.002 * Math.sin(i / 30), ventilador: (() => { let a = 0; return () => 4 * (a += 0.01 * (rnd() * 2 - 1 - a)); })(), palmas: i => (i % 14700 < 500 ? 0.8 * (rnd() * 2 - 1) * Math.exp(-(i % 14700) / 120) : 0) })) {
    const l = hear(44100, Float32Array.from({ length: 44100 * 20 }, (_, i) => f(i))), bad = l.filter(x => !Number.isNaN(x[1])).length;
    assert(bad / l.length < 0.002, `${k} virou nota ${bad} vezes em ${l.length}`);
  }
  hear(44100, Float32Array.from({ length: 22050 }, () => 0.3 * (rnd() * 2 - 1)), true);
  // Música por baixo (três notas juntas): quanto ela pode vazar para o microfone
  for (const [db, least] of [[-20, 0.99], [-12, 0.97], [-6, 0]]) {
    let ok = 0, no = 0, c = 0;
    for (let n = 41; n < 80; n += 3.3) {
      const gain = 0.15 * 10 ** (db / 20) / Math.sqrt(3), x = mix(sing(44100, 600, () => n, { amp: 0.15 }), ...[45, 57, 64].map(m => sing(44100, 600, () => m, { amp: gain, tilt: 0.8 }))), r = score(hear(44100, x, c === 4), () => n);
      ok += r.right; no += r.wrong; c++;
    }
    assert(ok / c >= least, `música a ${db} dB: ${ok / c}`);
    say.push(`com música ${-db} dB abaixo da voz, ${(ok / c * 100).toFixed(0)}% certas e ${(no / c * 100).toFixed(0)}% erradas`);
  }
  // Atraso: medido pelos estalos, e o instante da nota cantada com esse mesmo atraso
  const starts = [], miss = [];
  for (const [late, o, rate = 44100] of [[35, {}], [180, {}, 48000], [180, { noise: 0.06 }], [333.4, { gain: 0.04 }], [640, { gain: 0.06, noise: 0.03 }], [790, { wall: 0.9 }], [-20, {}]]) {
    const got = measure(rate, echo(rate, late, o));
    assert(got !== null && Math.abs(got - late) <= 4, `atraso de ${late}: ${got}`);
    miss.push(Math.abs(got - late));
    if (late < 0) continue;
    const tune = [[300, 57], [900, 60], [1500, 64], [2100, 52.2], [2700, 69]], note = t => { const n = tune.find(([at]) => t - late >= at && t - late < at + 420); return n ? n[1] : NaN; };
    const l = hear(rate, sing(rate, 3600 + late, note, { vib: 0.3, breath: 0.1 }));
    for (const [at, n] of tune) { const i = l.findIndex(([ms, v]) => ms - got > at - 110 && !Number.isNaN(v)); assert(Math.abs(l[i + 10][1] - n) < 0.5, `nota ${n} em ${at}`); starts.push(l[i][0] - got - at); }
  }
  starts.sort((a, b) => a - b);
  assert(starts[0] > -10 && starts.at(-1) < 45, `instantes: ${starts}`);
  say.push(`atraso medido com até ${Math.max(...miss).toFixed(0)} ms de erro; começo da nota achado de ${starts[0].toFixed(0)} a ${starts.at(-1).toFixed(0)} ms depois do certo (meio: ${starts[starts.length >> 1].toFixed(0)})`);
  // Sem ouvir os estalos, não inventa
  for (const o of [{ gain: 0 }, { gain: 0, noise: 0.3 }, { gain: 0.001, noise: 0.1 }]) assert.strictEqual(measure(44100, echo(44100, 200, o)), null, 'inventou um atraso');
  assert.strictEqual(new Lag(44100).result(), null);
  const talk = sing(44100, 7600, t => (t % 700 < 450 ? 50 + 6 * Math.sin(t / 90) : NaN), { breath: 0.3 });
  assert.strictEqual(measure(44100, talk), null, 'conversa virou estalo');
  // Nomes e recados
  assert.deepStrictEqual([57, 60, 61.4, 70.6, 71.6, -1].map(name), ['Lá', 'Dó', 'Dó#', 'Si', 'Dó', 'Si']);
  assert.deepStrictEqual([[69, 57], [58, 69], [45.5, 69], [63, 57], [62.9, 57]].map(([n, t]) => Math.round(off(n, t) * 10) / 10), [0, 1, 0.5, -6, 5.9]);
  assert.deepStrictEqual([0.4, -0.7, 1.2, -1.6, 5].map(advice), ['Na nota!', 'Suba um pouco', 'Desça um pouco', 'Suba 2 semitons', 'Desça 5 semitons']);
  assert(Math.abs(noteOf(440) - 69) < 1e-9 && Math.abs(hzOf(60) - 261.6256) < 1e-3);
  const own = score(hear(44100, tone(44100, 64)), () => 64); assert(own.right > 0.9, 'a nota de amostra é a do nome');
  const t = new Trail(); for (let i = 0; i < 700; i++) t.push(i * 10, i % 5 ? 60 + i / 1000 : NaN); assert(t.dots.length === 601 && name(t.now()) === 'Dó#'); for (let i = 700; i < 710; i++) t.push(i * 10, NaN); assert(Number.isNaN(t.now()));
  const x = sing(48000, 10000, () => 60), p = new Pitch(48000); let n = 0; const from = performance.now(); p.feed(x, x.length, () => n++);
  say.push(`${((performance.now() - from) / n * 1000).toFixed(0)} µs por leitura, 100 por segundo`);
  return say.join('; ');
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const text = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ runs, lags: [1, 3, 4, 8].map(i => lags[i]) }));
  console.log(`  ok   afinar a voz: ${text}`);
}
