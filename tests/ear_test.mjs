// Separação e ouvido: uma banda inventada aqui mesmo, com a resposta conhecida, passa pelas redes de verdade e vira notas.
// Mede quantas notas da guitarra são da guitarra, quantas ela perdeu, se as longas ficaram longas, e o quanto isso é melhor que o jeito antigo.
//   node tests/ear_test.mjs [pasta para gravar as faixas em .f32]
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Engine, NETS, Sound } from '../web/js/separa.js';
import { follow, listen, pace } from '../web/js/ear.js';
import { transcribe } from '../web/js/transcribe.js';

const root = fileURLToPath(new URL('..', import.meta.url)), at = `${root}web/assets/ouvido/`, SR = 44100;
const read = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

/** Uma banda de rock sem voz: guitarra distorcida de corda dedilhada (Karplus-Strong), baixo e bateria.
 * Voz inventada não entra: as redes aprenderam com gente cantando, não a reconhecem e a deixam na faixa da guitarra. Voz só se mede com gravação de verdade. */
export function band(bpm, seconds) {
  let seed = 5;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, n = SR * seconds, beat = 60 / bpm, S = { guitarra: new Float32Array(n), baixo: new Float32Array(n), bateria: new Float32Array(n) }, want = { guitarra: [], baixo: [], bateria: [] };
  const pluck = (out, t, len, midi, gain, dull) => {
    const p = SR / (440 * 2 ** ((midi - 69) / 12)), size = Math.round(p), d = Float32Array.from({ length: size }, () => rnd() * 2 - 1), a = Math.round(t * SR), m = Math.round(len * SR);
    for (let k = 0; k < dull; k++) for (let i = 0; i < size; i++) d[i] = (d[i] + d[(i + 1) % size]) / 2;
    for (let i = 0; i < m && a + i < n; i++) { const j = i % size, v = d[j]; d[j] = 0.998 * (v + d[(j + 1) % size]) / 2; out[a + i] += v * gain * Math.min(1, (m - i) / 900); }
  };
  const bass = (t, len, midi) => {                          // dedo na corda: harmônicos que somem do agudo para o grave
    const f = 440 * 2 ** ((midi - 69) / 12), a = Math.round(t * SR), m = Math.round(len * SR);
    for (let i = 0; i < m && a + i < n; i++) { const x = i / SR; let v = 0; for (let k = 1; k <= 8; k++) v += Math.sin(2 * Math.PI * f * k * x) / k ** 1.1 * Math.exp(-x * (1.5 + k * 1.2)); S.baixo[a + i] += v * 0.3 * Math.min(1, i / 150, (m - i) / 900); }
  };
  const chords = [40, 43, 45, 38], bars = Math.floor(seconds / beat / 4) - 1;
  for (let b = 0; b < bars; b++) {
    const root = chords[b % 4], o = b * 4 * beat;
    if (b !== 6) for (const [q, l] of b % 2 ? [[0, 4]] : [[0, 1], [1.5, 0.5], [2, 2]]) {        // no compasso 6 a guitarra se cala
      for (const k of [0, 7, 12]) pluck(S.guitarra, o + q * beat, l * beat * 0.93, root + k, 0.5, 1);
      want.guitarra.push([(o + q * beat) * 1000, l * beat * 930]);
    }
    for (const q of [0, 1, 2, 3]) { bass(o + q * beat, beat * 0.8, root - 12); want.baixo.push([(o + q * beat) * 1000, beat * 800]); }
    for (let q = 0; q < 8; q++) {
      const a = Math.round((o + q * beat / 2) * SR), hit = (len, f) => { for (let i = 0; i < len && a + i < n; i++) S.bateria[a + i] += f(i / SR); };
      let last = 0;
      hit(2500, t => { const x = rnd() * 2 - 1, y = x - last; last = x; return y * 0.12 * Math.exp(-t * 90); });
      if (q % 4 === 0 || q === 5) hit(9000, t => 0.9 * Math.sin(2 * Math.PI * (48 * t + 6 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 18));
      if (q % 4 === 2) hit(8000, t => ((rnd() * 2 - 1) * 0.5 + 0.4 * Math.sin(2 * Math.PI * 190 * t)) * Math.exp(-t * 22));
      want.bateria.push([(o + q * beat / 2) * 1000, 0]);
    }
  }
  for (let i = 0; i < n; i++) S.guitarra[i] = Math.tanh(S.guitarra[i] * 3) * 0.28;
  return { S, want };
}
const SLIDES = [[52, 2], [57, -2], [55, 5], [60, -3]];     // de onde, e quantos semitons
const END = [[6, 8]];                                       // o fim trocado do riff: um acorde seguro
/** Guitarra sozinha. R: um riff de oito batidas; P: ele em quintas; A: em quintas, com agudas por cima; V: em quintas, com as duas últimas batidas trocadas; S: acordes seguros; L: solo de semicolcheias que sobe e desce; G: notas que escorregam, uma por batida e meia, sem palhetada nova; H: as mesmas, em quinta; B: violão batido; E: dedilhado. */
export function song(bpm, form = 'RSRLSR') {
  const beat = 60 / bpm, riff = [[0, 0], [0.5, 0], [0.75, 3], [1, 5], [1.5, 0], [2, 7], [2.5, 5], [3, 3], [3.5, 0], [4, 0], [4.5, 3], [5, 5], [5.5, 6], [6, 5], [6.5, 3], [7, 0], [7.5, 3]], scale = [0, 3, 5, 7, 10, 12, 15, 17], walk = [0, 1, 2, 3, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 4, 5, 6, 5, 4, 3, 2, 1, 2, 1], want = [], n = Math.round(SR * (form.length * 8 + 4) * beat), g = new Float32Array(n);
  const saw = (t, len, midi, gain) => {                     // corda com distorção: harmônicos que não somem enquanto a mão segura
    const f = 440 * 2 ** ((midi - 69) / 12), a = Math.round(t * SR), m = Math.round(len * SR);
    for (let i = 0; i < m && a + i < n; i++) { const x = i / SR; let v = 0; for (let k = 1; k <= 12 && f * k < 6000; k++) v += Math.sin(2 * Math.PI * f * k * x) / k * (1 + Math.exp(-x * 25)); g[a + i] += v * gain * Math.min(1, i / 90, (m - i) / 500); }
  };
  const string = (t, len, midi, gain) => {                  // corda de violão: soa e vai sumindo
    const f = 440 * 2 ** ((midi - 69) / 12), a = Math.round(t * SR), m = Math.round(len * SR);
    for (let i = 0; i < m && a + i < n; i++) { const x = i / SR; let v = 0; for (let k = 1; k <= 10 && f * k < 6000; k++) v += Math.sin(2 * Math.PI * f * k * x + k * midi) / k * Math.exp(-x * (1.2 + 0.5 * k)); g[a + i] += v * gain * Math.min(1, i / 60, (m - i) / 500); }
  };
  [...form].forEach((c, k) => {
    const o = 4 + k * 8, put = (q, len, notes, gain) => { for (const m of notes) saw((o + q) * beat, len * beat, m, gain); want.push([(o + q) * beat * 1000, len * beat * 1000, notes, c]); };
    if (c === 'R') riff.forEach(([q, up], i) => put(q, ((riff[i + 1]?.[0] ?? 8) - q) * 0.9, [40 + up], 0.3));
    if ('PAV'.includes(c)) (c === 'V' ? [...riff.filter(([q]) => q < 6), ...END] : riff).forEach(([q, up], i, all) => put(q, ((all[i + 1]?.[0] ?? 8) - q) * 0.9, [40 + up, 47 + up, 52 + up], 0.18));
    if (c === 'A') [76, 79, 76, 74].forEach((m, i) => saw((o + 2 + i) * beat, 0.9 * beat, m, 0.45));      // agudas por cima, que não são solo
    if (c === 'S') for (const [q, up] of [[0, 0], [4, 5]]) put(q, 3.8, [40 + up, 47 + up, 52 + up], 0.18);
    if (c === 'B' || c === 'E') for (const [bar, root] of [[0, 40], [4, 45]]) {      // o violão batido, e o mesmo acorde dedilhado, com as cordas soando
      const open = [0, 7, 12, 16, 19, 24].map(v => root + v);
      if (c === 'B') for (const q of [0, 1, 1.5, 2.5, 3, 3.5]) { open.forEach((m, i) => string((o + bar + q) * beat + i * 0.007, (q === 0 ? 1 : 0.5) * beat, m, 0.12)); want.push([(o + bar + q) * beat * 1000, 0.5 * beat * 1000, open, c]); }
      else for (let q = 0; q < 8; q++) { const m = open[[0, 2, 3, 4, 5, 4, 3, 2][q]]; string((o + bar + q / 2) * beat, (4 - q / 2) * beat, m, 0.3); want.push([(o + bar + q / 2) * beat * 1000, 0.5 * beat * 1000, [m], c]); }
    }
    if ('GH'.includes(c)) SLIDES.flatMap(([a, by], i) => (c === 'G' ? [a] : [a - 12, a - 5, a]).map(m => [m, by, i])).forEach(([a, by, i]) => {          // o dedo sai de uma casa e chega na outra em um décimo de segundo
      const f = 440 * 2 ** ((a - 69) / 12), from = Math.round((o + i * 2) * beat * SR), m = Math.round(1.7 * beat * SR);
      let ph = 0;
      for (let q = 0; q < m && from + q < n; q++) { const x = q / SR, k = Math.min(1, Math.max(0, (x - 0.2) / 0.11)); ph += 2 * Math.PI * f * 2 ** (by * k / 12) / SR; let v = 0; for (let h = 1; h <= 12; h++) v += Math.sin(ph * h) / h * (1 + Math.exp(-x * 25)); g[from + q] += v * 0.3 * Math.min(1, q / 90, (m - q) / 500); }
      if (c === 'G' || a === SLIDES[i][0]) want.push([(o + i * 2) * beat * 1000, 1.7 * beat * 1000, [a], c]);
    });
    if (c === 'L') walk.forEach((d, i) => put(i / 4, 0.24, [64 + scale[d]], 0.3));
  });
  return { g, want, beat };
}
const half = v => Float32Array.from({ length: v.length >> 1 }, (_, i) => (v[2 * i] + v[2 * i + 1]) / 2);
/** Certas, achadas e longas sem cauda, em %. */
export function score(notes, want) {
  const near = (t, l) => l.find(x => Math.abs(x[0] - t) <= 60), good = notes.map(n => [n, near(n[0], want)]).filter(([, w]) => w), long = good.filter(([, w]) => w[1] >= 900);
  return { certas: Math.round(100 * good.length / Math.max(1, notes.length)), acha: Math.round(100 * want.filter(w => near(w[0], notes)).length / want.length), curtas: Math.round(100 * long.filter(([n, w]) => n[1] < w[1] * 0.6).length / Math.max(1, long.length)) };
}

export function check(out) {
  assert.strictEqual(fs.readFileSync(`${at}motor.sum`, 'utf8').trim(), crypto.createHash('sha256').update(fs.readFileSync(`${root}shared/ouvido/ouvido.c`)).digest('hex'), 'ouvido.c mudou: rode tools/build_ouvido.sh');
  const list = JSON.parse(fs.readFileSync(`${at}redes.json`));
  for (const [k, { size, sha }] of Object.entries(list)) { const b = fs.readFileSync(`${at}${k}.net`); assert(b.length === size && crypto.createHash('sha256').update(b).digest('hex') === sha, `${k}.net diferente de redes.json`); }
  // O desenho: riff igual sempre que volta, escadinha no solo, longa só no acorde seguro
  const tune = song(112), solo = half(tune.g), quiet = new Float32Array(solo.length), map = listen(solo, { guitarra: solo, voz: quiet, bateria: quiet, baixo: quiet }, ['guitarra'], 0).guitarra, low = m => 31 - Math.clz32(m & -m);
  const at_ = (k, d) => tune.want.map(w => [w, map.notes[d].find(x => Math.abs(x[0] - w[0]) <= 60)]).filter(([w]) => w[0] >= (4 + k * 8) * tune.beat * 1000 - 1 && w[0] < (12 + k * 8) * tune.beat * 1000 - 1);
  for (const d of [1, 2, 3]) for (const col of [4, 5]) {
    const shape = k => at_(k, d).map(([, x]) => x?.[col] ?? 0).join(' ');
    assert.strictEqual(shape(2), shape(0), `riff diferente na volta, dificuldade ${d}`);
    assert.strictEqual(shape(5), shape(0), `riff diferente no fim, dificuldade ${d}`);
  }
  // Riff em quintas que volta com agudas por cima (não é solo) e com o fim trocado (é variação, e fica como é)
  const gtr = song(112, 'PSASVSPS'), more = half(gtr.g), none = new Float32Array(more.length), back = listen(more, { guitarra: more, voz: none, bateria: none, baixo: none }, ['guitarra'], 0).guitarra;
  for (const d of [0, 1, 2, 3]) {
    const from = k => (4 + k * 8) * gtr.beat * 1000, shape = (k, beats) => back.notes[d].filter(x => x[0] >= from(k) - 60 && x[0] < from(k) + beats * gtr.beat * 1000 - 60).map(x => `${Math.round((x[0] - from(k)) / gtr.beat / 250)}:${x[4]}`).join(' ');
    assert.strictEqual(shape(2, 8), shape(0, 8), `riff diferente quando há agudas por cima, dificuldade ${d}`);
    assert.strictEqual(shape(6, 8), shape(0, 8), `riff diferente no fim, dificuldade ${d}`);
    assert.strictEqual(shape(4, 6), shape(0, 6), `começo do riff diferente quando só o fim muda, dificuldade ${d}`);
  }
  const tail = back.notes[3].filter(x => x[0] >= 42 * gtr.beat * 1000 - 60 && x[0] < 44 * gtr.beat * 1000 - 60);
  assert(tail.length === 1 && tail[0][1] > 500, `o fim trocado é um acorde seguro, e saiu ${JSON.stringify(tail)}`);
  const lick = at_(3, 2), pairs = lick.slice(1).map(([w, x], i) => [Math.sign(w[2][0] - lick[i][0][2][0]), x && lick[i][1] && Math.sign(low(x[4]) - low(lick[i][1][4]))]).filter(([, l]) => l !== undefined), right = pairs.filter(([a, b]) => a === b).length;
  assert(lick.filter(([, x]) => x).length >= 26 && lick.every(([, x]) => !x || !(x[4] & x[4] - 1) && !x[1]), `solo no Difícil: ${lick.map(([, x]) => (x ? `${x[4]}${x[1] ? '~' : ''}` : '-')).join(' ')}`);
  assert(right >= pairs.length * 0.75, `a pista não segue a melodia: ${right} de ${pairs.length}`);
  assert(at_(1, 3).every(([, x]) => x?.[1] > 1200) && at_(0, 3).every(([, x]) => !x?.[1]), `longas: ${at_(1, 3).map(([, x]) => x?.[1])}; riff ${at_(0, 3).map(([, x]) => x?.[1])}`);
  // Os gestos: slide onde a guitarra escorrega, com o rumo e a nota de chegada, e nenhum em riff, solo ou acorde palhetado
  const slid = song(104, 'RGLGS'), wet = half(slid.g), dry = new Float32Array(wet.length), hands = listen(wet, { guitarra: wet, voz: dry, bateria: dry, baixo: dry }, ['guitarra'], 0).guitarra, glides = hands.moves.filter(m => m[2] === 1), real = slid.want.filter(w => w[3] === 'G');
  const caught = real.filter(([t], i) => glides.some(([a, b, , by]) => Math.abs(a - t) <= 80 && b > a && b - t < 600 && Math.sign(by) === Math.sign(SLIDES[i % 4][1])));
  assert(caught.length >= 6, `slides achados: ${caught.length} de ${real.length}: ${JSON.stringify(hands.moves)}`);
  assert.strictEqual(glides.length, caught.length, `slide onde não há: ${JSON.stringify(glides)}`);
  assert(glides.every(([a, b]) => [2, 3].every(d => hands.notes[d].some(n => n[0] === a) && hands.notes[d].some(n => n[0] === b))) && !hands.notes[0].some(n => glides.some(m => m[1] === n[0] && !hands.notes[1].some(x => x[0] === m[1]))), 'a chegada do slide falta no Difícil ou no Expert');
  // Violão (#250): batido em todas as cordas, dupla ou mais; dedilhado, uma nota por vez; e o acorde que escorrega sai duplo nas duas pontas
  const gut = song(104, 'BEBEB'), box = half(gut.g), mute = new Float32Array(box.length), strum = listen(box, { guitarra: box, voz: mute, bateria: mute, baixo: mute }, ['guitarra'], 0).guitarra, wide = m => m.toString(2).replace(/0/g, '').length;
  for (const d of [1, 2, 3]) { const got = c => strum.notes[d].filter(x => gut.want.some(w => w[3] === c && Math.abs(w[0] - x[0]) <= 60)).map(x => wide(x[4])), b = got('B'), e = got('E'); assert(b.length >= 12 && b.filter(v => v > 1).length >= b.length * 0.9 && e.length >= 12 && e.filter(v => v > 1).length <= e.length * 0.15 && (d < 2 ? Math.max(...b) === 2 : Math.max(...b) > 2), `violão, dificuldade ${d}: batido ${b.join('')}, dedilhado ${e.join('')}`); }
  const fat = song(104, 'PHLHP'), thick = half(fat.g), still = new Float32Array(thick.length), hand = listen(thick, { guitarra: thick, voz: still, bateria: still, baixo: still }, ['guitarra'], 0).guitarra, runs = hand.moves.filter(m => m[2] === 1), ends = runs.flatMap(([a, b]) => [2, 3].flatMap(d => [a, b].map(t => wide(hand.notes[d].find(n => n[0] === t)?.[4] ?? 0))));
  assert(runs.length >= 4 && ends.filter(v => v === 2).length >= ends.length * 0.75, `slide de acorde: ${runs.length}, pontas ${ends.join('')}`);
  for (const m of [map, back]) assert(!m.moves.some(x => x[2] !== 3), `gesto inventado: ${JSON.stringify(m.moves)}`);
  // Os momentos: o solo está onde a escadinha está, uma voz por cima dele o cancela, e a voz sozinha no lugar dos acordes é solo vocal
  const when = q => (4 + q) * tune.beat * 1000, near = (got, a, b, what) => assert(got.length === 1 && Math.abs(got[0][0] - when(a)) < 1300 && Math.abs(got[0][1] - when(b)) < 1300, `${what}: ${JSON.stringify(got)}, e era ${when(a)} a ${when(b)}`);
  const sing = (a, b) => Float32Array.from(solo, (_, i) => { const t = i * 1000 / 22050, x = i / 22050; let v = 0; if (t >= when(a) && t < when(b) && t % 1900 < 1200) for (let k = 1; k <= 8; k++) v += Math.sin(2 * Math.PI * k * (220 * x + 0.6 * Math.sin(2 * Math.PI * 5 * x))) / k; return v * 0.2; });
  const acts = (guitarra, voz) => listen(guitarra.map((v, i) => v + voz[i]), { guitarra, voz, bateria: quiet, baixo: quiet }, ['guitarra'], 0).guitarra, hush = solo.map((v, i) => { const t = i * 1000 / 22050; return t >= when(8) && t < when(16) ? 0 : v; });
  near(map.solos, 24, 32, 'solo de guitarra'); assert.deepStrictEqual(map.vocals, [], 'música sem voz');
  assert.deepStrictEqual(acts(solo, sing(24, 32)).solos, [], 'com alguém cantando não é solo de guitarra');
  const heard = acts(solo, sing(8, 16)).voice, truth = sing(8, 16), open = t => heard.some(([a, b]) => t >= a && t < b);      // a boca abre com a voz e fecha nas pausas
  for (let t = 0; t < solo.length / 22.05; t += 50) { const near = d => Math.abs(truth[Math.round((t + d) * 22.05)] ?? 0) > 0 || Math.abs(truth[Math.round((t + d) * 22.05) + 7] ?? 0) > 0; if (near(-150) === near(0) && near(0) === near(150)) assert.strictEqual(open(t), near(0), `voz em ${t} ms: ${JSON.stringify(heard)}`); }
  assert.deepStrictEqual(map.voice, [], 'sem voz, boca fechada');
  near(acts(hush, sing(8, 16)).vocals, 8, 16, 'solo vocal'); assert.deepStrictEqual(acts(solo, sing(8, 16)).vocals, [], 'voz por cima dos acordes não é solo vocal');
  // A melodia para cantar vai com as notas de qualquer instrumento: a altura e a hora de cada sílaba, e o trecho sem altura marcado como falado
  const tones = Array.from({ length: 14 }, (_, i) => [4000 + i * 620, 480, [57, 59, 62, 64, 60, 69, 67][i % 7]]), chant = new Float32Array(solo.length);
  let hiss = 1;
  for (const [t, d, m] of tones) for (let i = Math.round(t * 22.05), e = i + Math.round(d * 22.05), o = i; i < e; i++) { const x = i / 22050; let v = 0; for (let k = 1; k <= 8; k++) v += Math.sin(2 * Math.PI * k * 440 * 2 ** ((m - 69) / 12) * x) / k; chant[i] = v * 0.2 * Math.min(1, (i - o) / 300, (e - i) / 600); }
  for (let i = 14000 * 22; i < 16000 * 22; i++) { hiss = (hiss * 1103515245 + 12345) & 0x7fffffff; chant[i] = (hiss / 0x7fffffff - 0.5) * 0.5; }
  const { melody } = listen(solo.map((v, i) => v + chant[i]), { guitarra: solo, voz: chant, bateria: quiet, baixo: quiet }, ['guitarra'], 2000).guitarra;
  assert(tones.every(([t, d, m]) => melody.some(x => x[2] === m && Math.abs(x[0] - 2000 - t) < 60 && Math.abs(x[1] - d) < 130)), `melodia: ${JSON.stringify(melody)}`);
  const talk = melody.filter(x => !x[2]); assert(talk.length >= 2 && talk.every(x => x[0] > 15900 && x[0] + x[1] < 18100 && x[1] <= 800) && melody.length <= tones.length + talk.length + 2, `falado: ${JSON.stringify(melody)}`);
  assert.strictEqual(map.melody, undefined, 'sem voz não há melodia');
  const { S, want } = band(126, 34), n = S.baixo.length, mix = new Float32Array(n);
  for (const v of Object.values(S)) for (let i = 0; i < n; i++) mix[i] += v[i] * 0.6;
  const files = Object.fromEntries(NETS.map(k => [k, read(`${at}${k}.net`)])), run = name => {
    const module = new WebAssembly.Module(fs.readFileSync(`${at}${name}.wasm`)), engine = new Engine(module), sound = new Sound(module, mix, mix), stems = NETS.map(() => new Float32Array(n >> 1));
    for (const k of NETS) engine.load(k, files[k]);
    const last = name === 'rapido' ? 1 : sound.count;        // o motor rápido tem de dar o mesmo som: basta um trecho
    for (let s = 0; s < last; s++) { const mag = sound.piece(s); sound.give(s, NETS.map(k => engine.run(k, mag)), stems); }
    return Object.fromEntries(NETS.map((k, i) => [k, stems[i]]));
  };
  const stems = run('motor'), quick = run('rapido'), mono = half(mix), part = 5 * 22050;
  for (const k of NETS) for (let i = 0; i < part; i += 7) assert(Math.abs(stems[k][i] - quick[k][i]) < 1e-3, `${k}: os dois motores não concordam`);
  let all = 0, one = 0;                                     // as faixas somadas são a gravação (até 11 kHz)
  for (let i = part; i < 2 * part; i++) { const v = NETS.reduce((a, k) => a + stems[k][i], 0); all += mono[i] ** 2; one += (mono[i] - v) ** 2; }
  assert(one < all * 0.05, `as faixas não somam a gravação: sobra ${(100 * one / all).toFixed(1)}%`);
  if (out) for (const k of NETS) fs.writeFileSync(`${out}/${k}.f32`, stems[k]);
  // Só o ouvido, com as faixas que uma separação perfeita daria: aqui não há desculpa
  const own = Object.fromEntries(NETS.map(k => [k, S[k] ? half(S[k]).map(x => x * 0.6) : new Float32Array(n >> 1)])), pure = listen(mono, own, ['guitarra', 'voz'], 0), best = score(pure.guitarra.notes[3], want.guitarra);
  assert(best.certas >= 95 && best.acha >= 95 && best.curtas === 0, `só o ouvido: ${JSON.stringify(best)}`);
  assert.strictEqual(pure.voz, null, 'instrumento que não toca não ganha notas');
  const got = listen(mono, stems, ['guitarra', 'baixo', 'bateria'], 0), old = score(transcribe(mono, 0).notes[3], want.guitarra), res = Object.fromEntries(Object.keys(got).map(k => [k, got[k] && score(got[k].notes[3], want[k])])), g = res.guitarra;
  const said = `só o ouvido ${JSON.stringify(best)}; guitarra ${JSON.stringify(g)}, antes ${JSON.stringify(old)}; baixo ${JSON.stringify(res.baixo)}; bateria ${JSON.stringify(res.bateria)}`;
  assert(g && g.certas >= 75 && g.acha >= 80 && g.curtas <= 25 && g.certas > old.certas + 20, said);
  assert(res.bateria?.certas >= 90 && res.bateria.acha >= 65, said);
  assert(res.baixo?.certas >= 65, said);
  const tempo = got.guitarra.beats, b = (tempo[24] - tempo[8]) / 16;
  assert([1, 2, 0.5].some(k => Math.abs(b / (60000 / 126) - k) < 0.02), `andamento: ${60000 / b}`);
  return said.replace(/[{}"]/g, '').replaceAll(':', ' ').replaceAll(',', ', ');
}
/** A banda muda de andamento no meio: as batidas mudam junto. E a força da música: corda segurada fica nota longa, parede de som ganha notas e acordes, e o trecho cheio é achado. */
export function force() {
  const FPS = 22050 / 256, hits = [], n = Math.round(60 * FPS), flux = new Float64Array(n);
  for (let t = 5; t < 30 * FPS; t += 28) hits.push(t);
  for (let t = hits[hits.length - 1] + 32; t < n - 5; t += 32) hits.push(t);
  hits.forEach((t, i) => { flux[t] = 3; const next = hits[i + 1]; if (next) flux[t + (next - t) / 2] = 1.5; });
  const beats = follow(flux, flux, pace(flux, 42)), off = t => Math.min(...beats.map(b => Math.abs(b - t))), good = v => v.filter(t => off(t) < 2).length / v.length;
  assert(good(hits.filter(t => t < 28 * FPS)) > 0.95 && good(hits.filter(t => t > 32 * FPS && t < 58 * FPS)) > 0.95, 'as batidas não seguem o andamento que muda');
  let seed = 9;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff - 1, R = 22050, beat = 0.5, size = R * 40, S = Object.fromEntries(['voz', 'bateria', 'baixo', 'guitarra'].map(k => [k, new Float32Array(size)]));
  for (let q = 0; q < 160; q++) for (let i = 0, a = Math.round(q * beat / 2 * R); i < 1500 && a + i < size; i++) S.bateria[a + i] += (q % 2 ? 0.1 : 0.4) * rnd() * Math.exp(-i / 300);
  const loose = [0, 0, 0, 0, 0];                            // na parede, as cordas soltas nunca param: cada uma muda de altura a toda hora, sem ataque
  for (let i = 0; i < size; i++) {                          // 16 batidas de acordes seguros, 32 de parede, 32 de acordes
    const t = i / R, wall = t >= 8 && t < 24, f = [82.4, 98, 110, 73.4][Math.floor(t / 2) % 4];
    if (i % 300 === 0) loose[i / 300 % 5] = f * 2 ** (Math.round(12 + 14 * rnd()) / 12);
    let v = Math.sin(2 * Math.PI * f * t) + Math.sin(3 * Math.PI * f * t);
    if (wall) { v += rnd(); for (const x of loose) v += Math.sin(2 * Math.PI * x * t); }
    S.guitarra[i] = Math.tanh(4 * v) * (wall ? 0.3 : 0.2) * Math.min(1, (t % 2) * 50);
  }
  const mix = Float32Array.from(S.guitarra, (x, i) => x + S.bateria[i]), c = listen(mix, S, ['guitarra'], 0).guitarra, within = (a, z) => c.notes[3].filter(x => x[0] >= a && x[0] < z), wall = within(9000, 23500), calm = [...within(1500, 7500), ...within(25000, 38000)];
  const said = `parede ${(wall.length / 14.5).toFixed(1)} notas por segundo, ${Math.round(100 * wall.filter(x => x[5] & x[5] - 1).length / wall.length)}% em acorde; calma ${(calm.length / 19).toFixed(1)}, ${Math.round(100 * calm.filter(x => x[1]).length / calm.length)}% longas; cheio de ${c.climax.map(v => v.map(x => x / 1000).join(' a '))}`;
  assert(wall.length > 14.5 * 2 && calm.length < 19 * 1.2 && calm.filter(x => x[1]).length > calm.length * 0.6 && wall.some(x => x[5] & x[5] - 1), said);
  assert(c.climax.length === 1 && Math.abs(c.climax[0][0] - 8000) < 1600 && Math.abs(c.climax[0][1] - 24000) < 1600, said);
  return said;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(`  ok   ouvido: ${check(process.argv[2])}`);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(`  ok   força da música: ${force()}`);
