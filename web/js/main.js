import { ROM, DATA, AUDIO, LYRICS } from './config.js';
import { loadArt, logo, fit, pace, sharpness, keepSharp, side, W, H } from './art.js';
import { drawYard, loadYard, gpu, yardCost, yardGL } from './yard.js';
import { singing, drawBoard, drawHud, laneAt, say, saying, setLyrics, setChords, shown, lyricAt, resetView } from './view.js';
import { Play } from './game.js';
import { PRE, OPENS, FULL, AGAIN, NONE, FADE, stageAt, countAt, drawCount, drawPlaza, drawDark } from './entrance.js';
import { shut, lintel } from './hud.js';
import { Input, KEYS } from './input.js';
import * as snd from './sound.js';
import { Net } from './net.js';
import { Ghost, pack, unpack } from './sync.js';
import { Voice } from './voice.js';
import { Menus } from './menus.js';
import { FILTERS } from './filters.js';
import { lyricsFor } from './lyrics.js';
import { Feel, HUM } from './feel.js';
import { boardColor, chordAt, guesses, merged, KINDS, NOTES } from './chords.js';
import * as studio from './studio.js';
import { Redo } from './redo.js';
import * as burner from './burn.js';
import { CDR_MS, MAX_MS, MAX_SONGS } from './disc.js';
import { phrase, rate, setPhrases } from './phrases.js';
import * as perfil from './perfil.js';

const $ = s => document.querySelector(s), canvas = $('#jogo');
let c;                                                               // transparente por cima do cenário; opaca se for ela quem o pinta
const auto = new URLSearchParams(location.search).has('auto');       // o robô joga: usado no teste e como demonstração
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const input = new Input(), feel = new Feel((ms, force) => input.buzz(ms, force));
const sharp = local && new URLSearchParams(location.search).has('nitido');
const touch = matchMedia('(pointer: coarse)').matches;
const SPEEDS = [1, 1.25, 1.5];
const saved = (() => { try { return JSON.parse(localStorage.guitarrero || '{}'); } catch { return {}; } })();
const opt = { diff: 1, lanes: 5, speed: 0, offset: 0, best: {}, name: '', lyrics: true, silent: false, bar: true, chords: true, tint: true, strings: true, split: true, pulls: false, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, buzz: true, hum: true, ...saved };
const store = () => { try { localStorage.guitarrero = JSON.stringify(opt); } catch { /* navegação privada */ } };

let cat, tab = 'todas', sel = null, play = null, chart = null, screen = 'menu', loading = null, over = 0, mended = [];
let menus = null;
let entry = NONE, skipped = null, ending = null, ended = 0;                  // entrada da música; ending: a cortina fechando no fim; ended: quando fechou
let net = null, room = null, match = null, mate = null, ghost = null, voice = null, sentAt = 0, sentN = 0, directAt = 0, quitAt = 0;   // match: partida on-line em andamento

/* ------------------------------------------------ telas */

function show(name) {
  screen = name;
  if (name !== 'jogo') feel.stop();
  document.body.dataset.tela = name;
  document.querySelectorAll('[data-in]').forEach(e => { e.hidden = !e.dataset.in.split(' ').includes(name); });
  input.active = name === 'jogo';
  if (name === 'menu') menus.draw();
  if (name === 'musica') menus.draw('musica', sel.title, true);
  if (name === 'musicas') { $('#voltar-menu').hidden = false; drawChoice(); }
  const focus = name === 'musicas' ? $('#lista [aria-current=true]') : document.querySelector(`[data-in="${name}"] [data-foco]`);
  if (focus) focus.focus({ preventScroll: true });
}

const songs = () => cat.songs.filter(s => tab === 'todas' || s.category === tab);
const mmss = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const mapOf = s => (s.rev ? `${s.id}~${s.rev}` : s.id);                 // música do estúdio com notas refeitas: outro mapa, outro recorde
const oldKey = s => `${mapOf(s)}/${opt.diff}/${opt.lanes}`, bestKey = s => `${oldKey(s)}/2`;
// Recorde da regra antiga (multiplicador até 4x): valem as estrelas; os pontos não se comparam com os de agora
const bestOf = s => opt.best[bestKey(s)] ?? (opt.best[oldKey(s)] && { ...opt.best[oldKey(s)], score: 0 });

const tabs = () => [{ id: 'todas', name: 'Todas' }, ...cat.categories];

function drawList() {
  $('#lista').replaceChildren(...songs().map(s => {
    const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), d = document.createElement('small');
    b.type = 'button'; b.className = 'linha'; b.dataset.id = s.id; b.setAttribute('aria-current', s === sel);
    n.textContent = s.title;
    const best = bestOf(s);
    if (best) { d.textContent = '★'.repeat(best.stars); d.setAttribute('aria-label', `${best.score ? `recorde ${best.score.toLocaleString('pt-BR')}, ` : ''}${best.stars} estrelas`); }
    b.append(n, d);
    b.onfocus = () => { if (sel !== s) { sel = s; drawChoice(); } };
    b.onclick = () => { sel = s; show('musica'); };
    li.append(b);
    return li;
  }));
  drawChoice();
}

// Só o que muda ao trocar de música
function drawChoice() {
  document.querySelectorAll('#lista button').forEach(b => b.setAttribute('aria-current', b.dataset.id === sel?.id));
  $('#lista [aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  const name = tabs().find(k => k.id === tab).name;
  $('#op-aba').textContent = `‹ ${name} ›`;
  $('#op-aba').setAttribute('aria-label', `Aba: ${name}`);
  if (screen !== 'musicas') return;
  if (sel && opt.song !== sel.id) { opt.song = sel.id; store(); }
  menus.say(sel ? about(sel) : 'Nenhuma música nesta aba.', '', 'aba');
}
function about(s) {
  const best = bestOf(s);
  return [s.artist, mmss(s.length_ms), s.notes[opt.diff] ? `${s.notes[opt.diff]} notas no ${cat.difficulties[opt.diff]}` : `Sem notas no ${cat.difficulties[opt.diff]}`, best?.score ? `Recorde ${best.score.toLocaleString('pt-BR')}` : best ? '★'.repeat(best.stars) : ''].filter(Boolean).join('\n');
}

const speedName = i => `${SPEEDS[i] === 1 ? '1.0' : SPEEDS[i]}x`;
const step = (list, now, by) => list[(list.indexOf(now) + by + list.length) % list.length];
function turnTab(by) {
  tab = step(tabs().map(k => k.id), tab, by);
  if (!songs().includes(sel)) sel = songs()[0] ?? null;
  opt.aba = tab; store();
  drawList();
  $('#lista [aria-current=true]')?.focus({ preventScroll: true });
}

/* O que faz cada item de shared/menus.json (o contrato está em menus.js) */
const flag = (key, after) => ({ on: () => opt[key], turn: () => { opt[key] = !opt[key]; apply(); after?.(); } });
const online = () => !!net;
const acts = {
  tocar: { go: () => show('musicas') },
  coop: { can: online, go: () => { warn(''); openOnline('dupla'); } }, duelo: { can: online, go: () => { warn(''); openOnline('duelo'); } }, ranking: { can: online, go: () => openRanking() },
  colocar: { go: () => openStudio('colocar') }, organizar: { go: () => openStudio('organizar') }, copia: { go: () => openStudio('copia') }, disco: { go: () => openDisc() },
  baixar: { go: () => openRom() },
  comecar: { go: () => begin(), about: () => about(sel) },
  diff: { get: () => cat.difficulties[opt.diff], turn: d => { opt.diff = step(cat.difficulties.map((x, i) => i), opt.diff, d); drawList(); } },      // as estrelas são de cada dificuldade
  lanes: { get: () => opt.lanes, turn: d => { opt.lanes = step(cat.lanes, opt.lanes, d); drawList(); } },
  speed: { get: () => speedName(opt.speed), turn: d => { opt.speed = step(SPEEDS.map((x, i) => i), opt.speed, d); drawSpeed(); } },
  offset: { arrows: true, get: () => `${opt.offset} ms`, turn: d => { opt.offset = Math.max(-150, Math.min(300, opt.offset + d * 5)); drawOffset(); } },
  split: { can: () => touch, ...flag('split') }, pulls: { can: () => touch, ...flag('pulls') },
  bar: flag('bar'), chords: flag('chords'), tint: flag('tint'), strings: flag('strings'), silent: flag('silent'), calm: flag('calm'),
  lyrics: flag('lyrics', () => { if (!play) return; if (opt.lyrics && !lyrics) findLyrics(sel); else setLyrics(opt.lyrics ? lyrics : []); }),
  buzz: flag('buzz', () => { if (opt.buzz) input.buzz(120, 0.8); }), hum: flag('hum', () => { if (opt.hum && opt.buzz) input.buzz(600, HUM); }),
  vroom: { can: online, ...flag('vroom', () => voice.apply()) },
};
function apply() {                                          // leva os ajustes a quem os usa
  feel.on = opt.buzz; feel.hum = opt.hum; feel.lights = opt.silent;
  if (!feel.on || !feel.hum) feel.stop();
  for (const k in shown) shown[k] = opt[k];
}
const drawSpeed = () => choices('.op-speed', SPEEDS.map((x, i) => [i, speedName(i)]), 'speed');
function drawOffset() { $('#atraso').value = opt.offset; $('#atraso-valor').textContent = `${opt.offset} ms`; }
/** Opções a partir da pausa: a mesma árvore, e a volta é para a pausa. */
function pauseOptions() { menus.path = ['opcoes']; show('menu'); }

// Setas do teclado e do controle nos menus
function walk(dx, dy) {
  const list = [...document.querySelectorAll('#menu .linha')].filter(e => e.offsetParent), i = list.indexOf(document.activeElement);
  if (dy) (list[(i + dy + list.length) % list.length] ?? list[0])?.focus();
  else if (screen === 'musicas') turnTab(dx);
  else menus.turn(menus.now, dx);
}
function back() {                                           // sempre um nível
  if (screen === 'musica') return show('musicas');
  if (screen === 'musicas') return show('menu');
  if (!menus.up() && play) { menus.path = ['principal']; drawFix(); show('pausa'); }
}
const onMenu = () => ['menu', 'musicas', 'musica'].includes(screen) && !document.querySelector('dialog[open]');
addEventListener('keydown', e => {
  if (!onMenu() || e.ctrlKey || e.metaKey || e.altKey) return;
  const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (go) { walk(...go); e.preventDefault(); }
  if (e.key === 'Escape') { e.stopImmediatePropagation(); back(); }        // o mesmo Esc não sai também da pausa
});

function choices(box, names, key, after) {
  document.querySelectorAll(box).forEach(el => {
    el.replaceChildren(...names.map(([v, label]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', opt[key] === v);
      b.onclick = () => { opt[key] = v; store(); choices(box, names, key, after); after?.(); };
      return b;
    }));
  });
}

/* ------------------------------------------------ partida */

async function begin() {
  if (!sel?.notes[opt.diff] || loading) return;
  await load(sel);
  if (chart && screen === 'carregando' && !loading && $('#carga-erro').hidden) restart(FULL);
}

// Baixa notas e áudio; devolve true quando a música está pronta
let tune = null;                                            // a música da partida como estava ao abrir: as notas dela podem ser refeitas no meio
async function load(song) {
  tune = { ...song };
  chart = lyrics = null;
  loading = new AbortController();
  show('carregando');
  $('#carga-nome').textContent = song.title;
  $('#carga').value = 0;
  $('#carga-erro').hidden = true;
  try {
    await snd.wake();
    const [ch] = song.own ? await openOwn(song) : await Promise.all([
      fetch(DATA + song.chart, { signal: loading.signal }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
      snd.load(AUDIO + song.audio, v => { $('#carga').value = v; }, loading.signal),
    ]);
    chart = ch;
    loading = null;
    if (opt.lyrics) findLyrics(song);
    return true;
  } catch (e) {
    loading = null;
    if (e.name === 'AbortError') { show(room ? 'sala' : 'musica'); return false; }
    $('#carga-erro').hidden = false;
    $('#carga-erro').textContent = song.own ? 'Este navegador apagou a música. Ponha o arquivo de novo.' : 'A música não chegou. Confira a internet e tente de novo.';
    return false;
  }
}

// Não segura a música: a letra entra quando chegar
let lyrics = null;
const lyricsApi = (local && new URLSearchParams(location.search).get('letras')) || LYRICS;
async function findLyrics(song) {
  const ch = chart, found = await lyricsFor(lyricsApi, song, ch, cat.lead_ms);
  if (ch !== chart) return;
  lyrics = found;
  setLyrics(opt.lyrics ? found : []);
}

function restart(how = AGAIN) {
  entry = opt.calm ? FADE : how; skipped = ending = null;
  const lanes = match?.lanes ?? opt.lanes;
  play = new Play(chart, match?.diff ?? opt.diff, lanes, { auto, mode: match?.mode, touch: touch && { split: opt.split, easy: opt.pulls }, on: (ev, x) => {
    if (ev === 'miss') { snd.miss(); feel.miss(play.now); }
    else if (ev === 'hit') snd.unduck();
    else if (ev === 'star') snd.star();
    else if (ev === 'msg') say(x, performance.now());
    else if (ev === 'phrase') say(phrase(x), performance.now());
    else if (ev === 'cast') { net.send({ t: 'cast', power: x }); snd.play('starpower', 1.3, 0.6); say('Lá vai feitiço!', performance.now()); }
  } });
  setLyrics(opt.lyrics && lyrics || []);
  setChords(mended = merged(chart.chords ?? []));
  chart.beatI = 0;
  over = 0;
  resetView();
  feel.reset();
  input.reset(lanes);
  snd.ambience(false);
  if (match) {                                              // medido só agora: preparar a partida também leva tempo
    const wait = match.at - net.now() - snd.latency();
    snd.start(Math.max(0, 80 - wait), wait);
  } else snd.start(0, entry === FULL ? PRE : 0);
  if (!match && ranked()) net.send({ t: 'begin', song: sel.id, diff: opt.diff, lanes });
  show('jogo');
}

let pausedAt = 0;
function pause() {
  if (screen !== 'jogo' || match || ending) return;
  feel.stop();
  pausedAt = Math.max(0, snd.position());
  snd.stop();
  $('#pausa-frase').textContent = phrase('pause');
  wrong = null;
  fixing = Math.max(0, chordAt(chart.chords ?? [], pausedAt));
  $('#acerto').open = false;
  drawFix();
  show('pausa');
}
// Na pausa, a pessoa troca o acorde que ouviu errado. Só nas músicas dela
let fixing = 0, wrong = null;                               // wrong: a última troca, [de, para], para repetir nos iguais
function drawFix() {
  const l = chart.chords ?? [];
  $('#acerto').hidden = !sel.own || !opt.chords || !l.length;
  if ($('#acerto').hidden) return;
  $('#acerto-qual').textContent = `${l[fixing][1]} (${mmss(Math.max(0, l[fixing][0] - cat.lead_ms))})`;
  $('#acerto-antes').disabled = !fixing; $('#acerto-depois').disabled = fixing === l.length - 1;
  $('#acerto-palpites').replaceChildren(...guesses(l, fixing).map(n => { const b = node('button', n); b.type = 'button'; b.onclick = () => fix(n); return b; }));
  $('#acerto-outro').value = '';
  const same = wrong ? l.filter(x => x[1] === wrong[0]).length : 0, all = $('#acerto-todos');
  all.hidden = !same;
  if (same) all.textContent = `Trocar também ${same === 1 ? 'o outro' : `os outros ${same}`} ${wrong[0]} por ${wrong[1]}`;
}
async function fix(name, all = false) {
  const l = chart.chords;
  if (all) for (const x of l) { if (x[1] === wrong[0]) x[1] = name; }
  else { if (l[fixing][1] === name) return; wrong = [l[fixing][1], name]; l[fixing][1] = name; }
  setChords(mended = merged(l));
  drawFix();
  try { await studio.saveChords(sel.id, l); } catch { $('#acerto-qual').textContent = studio.why('espaco'); }
}
function setupFix() {
  const step = d => () => { fixing += d; wrong = null; drawFix(); }, more = $('#acerto-outro');
  $('#acerto-antes').onclick = step(-1);
  $('#acerto-depois').onclick = step(1);
  $('#acerto-todos').onclick = () => fix(wrong[1], true);
  more.replaceChildren(new Option('Outro acorde...', ''), ...NOTES.flatMap(n => KINDS.map(k => new Option(n + k))));
  more.onchange = () => { if (more.value) fix(more.value); };
}
function resume() {
  input.reset(opt.lanes);
  entry = NONE;
  snd.start(pausedAt);
  show('jogo');
}
function toMenu(name) { snd.stop(); play = null; snd.ambience(true); drawList(); show(name === 'menu' ? name : 'musicas'); }

/** Acabou a música: a cortina fecha (depressa, se perdeu) e vem o resultado. Na sala o resultado não espera. */
function close(failed) {
  if (match || opt.calm) return finish(failed);
  feel.stop(); snd.stop();
  document.body.setAttribute('data-entrada', '');
  ending = { failed, t: performance.now(), now: play.now, ms: failed ? 500 : 1200 };
}
function finish(failed) {
  document.body.removeAttribute('data-entrada');
  ending = null; ended = performance.now();
  if (failed) feel.fail(play.now); else feel.stop();
  snd.stop();
  $('#fim-ranking').textContent = '';
  if (match) return netEnd(failed);
  $('#fim-dados').hidden = false;
  $('#fim-dupla').replaceChildren();
  $('#fim-solo').hidden = false; $('#fim-sala').hidden = true;
  if (!failed && ranked()) net.send({ t: 'score', name: opt.name, ...result(failed) });
  const k = bestKey(tune), old = bestOf(tune), record = !failed && !auto && play.score > (old?.score ?? 0);
  if (record) { opt.best[k] = { score: play.score, stars: Math.max(play.stars, old?.stars ?? 0), pct: play.pct }; store(); }
  $('#fim-titulo').textContent = failed ? phrase('over') : rate(play.pct);
  $('#fim-estrelas').textContent = failed ? '' : '★'.repeat(play.stars) + '☆'.repeat(5 - play.stars);
  $('#fim-estrelas').setAttribute('aria-label', failed ? '' : `${play.stars} de 5 estrelas`);
  const rows = [['Pontos', play.score.toLocaleString('pt-BR') + (record ? ' (recorde)' : '')], ['Acertos', `${play.hits} de ${play.notes.length}`], ['Precisão', `${play.pct}%`], ['Maior sequência', play.best]];
  $('#fim-dados').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
  if (failed) snd.over();
  show('fim');
}

/* ------------------------------------------------ quadro */

function beatOf(now) {
  const b = chart.beats;
  let i = Math.max(0, chart.sceneI ?? 0);
  if (b[i] > now) i = 0;
  while (i + 1 < b.length && b[i + 1] <= now) i++;
  chart.sceneI = i;
  return i + Math.min(1, Math.max(0, (now - b[i]) / ((b[i + 1] ?? b[i] + 500) - b[i])));
}

function menuPad() {
  const { down } = input.pads();
  if (!down) return;
  if (onMenu()) {
    if (down & 0xf << 12) walk((down >> 15 & 1) - (down >> 14 & 1), (down >> 13 & 1) - (down >> 12 & 1));
    else if (down & (1 | 1 << 9)) document.activeElement?.click();
    else if (down & 2) back();
    else if (screen === 'musicas' && down & 0x30) turnTab(down & 0x20 ? 1 : -1);        // L1 e R1
    return;
  }
  if ($('#galeria').open && down & 0xf << 12) return walkFaces((down >> 15 & 1) - (down >> 14 & 1), (down >> 13 & 1) - (down >> 12 & 1));
  const box = document.querySelector(`dialog[open]`) || document, all = [...box.querySelectorAll('button:not(:disabled), a[href], summary')].filter(e => e.offsetParent);
  let i = all.indexOf(document.activeElement);
  if (down & (1 << 13 | 1 << 15)) all[(i + 1) % all.length]?.focus();
  if (down & (1 << 12 | 1 << 14)) all[(i - 1 + all.length) % all.length]?.focus();
  if (down & 1) document.activeElement?.click();
  if (down & 1 << 9 && screen === 'pausa' && !document.querySelector('dialog[open]')) resume();
  if (down & 2) document.querySelector('dialog[open]')?.close();
}

function frame(t) {
  requestAnimationFrame(frame);
  pace(t);
  fit(yardGL() ? [$('#quintal'), canvas] : [canvas], screen !== 'jogo');
  const u = canvas.height / H;
  c.setTransform(u, 0, 0, u, side() * u, 0);
  c.clearRect(-side(), 0, W + 2 * side(), H);
  c.imageSmoothingEnabled = yardGL();
  if (screen === 'jogo') {
    const now = snd.position() - opt.offset, { held, down, cmds, swipes } = input.read();
    if (ending) return drawEnd(t);
    if (!snd.running() && !match) return pause();
    const st = { ...stageAt(entry, now, skipped), calm: opt.calm };
    document.body.toggleAttribute('data-entrada', !st.words);
    if (st.plaza && st.e < OPENS && (down || cmds.some(k => k === 'star'))) {     // pular: direto à cortina abrindo; o toque não vale como nota
      input.reset(play.lanes);
      if (match) skipped = now; else snd.start(0, PRE - OPENS);
      return;
    }
    play.step(now, held, down, swipes);
    if (cmds.includes('star')) play.star();
    snd.wide(play.spOn);
    const beat = beatOf(now), bi = chart.sceneI;
    chart.barSet ??= new Set(chart.bars);
    feel.step(bi, chart.beats[bi], chart.barSet.has(bi), now, play);
    const glow = play.spOn ? [90, 190, 255] : boardColor(mended, now)?.split(',').map(Number) ?? [255, 170, 60];
    const len = (match?.song ?? sel).length_ms;
    if (st.plaza < 1) {
      drawYard(c, t, { beat, mult: Math.min(4, play.level + 1), star: play.spOn, scared: play.rock < 333, solo: chart.solos.some(([a, b]) => now >= a && now < b), sing: singing(now), lamp: feel.lamp(now, glow) });
      drawBoard(c, play, chart, now, SPEEDS[opt.speed]);
      feel.draw(c, now, glow);
      drawHud(c, play, now, len, touch ? null : KEYS[play.lanes].map(k => k.slice(3)), match && mate, st);
      const n = countAt(now, cat.lead_ms);
      if (n && entry !== NONE) drawCount(c, n, now, cat.lead_ms);
    }
    if (st.plaza) drawPlaza(c, st, touch, shown.bar);
    if (st.dark) drawDark(c, st.dark);
    if (match) netFrame(t, cmds.includes('pause'));
    if (screen !== 'jogo') return;
    if (play.failed) close(true);
    else if (now >= len - 300) close(false);
    else if (cmds.includes('pause') || cmds.includes('blur')) pause();
  } else {
    menuPad();
    drawYard(c, t, { beat: t / 520, mult: 3, star: false, menu: true, fail: screen === 'fim' && play?.failed });
    const k = (t - ended) / 700;                            // depois do resultado, a cortina abre de novo por trás
    if (screen === 'fim' && !match && !opt.calm && k < 1) { shut(c, Math.max(0, k) ** 2 * 1.3 - 0.0001); lintel(c); }
  }
}
function drawEnd(t) {
  const { failed, now, ms } = ending, k = Math.min(1, (t - ending.t) / ms), len = (tune ?? sel).length_ms;
  drawYard(c, t, { beat: beatOf(now), mult: 1, star: false, scared: failed, sing: false });
  drawBoard(c, play, chart, now, SPEEDS[opt.speed]);
  drawHud(c, play, now, len, null, null, { calm: false, fall: 1, open: 1 - k * k * (3 - 2 * k), words: false });
  if (k >= 1) finish(failed);
}

/* ------------------------------------------------ on-line */

const ranked = () => net?.open && opt.name && !sel?.own && (!auto || local);
const result = failed => ({ score: play.score, hits: play.hits, misses: play.misses, best: play.best, failed });
const node = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
function warn(text) { $('#online-aviso').textContent = $('#sala-aviso').textContent = text; }

function netFrame(t, quit) {
  // Pela ligação direta, 20 vezes por segundo; o servidor recebe sempre, e mais vezes quando é o único caminho
  const now = Math.round(snd.position());
  let direct = t - directAt < 200;
  if (t - directAt >= 50 || !direct) {
    const m = { n: ++sentN, at: now, score: play.score, combo: play.combo, mult: play.mult, rock: Math.round(play.rock) };
    if (voice.state(pack(m))) { directAt = t; direct = true; }
  }
  if (t - sentAt >= (direct ? 200 : 100)) { sentAt = t; net.send({ t: 'state', n: ++sentN, at: now, score: play.score, combo: play.combo, mult: play.mult, rock: Math.round(play.rock), swing: play.swing }); }
  mate.score = ghost.look(now);
  match.slip = now - (net.now(true) - match.at);           // quanto a música daqui fugiu da hora combinada
  voice.pad(input.prevPad >> 10 & 1);                     // L3 do controle
  if (!quit) return;
  if (t - quitAt < 2500) return leaveRoom();
  quitAt = t;
  say('De novo para sair', performance.now());
}
function netEnd(failed) {
  net.send({ t: 'end', ...result(failed) });
  if (screen !== 'jogo') return;
  $('#fim-titulo').textContent = 'Esperando a outra pessoa terminar';
  $('#fim-estrelas').textContent = '';
  $('#fim-dados').hidden = true;
  $('#fim-dupla').replaceChildren();
  $('#fim-solo').hidden = true; $('#fim-sala').hidden = false;
  show('fim');
}
/** Placar da outra pessoa, de qualquer um dos dois caminhos: vale o mais novo. */
function mateState(m) {
  if (!mate || !m) return;
  if (m.n === undefined) m = { ...m, n: ghost.n + 1, at: Math.round(snd.position()) };        // servidor antigo ou sala da mesma Wi-Fi
  if (ghost.push(m)) Object.assign(mate, { mult: m.mult, combo: m.combo, rock: m.rock });
}
function leaveRoom() { net?.leave(); voice?.room(null); room = match = mate = null; snd.stop(); loading?.abort(); toMenu('menu'); }

const onNet = {
  open: () => warn(''),
  back: () => match && say('Você voltou!', performance.now()),
  lost: () => {
    const was = room || match || $('#online').open || $('#galeria').open;
    voice?.room(null);
    if (room || match) { room = match = mate = null; snd.stop(); loading?.abort(); toMenu('menu'); openOnline(); }
    if (was) warn('Sem conexão com o servidor. Tente de novo.');
  },
  err: m => {
    warn(m.text);
    if (m.code === 'sala' && room) { voice?.room(null); room = match = mate = null; toMenu('menu'); openOnline(); }
    if (m.code === 'placar' && screen === 'fim') $('#fim-ranking').textContent = m.text;
  },
  room: m => {
    const fresh = !room;
    room = m;
    voice.room(m);
    $('#online').close(); $('#galeria').close();
    if (fresh && m.you === 0 && wanted && m.mode !== wanted) net.send({ t: 'set', mode: wanted });
    const other = m.players[1 - m.you];
    if (mate && other) mate.online = other.online;
    if (m.phase === 'sala' && match && screen !== 'fim') { match = null; snd.stop(); loading?.abort(); }
    if (['menu', 'musicas', 'musica', 'carregando', 'jogo'].includes(screen) && m.phase === 'sala') show('sala');
    drawRoom();
  },
  left: m => warn(`${m.name} saiu da sala.`),
  load: async m => {
    warn('');
    $('#voz').close();
    snd.stop();
    const song = cat.songs.find(s => s.id === m.song), other = room.players[1 - room.you], me = match = { ...m, song };
    mate = { name: perfil.shown(room.players, 1 - room.you), pic: other.pic, online: true, score: 0, mult: 1, combo: 0, rock: 500 };
    ghost = new Ghost(); sentN = 0;
    if (await load(song) && match === me) { $('#carga-nome').textContent = `Esperando ${other.name}`; net.send({ t: 'loaded' }); }
  },
  go: m => { if (match && chart) { quitAt = 0; match.at = m.at; restart(FULL); } },
  ice: m => voice.signal(m), rtc: m => voice.signal(m),
  state: m => { mateState(m); if (match && play && m.team !== undefined) play.rock = m.team; },
  team: m => { if (match && play) play.rock = m.rock; },
  hurt: m => { if (match && screen === 'jogo') { play.hurt(m.power); snd.play('starpower', 0.6, 0.7); } },
  result: m => {
    snd.stop();
    match = mate = null;
    const tie = m.mode === 'duelo' && !m.winner;
    $('#fim-titulo').textContent = m.failed ? phrase('over') : m.mode === 'dupla' ? 'Eita dupla arretada!' : tie ? 'Empate!' : m.won ? 'Você venceu o duelo!' : `${perfil.shown(m.players, 1 - m.you)} venceu o duelo`;
    $('#fim-estrelas').textContent = m.mode === 'dupla' ? `${m.team.toLocaleString('pt-BR')} pontos` : '';
    $('#fim-dados').hidden = true;
    const t = $('#fim-dupla');
    t.replaceChildren(...m.players.map((p, i) => { const r = document.createElement('tr'), who = node('th', ''); who.append(perfil.wear(node('span', ''), p.pic), perfil.shown(m.players, i)); r.append(who, node('td', p.score.toLocaleString('pt-BR')), node('td', p.left ? 'saiu' : p.failed ? 'apagou' : p.pct === null ? '' : `${p.pct}%`)); return r; }));
    $('#fim-solo').hidden = true; $('#fim-sala').hidden = false;
    show('fim');
  },
  rank: m => { if (screen === 'fim') $('#fim-ranking').textContent = `${m.place}º lugar no ranking`; },
  top: m => {
    const rows = m.list.map((p, i) => { const r = document.createElement('tr'); r.append(node('td', `${i + 1}º`), node('th', p.name), node('td', p.score.toLocaleString('pt-BR'))); return r; });
    $('#ranking-lista').replaceChildren(...rows);
    $('#ranking-vazio').textContent = rows.length ? '' : 'Ninguém tocou assim ainda. O primeiro lugar está livre!';
  },
};

function drawTalk(on) { $('#sala-gente').children[1 - (room?.you ?? 0)]?.classList.toggle('fala', on); }
function drawRoom() {
  const host = room.you === 0, me = room.players[room.you];
  $('#sala-codigo').textContent = room.room;
  $('#sala-gente').replaceChildren(...[0, 1].map(i => {
    const p = room.players[i];
    const li = node('li', '', p?.ready ? 'pronto' : ''), say = node('span', p ? `${perfil.shown(room.players, i)}${i === room.you ? ' (você)' : ''}: ${!p.online ? 'caiu, esperando voltar' : `${cat.difficulties[p.diff]}, ${p.ready ? 'pronto' : 'escolhendo'}`}` : 'Esperando alguém entrar com o código...');
    if (p) li.append(perfil.wear(node('span', ''), p.pic));
    li.append(say);
    return li;
  }));
  const song = $('#sala-musica');
  if (!song.options.length) song.append(...cat.songs.filter(s => !s.own).map(s => new Option(s.title, s.id)));
  song.value = room.song; song.disabled = !host;
  const row = (box, list, now, key, off) => $(box).replaceChildren(...list.map(([v, label]) => {
    const b = node('button', label);
    b.type = 'button'; b.disabled = off && v !== now; b.setAttribute('aria-pressed', v === now);
    b.onclick = () => !off && net.send({ t: key === 'diff' ? 'diff' : 'set', [key]: v });
    return b;
  }));
  row('#sala-modo', [['dupla', 'Dupla'], ['duelo', 'Duelo']], room.mode, 'mode', !host);
  row('#sala-trilhas', cat.lanes.map(l => [l, l]), room.lanes, 'lanes', !host);
  row('#sala-diff', cat.difficulties.map((d, i) => [i, d]), me.diff, 'diff', false);
  $('#sala-dica').textContent = room.mode === 'dupla' ? 'O ponteiro ROCHEDA é dos dois: um segura as pontas do outro.' : 'Acerte as frases de estrela para ganhar feitiços e solte com Espaço.';
  $('#sala-pronto').textContent = me.ready ? 'Esperar' : 'Pronto';
  $('#sala-pronto').disabled = room.players.length < 2;
}

function openRanking() {
  const pick = $('#ranking-musica');
  pick.replaceChildren(...cat.songs.filter(s => !s.own).map(s => new Option(s.title, s.id)));
  if (sel && !sel.own) pick.value = sel.id;
  $('#ranking').showModal();
  askRanking();
}
function askRanking() {
  $('#ranking-qual').textContent = `${cat.difficulties[opt.diff]}, ${opt.lanes} cordas`;
  $('#ranking-lista').replaceChildren();
  $('#ranking-vazio').textContent = 'Buscando... Se o servidor estava dormindo, leva até um minuto.';
  net.ask({ t: 'top', song: $('#ranking-musica').value, diff: opt.diff, lanes: opt.lanes });
}

/** Setas e direcional na galeria: para os lados, de rosto em rosto; para cima e para baixo, de linha em linha, até o Pronto. */
function walkFaces(dx, dy) {
  const all = [...$('#rostos').children], end = $('#fechar-galeria'), i = all.indexOf(document.activeElement), cols = all.filter(b => b.offsetTop === all[0].offsetTop).length;
  if (i < 0) return (dx + dy < 0 ? all[all.length - 1] : all[0]).focus();
  (all[i + dx + dy * cols] ?? (dx + dy > 0 ? end : all[i])).focus();
}
/** Nome e rosto de quem joga daqui: na primeira vez já vêm sorteados. O nome só vale depois de entrar numa sala; até lá, nada vai para o ranking. */
function setupProfile() {
  const name = $('#apelido'), box = $('#rostos'), draw = () => {
    perfil.wear($('#rosto'), opt.pic);
    $('#rosto').setAttribute('aria-label', `Seu rosto: ${perfil.label(opt.pic)}. Trocar`);
    $('#galeria-titulo').textContent = `Seu rosto: ${perfil.label(opt.pic)}`;
    for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.rosto === opt.pic);
  };
  const first = perfil.draw();
  name.value = opt.name || first.name;
  if (!perfil.faces().includes(opt.pic)) { opt.pic = first.pic; store(); }
  box.replaceChildren(...perfil.faces().map(k => {
    const b = perfil.wear(node('button', ''), k);
    b.type = 'button'; b.dataset.rosto = k; b.title = perfil.label(k); b.setAttribute('aria-label', b.title);
    b.onclick = () => { opt.pic = k; store(); draw(); };
    return b;
  }));
  // Uma tela só dela, como no Android: aberta na de entrar, empurraria os botões para fora de um celular deitado
  $('#rosto').onclick = () => { $('#online').close(); $('#galeria').showModal(); box.querySelector('[aria-pressed=true]').focus(); };
  $('#fechar-galeria').onclick = () => $('#galeria').close();
  $('#galeria').addEventListener('close', () => { if (!room) { openOnline(); $('#rosto').focus(); } });
  $('#galeria').addEventListener('keydown', e => {
    const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (go) { e.preventDefault(); walkFaces(...go); }
  });
  $('#sortear').onclick = () => { const p = perfil.draw(name.value); name.value = p.name; opt.pic = p.pic; store(); draw(); };
  draw();
}

let wanted = null;                                         // modo escolhido no menu, para a sala que a pessoa criar
function openOnline(mode) {
  if (mode) wanted = mode;
  $('#online-titulo').textContent = wanted === 'duelo' ? 'Duelo de Viola' : 'Co-op na Fogueira';
  $('#online-modo').textContent = wanted === 'duelo' ? 'Um contra o outro: frase de estrela vira feitiço.' : 'Os dois na mesma fogueira: um segura as pontas do outro.';
  if (!$('#online').open) $('#online').showModal();
}

function setupNet(url) {
  if (!url || (auto && !local)) return;                                // sem servidor configurado, o jogo segue só no aparelho
  net = new Net(url, (t, m) => onNet[t]?.(m));
  voice = new Voice({ opt, store, send: m => net.send(m), state: s => mateState(unpack(s)), hear: on => { if (mate) { mate.talking = on; mate.voice = voice.mask; mate.mask = FILTERS[voice.other].id; } snd.lower(on && opt.vduck && !opt.vmute); drawTalk(on); }, changed: () => menus.refresh() });
  const name = $('#apelido');
  setupProfile();
  const go = m => {
    const nick = perfil.clean(name.value);
    if (nick.length < 2) return warn('Escolha um nome de 2 a 20 letras.');
    opt.name = nick;
    store();
    snd.wake();
    warn('Chamando o servidor... Se ele estava dormindo, leva até um minuto.');
    net.enter({ ...m, name: opt.name, pic: opt.pic });
  };
  $('#ranking-musica').onchange = askRanking;
  $('#criar').onclick = () => go({ t: 'create' });
  $('#entrar').onsubmit = e => { e.preventDefault(); go({ t: 'join', room: $('#codigo').value.trim().toUpperCase() }); };
  $('#fechar-online').onclick = () => $('#online').close();
  $('#fechar-ranking').onclick = () => $('#ranking').close();
  $('#sala-musica').onchange = e => net.send({ t: 'set', song: e.target.value });
  $('#sala-pronto').onclick = () => { snd.wake(); net.send({ t: 'ready', on: !room.players[room.you].ready }); };
  $('#sala-sair').onclick = $('#fim-sair-sala').onclick = leaveRoom;
  $('#fim-voltar').onclick = () => { if (room && !match) { show('sala'); drawRoom(); } };
  if (opt.name) net.connect();                     // já deixa o servidor acordado para o ranking
}

/* ------------------------------------------------ estúdio */

const NEW_TAB = '+';
let own = [], working = 0;
async function openOwn(song) {
  const f = await studio.open(song.id);
  if (!f) throw new Error('sumiu');
  await snd.loadFile(f.audio, cat.lead_ms);
  return [f.chart];
}
// A aba da música é um nome: igual ao de uma aba do projeto, entra nela; senão, cria outra
// Música sem notas aparece só no estúdio
function mergeOwn() {
  const base = cat.categories.filter(k => !k.own), extra = [], ready = own.filter(s => s.notes.some(n => n));
  cat.songs = [...cat.songs.filter(s => !s.own), ...ready];
  for (const s of ready) {
    let k = [...base, ...extra].find(k => k.name.toLowerCase() === s.tab.toLowerCase());
    if (!k) extra.push(k = { id: `minha-${s.tab.toLowerCase()}`, name: s.tab, own: true });
    s.category = k.id;
  }
  cat.categories = [...base, ...extra];
  if (tab !== 'todas' && !cat.categories.some(k => k.id === tab)) tab = 'todas';
  sel = cat.songs.find(s => s.id === sel?.id) ?? songs()[0] ?? null;
  drawList(); drawStudio();
}
function tabPicker(select, now, change) {
  const tabs = [...new Set([now, ...cat.categories.map(k => k.name), 'Minhas músicas'].filter(Boolean))];
  select.replaceChildren(...tabs.map(t => new Option(t, t)), new Option('Nova aba...', NEW_TAB));
  select.value = now;
  select.onchange = () => {
    if (select.value !== NEW_TAB) return change(select.value);
    const f = document.createElement('input');                 // o próprio campo vira o nome da aba
    f.maxLength = 30; f.setAttribute('aria-label', 'Nome da aba nova');
    f.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); f.blur(); } };
    f.onblur = () => { f.replaceWith(select); change(f.value.trim() || now); };
    select.replaceWith(f);
    f.focus();
  };
}
const forget = (id, but) => { for (const k of Object.keys(opt.best)) if ((k.startsWith(`${id}/`) || k.startsWith(`${id}~`)) && !(but && k.startsWith(`${but}/`))) delete opt.best[k]; store(); };
const redo = new Redo({
  redraw: () => drawStudio(),
  lead: () => cat.lead_ms, lock: on => { if (on && working) return false; working += on ? 1 : -1; $('#estudio-escolher').disabled = !!working; return true; },
  done: (id, diff) => { const s = own.find(x => x.id === id); if (!s) return; Object.assign(s, diff); forget(id, mapOf(s)); mergeOwn(); },
});
function drawStudio() {
  $('#estudio-ver').hidden = $('#estudio').dataset.parte !== 'colocar' || !own.length;
  $('#estudio-vazio').hidden = $('#estudio').dataset.parte !== 'organizar' || !!own.length;
  const last = opt.tab || 'Minhas músicas';
  tabPicker($('#estudio-aba'), last, v => { opt.tab = v; store(); drawStudio(); });
  const act = (text, label, go, off) => { const b = node('button', text); b.type = 'button'; b.disabled = !!off; b.setAttribute('aria-label', label); b.onclick = go; return b; };
  $('#estudio-lista').replaceChildren(...own.map((s, i) => {
    const li = node('li', ''), field = (key, label) => {
      const f = document.createElement('input');
      f.value = s[key]; f.maxLength = 60; f.setAttribute('aria-label', `${label} de ${s.title}`); f.placeholder = label;
      f.onchange = async () => { s[key] = f.value.trim() || (key === 'title' ? s.title : ''); await studio.save(s); mergeOwn(); };
      return f;
    };
    const where = document.createElement('select');
    where.setAttribute('aria-label', `Aba de ${s.title}`);
    tabPicker(where, s.tab, async v => { s.tab = v; await studio.save(s); mergeOwn(); });
    const swap = d => async () => { [own[i], own[i + d]] = [own[i + d], own[i]]; own.forEach((x, k) => { x.order = k; }); await studio.save(...own); mergeOwn(); };
    const kill = act('Apagar', `Apagar ${s.title}`, async () => {
      if (kill.textContent === 'Apagar') { kill.textContent = 'Apagar mesmo?'; return; }
      await studio.remove(s.id);
      forget(s.id); redo.drop(s.id);
      try { localStorage.removeItem(`letra:${s.id}`); } catch { /* sem letra guardada */ }
      own = own.filter(x => x !== s);
      mergeOwn();
    });
    const bar = node('div', '', 'botoes');
    bar.append(act('Tocar', `Tocar ${s.title}`, () => { $('#estudio').close(); sel = s; begin(); }, !s.notes[opt.diff]), act('↑', `Subir ${s.title}`, swap(-1), !i), act('↓', `Descer ${s.title}`, swap(1), i === own.length - 1), kill);
    li.append(field('title', 'Nome'), field('artist', 'Artista'), where, node('small', `${mmss(s.length_ms - cat.lead_ms)}, ${s.notes.some(n => n) ? `notas: ${s.notes.map((n, d) => `${cat.difficulties[d]} ${n}`).join(', ')}` : 'sem notas'}`), redo.row(s), bar);
    return li;
  }));
}
async function addFiles(files) {
  const say = t => { $('#estudio-aviso').textContent = t; }, bad = [];
  let good = 0;
  working++;
  $('#estudio-escolher').disabled = true;
  for (const [i, f] of files.entries()) {
    const meta = await studio.names(f), which = files.length > 1 ? ` (${i + 1} de ${files.length})` : '';
    if (own.some(s => s.src === `${f.name}|${f.size}`)) { bad.push(`${meta.title}: já está na lista.`); continue; }
    try {
      say(`Abrindo ${meta.title}${which}...`);
      const s = await studio.convert(f, { ...meta, tab: opt.tab || 'Minhas músicas', order: own.length ? own[own.length - 1].order + 1 : 0 }, cat.lead_ms, v => say(`Escutando ${meta.title}${which}: ${Math.round(v * 100)}%`));
      own.push(s); good++;
      mergeOwn();
    } catch (e) { bad.push(`${meta.title}: ${studio.why(e.code)}`); }
  }
  $('#estudio-escolher').disabled = !!--working;
  say([good && `${good === 1 ? '1 música pronta' : `${good} músicas prontas`} para tocar.`, ...bad].filter(Boolean).join(' '));
}
/** Minhas Músicas, uma parte por vez: colocar, organizar ou copia (data-parte no HTML). */
function openStudio(part) {
  const box = $('#estudio');
  box.dataset.parte = part;
  $('#estudio-titulo').textContent = menus.name(part);
  box.querySelectorAll('[data-parte]').forEach(e => { e.hidden = e.dataset.parte !== part; });
  if (!working) $('#estudio-aviso').textContent = '';
  drawStudio();
  if (!box.open) box.showModal();
}
async function setupStudio() {
  $('#estudio-ver').onclick = () => openStudio('organizar');
  $('#fechar-estudio').onclick = () => $('#estudio').close();
  $('#estudio-escolher').onclick = () => $('#estudio-arquivos').click();
  $('#estudio-arquivos').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f); };
  $('#estudio-guardar').onclick = async () => {
    const say = t => { $('#estudio-aviso').textContent = t; };
    say('Juntando as músicas...');
    try { save(await studio.backup(own), 'minhas-musicas-guitarrero.zip'); say('Cópia pronta: guarde o arquivo baixado.'); } catch (e) { say(studio.why(e.code)); }
  };
  $('#estudio-trazer').onclick = () => $('#estudio-copia').click();
  $('#estudio-copia').onchange = async e => {
    const f = e.target.files[0], say = t => { $('#estudio-aviso').textContent = t; };
    e.target.value = '';
    if (!f) return;
    say('Abrindo a cópia...');
    try {
      const got = await studio.restore(f, own);
      own.push(...got);
      mergeOwn();
      say(got.length ? `${got.length === 1 ? '1 música voltou' : `${got.length} músicas voltaram`} para a lista.` : 'As músicas desta cópia já estão na lista.');
    } catch (x) { own = await studio.list(); mergeOwn(); say(studio.why(x.code)); }
  };
  setupDisc();
  setupFix();
  own = await studio.list();
  mergeOwn();
  if (tabs().some(k => k.id === opt.aba)) tab = opt.aba;      // onde a pessoa parou
  sel = songs().find(s => s.id === opt.song) ?? songs()[0] ?? null;
  drawList();
}

/* ------------------------------------------------ disco de PS1 */

function save(blob, name) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
let burning = false, burnt = '';
function dropDisc() {                                        // mudou a escolha: o disco pronto não vale mais
  if (burnt) URL.revokeObjectURL(burnt);
  burnt = '';
  $('#disco-baixar').hidden = true; $('#disco-fazer').hidden = false;
}
const forDisc = () => own.filter(s => s.notes.every(n => n));   // o PS1 toca as quatro dificuldades: vazia, não entra
const discSongs = () => [...forDisc(), ...cat.songs.filter(s => !s.own)].filter(s => document.getElementById(`disco-${s.id}`)?.checked);
function sumDisc() {
  const l = discSongs(), { ms, bytes } = burner.measure(l, cat.lead_ms), over = ms > MAX_MS || l.length > MAX_SONGS;
  $('#disco-soma').textContent = !l.length ? 'Escolha pelo menos uma música.' : `${l.length === 1 ? '1 música' : `${l.length} músicas`}, ${mmss(ms)} de som, cerca de ${Math.round(bytes / 1e6)} MB. ${
    over ? `Passou do limite: ${MAX_SONGS} músicas ou ${MAX_MS / 60000} minutos.` : ms > CDR_MS ? 'Passa de 74 minutos: roda em emulador, mas não cabe num CD gravado.' : ''}`;
  $('#disco-fazer').disabled = burning || !l.length || over;
}
function drawDisc() {
  const box = $('#disco-lista'), mine = forDisc(), groups = [mine, cat.songs.filter(s => !s.own)];
  box.replaceChildren(node('legend', 'Músicas'), ...groups.flatMap((l, g) => l.map(s => {
    const row = node('label', ''), c = document.createElement('input');
    c.type = 'checkbox'; c.id = `disco-${s.id}`; c.checked = !g || !mine.length;
    c.onchange = () => { dropDisc(); sumDisc(); };
    row.append(c, node('span', s.title), node('small', `${g ? 'do jogo, ' : ''}${mmss(s.length_ms - cat.lead_ms)}`));
    return row;
  })));
  $('#disco-nome').value ||= opt.disc || 'Meu Guitarrêro';
  sumDisc();
}
async function makeDisc() {
  const say = t => { $('#disco-aviso').textContent = t; }, bar = $('#disco-barra'), name = $('#disco-nome').value.trim() || 'Meu Guitarrêro';
  const names = Object.fromEntries(cat.categories.map(k => [k.id, k.name])), list = discSongs().map(s => ({ ...s, tab: names[s.category] ?? '' }));
  const lock = on => { burning = on; bar.hidden = !on; $('#disco-nome').disabled = $('#disco-lista').disabled = on; sumDisc(); };
  opt.disc = name; store();
  dropDisc();
  lock(true);
  try {
    const open = async s => {
      const f = s.own && await studio.open(s.id);
      if (s.own && !f) throw Object.assign(new Error('sumiu'), { code: 'sumiu' });
      const load = async u => { const r = await fetch(u).catch(() => null); if (!r?.ok) throw Object.assign(new Error('rede'), { code: 'rede' }); return r; };
      const audio = s.own ? await f.audio.arrayBuffer() : await (await load(AUDIO + s.audio)).arrayBuffer(), chart = s.own ? f.chart : await (await load(DATA + s.chart)).json();
      return { audio, chart, verses: await lyricsFor(lyricsApi, s, chart, cat.lead_ms), silent: s.own ? 0 : cat.lead_ms };
    };
    const { blob, name: file } = await burner.burn(list, name, cat.lead_ms, open, (t, v) => { say(`${t}...`); bar.value = v; }), a = $('#disco-baixar');
    a.href = burnt = URL.createObjectURL(blob);
    a.download = file;
    a.textContent = `Baixar o disco (${Math.round(blob.size / 1e6)} MB)`;
    a.hidden = false; $('#disco-fazer').hidden = true;
    say('Disco pronto.');
    a.focus();
  } catch (e) { say(burner.why(e.code)); }
  lock(false);
}
function openDisc() { if (!burning && !burnt) { drawDisc(); $('#disco-aviso').textContent = ''; } $('#disco').showModal(); }
function setupDisc() {
  $('#fechar-disco').onclick = () => $('#disco').close();
  $('#disco-nome').oninput = dropDisc;
  $('#disco-fazer').onclick = makeDisc;
  burner.clean();                                           // sobra de um disco de outra visita
}

/* ------------------------------------------------ toque */

function toCanvas(e) {
  const r = canvas.getBoundingClientRect(), k = Math.min(r.width / (W + 2 * side()), r.height / H);
  return [(e.clientX - r.left - (r.width - W * k) / 2) / k, (e.clientY - r.top - (r.height - H * k) / 2) / k];
}
canvas.addEventListener('pointerdown', e => {
  if (screen !== 'jogo') return;
  const [x, y] = toCanvas(e);
  if (document.body.hasAttribute('data-entrada')) return input.cmds.push('star');
  if (x > Math.max(555, W + side() - 140) && y > 66 && y < 215) return input.cmds.push('star');
  const l = y > 150 ? laneAt(x, play.lanes) : null;
  if (l !== null) { try { canvas.setPointerCapture(e.pointerId); } catch { /* evento sintético */ } input.finger(e.pointerId, l, x, y); }
  e.preventDefault();
});
canvas.addEventListener('pointermove', e => { if (screen === 'jogo') input.drag(e.pointerId, ...toCanvas(e)); });
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => input.finger(e.pointerId, null));

/* ------------------------------------------------ ROM */

const mb = n => `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
let romLoaded = false;
async function openRom() {
  $('#rom').showModal();
  if (romLoaded) return;
  const box = $('#rom-lista'), link = (name, url, size, note) => {
    const li = document.createElement('li'), a = document.createElement('a'), s = document.createElement('small');
    a.href = url; a.textContent = name; a.rel = 'noopener'; s.textContent = [size && mb(size), note].filter(Boolean).join(', ');
    li.append(a, s);
    return li;
  };
  try {
    const r = await fetch(ROM.api, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(r.status);
    const rel = await r.json(), files = rel.assets.filter(f => /\.(chd|zip)$/.test(f.name)).sort(f => (f.name.endsWith('.chd') ? -1 : 1));
    box.replaceChildren(...files.map(f => link(f.name.endsWith('.chd') ? 'Baixar .chd' : 'Baixar .bin + .cue (zip)', f.browser_download_url, f.size,
      f.name.endsWith('.chd') ? 'recomendado' : 'se o aparelho não abrir .chd')), ...ROM.extra.map(f => link(f.name, f.url, f.size)));
    $('#rom-versao').textContent = `Versão ${rel.tag_name}`;
    romLoaded = true;
    const apk = rel.assets.find(f => f.name.endsWith('.apk'));
    if (apk) box.append(link('Baixar para Android (.apk)', apk.browser_download_url, apk.size, 'Android 5 ou mais novo'));
  } catch {
    box.replaceChildren(link('Abrir a página de downloads', ROM.page, 0, 'no GitHub'), ...ROM.extra.map(f => link(f.name, f.url, f.size)));
    $('#rom-versao').textContent = '';
  }
}

/* ------------------------------------------------ início */

function setup() {
  logo.setAttribute('role', 'img'); logo.setAttribute('aria-label', 'Guitarrêro');
  $('#logo').replaceChildren(logo);
  sel = songs()[0] ?? null;
  drawSpeed(); drawOffset(); apply();
  drawList();
  $('#op-aba').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); turnTab(e.detail && e.clientX < r.left + r.width / 3 ? -1 : 1); };
  $('#voltar-menu').onclick = back;
  $('#cancelar').onclick = () => { if (match) leaveRoom(); else if (loading) loading.abort(); else show('musica'); };
  $('#voltar').onclick = resume;
  document.querySelector('.abrir-opcoes').onclick = pauseOptions;
  $('#botao-pausa').onclick = () => { if (match) input.cmds.push('pause'); else pause(); };
  document.querySelectorAll('.recomecar').forEach(b => { b.onclick = () => { if (sel && !match && mapOf(sel) !== mapOf(tune)) begin(); else restart(); }; });
  document.querySelectorAll('.sair').forEach(b => { b.onclick = toMenu; });
  $('#fechar-rom').onclick = () => $('#rom').close();
  $('#atraso').oninput = e => { opt.offset = +e.target.value; drawOffset(); store(); };
  addEventListener('keydown', e => { if (e.code === 'Escape' && screen === 'pausa' && !e.repeat && !document.querySelector('dialog[open]')) resume(); });
  addEventListener('pointerdown', () => snd.wake().then(() => onMenu() && snd.ambience(true)), { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
}

try {
  const server = fetch(`${DATA}server.json`).then(r => r.json()).catch(() => ({}));
  const words = fetch(`${DATA}phrases.json`).then(r => r.json()).then(setPhrases);
  const nicks = fetch(`${DATA}nomes.json`).then(r => r.json()).then(perfil.setNames);
  [cat] = await Promise.all([fetch(`${DATA}catalog.json`).then(r => r.json()), loadArt(gpu($('#quintal'), sharp)).then(() => loadYard($('#quintal'))),
    ...['Germania One', 'Sancreek'].map(f => document.fonts.load(`20px "${f}"`))]);
  await words; await nicks;
  menus = new Menus(await (await fetch(`${DATA}menus.json`)).json(), acts, opt.menu ??= {}, store);
  c = canvas.getContext('2d', { alpha: yardGL() });
  if (sharp) keepSharp();
  setup();
  await setupStudio();
  setupNet((local && new URLSearchParams(location.search).get('servidor')) || (await server).url || (local ? 'http://localhost:8787' : ''));
  show('menu');
  requestAnimationFrame(frame);
} catch (e) {
  console.error(e);
  $('#abertura').textContent = 'O jogo não carregou. Recarregue a página.';
}
// Leitura do estado para o teste automático (tests/web_e2e.cjs)
window.guitarrero = { openStudio, get menus() { return menus; }, yardCost, yardGL, sharpness, get screen() { return screen; }, get play() { return play; }, get saying() { return saying(); }, get lyric() { return lyricAt(snd.position() - opt.offset); }, get mate() { return mate; }, get voice() { return voice; }, get match() { return match; }, get ghost() { return ghost; }, get net() { return net; }, get chart() { return chart; }, now: () => snd.position() - opt.offset };
