#!/usr/bin/env bash
# App Android na JVM: regras iguais às da web, telas, dedos e músicas próprias. O APK de verdade é testado em
# tests/android_device.sh. Rode antes android/build_apk.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
B=build/android; T=$B/teste; OUT=build/shots/android; J="${TOOLCHAINS:-$HOME/toolchains}/json-20240303.jar"
rm -rf "$T"; mkdir -p "$T" "$OUT" "$(dirname "$J")"
if [ ! -f "$J" ]; then
  for site in https://repo1.maven.org/maven2 https://maven-central.storage-download.googleapis.com/maven2; do   # o segundo é o espelho do Google
    curl -fsSL --retry 2 --connect-timeout 20 --speed-limit 1000 --speed-time 30 -o "$J.new" $site/org/json/json/20240303/json-20240303.jar && break
  done
  echo "3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed  $J.new" | sha256sum -c --quiet
  mv "$J.new" "$J"
fi
python3 -c "from PIL import Image; [Image.open(f'$B/assets/{n}.webp').convert('RGBA').save(f'$T/{n}.png') for n in ('atlas', 'retratos', 'hud', 'vida', 'pedais', 'amps', 'luas', 'bateria', 'moldura', 'opcoes')]; [Image.open(f'web/assets/{n}.webp').convert('RGBA').save(f'$T/{n}.png') for n in ('feira', 'encruzilhada')]; Image.open('web/assets/mao/sinais.webp').convert('RGBA').save('$T/sinais.png')"      # o Java2D não lê WebP
mkdir -p "$T/oficina"; python3 -c "from PIL import Image; import glob, os; [Image.open(f).convert('RGBA').save('$T/oficina/' + os.path.basename(f)[:-4] + 'png') for f in glob.glob('web/assets/oficina/*.webp')]"
mkdir -p "$T/causo"; python3 -c "from PIL import Image; import json; [Image.open('web/assets/causo/' + e['file']).convert('RGBA').save(f'$T/causo/{n}.png') for n, e in json.load(open('shared/causo-arquivos.json')).items()]"
# Os testes tocam as músicas de tests/songs; a que vai no APK é conferida à parte (publicada)
A="$B/assets-teste"; rm -rf "$A"; mkdir -p "$A/songs"; cp -r "$B/assets/." "$A"; rm -rf "$A/charts" "$A"/songs/*
cp -r tests/songs/charts tests/songs/catalog.json "$A"; for f in baiao-do-quintal coco-do-lobisomem frevo-do-saci; do : >"$A/songs/$f.ogg"; done
javac -nowarn -encoding UTF-8 -cp "$J" -d "$T" $(find tests/android -name '*.java') \
  $(ls android/src/br/guitarrero/*.java | grep -vE 'MainActivity|Installed|Away|DeviceSound|DeviceTheme|DeviceMix|DeviceRig|DeviceDecoder|DeviceDisc|GlStage|WebVoice|WebEar|WebHand|DeviceMidi|DeviceMotion|DeviceMic|DeviceMeme|DeviceEye|DeviceSlip|DeviceFalls|/Bell\.java|/Hint\.java') "$B"/gen/br/guitarrero/{Cena,Tinta}.java
node --input-type=module - >"$T/roteiro.json" <<'JS'
import { Play, LANES, masks } from './web/js/game.js';
import { sideOf, spin, HAMMER } from './web/js/thumbs.js';
import { wayOf } from './web/js/moons.js';
import { Feel } from './web/js/feel.js';
import { Props } from './web/js/props.js';
import { Past, COLS } from './web/js/past.js';
import { marked } from './tests/thumbs_test.mjs';
import fs from 'node:fs';
const out = [];
let seed = 8, spins = 0, slides = 0, twice = 0, tied = 0;
const bar = past => { let a = 0; for (let c = 0; c < COLS; c++) { const { tall, parts } = past.sum(c); a = a * 0.9 + tall; for (const [l, till] of parts) a += (l + 2) * till; } return a; };       // o que está pintado na barra do topo
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (const f of [...fs.readdirSync('tests/songs/charts').map(f => 'tests/songs/charts/' + f), 'shared/charts/na-gruta-do-rei-da-montanha.json']) for (const lanes of LANES) for (const mode of ['auto', 'bom', 'ruim', 'dedos', 'dedo ruim', 'manche', 'sem setas', 'teclado']) {
  const plain = JSON.parse(fs.readFileSync(f)), diff = Math.floor(rnd() * 4), chart = rnd() < 0.5 ? marked(plain, diff, rnd) : plain, col = { 2: 3, 3: 5, 4: 4, 5: 5, 6: 6 }[lanes];
  const touch = mode === 'manche' || mode === 'teclado' ? { split: true, easy: true, fair: true } : mode === 'sem setas' ? { split: rnd() < 0.5, easy: false, flat: true, fair: true, pins: rnd() < 0.3 } : mode.startsWith('dedo') ? { split: rnd() < 0.7, easy: true, moons: rnd() < 0.8, slide: rnd() < 0.8, tie: rnd() < 0.8, pins: rnd() < 0.3 } : null;       // os três do fim são da sala
  if (touch) for (const n of chart.notes[diff]) if (rnd() < 0.12 && lanes > 2) n[col] = (1 << Math.min(lanes, 3 + Math.floor(rnd() * 3))) - 1;     // as do projeto não têm combinação grande
  if (touch && chart.moves) for (const [a, b, how] of chart.moves) if (how === 1 && lanes > 2 && rnd() < 0.35) for (const n of chart.notes[diff]) if (n[0] === a || n[0] === b) n[col] = 5 << Math.floor(rnd() * (lanes - 2));      // slide de acorde (#250)
  const drawn = masks(chart.notes[diff], lanes), notes = chart.notes[diff].map((n, i) => [n[0], n[1], n[2], drawn[i]]), steps = [], want = [];
  const p = new Play(chart, diff, lanes, { auto: mode === 'auto', touch });
  p.stick = mode === 'manche'; p.bare = mode === 'teclado';
  if (touch?.flat && p.notes.some(n => n.pull)) throw new Error('seta em sala sem setas');
  if (touch && !touch.flat && lanes > 2 && p.notes.some(n => n.pull?.some(d => d)) === false) throw new Error('nenhuma nota de arrastar');
  const press = p.notes.map(n => n.mask);
  let i = 0, held = 0, up = [], pulls = [], now = 0, beat = 0;
  const len = notes.length % 2 ? 47000 : 400000, felt = [], feel = new Feel(ms => felt.push(Math.floor(now), ms)), props = new Props(), past = new Past(p, len), fresh = [];
  const late = notes.map(() => /ruim/.test(mode) ? rnd() * 300 - 150 : rnd() * 120 - 60);
  for (let t = 0; t < 45000; t += 10 + rnd() * 14) {
    let down = 0;
    up = up.filter(u => u[0] > t || (held &= ~u[1], false));
    while (i < notes.length && notes[i][0] + late[i] <= t) {
      const a = p.notes[i].from, b = p.notes[i].to;
      if (p.notes[i].tie && a.st === 1 && !p.notes[i].cut && held & a.mask) {      // ligada: bate com a primeira segurada, ou solta só a primeira
        tied++; up = up.filter(u => u[1] !== a.mask);
        if (p.notes[i].tie === HAMMER) { down |= press[i]; up.push([t + 30, a.mask]); } else held = held & ~a.mask | press[i];
        up.push([t + 60 + notes[i][1] * rnd(), press[i]]); i++; continue;
      }
      if (a?.st === 1 && !p.notes[i].tie && !p.notes[i].cut && held & a.mask) { slides++; const pair = press[i] & press[i] - 1, one = pair && mode !== 'dedos' && rnd() < 0.3; if (pair) twice++; held = held & ~a.mask | press[i]; up = up.filter(u => u[1] !== a.mask); up.push([Math.max(t + 60, notes[i][0] + 40) + notes[i][1] * rnd(), press[i]]); pulls.push([t, (one ? pair : press[i]) << 12]); i++; continue; }      // slide: chega sem apertar
      if (a) { up = up.filter(u => u[1] !== a.mask); held &= ~a.mask; }
      if (b) { down |= press[i]; up.push([mode === 'dedos' || rnd() < 0.7 ? 1e9 : t + 40 + rnd() * 300, press[i]]); i++; continue; }
      down |= press[i]; const n = p.notes[i], drag = n.pull || n.moon ? t + 20 + rnd() * (mode === 'dedos' ? 220 : 700) : 0; if (drag && n.moon) { spins++; for (const s of [0, 1]) if (n.turn[s]) { const good = rnd() < 0.85 || mode === 'dedos'; pulls.push([drag + 300, spin(s, (good ? n.moon : 1) << (wayOf(n.turn[s]) > 0 === good ? 0 : 2))]); } } else if (drag) pulls.push([drag, rnd() < 0.85 || mode === 'dedos' ? n.pull : n.pull.map(d => d && d % 4 + 1)]); up.push([Math.max(t + 40 + notes[i][1] * rnd() * 1.2, mode === 'dedos' && drag ? drag + (n.moon ? 330 : 30) : 0), press[i]]); i++; }
    if (mode === 'ruim' && rnd() < 0.004) down |= 1 << Math.floor(rnd() * lanes);
    held |= down;
    let swipes = 0;
    pulls = pulls.filter(([at, d]) => at > t || (d > 0 ? swipes |= d : d.forEach((v, s) => { if (v) swipes |= 1 << s * 4 + v - 1; }), false));
    const star = rnd() < 0.01 ? 1 : 0;
    steps.push([t, held, down, star, swipes]);
    p.step(t, held, down, swipes);
    if (star) p.star();
    now = t;
    while (beat + 1 < chart.beats.length && chart.beats[beat + 1] <= t) beat++;
    feel.step(beat, chart.beats[beat], chart.bars.includes(beat), t, p);
    props.step(t, p, seed % 97 === 0);
    steps.at(-1).push(seed % 97 === 0 ? 1 : 0);
    for (const c of [...past.step()].sort((a, b) => a - b)) fresh.push(c);
    if (steps.length % 50 === 0) want.push([p.hits, p.misses, p.combo, p.score, p.rock, p.sp, +p.spOn, p.mult, p.stars, p.gone.length, p.slipFlash, p.cord.reduce((a, c) => a * 3 + c.kind + c.t / 1000, 0), props.fire, props.logs, props.cock, props.gold, props.coins.length, props.face, props.arm, props.swing, props.phase, props.drape, props.level, props.needle, props.glow(p),
      p.notes.reduce((a, n) => a + (n.end ?? []).reduce((b, e) => b + e, 0), 0), p.notes.reduce((a, n) => a + (n.off ?? 0) * (n.ms % 7 + 1), 0), fresh.reduce((a, c) => (a * 31 + c + 1) % 1000003, 7), bar(past)]);
  }
  if (['dedos', 'teclado', 'manche'].includes(mode) && p.hits < p.first * (mode === 'manche' ? 0.6 : 0.9)) throw new Error(`dedos: ${p.hits} de ${p.first}`);
  out.push({ stick: p.stick, bare: p.bare, len, felt, beats: chart.beats, bars: chart.bars, moves: chart.moves ?? null, climax: chart.climax ?? null, touch, diff, lanes, auto: mode === 'auto', notes, steps, want });
}
if (tied < 30) throw new Error(`só ${tied} ligadas`);
if (slides < 12 || twice < 5) throw new Error(`só ${slides} slides, ${twice} duplos`);
if (spins < 8) throw new Error(`só ${spins} luas no toque`);
console.log(JSON.stringify(out));
JS
node --input-type=module - >"$T/sincronismo.json" <<'JS'
import { SyncClock, Ghost, Chase, glide, unpack } from './web/js/sync.js';
import { FILTERS } from './web/js/filters.js';
let seed = 5;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, c = new SyncClock(), g = new Ghost(), clock = [], ghost = [];
for (let i = 0, t = 1000; i < 400; i++, t += 100 + rnd() * 2500) {
  const up = 20 + rnd() * 90, down = 20 + rnd() * 90, s = Math.floor(t * 1.00005 + 777000 + up);
  c.add(t, s, t + up + down);
  const hold = i > 40 && rnd() < 0.8;
  clock.push([t, s, t + up + down, hold ? 1 : 0, c.now(t + 250, hold)]);
}
for (let i = 0, t = -500, score = 0; i < 2000; i++, t += 16) {
  if (rnd() < 0.3) score += Math.floor(rnd() * 200);
  const m = rnd() < 0.4 ? [Math.max(0, i - Math.floor(rnd() * 4)), Math.round(t - rnd() * 90), score, rnd() < 0.05 ? 0 : i, 2, 500] : null;
  if (m) g.push(unpack(m.join()));
  ghost.push([t, m, g.look(t)]);
}
const p = new Chase(), pace = [], needle = [];
for (let i = 0, t = 0, slip = 70, v = 500; i < 4000; i++) {
  const dt = 12 + rnd() * 10, seen = slip + rnd() * 6 - 3 + (rnd() < 0.02 ? 90 : 0), want = Math.floor(rnd() * 1000);
  if (i === 1500) slip = -240; if (i === 3000) slip = 10;
  const speed = p.step(t += dt, seen); pace.push([t, seen, speed]); slip += (speed - 1) * dt;
  needle.push([v, want, dt, v = glide(v, want, dt)]);
}
console.log(JSON.stringify({ pace, needle, filters: FILTERS.map(f => [f.id, f.name, f.about]), clock, ghost, bad: ['', 'x', '1,2,3,4,5', '1,2,3,4,0,5', '1,2,3,4,1,1001', '1,2,3,4,1,-1', '12345678,1,1,1,1,1', '1,2,3,4,1,1000,7'].map(s => [s, unpack(s)]) }));
JS
node --input-type=module - >"$T/letras.json" <<'JS'
import { cut, parseLrc } from './web/js/lyrics.js';
let seed = 11;
const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, out = ['', '[offset:+250]\r\n[00:01.5][00:04.25] Dois <00:02.00>tempos \r\n[00:03]x\r\nlixo'];
for (let i = 0; i < 60; i++) out.push(Array.from({ length: 1 + rnd(30) }, () => `[0${rnd(3)}:${10 + rnd(50)}.${10 + rnd(90)}]` + Array.from({ length: rnd(24) }, () => 'çaãeio'.slice(rnd(6)).repeat([1, 1, 2, 9][rnd(4)])).join(' ')).join('\n'));
console.log(JSON.stringify(out.map(lrc => ({ lrc, want: cut(parseLrc(lrc, 2000)) }))));
JS
node --input-type=module - >"$T/acordes.json" <<'JS'
import { chordColor, boardColor, guesses, merged } from './web/js/chords.js';
const n = [...'ABCDEFG'].flatMap(k => ['', '#', 'b'].flatMap(a => ['', 'm', '5', '7', 'm7', 'dim', 'maj7'].map(q => k + a + q))).concat('N.C.', 'H'), l = n.map((x, i) => [500 + i * 300, x]);
const pack = c => c[0] << 16 | c[1] << 8 | c[2];
console.log(JSON.stringify([l, n.map(x => pack(chordColor(x))), Array.from({ length: 900 }, (_, i) => { const c = boardColor(l, i * 37); return c ? pack(c.split(',').map(Number)) : -1; }), guesses([...l, ...l.slice(9, 20)].filter(x => !/maj/.test(x[1])), 5), l.filter(x => x[1] !== 'N.C.' && x[1] !== 'H').map((_, i) => guesses(l, i))]));
JS
node --input-type=module - >"$T/brasas.json" <<'JS'
import { push, spark, rise, flicker } from './web/js/ember.js';
console.log(JSON.stringify(Array.from({ length: 400 }, (_, k) => { const t = k * 37.7 - 900; return [t, push(t), flicker(t), ...[0, 1, 2, 3, 5, 6].flatMap(i => [...spark(t, i), ...rise(t, i)])]; })));
JS
for f in coco-do-lobisomem baiao-do-quintal; do ffmpeg -v error -y -i tests/songs/songs/$f.mp3 -ac 1 -ar 22050 -f s16le "$T/$f.raw"; done
node --input-type=module - "$T" <<'JS'
import fs from 'node:fs';
import { transcribe } from './web/js/transcribe.js';
import { close, ease, open } from './web/js/edit.js';
for (const f of ['coco-do-lobisomem', 'baiao-do-quintal']) {
  const b = fs.readFileSync(`${process.argv[2]}/${f}.raw`), r = transcribe(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), 2000);
  if (JSON.stringify(close(ease(open(r)), r)) !== JSON.stringify(r)) throw new Error(`${f}: reduzir do Expert no editor não dá as notas do gerador`);
  fs.writeFileSync(`${process.argv[2]}/${f}.web`, JSON.stringify([r.beats, r.bars, r.notes, r.chords]));
}
JS
# Tocar com gestos: beliscões que chegam atrasados e fora de compasso, e a partida que sai deles
node --input-type=module - >"$T/mao.json" <<'JS'
import { Air } from './web/js/air.js';
import { Play } from './web/js/game.js';
import fs from 'node:fs';
const out = [], LANES = [2, 4, 5, 6];
let seed = 19;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (const f of fs.readdirSync('tests/songs/charts')) for (const lanes of LANES) for (const mode of ['bom', 'ruim']) {
  const chart = JSON.parse(fs.readFileSync('tests/songs/charts/' + f)), diff = Math.floor(rnd() * 4), col = 3 + LANES.indexOf(lanes);
  if (lanes > 2) for (const n of chart.notes[diff]) if (rnd() < 0.12) n[col] = (1 << Math.min(lanes, 3 + Math.floor(rnd() * 3))) - 1;
  const notes = chart.notes[diff].map(n => [n[0], n[1], n[2], n[col]]), p = new Play(chart, diff, lanes, { touch: { split: true, air: true } });
  if (p.notes.some(n => n.pull)) throw new Error('nota de arrastar no modo mão');
  const cut = p.notes.map(n => [n.mask, n.sus, n.worth]);
  const lag = 60 + Math.floor(rnd() * 120), fix = Math.floor(rnd() * 80) - 20, air = new Air(lag, fix), moves = [], steps = [];
  p.notes.forEach((n, k) => {
    const t = n.ms + (mode === 'bom' ? rnd() * 80 - 40 : rnd() * 320 - 160), next = p.notes[k + 1]?.ms ?? 1e9;
    moves.push([t, n.mask, 1], [Math.max(t + 1, Math.min(next - 41, t + 50 + n.sus * (mode === 'bom' ? 1 : rnd()))), n.mask, 0]);
  });
  moves.sort((a, b) => a[0] - b[0]);
  let held = 0, i = 0, news = [], when = 0;
  for (let t = 0; t < 45000; t += 10 + rnd() * 14) {
    const put = [];
    for (; i < moves.length && moves[i][0] <= t; i++) { held = moves[i][2] ? held | moves[i][1] : held & ~moves[i][1]; when = Math.max(when, t + rnd() * (lag - fix > 30 ? lag - fix - 30 : 0)); news.push([when, moves[i][0] + fix - rnd() * 25, held]); }      // a câmera entrega depois, e cada mão no seu ritmo: nem sempre na ordem
    while (news.length && news[0][0] <= t) { const [, at, h] = news.shift(); put.push([at, h]); air.put(at, h); }
    const got = air.read(t), star = rnd() < 0.01 ? 1 : 0;
    p.step(t - lag, got.held, got.down, 0);
    if (star) p.star();
    steps.push([t, put, star, [got.held, got.down, p.hits, p.misses, p.combo, p.score, p.rock, p.sp, p.mult]]);
  }
  if (mode === 'bom' && p.hits < p.first * 0.93) throw new Error(`mão: ${p.hits} de ${p.first}`);
  out.push({ diff, lanes, lag, fix, notes, cut, steps });
}
console.log(JSON.stringify(out));
JS
# Tocar em Libras: as notas viram letras, e a partida de quem chega adiantado, atrasado ou não faz o sinal
node --input-type=module - >"$T/libras.json" <<'JS'
import { signChart, due, LATE, SIGNS } from './web/js/libras.js';
import { Play } from './web/js/game.js';
import fs from 'node:fs';
const out = [];
let seed = 23, missed = 0;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (const f of fs.readdirSync('tests/songs/charts')) for (let diff = 0; diff < 4; diff++) for (const known of [[0, 1], [1, 3, 5], [2, 4], [0, 2, 3, 4], [0, 1, 2, 3, 4, 5]]) {
  const chart = JSON.parse(fs.readFileSync('tests/songs/charts/' + f)), made = signChart(chart, diff, known), p = new Play(made, diff, 6, { late: LATE }), steps = [];
  if (p.notes.length < 10 || p.notes.some((n, i) => i && n.mask === p.notes[i - 1].mask)) throw new Error('sinais: ' + f);
  const plan = p.notes.map(n => (rnd() < 0.15 ? null : n.ms - 700 + rnd() * 1100));       // null: não fez; o resto, de bem adiantado até tarde demais
  let i = 0, held = 0;
  for (let t = 0; t < 45000; t += 10 + rnd() * 14) {
    while (i < plan.length && (plan[i] === null ? p.notes[i].ms : plan[i]) <= t) { held = plan[i] === null ? 0 : p.notes[i].mask | (rnd() < 0.2 ? 1 << Math.floor(rnd() * 6) : 0); i++; }
    if (rnd() < 0.01) held = 1 << Math.floor(rnd() * 6);
    const d = due(p, t, held);
    p.step(t, held, d);
    steps.push([t, held, d, p.notes.slice(p.first, p.first + 3).find(n => !n.st)?.mask ?? 0, p.hits, p.misses, p.combo, p.score, p.rock, p.mult]);
  }
  if (p.hits < 5) throw new Error(`sinais: ${p.hits} de ${p.first}`);
  missed += p.misses;
  out.push({ diff, known, late: LATE, keys: SIGNS.map(s => s.key), all: chart.notes[diff].map(n => [n[0], n[1], n[2], n[6]]), beats: chart.beats, bars: chart.bars, want: made.notes[diff].map(n => [n[0], n[6]]), steps });
}
if (missed < 50) throw new Error(`sinais perdidos: ${missed}`);
console.log(JSON.stringify(out));
JS
node tests/olho_test.mjs
node tests/libras_test.mjs "$T/letras-libras.json" >/dev/null
node tests/eye_test.mjs "$T/olhar.json" "$T/olhar.imagens"
node tests/arm_test.mjs "$T/braco.json"
JSON="$J" node tests/olho_nativo_test.mjs
node tests/android/mao_page.mjs "$B/assets/mao"
node tests/edit_test.mjs "$T/edicao.json"
node tests/tags_test.mjs "$T/etiquetas.json"
node tests/life_test.mjs "$T/vida.json"
node tests/cup_test.mjs "$T/torneios.json"
node tests/pals_test.mjs "$T/jogadores.json"
node tests/roda_test.mjs "$T/roda.json"
node tests/fim_test.mjs "$B/assets/sfx"
node tests/fire_test.mjs
node tests/moons_test.mjs "$T/luas.json"
node tests/gritos_test.mjs
node tests/moves_test.mjs "$T/manobras.json"
node tests/thumbs_test.mjs
node tests/kit_test.mjs "$T/bateria.json"
node tests/pace_test.mjs "$T/ritmo.json"
node tests/acts_test.mjs "$T/turma.json"
node tests/entrance_test.mjs "$T/largada.json"
node tests/pack_test.mjs "$T/pacote.json"
node tests/disc_android.mjs "$T/disco"
node tests/clean_test.mjs "$T/limpeza.json"
node tests/tilt_test.mjs "$T/gestos.json"
node tests/scores_test.mjs "$T/marcas.json"
node tests/pitch_test.mjs "$T/voz.json"
node tests/sing_test.mjs "$T/canto.json"
node tests/folk_test.mjs "$T/quintal.json"
node tests/duo_test.mjs "$T/duo.json"
node tests/home_test.mjs "$T/home.json"
node tests/previa_test.mjs "$T/previa.json"
node tests/silaba_test.mjs "$T/silabas.json"
node tests/clicks_test.mjs "$T/cliques.json"
node tests/tape_test.mjs "$T/plateia.json"
node tests/options_test.mjs
node tests/buttons_test.mjs
node tests/rival_test.mjs "$T/outra.json"
node tests/memes_test.mjs "$T/memes.json"
node tests/lens_test.mjs "$T/camera.json"
node tests/lift_test.mjs "$T/faixa.json"
node tests/pedal_test.mjs "$T/pedais.json"
node tests/gesto_test.mjs "$T/gestos-som.json"
node tests/coro_test.mjs "$T/coro.json"
node tests/drill_test.mjs "$T/treino.json"
node tests/causo_test.mjs "$T/historia.json"
node tests/arrange_test.mjs "$T/botoes.json"
node tests/campanha_test.mjs "$T/campanha.json"
node tests/oficina_test.mjs "$T/oficina.json"
node tests/nomes_test.mjs
[ "${1:-}" = compila ] && exit 0
# A velocidade do som é da API 23: só a classe que o Android 5 nunca abre pode citar PlaybackParams
for c in "$B"/classes/br/guitarrero/*.class; do
  if grep -q 'android/media/PlaybackParams' "$c" && [ "$(basename "$c" .class)" != 'DeviceSound$Slow' ]; then echo "  FALHOU $c carrega PlaybackParams no Android 5"; exit 1; fi
  if grep -q 'android/media/AudioDeviceInfo' "$c" && [ "$(basename "$c" .class)" != 'DeviceMic$Which' ]; then echo "  FALHOU $c carrega AudioDeviceInfo no Android 5"; exit 1; fi
done
# O Android 5 não tem android.media.midi: só a DeviceMidi pode citar esse pacote, e só a MainActivity, com a versão conferida, a chama
for c in "$B"/classes/br/guitarrero/*.class; do
  n=$(basename "$c" .class)
  case "$n" in DeviceMidi*) continue ;; esac
  if grep -q 'android/media/midi' "$c" || { [ "$n" != MainActivity ] && grep -q 'br/guitarrero/DeviceMidi' "$c"; }; then echo "  FALHOU $n carrega MIDI no Android 5"; exit 1; fi
done
# O motor nativo da separação dá as mesmas notas do WebAssembly, com um ou mais núcleos, e continua do meio (#172)
node tests/motor_test.mjs
tools/build_nativo.sh aqui "$T"
# Muitos casos correm no relógio de verdade: todos de uma vez, a máquina engasga e eles estouram o tempo sem defeito nenhum
bad=0; pids=(); most=$(($(nproc) * 2))
for k in ${CASO:-treino campanha licoes ritmo torneios jogadores conversa opcoes memes plateia assistir outra quintal camera feira duo voz cantar cantar-sala partes marcas faixa pedais gestos limpeza meio editor faixas gravar bateria disco luas manobras turma slide vida etiquetas pacote conta sincronismo bloco publicada relogio lan download estudio fila fora avisos quedas macaco edicao refazer gerador semouvir largada entrada apresenta controle mao olhar ajustar letras regras telas passos previa silabas cliques minhas pinos empe 2 3 4 5 6 oficina historia cenas botoes}; do while [ "$(jobs -rp | wc -l)" -ge $most ]; do sleep 0.1; done; java -Djava.awt.headless=true -Djava.library.path="$T" -Dstdout.encoding=UTF-8 -cp "$T:$J" br.guitarrero.Check $k "$A" "$OUT" "$T/roteiro.json" 2>"$T/$k.err" & pids+=($!); done
for p in "${pids[@]}"; do wait "$p" || bad=1; done
if [ -z "${CASO:-}" ] && [ $bad = 0 ]; then      # os sons do menu (#189): entre todos os casos, passou-se por todas as telas que têm botão e som
  silent=$(comm -23 <(sed -nE 's/^ *enum Screen \{ (.*) \}/\1/p' android/src/br/guitarrero/Game.java | tr -d ' ' | tr ',' '\n' | grep -vxE 'PLAY|TRAIN|DRILL|TUNER|WATCH|SCENE' | sort) <(cat "$OUT"/sons-*.txt | sort -u))
  [ -z "$silent" ] && echo "  ok   sons do menu em todas as telas" || { echo "  FALHOU sons do menu, telas sem conferir: $(echo $silent)"; bad=1; }
fi
[ $bad = 0 ] && echo "ANDROID OK (fotos em $OUT)" || { grep -hv "Picked up" "$T"/*.err | head -20; exit 1; }
