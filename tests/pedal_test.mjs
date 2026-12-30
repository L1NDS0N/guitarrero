// A pedaleira (web/js/pedal.js) sem navegador: os dados, o volume, o teto, os estalos e o que cada bloco faz com o som.
// Grava as contas para o Android conferir as dele (tests/android_test.sh): node tests/pedal_test.mjs [arquivo.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { amp, amps, Board, knobs, known, TOP, twist, RIFF, chains, flip, free, move, put, rig, riff, room, RIGS, fits, shelf } from '../web/js/pedal.js';
import { soft } from '../web/js/lift.js';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), T = JSON.parse(read('shared/pedais.json')), life = JSON.parse(read('shared/vida.json'));
assert.strictEqual(read('shared/pedais.json'), read('web/data/pedais.json'), 'web/data/pedais.json é cópia de shared/');
const RATE = 24000, TAU = 2 * Math.PI, P = 0.25, by = new Set(life.conquistas.map(c => c.id)), ids = T.pedais.map(p => p.id);

/* os dados */
assert(new Set(ids).size === ids.length && T.pedais.filter(p => p.by === null).length === 1, 'chaves repetidas, ou mais de um pedal de início');
for (const p of T.pedais) assert(known(p) && (p.by === null || by.has(p.by)) && p.name.length <= 18 && p.kind.length <= 18 && p.text.length <= 60, `pedal ${p.id}`);
for (const c of T.prontas) assert(c.chain.length <= T.vagas.length && c.chain.every(id => ids.includes(id)) && new Set(c.chain).size === c.chain.length, `combinação ${c.name}`);
assert(!known({ chain: [{ op: 'futuro' }] }) && !known({}) && !known({ chain: [] }) && !known({ chain: [{ op: 'constructor' }] }), 'bloco que não existe');

/* o som: um acorde dedilhado três vezes */
const chord = (seconds, notes) => Float64Array.from({ length: seconds * RATE }, (_, i) => { const t = i / RATE, u = t % 1; return notes.reduce((s, f) => { for (let h = 1; h < 7; h++) s += 0.1 / h * Math.sin(TAU * f * h * t); return s; }, 0) * Math.exp(-u * 1.5) * Math.min(1, u * 200); });
const x = chord(3, [196, 247, 294]), sway = t => Math.sin(TAU * 4 * t);
const play = (chains, s = x, bend = sway, from = 0.1, to = 2.8, live = false) => { const b = new Board(RATE, chains, null, live); return Float64Array.from(s, (v, i) => { const t = i / RATE; b.step(v, t >= from && t < to, bend(t)); return v + P * b.a + b.b; }); };
const power = (y, a, b) => { let s = 0; for (let i = Math.round(a * RATE); i < b * RATE; i++) s += y[i] ** 2; return s; }, dB = (a, b) => 10 * Math.log10(a / b), dry = play([]);
for (let i = 0; i < x.length; i++) assert(Math.abs(dry[i] - x[i] * (1 + P)) < 1e-12, 'pedaleira vazia mexeu no som');

const chain = id => T.pedais.find(p => p.id === id).chain, combos = RIGS.flatMap(part => {                     // cada instrumento com o que serve a ele, no timbre dele; na guitarra, tudo o que é de todos
  const own = T.pedais.filter(p => (part === 'guitarra' ? !p.para : p.para?.includes(part))).map(p => p.id), all = shelf(T.pedais, part).map(p => p.id);
  return [...own.map(a => [a]), ...own.flatMap(a => all.filter(b => b !== a).flatMap(b => (own.includes(b) ? [[a, b]] : [[a, b], [b, a]]))), ...T.prontas.filter(c => (part === 'guitarra' ? !c.para : c.para?.includes(part))).map(c => c.chain)].map(c => [part, c]);
});
const voice = { guitarra: x, baixo: chord(3, [62]).map(v => v * 2), teclado: Float64Array.from({ length: 3 * RATE }, (_, i) => { const u = i / RATE % 1; let s = 0; for (const f of [196, 294]) for (let h = 1; h < 8; h++) s += 0.09 / h * Math.sin(TAU * f * h * i / RATE); return s * Math.min(1, u * 25, (1 - u) * 20); }), bateria: riff(RATE, 'bateria').slice(0, 3 * RATE) }, bare = Object.fromEntries(RIGS.map(k => [k, play([], voice[k])]));
for (const p of [...T.pedais, ...T.prontas]) assert(!p.para || p.para.length && p.para.every(k => RIGS.includes(k)), `instrumento de ${p.name}`);
for (const c of T.prontas) for (const k of c.para ?? RIGS) assert(c.chain.every(id => fits(T.pedais.find(p => p.id === id), k)), `${c.name} em ${k}`);
let loudest = 0, worst = 0;
for (const [part, c] of combos) for (const bend of [sway, () => 0]) {
  const y = play(c.map(chain), voice[part], bend, 0.1, 2.8, part === 'bateria'), dry = bare[part], off = dB(power(y, 0.6, 2.8), power(dry, 0.6, 2.8)), top = y.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert(y.every(Number.isFinite) && Math.abs(off) < 4 && Math.abs(soft(top)) <= 1, `${part} ${c}: ${off.toFixed(1)} dB, pico ${top.toFixed(2)}`);
  // fora da nota longa, o som é o de sempre, na amostra
  for (let i = 0; i < x.length; i++) if (i < 0.099 * RATE || i > 2.95 * RATE) assert(Math.abs(y[i] - dry[i]) < 1e-9, `${c} ficou soando fora da nota longa`);
  loudest = Math.max(loudest, top); worst = Math.max(worst, Math.abs(off));
}
// entrar e sair no meio do som não estala: perto dali, nada muda mais depressa do que no resto do som
for (const id of ids) {
  const y = play([chain(id)], x, sway, 0.5, 1.5), jump = (a, b) => { let m = 0; for (let i = Math.round(a * RATE); i < b * RATE; i++) m = Math.max(m, Math.abs(y[i] - 2 * y[i - 1] + y[i - 2])); return m; };
  assert(Math.max(jump(0.498, 0.52), jump(1.498, 1.52)) < 1.6 * Math.max(jump(0.6, 1.4), jump(0.3, 0.45)), `estalo em ${id}: ${jump(0.498, 0.52)} ${jump(1.498, 1.52)} ${jump(0.6, 1.4)}`);
}

// na bateria os pedais ouvem sempre: o eco que abre num acerto é o da pancada de antes, e não um pedaço velho guardado; e o acerto em si não some nem dispara
{ const s = new Float64Array(2 * RATE); s[Math.round(0.9 * RATE)] = 0.5; const y = play([[{ op: 'delay', ms: 240, wet: 0.5, dry: 1 }]], s, () => 0, 1, 2, true), echo = Math.round(1.14 * RATE); assert(Math.abs(y[echo] - (1 + P) * s[echo]) > 0.05, 'o eco da pancada de antes não veio'); }
for (const p of T.pedais.filter(q => q.para?.includes('bateria'))) {
  const s = riff(RATE, 'bateria'), y = play([p.chain], s, t => (t > 5 ? 1 : 0), 0, 9, true), flat = play([], s), n = Math.round(0.05 * RATE);
  for (let k = 1; k < 20; k++) { const at = k * 0.3, hit = power(flat, at, at + 0.05); if (hit / n > 1e-3) { const off = dB(power(y, at, at + 0.05), hit); assert(Math.abs(off) < 6, `${p.id}: a pancada em ${at.toFixed(1)} s mudou ${off.toFixed(1)} dB`); } }
}

/* cada efeito faz o que diz */
const tone = f => Float64Array.from({ length: 3 * RATE }, (_, i) => 0.3 * Math.sin(TAU * f * i / RATE));
const at = (y, f, a = 1, b = 2) => { let c = 0, s = 0; for (let i = Math.round(a * RATE); i < b * RATE; i++) { c += y[i] * Math.cos(TAU * f * i / RATE); s += y[i] * Math.sin(TAU * f * i / RATE); } return Math.hypot(c, s) / ((b - a) * RATE / 2); };
const wet = (blocks, s, bend = () => 0) => { const b = new Board(RATE, [blocks]); return Float64Array.from(s, (v, i) => { b.step(v, true, bend(i / RATE)); return b.a; }); };
const height = (y, a, b) => { let n = 0, from = -1, to = -1; for (let i = Math.round(a * RATE); i < b * RATE; i++) if (y[i - 1] < 0 && y[i] >= 0) { const p = i - y[i] / (y[i] - y[i - 1]); if (from < 0) from = p; else n++; to = p; } return n * RATE / (to - from); };
const wheel = t => (t < 1 ? 0 : t < 1.5 ? (t - 1) * 2 : 1), w = wet(chain('roda'), tone(440), wheel);
assert(Math.abs(height(w, 0.5, 0.95) - 440) < 0.3 && height(w, 1.1, 1.45) < 438 && Math.abs(height(w, 2, 2.9) - 440) < 0.3, `roda: ${height(w, 0.5, 0.95)} ${height(w, 1.1, 1.45)} ${height(w, 2, 2.9)}`);
const up = wet(chain('roda'), tone(440), t => -wheel(t)); assert(height(up, 1.1, 1.45) > 442, 'a roda para o outro lado sobe');
const noise = Float64Array.from({ length: 3 * RATE }, (_, i) => 0.05 * Array.from([300, 600, 1200, 2400, 4800]).reduce((s, f) => s + Math.sin(TAU * f * i / RATE), 0));
const shut = wet(chain('wah'), noise, () => -1), open = wet(chain('wah'), noise, () => 1);
assert(at(open, 2400) / at(open, 600) > 3 * at(shut, 2400) / at(shut, 600), 'o wah abre com o balanço');
const clean = at(tone(300), 900), burnt = wet(chain('brasa'), tone(300)); assert(clean < 1e-3 && at(burnt, 900) > 0.03, `distorção: ${at(burnt, 900)}`);
const two = wet([{ op: 'octave', up: 0.6, down: 0.6, dry: 0.5 }], tone(400)); assert(at(two, 200) > 0.03 && at(two, 800) > 0.03, `oitavas: ${at(two, 200)} ${at(two, 800)}`);
const ringed = wet([{ op: 'ring', hz: 500 }], tone(1200)); assert(at(ringed, 700) > 0.1 && at(ringed, 1700) > 0.1 && at(ringed, 1200) < 0.01, 'anel');
// um pedal que ninguém escreveu ainda: só dados
const novo = { id: 'novo', chain: [{ op: 'filter', mode: 'high', hz: 2000, q: 0.7 }, { op: 'tremolo', lfo: 5, depth: 0.5 }] }, high = wet(novo.chain, noise); assert(known(novo) && at(high, 4800) > 10 * at(high, 300), 'pedal novo, só com dados');

// os de cada instrumento
const fifty = tone(82), down = wet(chain('zabumba'), fifty); assert(at(down, 41) > 0.05, `zabumba: ${at(down, 41)}`);
const breath = wet(chain('fole'), tone(440)), loud = (y, a, b) => Math.sqrt(power(y, a, b)); let lo = 9, hi = 0; for (let t = 1; t < 2; t += 0.05) { const v = loud(breath, t, t + 0.05); lo = Math.min(lo, v); hi = Math.max(hi, v); } assert(hi > lo * 1.4, `o fole não respira: ${lo} ${hi}`);
const nave = wet(chain('igreja'), Float64Array.from(tone(440), (v, i) => (i < RATE ? v : 0))); assert(loud(nave, 1.1, 1.3) > 0.02 * loud(nave, 0.7, 0.9), 'a igreja não responde');

/* o amplificador (#206) */
const boxed = (id, set, s, rate = RATE, chain_ = [], held = false) => { const b = new Board(rate, chain_, amp(T, id, set)); return Float64Array.from(s, v => { b.step(v, held, 0); return b.a; }); }, mid = [5, 5, 5];
// o volume como o ouvido o sente (ITU-R BS.1770), a 44100
const felt = y => {
  const cut = ([b0, b1, b2], [a1, a2]) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return v => { const o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; return o; }; };
  const high = cut([1.53084, -2.65098, 1.16907], [-1.66365, 0.712595]), low = cut([1, -2, 1], [-1.98917, 0.989199]); let s = 0;
  for (const v of y) s += low(high(v)) ** 2;
  return 10 * Math.log10(s / y.length);
};
let far = 0;
for (const a of T.amps) {
  assert(known({ chain: [...a.pre, ...a.post] }) && a.look.length === 2 && a.name && a.kind && a.text, a.id);
  for (const part of RIGS.slice(0, 3)) {                    // a bateria não tem amplificador
    const s = riff(44100, part), y = boxed(a.id, mid, s, 44100), off = felt(y) - felt(s); far = Math.max(far, Math.abs(off));
    assert(Math.abs(off) < 1.5 && y.every(v => Math.abs(v) < 1.3), `${a.id} em ${part}: ${off.toFixed(1)} dB`);
  }
  for (const k of [0, 1, 2]) for (const v of [0, TOP]) { const y = boxed(a.id, mid.map((m, i) => (i === k ? v : m)), riff(44100).subarray(0, 88200), 44100); assert(y.every(o => Number.isFinite(o) && Math.abs(o) < 2.2), `${a.id}, botão ${k} em ${v}`); }
  const still = boxed(a.id, mid, new Float64Array(4000)); assert(still.every(v => Math.abs(v) < 1e-3), `${a.id} faz barulho sozinho`);
  const b = new Board(RATE, [], amp(T, a.id, mid)); for (const v of x.subarray(0, 3000)) { b.step(v, false, 0); assert(Math.abs(b.a - v - b.b) < 1e-9, 'no erro, o que se soma à gravação tira só o instrumento'); }
}
// do grave para o agudo: a medida lenta do volume dava à primeira nota aguda até 21 dB a mais
const pluck = (hz, sec, bite) => Float64Array.from({ length: sec * 44100 }, (_, i) => { const t = i % 17640 / 44100; let v = 0; for (let h = 1; h < 15 && h * hz < 16000; h++) v += Math.sin(TAU * hz * h * t) * h ** -bite; return 0.25 * v * Math.min(1, t / 0.003) * Math.exp(-3 * t); });
let jump = -99;
for (const a of T.amps) for (const [low, high] of [[pluck(41.2, 6, 1.5), pluck(165, 1, 1.5)], [pluck(41.2, 6, 3), pluck(82.4, 1, 0.5)], [pluck(82.4, 6, 1.5), pluck(660, 1, 1)]]) {
  const s = Float64Array.from([...low, ...high]), y = boxed(a.id, mid, s, 44100);
  for (let i = low.length; i + 2205 <= s.length; i += 2205) { let p = 0, q = 0; for (let k = i; k < i + 2205; k++) { p += s[k] ** 2; q += y[k] ** 2; } if (p > 0.22) jump = Math.max(jump, dB(q, p)); }
}
assert(jump < 5, `o amplificador saltou ${jump.toFixed(1)} dB do grave para o agudo`);
const lean3 = set => { const y = boxed('trio', set, noise.map((v, i) => v + 0.05 * Math.sin(TAU * 100 * i / RATE))); return [at(y, 100), at(y, 1200), at(y, 4800)]; }, flat3 = lean3(mid);       // cada botão mexe no que diz
{ const [g, m, h] = [[10, 5, 5], [5, 10, 5], [5, 5, 10]].map(lean3), up = (a, i, j) => a[i] / a[j] / (flat3[i] / flat3[j]); assert(up(g, 0, 1) > 2 && up(m, 1, 0) > 1.3 && up(h, 2, 0) > 2, `botões: ${up(g, 0, 1)} ${up(m, 1, 0)} ${up(h, 2, 0)}`); }
{ const f = [100, 650, 6000], low = Float64Array.from(tone(100), (v, i) => (v + 0.3 * Math.sin(TAU * 650 * i / RATE) + 0.3 * Math.sin(TAU * 6000 * i / RATE)) / 3); for (const [kind, hz, k] of [['low', 300, 0], ['peak', 650, 1], ['high', 2600, 2]]) { const b = new Board(RATE, [], { vol: 0, chain: [{ op: 'eq', kind, hz, db: 12 }] }), y = Float64Array.from(low, v => { b.step(v, false, 0); return b.a; }), r = f.map(v => at(y, v)); assert(r[k] > 2.5 * Math.max(...r.filter((_, i) => i !== k)), `${kind}: ${r}`); } }
const boxes = [], mine = (g, k) => { const m = amps(T, g, k); boxes.push({ got: g, kept: k === undefined ? '' : JSON.stringify(k), on: m.on, knobs: T.amps.map(a => knobs(m, a.id)) }); return m; };
assert.deepEqual(mine([]), { on: '', set: {} }, 'de início, o som da gravação'); assert.equal(mine([], { on: 'avo' }).on, '', 'amplificador que ainda não é dela'); assert.equal(mine(['cem'], { on: 'avo', set: { avo: [7, 5, 0], trio: [1, 2], radio: [11, 0, 0], nada: [1, 1, 1] } }).set.avo[0], 7);
assert.deepEqual(Object.keys(amps(T, ['cem'], { on: 'avo', set: { avo: [7, 5, 0], trio: [1, 2], radio: [11, 0, 0], nada: [1, 1, 1] } }).set), ['avo']); mine([], 7); mine([], { on: 'radio', set: 3 });
assert.deepEqual(knobs(twist(twist({ on: '', set: {} }, 'avo', 1, 6), 'avo', 0, 99), 'avo'), [10, 6, 5]); assert.equal(amp(T, '', mid), null);
assert.equal(T.amps.filter(a => a.by === null).length, 1); assert.equal(new Set(T.amps.map(a => a.look.join())).size, T.amps.length);

/* a pedaleira da pessoa */
const rigs = [], rows = l => l.map(o => o.join(':')).join(' '), got = ['estreia', 'hora', 'trinta', 'cinco-musicas', ...T.vagas.filter(Boolean)];
const kept = (g, l) => { const r = rig(T, g, l); rigs.push({ got: g, kept: l === undefined ? '' : JSON.stringify(l), out: rows(r) }); return r; };
assert.equal(rows(kept([])), 'roda:1'); assert.equal(rows(kept(got, [])), ''); assert.equal(rows(kept([], [['wah', 1], ['roda', 0]])), 'roda:0', 'pedal que ainda não é dela');
const four = kept(got, [['wah', 1], ['wah', 1], ['nada', 1], 7, ['brasa', 0], ['grota', 1], ['coro', 1], ['roda', 1]]);
assert.equal(rows(four), 'wah:1 brasa:0 grota:1 coro:1', 'uma vez cada, até encher');
assert.equal(rows(put(T, got, four, 'roda')), rows(four), 'cheia'); assert.equal(rows(put(T, got, put(T, got, four, 'brasa'), 'roda')), 'wah:1 grota:1 coro:1 roda:1');
assert.equal(rows(flip(four, 1)), 'wah:1 brasa:1 grota:1 coro:1'); assert.equal(rows(move(four, 0, 1)), 'brasa:0 wah:1 grota:1 coro:1'); assert.equal(rows(move(four, 3, 1)), rows(four));
assert.deepEqual([[], [T.vagas[1]], got].map(g => room(T, g)), [1, 2, 4], 'vagas'); assert.equal(rows(kept(['estreia', 'trinta'], [['wah', 1], ['brasa', 1]])), 'wah:1', 'sem vaga para o segundo'); assert.equal(rows(put(T, ['estreia'], [['roda', 1]], 'wah')), 'roda:1');
const marks = JSON.parse(fs.readFileSync(new URL('../shared/vida.json', import.meta.url))).conquistas.map(m => m.id); for (const v of [...T.vagas, ...T.pedais.map(p => p.by), ...T.amps.map(a => a.by)]) assert(v === null || marks.includes(v), `conquista ${v}`);
assert.equal(chains(T, four).length, 3); assert(!free({ by: null, chain: [{ op: 'futuro' }] }, []), 'bloco de um jogo mais novo');
for (const c of T.prontas) assert(c.chain.length <= T.vagas.length, c.name);
assert.equal(rows(rig(T, [...got, 'fole', 'grave'], [['fole', 1], ['zabumba', 1], ['wah', 1]], 'teclado')), 'fole:1 wah:1', 'pedal de outro instrumento');
assert.equal(shelf(T.pedais, 'baixo')[0].id, 'zabumba'); assert(!shelf(T.pedais, 'guitarra').some(p => p.para));
for (const k of RIGS) { const d = riff(44100, k), m = d.reduce((a, v) => Math.max(a, Math.abs(v)), 0); assert(d.length === RIFF * 44100 && m > 0.25 && m < 0.95, `prévia de ${k}: ${m}`); }
const demo = riff(44100); let top = 0; for (const v of demo) top = Math.max(top, Math.abs(v)); assert(demo.length === RIFF * 44100 && top > 0.3 && top < 0.95, `prévia: ${top}`);

if (process.argv[2]) {
  const s = Array.from({ length: 12000 }, (_, i) => Math.fround(x[i + 23500])), bend = i => Math.sin(i / 700), held = i => i > 500 && i < 11000;
  const run = c => { const b = new Board(RATE, c.map(chain)), out = []; s.forEach((v, i) => { b.step(v, held(i), bend(i)); if (i % 7 === 0) out.push([b.a, b.b]); }); return out; };
  fs.writeFileSync(process.argv[2], JSON.stringify({ rigs, boxes, amps: T.amps.flatMap(a => [mid, [9, 2, 7]].map(set => ({ id: a.id, set, out: (() => { const b = new Board(RATE, [chain('roda')], amp(T, a.id, set)), out = []; s.forEach((v, i) => { b.step(v, held(i), bend(i)); if (i % 7 === 0) out.push([b.a, b.b]); }); return out; })() }))), riff: Object.fromEntries(RIGS.map(k => [k, Array.from(riff(44100, k).filter((_, i) => i % 97 === 0))])), rate: RATE, x: s, live: [...T.pedais.filter(p => p.para?.includes('bateria')).map(p => [p.id]), ['lata', 'grota']].map(c => { const b = new Board(RATE, c.map(chain), null, true), out = [], d = riff(RATE, 'bateria'); for (let i = 0; i < 24000; i++) { b.step(d[i], i % 7200 < 4000, i > 15000 ? 1 : 0); if (i % 7 === 0) out.push([b.a, b.b]); } return { chain: c, out }; }), cases: [...ids.map(a => [a]), ...T.prontas.map(c => c.chain)].map(c => ({ chain: c, out: run(c) })) }));
}
console.log(`  ok   pedaleira: ${ids.length} pedais só com dados, ${combos.length} combinações a menos de ${worst.toFixed(1)} dB do som sem efeito, pico ${loudest.toFixed(2)}, sem estalo; ${T.amps.length} amplificadores a menos de ${far.toFixed(1)} dB, e do grave para o agudo até ${jump.toFixed(1)} dB`);
