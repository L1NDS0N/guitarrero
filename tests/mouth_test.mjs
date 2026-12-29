// A boca de quem canta (issue 162): quanto tempo a tela discorda da faixa da voz, antes e agora, na cena de verdade (web/assets/cena.wasm).
//   node tests/mouth_test.mjs [cena.wasm de antes]
import assert from 'node:assert';
import fs from 'node:fs';
import { gape, mouth, pace, voices } from '../web/js/acts.js';
import { listen } from '../web/js/ear.js';
import { cleanChart, shift } from '../web/js/share.js';

const RATE = 22050, LONG = 48, BPM = 120, LEAD = 2000;
/** Voz inventada: sílabas de 140 a 520 ms, cada uma com a sua força, em versos separados por respiros, e um trecho baixinho. */
function voice() {
  const pcm = new Float32Array(RATE * LONG), loud = [];
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let t = 4; t < LONG - 3;) {
    for (let end = t + 2.5 + rnd() * 3; t < end && t < LONG - 3;) {
      const d = 0.14 + rnd() * 0.38, a = (t > 26 && t < 36 ? 0.3 : 1) * (0.45 + rnd() * 0.55), f = 180 + rnd() * 160;
      for (let i = 0, n = Math.round(d * RATE), o = Math.round(t * RATE); i < n; i++) { let v = 0; for (let k = 1; k <= 8; k++) v += Math.sin(2 * Math.PI * k * f * i / RATE) / k; pcm[o + i] = v * 0.18 * a * Math.min(1, i / 400, (n - i) / 900); }
      loud.push([t * 1000, (t + d) * 1000, a]); t += d + 0.03;
    }
    t += 0.9 + rnd() * 1.6;
  }
  return { pcm, loud };
}
function band() {                                           // violão e bumbo, para haver batida
  const g = new Float32Array(RATE * LONG), d = new Float32Array(RATE * LONG), beat = 60 / BPM;
  for (let b = 0; b < LONG / beat; b++) for (let i = 0, o = Math.round(b * beat * RATE); i < RATE * 0.3 && o + i < g.length; i++) {
    const x = i / RATE; g[o + i] += 0.12 * Math.exp(-9 * x) * (Math.sin(2 * Math.PI * [110, 147, 165][b % 3] * x) + Math.sin(2 * Math.PI * [220, 294, 330][b % 3] * x) / 2); d[o + i] += 0.3 * Math.exp(-30 * x) * Math.sin(2 * Math.PI * 60 * x);
  }
  return { g, d };
}
const { pcm, loud } = voice(), { g, d } = band(), quiet = new Float32Array(pcm.length);
const chart = listen(pcm.map((v, i) => v + g[i] + d[i]), { guitarra: g, voz: pcm, bateria: d, baixo: quiet }, ['guitarra'], LEAD).guitarra;
assert(chart.mouth && chart.mouth[0] === LEAD && /^\d+$/.test(chart.mouth[1]), 'sem a curva da boca');

/** O volume da voz nesta hora, em volta de 60 ms; é a verdade. */
const force = ms => { const o = Math.round((ms - LEAD - 30) * RATE / 1000), n = Math.round(RATE * 0.06); let s = 0; for (let i = Math.max(0, o); i < o + n; i++) s += (pcm[i] ?? 0) ** 2; return Math.sqrt(s / n); };
async function scene(file, curve) {                         // o cantor da cena: a boca dele a cada quadro
  const { exports: c } = (await WebAssembly.instantiate(fs.readFileSync(file), { env: new Proxy({}, { get: () => () => 0 }) })).instance;
  new Uint8Array(c.memory.buffer).set(fs.readFileSync(new URL('../web/assets/TEX.PAK', import.meta.url)), c.pak_at());
  c.width(800); c.init(); c.lead(0, 1);
  const sings = voices(chart, []), step = pace(chart.beats), out = [];
  let b = 0;
  for (let f = 0; f * 1000 / 60 < LONG * 1000 + LEAD; f++) {
    const now = f * 1000 / 60;
    while (b < chart.beats.length - 2 && chart.beats[b + 1] <= now) b++;
    const beat = Math.max(0, b + (now - chart.beats[b]) / (chart.beats[b + 1] - chart.beats[b])) / step, sing = sings.some(([a, z]) => now >= a && now < z);
    c.closeup(4096);
    c.draw(1, 2, Math.round(beat * 4096) & 0xffffff, 4 | (sing ? 32 : 0) | (curve ? gape(curve, now) + 1 << 8 : 0), 0);
    if (now > LEAD + 200) out.push([now, c.jaw ? c.jaw(0) : null]);
  }
  return out;
}
/** Segundos em que a boca fica parada com voz, ou aberta sem ela; e o quanto a abertura acompanha o volume. */
function judge(list) {
  let mute = 0, idle = 0, run = 0, most = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0, n = 0;
  for (const [now, open] of list) {
    const f = force(now), sure = [-90, 90].every(k => force(now + k) > 0.012 === f > 0.012);      // na beirada da sílaba, tanto faz
    if (sure && f > 0.012 && open <= 700) { mute++; most = Math.max(most, ++run); } else if (open > 700) run = 0;
    if (sure && f <= 0.004 && open > 700) idle++;
    if (f > 0.012) { const s = (now - LEAD) / 1000, a = f / (s > 26 && s < 36.6 ? 0.3 : 1); n++;      // o trecho baixinho abre a boca como os outros
      x += a; y += open; xx += a * a; yy += open * open; xy += a * open; }
  }
  return { mute: mute / 60, most: most / 60, idle: idle / 60, along: (n * xy - x * y) / Math.sqrt((n * xx - x * x) * (n * yy - y * y)) };
}
const now = mouth(chart), here = new URL('../web/assets/cena.wasm', import.meta.url), say = r => `${r.mute.toFixed(1)} s calado com voz (${r.most.toFixed(1)} s seguidos), ${r.idle.toFixed(1)} s aberto sem voz, segue o volume em ${(100 * r.along).toFixed(0)}%`;
const heard = judge(await scene(here, now)), tune = judge(await scene(here, mouth({ ...chart, mouth: undefined }))), bare = judge(await scene(here, null));
if (process.argv[2]) console.log(`       antes: ${say(judge(await scene(process.argv[2], null)))}\n` + `       medida: ${say(heard)}\n       só a melodia: ${say(tune)}\n       só os trechos: ${say(bare)}`);
assert(heard.mute < 0.5 && heard.idle < 0.5 && heard.along > 0.7, `com a curva: ${say(heard)}`);
assert(tune.mute < 2 && tune.idle < 2, `com a melodia: ${say(tune)}`);
assert(bare.most < 0.5, `só com os trechos: ${say(bare)}`);
// Vai com as notas para outro aparelho, e anda junto quando a gravação de lá começa em outra hora
const song = { id: 'x', ms: chart.beats.at(-1) + 9000, notes: chart.notes.map(n => n.length) }, sent = cleanChart(JSON.parse(JSON.stringify(chart)), song);
assert.deepStrictEqual(sent.mouth, chart.mouth);
for (const bad of [[0], [0, 'a'], [0.5, '1'], ['0', '1'], [0, '1'.repeat(30001)]]) assert.strictEqual(cleanChart({ ...chart, mouth: bad }, song).mouth, undefined);
const late = mouth(shift(sent, 300, song.ms));
for (let t = 0; t < 40000; t += 37) assert(Math.abs(gape(late, t + 300) - gape(now, t)) <= 1);
assert.strictEqual(gape(null, 5), -1); assert.strictEqual(gape(now, -1e6), 0); assert.strictEqual(gape(now, 1e9), 0); assert.strictEqual(mouth({ notes: [] }), null);
console.log(`  ok   boca de quem canta: em ${LONG} s, ${say(heard)}`);
