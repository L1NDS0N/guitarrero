// Filtros de voz (web/js/filters.js) sem navegador: tom, volume, atraso, eco que acaba e custo, com o código que vai no jogo.
// Tabela: node tests/filters_test.mjs. Com -, lê a voz da entrada (f32, 48 kHz), sem precisar do ffmpeg. Com uma pasta, grava nela uma amostra de cada filtro, a partir da voz da casa (assets/sfx/go.mp3).
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FILTERS, Mask } from '../web/js/filters.js';

const HOUSE = fileURLToPath(new URL('../assets/sfx/go.mp3', import.meta.url));
// Quanto o tom muda e a folga: a Alma penada treme e o Boitatá ondula, de propósito
const TONE = { normal: 1, lobisomem: 0.66, saci: 1.5, papagaio: 1.32, alma: 1, et: 1.12, boitata: 0.8, radio: 1 }, SLACK = { alma: 0.03, boitata: 0.06 };
const db = (a, s = 0, e = a.length) => { let q = 0; for (let i = s; i < e; i++) q += a[i] * a[i]; return 10 * Math.log10(q / (e - s) + 1e-12); };

export function speech(rate) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', HOUSE, '-ac', '1', '-ar', rate, '-f', 'f32le', '-']);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}
/** O som inteiro pelo filtro, com a porta aberta enquanto há fala e a sobra do eco no fim. */
export function through(f, x, rate, tail = 0) {
  const m = new Mask(rate, f), o = new Float32Array(x.length + Math.round(tail * rate));
  for (let i = 0; i < o.length; i++) o[i] = m.step(x[i] ?? 0, i < x.length);
  return o;
}
/** Frequência mais forte entre a e b, em Hz. */
export function pitch(o, rate, a, b, from = 0) {
  const n = Math.min(o.length - from, rate);
  let best = 0, at = 0;
  for (let hz = a; hz <= b; hz += 1) {
    const k = 2 * Math.cos(2 * Math.PI * hz / rate);
    let p = 0, q = 0;
    for (let i = 0; i < n; i++) { const s = o[from + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)) + k * p - q; q = p; p = s; }
    const e = p * p + q * q - k * p * q;
    if (e > best) { best = e; at = hz; }
  }
  return at;
}
/** Atraso, em ms, que melhor encaixa o volume de um som no do outro, de 1 em 1 ms. */
export function lag(x, o, rate, most = 80) {
  const env = a => { const s = Math.round(rate / 1000), r = []; for (let i = 0; i + s <= a.length; i += s) r.push(Math.sqrt(10 ** (db(a, i, i + s) / 10))); return r.map((_, i) => { let t = 0; for (let k = -6; k <= 6; k++) t += r[i + k] ?? 0; return t / 13; }); };
  const a = env(x), b = env(o), ma = a.reduce((s, v) => s + v, 0) / a.length;
  let best = -1e9, at = 0;
  for (let d = 0; d <= most; d++) {
    let s = 0, q = 0;
    for (let i = 0; i + d < b.length && i < a.length; i++) { s += (a[i] - ma) * b[i + d]; q += b[i + d] ** 2; }
    s /= Math.sqrt(q);
    if (s > best) { best = s; at = d; }
  }
  return at;
}
const loud = file => +/I:\s+(-?[\d.]+) LUFS/.exec(spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128', '-f', 'null', '-']).stderr.toString().split('Summary')[1])[1];

export function check({ dir, voice = speech(48000) } = {}) {
  const rows = [], RATE = 48000;
  for (const [f, { id, tail, name }] of FILTERS.entries()) {
    const row = { filtro: name };
    for (const rate of [48000, 44100, 16000]) {              // 16000: fone Bluetooth em chamada
      const x = Float32Array.from({ length: rate * 2 }, (_, i) => 0.1 * Math.sin(2 * Math.PI * 300 * i / rate)), hz = pitch(through(f, x, rate), rate, 120, 700, rate / 2), want = 300 * TONE[id];
      assert(Math.abs(hz / want - 1) < (SLACK[id] ?? 0.015), `${id}: 300 Hz virou ${hz} a ${rate}, esperava ${want}`);
      if (rate === RATE) row['300 Hz vira'] = hz;
    }
    // Volume: fala baixa, normal e alta, contra a voz sem filtro
    for (const k of [0.1, 1, 4]) {
      const x = voice.map(v => v * k), d = db(through(f, x, RATE)) - db(x);
      assert(Math.abs(d) <= 3, `${id}: ${d.toFixed(1)} dB com a fala a ${20 * Math.log10(k)} dB`);
      if (k === 1) row['volume dB'] = +d.toFixed(1);
    }
    const t0 = performance.now(), all = through(f, voice, RATE, tail + 0.5);
    row['CPU %'] = +((performance.now() - t0) / (all.length / RATE) / 10).toFixed(1);
    assert(all.every(v => Math.abs(v) < 1), `${id}: estourou`);
    // Atraso: na média, pela fala; no pior caso, pelo primeiro som que sai depois de um silêncio, em vários instantes
    row['atraso ms'] = lag(voice, all.subarray(0, voice.length), RATE);
    let worst = 0;
    for (let s = 0; s < 40; s++) {
      const m = new Mask(RATE, f), on = 6000 + s * 137, amp = 0.2;
      let first = -1, e = 0;
      for (let i = 0; i < on + 5000 && first < 0; i++) {
        const y = m.step(i < on ? 1e-5 * Math.sin(i / 20) : amp * Math.sin(2 * Math.PI * 140 * (i - on) / RATE), true);
        if (i >= on && (e = Math.max(e, Math.abs(y))) > amp * 0.1) first = i;
      }
      worst = Math.max(worst, (first - on) * 1000 / RATE);
    }
    row['pior ms'] = +worst.toFixed(1);
    assert(row['atraso ms'] <= 18 && worst <= 18, `${id}: atraso de ${row['atraso ms']} ms, pior ${worst.toFixed(1)}`);         // sobram 22 dos 40 para o navegador
    if (id === 'radio') {                                     // fundo e abafado: de dois sons iguais, o de 3 kHz sai pelo menos 15 dB abaixo do de 420 Hz
      const o = through(f, Float32Array.from({ length: RATE * 2 }, (_, i) => 0.05 * (Math.sin(2 * Math.PI * 420 * i / RATE) + Math.sin(2 * Math.PI * 3000 * i / RATE))), RATE);
      const at = hz => { let c = 0, s = 0; for (let i = RATE / 2; i < o.length; i++) { const w = 2 * Math.PI * hz * i / RATE; c += o[i] * Math.cos(w); s += o[i] * Math.sin(w); } return 20 * Math.log10(Math.hypot(c, s)); }, deep = at(420) - at(3000);
      assert(deep >= 15, `radio: agudo só ${deep.toFixed(1)} dB abaixo do grave`);
    }
    // Fechou a porta: nada passa além do eco, que acaba no tempo dito (tail) e não cresce
    const end = voice.length + Math.round(tail * RATE);
    assert(db(all, end) < -55, `${id}: ainda soa a ${db(all, end).toFixed(0)} dB depois de ${tail} s`);
    const shut = new Mask(RATE, f);
    assert(voice.every(v => shut.step(v, false) === 0) || f > 0 && voice.every(v => Math.abs(shut.step(v, false)) < 1e-3), `${id}: passou som com a porta fechada`);
    if (dir) {
      const file = path.join(dir, `${f}-${id}.wav`), w = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', RATE, '-ac', 1, '-i', '-', '-c:a', 'pcm_s16le', file], { input: Buffer.from(through(f, voice, RATE, tail).buffer) });
      assert.strictEqual(w.status, 0, String(w.stderr));
      row.LUFS = loud(file);
    }
    rows.push(row);
  }
  if (dir) { const l = rows.map(r => r.LUFS); assert(Math.max(...l) - Math.min(...l) <= 6 && l.every(v => Math.abs(v - l[0]) <= 3), `volume ouvido: ${l}`); }
  live(voice, RATE);
  return rows;
}

/** A peça que roda na thread do som: trocar no meio da frase não estala, e "ouvir como fico" grava calado e toca uma vez. */
let Voz;
function live(voice, rate) {
  const said = [], make = () => { const p = new Voz(), q = f => { const y = [new Float32Array(128)], ok = p.process([f ? [f] : []], [y]); return [y[0], ok]; }; return [p, q]; };
  const cut = voice.subarray(rate * 0.3 | 0, rate * 1.3 | 0), jump = a => a.reduce((m, v, i) => Math.max(m, i ? Math.abs(v - a[i - 1]) : 0), 0);
  const go = plan => { const [p, q] = make(), out = []; p.port.onmessage({ data: { open: true, f: plan[0] } }); for (let i = 0, k = 0; i + 128 <= cut.length; i += 128, k++) { if (plan.length > 1 && k % 40 === 39) p.port.onmessage({ data: { f: plan[(k + 1) / 40 % plan.length] } }); out.push(...q(cut.subarray(i, i + 128))[0]); } return out; };
  const own = Math.max(...FILTERS.map((_, f) => jump(go([f])))), mixed = jump(go([0, 1, 4, 2, 6, 5, 3, 7]));
  assert(mixed <= own * 1.2, `trocar de filtro estala: salto de ${mixed.toFixed(3)}, contra ${own.toFixed(3)} dentro de um filtro`);

  const [p, q] = make();
  p.port.postMessage = m => said.push(m);
  p.port.onmessage({ data: { f: 4, rec: 0.5 } });
  let n = 0;
  for (; !said.length; n += 128) assert(q(voice.subarray(n, n + 128))[0].every(v => v === 0), 'tocou enquanto gravava');
  assert(Math.abs(n / rate - 0.5) < 0.01 && said[0] === 'cheia');
  p.port.onmessage({ data: { play: true } });
  let loud = 0, k = 0, ok = true;
  for (; ok && k < rate * 5; k += 128) { const [y, more] = q(null); ok = more && !p.done; loud = Math.max(loud, ...y.map(Math.abs)); }
  assert(said[1] === 'fim' && loud > 0.02 && Math.abs(k / rate - 0.5 - 1.8) < 0.1 && q(null)[1] === false, `ouvir como fico: ${said}, ${loud}, ${k / rate} s`);
}
globalThis.sampleRate = 48000;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {} }; } };
globalThis.registerProcessor = (_, c) => { Voz = c; };
await import('../web/js/filters.js?thread-do-som');
delete globalThis.registerProcessor;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = process.argv[2];
  if (dir === '-') { const b = fs.readFileSync(0); check({ voice: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }); process.exit(0); }
  if (dir) fs.mkdirSync(dir, { recursive: true });
  console.table(check({ dir }));
}
