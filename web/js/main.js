import { ROM, DATA, AUDIO, LYRICS } from './config.js';
import { loadArt, logo, spr, fit, detail, setDetail, side, tall, wantTall, W, H } from './art.js';
import { gape, mouth, pace as stride, vocals, voices } from './acts.js';
import { CAMS, shots, view as lensOf } from './lens.js';
import { drawYard, loadYard, venue, PLACES, gpu, regraph, yardCost, yardGL, crowd, front, duet } from './yard.js';
import { Pace, LEVELS, MENU, WAIT, FLOW, PLAZA } from './pace.js';
import { Duo } from './duo.js';
import { Folk } from './folk.js';
import { ahead, buttons, drawBoard, drawHud, laneAt, padAt, pieceAt, low, starAt, pins, place, raised, setPads, spread, taken, say, saying, setLyrics, setChords, shown, lyricAt, resetView, setMoons, setMoves, shift, span } from './view.js';
import { Moons, GREEN, HALF, TWIN } from './moons.js';
import { aim as aimed } from './thumbs.js';
import { still } from './moonview.js';
import { Moves } from './tricks.js';
import { tip } from './moveview.js';
import { LANES, Play } from './game.js';
import { OPENS, FULL, AGAIN, NONE, FADE, entryOf, stageAt, countAt, drawCount, drawPlaza, drawDark } from './entrance.js';
import { shut, lintel, mateAt } from './hud.js';
import { Input, KEYS } from './input.js';
import { load as loadKit } from './kitview.js';
import * as snd from './sound.js';
import { Watch } from './gesto.js';
import { places } from './tags.js';
import { Net } from './net.js';
import { LEAD, behind, Ghost, Chase, glide, pack, unpack } from './sync.js';
import { Voice } from './voice.js';
import { FILTERS } from './filters.js';
import { Block } from './block.js';
import { Stands } from './stands.js';
import { touchOf } from './tape.js';
import { RivalView, rivalChoice } from './rivalview.js';
import { MemeBox } from './memebox.js';
import { rail } from './destino.js';
import { Records } from './records.js';
import { cut, lyricsFor, searchLrc } from './lyrics.js';
import { Feel, HUM } from './feel.js';
import { boardColor, chordAt, fromE, guesses, merged, KINDS, NOTES } from './chords.js';
import * as studio from './studio.js';
import { PARTS, from as crew } from './band.js';
import { asked, choose, named, partChart, Parts, picks, playing, turned } from './parts.js';
import { Redo } from './redo.js';
import { Editor } from './editor.js';
import * as burner from './burn.js';
import { CDR_MS, MAX_MS, MAX_SONGS } from './disc.js';
import { phrase, rate, setPhrases } from './phrases.js';
import * as perfil from './perfil.js';
import { Intro } from './intro.js';
import { Tips } from './tips.js';
import { Treino } from './treino.js';
import { Historia } from './causoview.js';
import { tidy as tidyStory } from './causo.js';
import { Arranjo, HIDDEN, NAMES as ARRANGE, pads as arrange } from './arrange.js';
import { Campanha } from './campanhaview.js';
import { after, follow, join as joinWon, win } from './campanha.js';
import { Maos, able as sees, mold } from './maos.js';
import { spot, parse as eyeOf } from './eye.js';
import { olhar } from './olhar.js';
import { signChart, due, SIGNS, LATE } from './libras.js';
import { Vida } from './vida.js';
import { Pedaleira } from './pedaleira.js';
import { Botoes } from './botoes.js';
import { Enfeite } from './enfeite.js';
import { Cloud, SETTINGS } from './cloud.js';
import { vaultScreen } from './vault.js';
import { Torneio } from './torneio.js';
import { Gente } from './gente.js';
import { RodaView } from './rodaview.js';
import { Conversa } from './conversa.js';
import { cleanScreen } from './clean.js';
import { Clicks, LEVELS as TICKS, listen } from './clicks.js';
import { able as hears, tunerScreen } from './tuner.js';
import { Canto, LOW } from './canto.js';
import { Motion } from './motion.js';
import { drawCue } from './cue.js';
import { optionsScreen } from './options.js';
import { reach as nearTaps } from './press.js';
import { pieces, Strike } from './kit.js';
import { drawHome, dressIcons, resume as lastSong } from './home.js';
import { front as upper, leave, setupBack } from './voltar.js';
import { Previa } from './previa.js';
import { Passos, cover, COVERS, SHEET, PART, DIFF, FACE, HARD } from './passos.js';
import { ask, Minhas } from './minhas.js';
import { renamed } from './find.js';

nearTaps();

const $ = s => document.querySelector(s), canvas = $('#jogo');
let c;                                                               // transparente por cima do cenário; opaca se for ela quem o pinta
const auto = new URLSearchParams(location.search).has('auto');       // o robô joga: usado no teste e como demonstração
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const input = new Input(), feel = new Feel((ms, force) => { if (!singing) input.buzz(ms, force); });      // cantando, o tremor entraria no microfone
const sharp = local && new URLSearchParams(location.search).has('nitido');
const touch = matchMedia('(pointer: coarse)').matches;
const SPEEDS = [1, 1.25, 1.5];
const saved = (() => { try { return JSON.parse(localStorage.guitarrero || '{}'); } catch { return {}; } })();
const opt = { inst: {}, diff: 1, lanes: 4, speed: 0, offset: 0, best: {}, name: '', lyrics: true, silent: false, folk: false, papo: true, bar: true, chords: true, tint: true, strings: true, split: true, kit: true, slide: true, tie: true, moon: true, coro: true, arrow: true, pulls: false, pins: false, up: false, botoes: 0, lugares: {}, olhar: '0 0 1', take: false, rival: 0, place: 0, theme: 2, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, buzz: true, hum: true, cry: true, gest: true, clicks: 2, wide: true, cam: 1, moves: true, sample: true, lean: 2, hand: false, handFix: 0, handMode: 'pinca', signs: [], arm: null, intro: false, tips: [], causo: 0, campanha: {}, order: 'artista', graficos: -1, ritmo: [0, 0], ...saved };         // causo: até onde a história da carreira foi (causo.js); campanha: as músicas escolhidas e as vencidas (campanha.js); intro: já viu a apresentação; tips: dicas já vistas; folk: leu que aparece na lista de jogadores
let folk;                                                    // a turma no menu, quando se toca nela
let roda = null;                                            // a conversa no Quintal
let cloud = null;                                           // conta sem senha, se a pessoa quis
const store = () => { try { localStorage.guitarrero = JSON.stringify(opt); } catch { /* navegação privada */ } cloud?.touch(); gente?.same(); };
const motion = new Motion(input, opt, store, touch);      // sacudir quebra a garrafa; inclinar, manche ou setas ondulam a nota longa

let cat, tab = 'todas', sel = null, play = null, chart = null, screen = 'menu', loading = null, over = 0, mended = [];
let saidWay = null;                                          // o que esta sala já ouviu de mim (tellWay)
const HOW = ['Segure e arraste até o anel!', 'Segure uma e bata na outra!', 'Solte na barra e segure a outra!'], shownHow = [];      // slide, hammer-on e pull-off: como se faz, uma vez por visita
let gestos = null;                                           // quem percebe os gestos que valeram, para o som deles (gesto.js)
let moons = null, told = 0, taught = -1e9;                   // luas do manche; told: de que tipos já disse, nesta música, como se faz; taught: quando ensinou outro gesto, que a lua não atropela
let moves = null;                                            // manobras do manche (tricks.js)
let botoes = null;                                          // os botões da esteira (botoes.js)
let rack = null, strike = null;                             // a pedaleira (pedaleira.js); strike: na bateria, o que a abre (kit.js)
let vida = null, intro = null, tips = null, heard = false;               // heard: tocou uma música própria com acordes nesta visita
const WAYS = { libras: 'Libras', braco: 'Braço, em teste' };
let maos = null, byHand = false, air = null;                 // byHand: a partida de agora, ou a próxima, é com a mão na câmera; air: o que ela belisca
let canto = null, singing = false;                           // cantar (canto.js); singing: a partida de agora, ou a próxima, é na voz
let entry = entryOf(NONE, 0, 0, 0), skipped = null, ending = null, ended = 0;                  // entrada da música; ending: a cortina fechando no fim; ended: quando fechou
let arranjo = null;                                         // onde ficam os botões da tela (#157)
let treino = null;                                          // lições dos gestos (#148)
let historia = null, historyTexts = null;                                        // cenas da carreira (#168)
let campanha = null, tour = false;                          // a campanha (#167); tour: a partida de agora, ou a próxima, é dela
let records = null;                                         // marcas de cada música, minhas e da turma, e o ranking
let attempt = null;                                            // tentativa do torneio da semana em andamento: { id, song, diff, lanes }
let net = null, room = null, match = null, mate = null, duo = null, ghost = null, voice = null, block = null, stands = null, cups = null, gente = null, talk = null, sentAt = 0, sentN = 0, directAt = 0, quitAt = 0;   // match: partida on-line em andamento
let memes = null;
const clicks = new Clicks();                                 // os sons do menu (#189)
let tick = () => { }, resting = null;                          // avisa o que não é toque; resting: a música em que a fileira estava

/* ------------------------------------------------ telas */

let steps = null;                                            // os três passos da escolha (passos.js)
function show(name) {
  const from = screen;
  screen = name;
  if (name === 'menu' || name === 'musicas' || name === 'campanha') singing = tour = false;
  if (name !== 'jogo') { feel.stop(); shift(0); }          // a esteira que chegou para o lado (rival.js) volta ao meio: o treino usa a mesma
  document.body.dataset.tela = name;
  if (name !== 'musicas') previa.turn(null);                 // nunca duas músicas ao mesmo tempo
  document.querySelectorAll('[data-in]').forEach(e => { e.hidden = !e.dataset.in.split(' ').includes(name); });
  input.active = name === 'jogo' || name === 'aula';
  if (name !== 'intro') intro?.close();
  if (name === 'menu') { $('#inicio .logo').replaceChildren(logo); drawStart('ou escolha em Jogo Rápido'); }
  tips?.close();
  stands?.shown();
  memes?.shown();
  if (name === 'musicas') { steps.rail(); steps.go(['carregando', 'musicas'].includes(from) ? steps.at : COVERS); }      // quem desistiu da carga volta ao passo em que estava
  const focus = name === 'musicas' ? null : document.querySelector(`[data-in="${name}"] [data-foco]`);
  if (name === 'campanha') campanha.enter(); else if (focus && !(touch && name === 'menu')) focus.focus({ preventScroll: true });       // no celular, nada escolhido antes do primeiro toque
  cloud?.touch(name === 'fim');
  gente?.at(name); talk?.draw(); roda?.at(name);
}

/** De volta de uma partida: à campanha, se ela é de lá; senão, à lista. */
const toList = () => show(tour ? 'campanha' : 'musicas');
const songs = () => cat.songs.filter(s => tab === 'todas' || (tab === 'minhas' ? s.own : s.category === tab));
const mmss = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const other = s => (s.part && s.part !== 'guitarra' ? `.${s.part}` : '');
const mapOf = s => (s.rev || other(s) ? `${s.id}~${s.rev ?? 0}${other(s)}` : s.id);       // música do estúdio com notas refeitas, ou de outro instrumento: outro mapa, outro recorde
const oldKey = s => `${mapOf(s)}/${opt.diff}/${opt.lanes}`, sungKey = s => `${s.id}/${opt.diff}/voz`, bestKey = s => (singing ? sungKey(s) : kitOf(s) ? `${mapOf(s)}/${opt.diff}/5/2/pecas` : byHand && maos.arm ? `${mapOf(s)}/${opt.diff}/${Math.min(4, opt.lanes)}/2/braco` : `${oldKey(s)}/2${byHand ? maos.signs ? '/libras' : '/mao' : ''}`);       // com a mão cantando ou nas peças da bateria, recorde à parte
const drums = s => !!s && studio.partOf(s) === 'bateria' && !byHand, kitOf = s => opt.kit && drums(s) && !singing && !match && !attempt && !trial;       // esteira de bateria (kit.js): só para quem a toca sozinho
// Recorde da regra antiga (multiplicador até 4x): valem as estrelas; os pontos não se comparam com os de agora
const bestAt = k => opt.best[`${k}/2`] ?? (opt.best[k] && { ...opt.best[k], score: 0 }), bestOf = s => byHand || singing || kitOf(s) ? opt.best[bestKey(s)] : bestAt(oldKey(s)) ?? before(s);
// E as das notas de antes de atualizar a música, enquanto as novas não têm recorde: as estrelas também ficam
const before = s => { const b = s.own && s.back && !s.hand && s.wasRev !== undefined && bestAt(oldKey({ ...s, rev: s.wasRev })); return b ? { ...b, score: 0 } : undefined; };

function drawList() {
  if (screen === 'campanha') campanha.draw();
  byHand = opt.hand && !!maos && !room;
  steps.list();
  if (screen === 'menu') drawStart();
}

/** O convite na lista: grande enquanto a pessoa não tem nenhuma sua; depois, a última linha. */
function invite() {
  const T = cat.texts.invite, li = document.createElement('li'), b = document.createElement('button'), big = !songs().some(s => s.own) && (tab === 'minhas' || !own.length && songs().length < 3);
  b.type = 'button'; b.id = 'convite'; b.className = big ? 'convite papel' : 'mais';
  if (big) b.append(perfil.wear(node('i', ''), 'radio'), node('strong', T.title), node('span', T.text), node('b', T.go)); else b.append(perfil.wear(node('i', ''), 'radio'), node('span', `+ ${own.length ? T.more : T.go}`));
  b.setAttribute('aria-label', own.length ? T.more : T.go);
  b.onclick = () => { show('intro'); intro.song(); };
  li.append(b);
  return li;
}

// Só o que muda ao trocar de música ou de ajuste
function drawChoice(byHand = false) {
  if (screen === 'menu') drawStart();
  steps?.draw(byHand === true);
}
const notesOf = n => `${n} ${n === 1 ? 'nota' : 'notas'}`;
const how = s => `${cat.difficulties[opt.diff]}, ${kitOf(s) ? 'peças' : `${opt.lanes} cordas`}, ${PARTS[studio.partOf(s)].toLowerCase()}`;
/* A prévia da música escolhida (#184): previa.js diz quando; sound.js toca; daqui saem o arquivo, os acordes e a letra. */
let sample = null;                                           // da prévia: { of: a vez, lead, chords, lyrics }
const SHEETS = '#ajustes, #abas, #ranking';                  // janelas da própria lista: a música segue
const previa = new Previa({
  open: async (id, n) => {
    const s = cat.songs.find(x => x.id === id), late = () => n !== previa.turnOf;
    try {
      let ch;
      if (s.own) { const f = await studio.open(id); if (!f) throw new Error('sumiu'); if (late()) return; await snd.peekOpen(f.audio); ch = f.chart; }
      else {                                                 // o arquivo inteiro primeiro: nem todo servidor deixa andar na barra pedindo pedaços
        const got = url => fetch(url).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; }), [c, f] = await Promise.all([got(DATA + s.chart).then(r => r.json()), got(AUDIO + s.audio).then(r => r.blob())]);
        if (late()) return;
        await snd.peekOpen(f); ch = c;
      }
      if (late()) return;
      const h = sample = { of: n, skip: s.own ? 0 : cat.lead_ms, lead: cat.lead_ms, chords: merged(ch.chords ?? []), lyrics: [] };
      previa.opened(n, true);
      if (ch.lyrics || opt.lyrics) h.lyrics = await lyricsFor(lyricsApi, s, ch, cat.lead_ms);
    } catch (e) { if (previa.opened(n, false)) { snd.peekClose(); console.warn(`prévia: ${e.message}`); } }
  },
  start: ms => { const n = previa.turnOf; snd.peekAt(ms + sample.skip).catch(e => { if (e.name === 'NotAllowedError' && n === previa.turnOf && previa.live) previa.toggle(); }); },
  pause: () => snd.peekPause(), close: () => { snd.peekClose(); sample = null; }, pos: () => snd.peekPos() - (sample?.skip ?? 0), night: on => snd.hushNight(!on),
});
function hearing(t) {
  const at = screen === 'musicas' ? sel : null; if (at && resting && at !== resting) tick('passa'); resting = at;       // a fileira que anda, também com o dedo
  const on = screen === 'musicas' && sel && !steps.finding && !document.hidden && !document.querySelector(`dialog[open]:not(${SHEETS})`);
  previa.turn(on ? sel.id : null, on ? sel.length_ms - cat.lead_ms : 0, t, opt.sample && !room);
  previa.step(t);
  if (on) steps.hear(sample?.of === previa.turnOf ? sample : null);
}
/** A letra e os acordes de uma música, para ler inteiros, tenha a prévia tocado ou não. Quem abre a folha pediu a letra: vale também com ela desligada na partida. */
async function wordsOf(s) {
  const ch = s.own ? (await studio.open(s.id))?.chart : await fetch(DATA + s.chart).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
  if (!ch) throw new Error('sumiu');
  return { chords: merged(ch.chords ?? []), lyrics: await lyricsFor(lyricsApi, s, ch, cat.lead_ms) };
}
function setupSteps() {
  steps = new Passos({
    previa, words: wordsOf, lead: () => cat.lead_ms,
    all: () => cat.songs, songs, sel: () => sel, stars: s => bestOf(s)?.stars ?? 0, cats: () => cat.categories, tab: () => tab, can: () => !!sel?.notes[opt.diff] && (steps.at !== COVERS || songs().includes(sel)), picture: studio.picture, invite, exit: () => { maos?.close(); show('menu'); }, calm: () => opt.calm,
    take: (s, byHand) => { sel = s; hearing(performance.now()); drawChoice(byHand); },
    turn: id => { tab = id; if (!songs().includes(sel)) sel = songs()[0] ?? sel; drawList(); $('#op-aba [aria-pressed=true]')?.focus({ preventScroll: true }); },
    sum: () => { const best = bestOf(sel), now = parts?.doing(sel); return `${now ? `Fazendo ${now.toLowerCase()}   ` : ''}${mmss(sel.length_ms - cat.lead_ms)}   ${playing(sel) && `${playing(sel)}   `}${best?.score ? `Recorde ${best.score.toLocaleString('pt-BR')}` : notesOf(sel.notes[opt.diff])}${sel.own && outdated(sel) ? '\nDá para atualizar, em Arrumar' : ''}`; },
    how: () => how(sel),
    parts: () => {
      const now = studio.partOf(sel), l = studio.mapsOf(sel).map(k => {
        const n = k === now ? sel.notes : sel.parts?.[k]?.notes;
        return { v: k, name: PARTS[k], face: FACE[k], note: n ? notesOf(n[opt.diff]) : 'Outro mapa', on: k === now };
      });
      if (sel.own) l.push({ v: 'mais', name: 'Outro', face: FACE.mais, note: parts.doing(sel) ? `Fazendo ${parts.doing(sel).toLowerCase()}` : 'Instrumentos', id: 'mais-partes', act: () => parts.open(sel.id) });
      if (canto && canSing(sel)) l.push({ v: 'voz', name: 'Cantar', face: FACE.voz, note: 'No microfone', id: 'com-voz', act: () => canto.open(sel) });
      if (maos) l.push({ v: 'gestos', name: 'Com gestos', face: FACE.gestos, note: !opt.hand ? 'Pela câmera' : WAYS[opt.handMode] ?? 'Pinça', on: opt.hand, id: 'com-mao', act: openHand });
      return l;
    },
    hards: () => cat.difficulties.map((d, i) => ({ v: i, name: d, face: HARD[i], note: notesOf(sel.notes[i]), on: i === opt.diff, off: !sel.notes[i] })),
    lanes: () => [...LANES.map(n => [n, n, !kitOf(sel) && opt.lanes === n]), ...drums(sel) ? [['pecas', 'Peças', kitOf(sel)]] : []],
    speeds: () => SPEEDS.map((x, i) => [i, speedName(i), opt.speed === i]),
    set: (key, v) => {
      if (key === 'part') { if (v !== studio.partOf(sel) && setPart(sel, v) === false) return false; }
      else if (key === 'lanes') { if (drums(sel)) opt.kit = v === 'pecas'; if (v !== 'pecas') opt.lanes = v; }
      else opt[key] = v;
      if (key === 'speed') choices('.op-speed', SPEEDS.map((x, i) => [i, speedName(i)]), 'speed', drawChoice);
      store(); drawList();                                 // as estrelas são de cada dificuldade, número de cordas e instrumento
      return true;
    },
  });
}

/** O Início: a música de Continuar, com os ajustes de agora. */
let next = null;
function drawStart(said = null) {
  if (!vida) return;
  const [i, again] = lastSong(vida.last.map(x => x[1]), cat.songs.map(s => s.id)), s = next = cat.songs[i] ?? null;
  drawHome(s, again, s && how(s), (s && bestOf(s)?.stars) || 0, said, studio.picture);
  $('#seguir').disabled = !s?.notes[opt.diff];
}
function goOn() {
  if (!next) return;
  sel = next;
  if (!songs().includes(sel)) tab = 'todas';
  drawList(); begin();
}

const speedName = i => `${SPEEDS[i] === 1 ? '1.0' : SPEEDS[i]}x`;
/** A escolha é de cada música e fica guardada: nas da casa, em opt.inst; nas da pessoa, na ficha dela. */
function setPart(s, part) {
  if (!s.own) { opt.inst = { ...opt.inst, [s.id]: part }; Object.assign(s, turned(s, part)); }
  else if (redo.on(s.id)) return false;
  else studio.usePart(s.id, part).then(diff => band.done(s.id, diff), e => console.warn('instrumento:', e.message));
}
// Setas do teclado e do controle no menu e na lista de músicas
function walk(dx, dy) {
  if (screen === 'musicas') return steps.walk(dx, dy);
  const now = document.activeElement, list = [...document.querySelectorAll('#itens .linha')].filter(e => e.offsetParent), i = list.indexOf(now);
  if (dy) (list[(i + dy + list.length) % list.length] ?? list[0])?.focus();
  else {                                                    // da barra para a direita: Tocar, os atalhos e, no alto, o rosto
    const row = [list[Math.max(0, i)], $('#seguir'), ...document.querySelectorAll('#canto button'), $('#abrir-vida')].filter(e => e?.getClientRects().length), at = row.indexOf(now);
    row[at < 0 ? 0 : Math.max(0, Math.min(row.length - 1, at + dx))].focus();
  }
}
function back() { if (screen === 'musicas') steps.back(); }
const here = () => $(screen === 'menu' ? '#inicio' : '#menu');
const onMenu = () => (screen === 'menu' || screen === 'musicas') && !document.querySelector('dialog[open]');
addEventListener('keydown', e => {
  if (!onMenu() || e.ctrlKey || e.metaKey || e.altKey) return;
  const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (go && !(go[0] && e.target.id === 'busca-texto')) { walk(...go); e.preventDefault(); }
  if (e.key === 'Escape' && screen === 'musicas') { e.preventDefault(); back(); }      // o mesmo Esc não pode fechar a janela que o Voltar abre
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

async function begin(voice = false) {
  if (!sel || voice !== true && !sel.notes[opt.diff] || loading) return;
  singing = voice === true;                                // o clique do botão também chega aqui
  byHand = opt.hand && !!maos && !auto && !singing;
  if (byHand && maos.signs && !maos.school.ready) return openHand();     // ainda não sabe nenhuma letra: primeiro a escolinha
  await load(sel);
  if (chart && screen === 'carregando' && !loading && $('#carga-erro').hidden) aim(() => restart(FULL));
}
/** Com a mão, só começa com a câmera lendo; se ela não abre, diz por quê e oferece tocar sem ela. */
async function aim(go) {
  if (singing) return hearMe(go);
  if (!byHand) return go();
  if (!maos.live) { show('carregando'); $('#carga-nome').textContent = sel.title; $('#carga-erro').hidden = $('#sem-mao').hidden = true; $('#carga').removeAttribute('value'); }
  const tick = setInterval(() => { $('#carga-nome').textContent = maos.say.textContent || sel.title; if (maos.bar.position >= 0) $('#carga').value = maos.bar.value; }, 200), ok = await maos.ready();
  clearInterval(tick);
  if (!byHand || !['carregando', 'pausa', 'fim'].includes(screen)) return;
  if (ok) return go();
  if (maos.waiting === null) return;                        // desistiu
  show('carregando'); $('#carga').value = 0;
  $('#carga-erro').hidden = $('#sem-mao').hidden = false; $('#carga-erro').textContent = maos.say.textContent;
  $('#sem-mao').onclick = () => { byHand = false; $('#sem-mao').hidden = true; go(); };
}

/** Cantando, só começa com o microfone ouvindo; se ele não abre, diz por quê. */
async function hearMe(go) {
  if (canto.free && chart.melody) return go();
  show('carregando'); $('#carga-nome').textContent = 'Ligando o microfone...'; $('#carga-erro').hidden = $('#sem-mao').hidden = true; $('#carga').value = 1;
  const why = chart.melody ? await canto.ready(auto) : 'Esta música ficou sem a melodia da voz.';
  if (screen !== 'carregando' || !singing) return canto.shut();
  if (!why) return go();
  $('#carga-nome').textContent = sel.title; $('#carga-erro').hidden = false; $('#carga-erro').textContent = why;
}
/** Dá para cantar, ou para escutar a voz e descobrir: só não há o que cantar onde já se viu que a voz quase não aparece. */
const canSing = s => !!s.melody || !!s.own && !s.quiet?.includes('voz');
/** Na Cantoria a letra aparece mesmo desligada em Opções: é o que se canta. */
const worded = () => opt.lyrics || singing && canto.free;

// Baixa notas e áudio; devolve true quando a música está pronta
let begun = '';                                             // o instrumento que o servidor confirmou nesta partida: um de antes disso não responde, e o placar do baixo não vai parar no ranking da guitarra
let tune = null;                                            // a música da partida como estava ao abrir: as notas dela podem ser refeitas no meio
async function load(song) {
  tune = { ...song };
  chart = lyrics = null;
  loading = new AbortController();
  show('carregando');
  $('#carga-nome').textContent = [song.title, playing(song).toLowerCase()].filter(Boolean).join(', ');
  $('#carga').value = 0;
  $('#carga-erro').hidden = $('#sem-mao').hidden = $('#de-novo').hidden = true;
  try {
    await snd.wake();
    const [ch] = song.own ? await openOwn(song) : await Promise.all([
      fetch(DATA + song.chart, { signal: loading.signal }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
      snd.load(AUDIO + song.audio, v => { $('#carga').value = v; }, loading.signal),
    ]);
    chart = song.own ? ch : partChart(ch, song.part);
    loading = null;
    if (worded()) findLyrics(song);
    return true;
  } catch (e) {
    loading = null;
    if (e.name === 'AbortError') { if (screen === 'carregando') show(room ? 'sala' : stands?.code ? 'plateia' : tour ? 'campanha' : 'musicas'); return false; }
    $('#carga-erro').hidden = false;
    $('#carga-erro').textContent = song.own ? 'Este navegador apagou a música. Ponha o arquivo de novo.' : 'A música não chegou. Confira a internet e tente de novo.';
    $('#de-novo').hidden = !!(song.own || match || attempt || stands?.code);      // na sala e no torneio, quem manda na hora de começar é a sala
    return false;
  }
}

// Não segura a música: a letra entra quando chegar
let lyrics = null, leads = [], sings = [], jaw = null, views = [];     // leads: onde é solo vocal; sings: onde há voz; jaw: o quanto a boca abre; views: quando a câmera chega perto
const lens = now => lensOf(shown.still || tall() ? 0 : opt.cam, views, now);
const sung = l => { setLyrics(l, chart?.melody); leads = vocals(chart, l); sings = voices(chart, l); jaw = mouth(chart); views = shots(chart, leads); }, within = (list, now) => list.some(([a, b]) => now >= a && now < b);
const lyricsApi = (local && new URLSearchParams(location.search).get('letras')) || LYRICS;
async function findLyrics(song) {
  const ch = chart, found = await lyricsFor(lyricsApi, song, ch, cat.lead_ms);
  if (ch !== chart) return;
  lyrics = found;
  sung(worded() ? found : []);
}

crew.busy = () => screen === 'jogo';                        // música entrando no Estúdio com alguém tocando: a separação dá lugar

/* ------------------------------------------------ opções */

const OPTIONS = [                                           // chave, nome, legenda; o assunto de cada um e os que abrem uma tela estão em options.js
  ['bar', 'Barra de notas', 'No alto da tela, o que você já tocou: os acertos na cor de cada nota, os erros apagados.'],
  ['lyrics', 'Letra', 'Os versos no alto da tela, no tempo da música.'],
  ['chords', 'Acordes', 'O acorde de agora no meio e os dois que vêm, para acompanhar no violão.'],
  ['tint', 'Cor do acorde', 'As bordas e as cordas da esteira ficam na cor do acorde de agora.'],
  ['strings', 'Cordas vibrando', 'As linhas da esteira tremem no acerto e afrouxam no erro.'],
  ['buzz', 'Vibração', navigator.vibrate ? 'Vibra na batida, no erro e nas viradas.' : 'Vibra na batida, no erro e nas viradas. Aqui, só em controle que vibra.'],
  ['hum', 'Vibração na cachaça', 'Vibra sem parar enquanto o fogo está azul.'],
  ['silent', 'Luzes na batida', 'Um clarão na cor do acorde a cada batida, e o erro escrito na tela. Dá para jogar sem ouvir.'],
  ['calm', 'Menos movimento', 'Tira a entrada da música, a cortina e o balanço.'],
  ['cry', 'Gritos no erro', 'A turma grita quando você erra. Desligado, fica só o som da corda.'],
  ['gest', 'Som dos gestos', 'A seta puxa a nota, a lua abre o som. Só em música sua com a faixa do instrumento separada.'],
  ['wide', 'Som aberto no fogo azul', 'Com o fogo azul, a música se espalha e ganha eco.'],
  ['sample', 'Prévia da música', 'Ao parar numa música da lista, ela começa a tocar. Desligada, só toca no botão.'],
  ['vroom', 'Voz nas salas', 'Este aparelho se liga ao da outra pessoa, para vocês se ouvirem. Desligada, nem ouve nem fala.'],
  ['take', 'Sempre receber músicas', 'Na sala com código, as músicas que faltam chegam sem perguntar.'],
  ['memes', 'Receber memes', 'Sons do MyInstants que a outra pessoa mandar. Eles tocam direto do site, que vê a sua internet.'],
  ['memeOut', 'Mandar memes', 'O botão de memes na sala e na partida.'],
  ['moves', 'Manobras', 'Puxe, balance ou empurre o manche quando a seta pedir, e a garrafa enche. Errar não tira nada.'],
  ...touch ? [['pins', 'Tocar nos pinos', 'Com o celular deitado, a esteira cresce e o dedo aperta o próprio pino. Em pé, é sempre assim.'], ['up', 'Tela em pé', 'Para tocar com o celular em pé. Desligada, o jogo fica sempre deitado, mesmo se o aparelho virar.'], ['split', 'Só com os polegares', 'Duas notas juntas ficam uma de cada lado da tela, uma para cada polegar.'], ['slide', 'Slide', 'No Difícil e no Expert: arraste o dedo até o botão vizinho, sem soltar.'], ['tie', 'Hammer-on e pull-off', 'No Difícil e no Expert: segure a primeira e bata na segunda, ou solte só a primeira.'], ['moon', 'Luas', 'A nota com lua pede uma volta em torno do botão, com o dedo, ou um giro do manche.']] : [],
];
/** O cenário escolhido, na cena e no nome do botão que a mostra inteira (folk.js). */
function venueNow() { venue(opt.place); $('#abrir-quintal b').textContent = yardGL() ? PLACES[opt.place] ?? PLACES[0] : PLACES[0]; }
// Notas com seta (#192): uma linha só na tela; guardadas continuam as duas de sempre, arrow (Difícil e Expert) e pulls (Fácil e Médio). A última só vem de quem já a tinha assim
const HEADS = ['Desligado', 'Difícil e Expert', 'Em todas', 'Fácil e Médio'], heads = () => (opt.pulls ? opt.arrow ? 2 : 3 : +opt.arrow);
let panel = null;                                           // a tela (options.js)
const LOUD = ['Desligada', 'Baixa', 'Média', 'Alta'];       // a trilha do menu
// Perfil gráfico (issue #133): a escolha da pessoa vale sempre; no Automático (-1), quem troca é pace.js. Fica neste aparelho.
const GRAPHICS = [['Alto', 'Tudo no máximo'], ['Médio', 'Quase igual, e pesa menos'], ['Leve', 'Para celular mais fraco'], ['Mínimo', 'O mais leve de todos']];
let pacer = new Pace(...opt.ritmo), mood = MENU, lastT = 0;
const level = () => GRAPHICS[opt.graficos] ? opt.graficos : pacer.level;
setDetail(level());
function setGraphics(d) {
  opt.graficos = d;
  if (d < 0) { pacer = new Pace(); opt.ritmo = [0, 0]; }
  store(); regraph(level()); panel?.draw();
}
/** Passou um quadro: no Automático, talvez troque de perfil. */
function keepPace(t) {
  const dt = t - lastT;
  lastT = t;
  if (sharp || GRAPHICS[opt.graficos] || !pacer.frame(dt, mood)) return;
  opt.ritmo = [pacer.level, pacer.fails];
  store(); regraph(pacer.level); panel?.draw();
}
function drawOptions() {
  feel.on = opt.buzz; feel.hum = opt.hum; feel.lights = opt.silent; snd.shout(opt.cry); snd.setGestures(opt.gest); snd.setTheme(opt.theme); clicks.level = opt.clicks;
  if (!feel.on || !feel.hum) feel.stop();
  for (const k in shown) shown[k] = opt[k];
  shown.kit = !!play?.kit;
  document.body.toggleAttribute('data-em-pe', touch && opt.up);
  document.body.toggleAttribute('data-pinos', shown.pins &&= !byHand);                                   // com a mão, ninguém toca na esteira: deitada, ela fica estreita
  panel?.draw();
}
function setupOptions() {
  const menu = () => screen === 'menu', onOff = on => [on ? 'Ligado' : 'Desligado', on];
  const here = { arrow: () => touch, botoes: () => touch && !opt.up && !input.stick, theme: menu, pedals: menu, moves: () => input.stick, rever: menu, tuner: () => menu() && hears(), rom: menu, space: menu, cloud: () => menu() && !!cloud, hand: () => menu() && !!maos, eye: () => !!maos, place: yardGL, shake: () => motion.able, lean: () => motion.able && motion.on, rival: () => !!voice?.talk, vroom: () => !!voice?.talk, take: () => !!voice?.talk, memes: () => !!memes, memeOut: () => !!memes };       // os outros aparecem sempre
  panel = optionsScreen({
    options: OPTIONS, menu, ready: k => here[k]?.() ?? true, said: k => (k === 'botoes' ? opt.pins && HIDDEN : k === 'shake' ? motion.said : k === 'graficos' && (GRAPHICS[opt.graficos] ? `${GRAPHICS[opt.graficos][1]}.` : `O jogo escolhe conforme o aparelho. Agora: ${GRAPHICS[detail][0]}.`)),
    name: k => (k === 'cloud' && cloud?.on ? 'Meu progresso' : null),
    state: k => (k === 'arrow' ? [HEADS[heads()], heads() > 0] : k === 'botoes' ? [ARRANGE[opt.botoes] ?? ARRANGE[0], true] : k === 'rival' ? view.state() : k === 'place' ? [PLACES[opt.place] ?? PLACES[0], true] : k === 'cam' ? [CAMS[Number(opt.cam)] ?? CAMS[1], !!opt.cam] : k === 'theme' ? [LOUD[opt.theme], opt.theme > 0] : k === 'clicks' ? [TICKS[opt.clicks], opt.clicks > 0] : k === 'graficos' ? [GRAPHICS[opt.graficos]?.[0] ?? 'Automático', true, GRAPHICS[opt.graficos]?.[0] ?? `Automático, agora ${GRAPHICS[detail][0]}`] : k === 'shake' ? [motion.level(), motion.tilt.sense > 0] : k === 'lean' ? [motion.slack(), true] : k === 'hand' ? [!opt.hand ? 'Desligado' : WAYS[opt.handMode] ?? 'Pinça', opt.hand] : OPTIONS.some(o => o[0] === k) ? onOff(opt[k]) : null),
    tip: () => { if (menu()) tips.offer($('#opcoes'), ['opcoes']); },
    act: k => {
      if (k === 'shake') return motion.next();
      if (k === 'lean') return motion.ease();
      if (k === 'arrow') { const to = heads() === 3 ? 2 : (heads() + 1) % 3; opt.arrow = to > 0; opt.pulls = to > 1; store(); return panel.draw(); }
      if (k === 'rival') return view.next();
      if (k === 'cam') { opt.cam = (Number(opt.cam) + 1) % CAMS.length; store(); return panel.draw(); }
      if (k === 'place') { opt.place = (opt.place + 1) % PLACES.length; store(); venueNow(); return panel.draw(); }
      if (k === 'theme') { opt.theme = (opt.theme + 1) % LOUD.length; store(); return drawOptions(); }
      if (k === 'clicks') { opt.clicks = (opt.clicks + 1) % TICKS.length; store(); return drawOptions(); }
      if (k === 'graficos') return setGraphics(opt.graficos < LEVELS - 1 ? opt.graficos + 1 : -1);      // Automático, Alto, Médio, Leve, Mínimo e de novo
      if (k === 'botoes') { $('#opcoes').close(); return arranjo.open(screen); }
      if (k === 'rever') { $('#opcoes').close(); opt.intro = false; store(); return welcome(); }
      opt[k] = !opt[k];
      store();
      drawOptions();
      if (k === 'vroom') voice.apply();
      if (k.startsWith('meme')) memes.changed(k);
      if (k === 'buzz' && opt.buzz) input.buzz(120, 0.8);
      if (k === 'hum' && opt.hum && opt.buzz) input.buzz(600, HUM);
      if (k === 'lyrics' && play) { if (worded() && !lyrics) findLyrics(sel); else sung(worded() ? lyrics : []); }
    },
  });
  motion.changed = () => panel.draw();
  drawOptions();
}

/* ------------------------------------------------ a esteira da outra pessoa (rival.js) */

const view = rivalChoice(opt, () => { store(); panel?.draw(); const r = mate?.rival; if (r) { r.mode = opt.rival; net.send(r.ask()); } });
function meetRival(lanes) {
  const p = room.players[1 - room.you];
  mate.rival = new RivalView(k => new Play(tune.own ? chart : partChart(chart, p.part), p.diff, lanes, { mode: match.mode, touch: touchOf(k) }), lanes, match.off, { part: PARTS[p.part ?? 'guitarra'], diff: cat.difficulties[p.diff] }, chart, SPEEDS[opt.speed]);
  mate.rival.mode = opt.rival;
  net.send(mate.rival.ask());
}
/** Um lote da partida dela; true: era para cá. */
function hearRival(t, m) {
  const r = mate?.rival;
  if (t !== 'tape' || !r || !match || m.at !== match.at + match.off || m.who !== 1 - match.seat) return false;
  if (!r.hear(m, play.now)) net.send(r.ask());
  return true;
}
function rivalFrame(seen) {
  const r = mate?.rival;
  if (!r) return;
  r.step(play.now);
  shift(r.fit(spread(), span(play.lanes), taken(), tall()));
  if (seen && r.warn()) say('Aqui não cabe lado a lado: ficou compacta', performance.now());
}
/** Toque na placa: troca a forma no meio da partida. */
function tapRival(x, y) {
  if (!mate || mate.crowd || !match) return false;
  const [px, py] = mate.rival?.on ? mate.rival.plate(...mateAt(raised())) : mateAt(raised());
  if (x < px || x > px + 100 || y < py || y > py + 46) return false;
  say(`Tela da outra pessoa: ${view.next().toLowerCase()}`, performance.now());
  return true;
}

/** Na sala, o que muda para esta pessoa por causa de com que ela toca. */
const howOf = p => p.way === 'mao' ? ', com gestos' : room.arrows === 'com' && p.way !== 'toque' && p.way !== 'manche' ? p.way ? ', sem setas' : ', versão antiga' : room.hands === 'mao' && p.way === 'toque' ? ', com os polegares' : '';
/** Notas de arrastar desta partida: as Opções da pessoa ou, na sala, o combinado. Com setas, todos recebem as mesmas: arrastando na tela ou apontando o manche. */
function gestures(diff) {
  const way = input.way(touch), arrows = match?.arrows;
  if (arrows === 'com') return way !== 'outro' && { split: true, easy: true, fair: true };
  if (arrows === 'sem') return touch && { split: opt.split, flat: true, fair: true, pins: pins() };
  return touch && { split: opt.split, easy: opt.pulls, flat: diff > 1 && !opt.arrow, pins: pins(), moons: opt.moon && !input.stick, slide: opt.slide, tie: opt.tie };
}
/** Na sala, esta pessoa toca com a mão na câmera? Em "mão", todo celular; em "livre", quem já escolheu assim nas Opções. */
let noHand = false, opening = false;                         // a câmera não abriu ou parou nesta sala; está abrindo
function handed() {
  const how = (match ?? room)?.hands;
  return !!maos && !noHand && !auto && (opt.hand && (how === 'cada' || how === 'mao') || how === 'mao' && input.way(touch) === 'toque');
}
/** O Pronto de quem toca com a mão: antes, a câmera. Se não abrir, diz por quê, e o próximo toque é com os polegares. */
async function camera() {
  opening = true; drawRoom();
  const tick = setInterval(() => { $('#sala-dica').textContent = maos.say.textContent; }, 200), ok = await maos.start();
  clearInterval(tick); opening = false;
  if (!room) return maos.close();
  if (!ok) { noHand = true; tellWay(); }
  drawRoom();
  if (ok) net.send({ t: 'ready', on: true }); else warn(`${maos.say.textContent} Pronto começa sem os gestos.`);
}
/** Diz à sala com o que se toca aqui; a cada mudança. */
function tellWay() {
  const way = handed() ? 'mao' : input.way(touch), me = room?.players[room.you];
  if (room?.arrows && room.phase === 'sala' && me.way !== way && saidWay !== way) { saidWay = way; net.send({ t: 'way', way }); }
}
let trial = null;                                           // teste do editor: { diff, start, end, sel }, dali em diante e sem recorde
function restart(how = AGAIN) {
  skipped = ending = null;
  const set = match ?? attempt;
  if (attempt || trial) byHand = false;
  if (match) singing = match.part === 'voz'; else if (attempt || trial) singing = false;
  const signs = byHand && maos.signs, kit = kitOf(tune), lanes = signs ? SIGNS.length : set?.lanes ?? (kit ? 5 : byHand && maos.arm ? Math.min(4, opt.lanes) : opt.lanes);
  if (kit) loadKit();
  air = byHand ? maos.play(lanes) : null;
  document.body.toggleAttribute('data-pinos', shown.pins = opt.pins && !byHand);
  const sheet = singing ? canto.notes(chart) : signs ? signChart(chart, opt.diff, opt.signs) : chart;
  const diff = set?.diff ?? trial?.diff ?? opt.diff;
  const fingers = signs || singing ? null : byHand ? { split: true, air: true } : gestures(diff);
  play = new Play(sheet, diff, singing ? 2 : lanes, { auto: auto && !singing, kit, mode: match?.mode, late: signs ? LATE : undefined, touch: fingers, on: (ev, x) => {
    if (ev === 'miss') { if (!singing) { snd.miss(); feel.miss(play.now); } }
    else if (ev === 'hit') snd.unduck();
    else if (ev === 'snap') { if (!singing) snd.snap(); }
    else if (ev === 'star') snd.star(moons.fire === GREEN);
    else if (ev === 'msg') say(x, performance.now());
    else if (ev === 'phrase') say(phrase(x), performance.now());
    else if (ev === 'cast') { net.send({ t: 'cast', power: x }); snd.play('uivo', 1.3, 0.6); say('Lá vai feitiço!', performance.now()); }
  } });
  entry = entryOf(trial ? NONE : opt.calm ? FADE : how, play.notes[0]?.ms ?? cat.lead_ms, ahead(play.diff, SPEEDS[opt.speed]), cat.lead_ms);
  sung(worded() && lyrics || []);
  mended = merged(chart.chords ?? []);
  setChords(singing ? [] : mended);                        // cantando, a letra desce para junto das faixas
  if (match && !singing) stands.start(play, match.off, fingers);
  told = 0; taught = -1e9; setMoons(moons = new Moons(singing || kit || !opt.moon ? [] : play.notes, chart.beats, chart.bars, lanes, chart.moves)); gestos = new Watch(chart.notes[3], chart.moves ?? null); still(opt.calm);
  setMoves(moves = new Moves(moons, chart.beats, chart.bars, lanes, play.diff, singing || kit ? [] : play.notes));
  chart.beatI = 0;
  over = 0;
  strike = !signs && !singing && studio.partOf(tune ?? sel) === 'bateria' ? new Strike(pieces(chart.notes, diff).map((mask, i) => ({ mask, ms: chart.notes[diff][i][0] }))) : null;      // a bateria abre os pedais a cada acerto (#205)
  resetView(); shown.kit = kit;
  if (singing) { canto.play(chart, play.diff); low(LOW); play.free = canto.free; }
  if (match && !mate.crowd && !singing && room.players[1 - room.you].part !== 'voz') meetRival(lanes);      // a voz não vira esteira
  feel.reset();
  input.reset(lanes, kit);
  snd.ambience(false);
  if (match) {                                              // medido só agora: preparar a partida também leva tempo
    const wait = match.at - net.now() - snd.latency();
    snd.start(Math.max(0, 80 - wait), wait);
  } else snd.start(trial?.start ?? 0, trial ? 0 : entry.pre);
  begun = '';
  if (!match && !attempt && ranked()) net.send({ t: 'begin', song: sel.id, diff: opt.diff, lanes, ...asked(tune) });
  show('jogo');
}

let pausedAt = 0;
function pause(why) {
  if (screen !== 'jogo' || match || attempt || ending) return;
  feel.stop();
  canto?.shut();
  pausedAt = Math.max(0, snd.position());
  snd.stop();
  $('#pausa-frase').textContent = why ?? phrase('pause');
  $('#pausa-parte').textContent = singing ? canto.free ? 'Você está na Cantoria.' : 'Você está cantando.' : playing(tune) && `Você está tocando ${playing(tune).toLowerCase()}.`;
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
  $('#acerto').hidden = !sel.own || !!trial || !opt.chords || !l.length;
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
  aim(() => { if (byHand) air = maos.play(play.lanes); input.reset(play.lanes, play.kit); entry = entryOf(NONE, 0, 0, 0); snd.start(pausedAt); show('jogo'); });
}
function toMenu(name) { if (trial) return endTrial('Teste parado.'); if (maos) maos.air = air = null; canto?.shut(); singing = false; if (name === 'menu') maos?.close(); snd.stop(); play = null; snd.ambience(true); drawList(); if (name === 'menu') show(name); else toList(); }

/** Acabou a música: a cortina fecha (depressa, se perdeu) e vem o resultado. Na sala o resultado não espera. */
function close(failed) {
  if (match || opt.calm || trial) return finish(failed);
  feel.stop(); snd.stop();
  document.body.setAttribute('data-entrada', '');
  ending = { failed, t: performance.now(), now: play.now, ms: failed ? 500 : 1200 };
}
function finish(failed) {
  document.body.removeAttribute('data-entrada');
  ending = null; ended = performance.now();
  if (failed) feel.fail(play.now); else feel.stop();
  snd.stop();
  canto?.shut();
  if (trial) return endTrial(`Teste: ${play.hits} de ${play.hits + play.misses} notas${failed ? ', e a fogueira apagou' : ''}.`);
  $('#fim-ranking').textContent = $('#fim-festa').textContent = '';
  $('#fim-recordes').hidden = singing && canto.free;
  if (singing && canto.free) return finishFree();
  const got = vida.finish(play, tune, play.now, failed, !auto && !singing, () => (failed || !play.score || play.kit || match || attempt ? [0, 0] : [bestOf(tune)?.stars ?? 0, play.stars]));       // cantando não conta nos números de quem toca, por enquanto
  vida.drawEnd({ who: $('#fim-quem'), more: $('#fim-mais'), gains: $('#fim-ganhos') }, got, singing ? 0 : play.lanes);
  if (!failed) snd.done(play.hits === play.notes.length);
  if (match) return netEnd(failed);
  if (attempt) return attemptEnd(failed);
  heard ||= !!tune.own && !!chart.chords?.length;
  $('#fim-dados').hidden = false;
  $('#fim-dupla').replaceChildren();
  $('#fim-solo').hidden = false; $('#fim-sala').hidden = true;
  if (!failed && ranked() && begun === (asked(tune).part ?? '')) net.send({ t: 'score', name: opt.name, ...result(failed) });
  const k = bestKey(tune), old = bestOf(tune), record = !failed && !auto && play.score > (old?.score ?? 0);
  const done = play;
  if (!auto && !byHand && !singing && !play.kit) records.solo(tune, chart, done, old).then(t => { if (screen === 'fim' && play === done) $('#fim-festa').textContent = t; }).catch(e => console.warn('marcas:', e.message));
  if (record || !failed && !auto && play.score && play.stars > old.stars) { opt.best[k] = { score: Math.max(play.score, old?.score ?? 0), stars: Math.max(play.stars, old?.stars ?? 0), pct: record ? play.pct : old.pct }; store(); }      // estrela nova fica, mesmo com menos pontos
  $('#fim-titulo').textContent = failed ? phrase('over') : rate(play.pct);
  $('#fim-estrelas').textContent = failed ? '' : '★'.repeat(play.stars) + '☆'.repeat(5 - play.stars);
  $('#fim-estrelas').setAttribute('aria-label', failed ? '' : `${play.stars} de 5 estrelas`);
  const rows = [['Pontos', play.score.toLocaleString('pt-BR') + (record ? ' (recorde)' : '')], [singing ? 'Sílabas' : 'Acertos', `${play.hits} de ${play.notes.length}`], ['Precisão', `${play.pct}%`], ['Maior sequência', play.best]];
  if (!record && old?.score) rows.push(['Recorde', old.score.toLocaleString('pt-BR')]);
  if (got.mean >= 0 && !singing) rows.push([`Sua média no ${cat.difficulties[play.diff]}`, `${got.mean}%`]);
  $('#fim-dados').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
  $('#fim-solo .recomecar').textContent = singing ? 'Cantar de novo' : 'Tocar de novo';
  const won = tour && !failed && (!auto || local), had = won && campanha.done;
  if (won) { opt.campanha = win(opt.campanha, tune.id, play.stars); store(); }
  drawNext(won);
  if (won && !had && campanha.done) $('#fim-ranking').textContent = 'Campanha completa! Você venceu todas as músicas.';      // música da pessoa não vai ao ranking: o lugar está livre
  if (failed) snd.over();
  show('fim');
  const mid = won && !had, scene = failed || auto ? null : mid ? historia.win(campanha.songs.length, campanha.at) : historia.win();      // a música vencida abre a cena seguinte, ou chama para a primeira (#168)
  if (scene && !(mid && nextSong())) return tips.ask($('#fim'), scene.title, scene.text, [historyTexts.watch, () => historia.play(scene.k, () => show('fim'))], historyTexts.later);
  const help = auto || byHand || !touch ? null : treino.advise(done);      // errou o mesmo gesto várias vezes: um convite, uma vez por gesto
  if (help) tips.ask($('#fim'), help.stuck, treino.T.invite, [treino.T.try, () => treino.open('fim', help.id)], treino.T.later);
}

/** Fim da Cantoria: nada a contar, só o que fazer agora. */
function finishFree() {
  snd.done(false);
  $('#fim-titulo').textContent = 'Fim da cantoria';
  $('#fim-ranking').textContent = [tune.title, tune.artist].filter(Boolean).join(', ');
  $('#fim-estrelas').textContent = ''; $('#fim-estrelas').setAttribute('aria-label', '');
  for (const q of ['quem', 'dados', 'dupla', 'mais', 'ganhos']) $(`#fim-${q}`).replaceChildren();
  $('#fim-solo').hidden = false; $('#fim-sala').hidden = true;
  $('#fim-solo .recomecar').textContent = 'Cantar de novo';
  drawNext(false);
  show('fim');
}

/* ------------------------------------------------ quadro */

/** Joga do ponto em que se está no editor, com as notas que ainda não foram salvas. */
/** A que vem depois da que acabou: na campanha, a próxima dela, se já abriu; fora, a próxima da lista. undefined: não há. */
function nextSong() {
  const l = tour ? campanha.songs : songs().filter(s => s === sel || (singing ? s.melody : s.notes[opt.diff])), ids = l.map(s => s.id), id = tour ? after(opt.campanha, ids, tune.id) : follow(ids, tune.id);
  return l.find(s => s.id === id);
}
/** won: acabou de vencer uma da campanha; aí seguir em frente é o botão principal. */
let coming;                                                  // a que o botão mostra é a que toca, mesmo se outra ficar pronta com o resultado na tela
function drawNext(won) {
  const s = nextSong(), on = $('#fim-proxima'), again = $('#fim-solo .recomecar'), lead = won && s ? on : again;
  coming = s?.id; on.hidden = !s; on.setAttribute('aria-label', s ? `Tocar a próxima: ${s.title}` : '');
  const box = $('#fim-proxima i'), shown = tour ? null : s;       // fora da campanha, o botão mostra qual é: a capa e o nome
  on.classList.toggle('previa', !!shown); $('#fim-proxima strong').textContent = shown?.title ?? '';
  box.hidden = !shown; if (shown) cover(box, shown, studio.picture);
  for (const b of [on, again]) { b.classList.toggle('principal', b === lead); b.toggleAttribute('data-foco', b === lead); }
  $('#fim-solo .sair').textContent = tour ? 'Campanha' : 'Escolher outra';
}
/** Fica tudo como estava: instrumento, dificuldade, cordas e velocidade. Só o instrumento é de cada música, e aqui passa de uma para a outra. */
async function playNext() {
  const s = cat.songs.find(x => x.id === coming) ?? nextSong(), part = studio.partOf(tune);
  if (!s || loading) return;
  const had = studio.partOf(s), turn = async k => { if (!s.own) setPart(s, k); else try { band.done(s.id, await studio.usePart(s.id, k)); } catch (e) { console.warn('instrumento:', e.message); } };
  if (!singing && had !== part && studio.mapsOf(s).includes(part) && !redo.on(s.id)) {
    await turn(part);
    if (tour ? !s.notes.every(n => n) : !s.notes[opt.diff]) await turn(had);      // vazio nesta dificuldade, ou em qualquer uma na campanha, que a tiraria da lista: fica o instrumento dela
  }
  if (screen !== 'fim') return;                            // saiu enquanto o instrumento trocava
  sel = s; store();
  if (tour) onTour(); else begin(singing);
}
/** Toca sel na campanha. A cena da história que espera ali passa antes, e pular leva direto à música. Com ela completa, a história segue só por convite. */
function onTour() {
  const l = campanha.songs, k = auto || campanha.done ? -1 : historia.before(l.length, l.indexOf(sel)), from = screen, go = () => { tour = true; begin(); };
  if (k < 0) go(); else historia.play(k, () => { show(from); go(); });
}

function startTrial(ch, diff, ms) {
  const [last, sus] = ch.notes[diff].at(-1);
  trial = { diff, start: Math.max(0, ms - 2000), end: last + sus + 2000, sel };
  sel = tune = editor.song;
  chart = ch;
  lyrics = ch.lyrics ? cut(ch.lyrics) : null;
  restart();
}
function endTrial(text) {
  snd.stop();
  play = null; ({ sel } = trial); trial = null;
  show('editor');
  editor.back(text);
}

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
  tellWay();
  if (down) tick.pad?.(down & 0xf << 12, down & 2);
  if (!down || folk.pad(down) || historia.pad(down)) return;
  if (onMenu()) {
    tips.offer(here(), ['controle']);
    if (down & 0xf << 12) walk((down >> 15 & 1) - (down >> 14 & 1), (down >> 13 & 1) - (down >> 12 & 1));
    else if (down & (1 | 1 << 9)) document.activeElement?.click();
    else if (down & 2) back();
    return;
  }
  if ($('#opcoes').open) return panel.pad(down);
  if ($('#galeria').open && down & 0xf << 12) return walkFaces((down >> 15 & 1) - (down >> 14 & 1), (down >> 13 & 1) - (down >> 12 & 1));
  if ($('#estudio').open && !document.querySelector('dialog[open]:not(#estudio)') && down & 0xf << 12) return mine.walk((down >> 15 & 1) - (down >> 14 & 1), (down >> 13 & 1) - (down >> 12 & 1));
  const box = upper() || document, all = [...box.querySelectorAll('button:not(:disabled), a[href], summary')].filter(e => e.offsetParent);
  let i = all.indexOf(document.activeElement);
  if (down & (1 << 13 | 1 << 15)) all[(i + 1) % all.length]?.focus();
  if (down & (1 << 12 | 1 << 14)) all[(i - 1 + all.length) % all.length]?.focus();
  if (down & 1) document.activeElement?.click();
  if (down & 1 << 9 && screen === 'pausa' && !document.querySelector('dialog[open]')) resume();
  if (down & 2) leave();
}

/** Os botões redondos, como no aplicativo: para quem toca na tela, com o celular deitado, fora dos pinos e da bateria. */
function padsNow() {
  const fixing = screen === 'arranjo', on = fixing || touch && !pins() && input.way(touch) === 'toque' && (screen === 'jogo' ? !byHand && !singing && !play.kit : screen === 'aula' || screen === 'intro' && intro.training);
  if (!on) return [];
  const n = fixing ? opt.lanes : screen === 'jogo' ? play.lanes : input.lanes;
  return arrange(opt.botoes, opt.lugares[n] ?? '', n, spread(), H, span(n));
}
let stood = null;                                           // como a tela estava no quadro de antes: em pé ou deitada
function frame(t) {
  requestAnimationFrame(frame);
  if (canto?.live && !canto.asking && screen !== 'jogo' && screen !== 'carregando') canto.shut();      // o microfone não passa da música
  if (!maos?.live || maos.shown || screen === 'jogo' || room && (match || room.players[room.you].ready)) idle = t; else if (t - idle > 60000) maos.close();      // ninguém está tocando: solta a câmera
  if (screen === 'editor') {                                 // cobre a tela toda: o quintal descansa
    if (document.querySelector('dialog[open]')) menuPad(); else { const p = input.pads(); editor.pad(p.down, p.held); }
    return editor.frame();
  }
  hearing(t);
  keepPace(t);
  mood = ['jogo', 'pausa', 'intro', 'assistindo', 'aula'].includes(screen) ? WAIT : MENU;
  wantTall(touch && opt.up && ['jogo', 'intro', 'cena'].includes(screen));      // quem assiste vê deitado
  fit(yardGL() ? [$('#quintal'), canvas] : [canvas], !['jogo', 'intro', 'quintal', 'assistindo', 'aula', 'arranjo', 'cena'].includes(screen));
  folk.step(t); roda?.step(t);
  place();
  setPads(padsNow()); document.body.toggleAttribute('data-botoes', buttons());
  if (screen !== 'jogo') stood = null;
  else if (stood !== null && stood !== tall()) { input.touch.clear(); stood = null; if (!match && !ending) return pause(); }      // girou o aparelho no meio da música: os pinos mudaram de lugar
  else stood = tall();
  const u = canvas.height / H;
  c.setTransform(u, 0, 0, u, side() * u, 0);
  c.clearRect(-side(), 0, W + 2 * side(), H);
  c.imageSmoothingEnabled = yardGL();
  shown.still = opt.calm || detail > 1 || !yardGL();        // menos movimento, perfil leve ou sem placa de vídeo: fogo parado
  if (screen === 'jogo') {
    const now = snd.position() - opt.offset;
    const paired = match?.arrows === 'com';
    input.quiet = moons.busy(now) || moves.busy(now) || motion.held || paired && input.stick && play.dragging;       // para cima é da seta
    let { held, down, cmds, swipes } = input.read();
    if (paired) {                                            // quem troca de aparelho no meio não perde nota: a seta vale do jeito novo
      play.stick = input.stick; play.bare = input.way(touch) === 'outro' && !auto;
      if (play.stick && play.armed?.pull) for (const v of input.tilt) swipes |= aimed(play.armed.pull, ...v);
    }
    if (ending) return drawEnd(t);
    if (!snd.running() && !match && !attempt) return pause();
    const st = { ...stageAt(entry, now, skipped), calm: opt.calm, duo: match && !tall() && duo };      // em pé, a turma aparece numa faixa: só cabe o músico daqui na frente
    document.body.toggleAttribute('data-entrada', !st.words);
    mood = st.plaza ? PLAZA : now < entry.clear ? WAIT : FLOW;
    if (st.plaza && st.e < OPENS && (down || cmds.some(k => k === 'star'))) {     // pular: direto à cortina abrindo; o toque não vale como nota
      input.reset(play.lanes, play.kit);
      if (match) skipped = now; else snd.start(Math.max(0, OPENS - entry.pre), entry.pre - OPENS);
      return;
    }
    const hit = air?.read(performance.now()), heard = air ? now - air.lag : now;      // com a mão, as regras correm um pouco atrás do som: ver air.js
    if (singing) { canto.step(now, play); snd.choir(canto.other(now)); } else if (hit && maos.signs) { play.step(heard, hit.held, due(play, heard, hit.held)); maos.next = play.notes.slice(play.first, play.first + 3).find(n => !n.st)?.mask ?? 0; } else if (hit) play.step(heard, hit.held, hit.down); else play.step(now, held, down, swipes);
    if (motion.tilt.take() || cmds.includes('star')) play.star();
    moons.on = moons.touch || input.stick; if (moons.touch) moons.curl(input.curl); else input.tilt.forEach((v, k) => moons.turn(k, ...v)); moons.step(now, play.spOn);
    if (moons.lit) snd.howl(moons.lit);
    gestos.step(now, play, moons, snd.gesto);                // na faixa separada, o próprio instrumento responde (#207); sem ela, só a alavanca
    if (moons.bar && !snd.gesturing() && studio.partOf(tune ?? sel) === 'guitarra') snd.whammy(moons.bar, fromE(mended[chordAt(mended, now)]?.[1]));      // alavanca é da guitarra; o som dos outros instrumentos o dono ainda vai escolher
    moves.on = input.stick && opt.moves; input.tilt.forEach((v, k) => moves.stick(k, v[0]));
    const bonus = moves.step(now, play.hold), how = tip(moves, now);
    if (bonus) play.trick(bonus.n);
    if (how) say(how, performance.now());
    play.bend = motion.step(t, play, moons.busy(now));      // a lua (#22) tem a vez no manche
    if (strike) strike.step(now, play.notes, play.hits); snd.sway(strike ? strike.held : motion.held, strike ? strike.bend : play.bend);
    const lua = moons.near(now);
    if (lua & ~told && now - taught > 1500) { told |= lua; say(moons.touch ? lua === TWIN ? 'Luas duplas: os dois polegares, de baixo para cima!' : lua === HALF ? 'Meia-lua: aperte e dê meia volta, atrás da brasa!' : 'Lua inteira: de baixo para cima, a volta toda!' : 'Gire o manche com a lua!', performance.now()); }
    if (play.glide && !shownHow[play.glide.tie ?? 0]) { shownHow[play.glide.tie ?? 0] = true; taught = now; say(HOW[play.glide.tie ?? 0], performance.now()); }
    snd.wide(play.spOn && opt.wide);
    const beat = beatOf(now), bi = chart.sceneI;
    chart.barSet ??= new Set(chart.bars);
    feel.step(bi, chart.beats[bi], chart.barSet.has(bi), now, play);
    const glow = play.spOn ? [90, 190, 255] : boardColor(mended, now)?.split(',').map(Number) ?? [255, 170, 60];
    const len = (match?.song ?? attempt?.song ?? sel).length_ms;
    if (match) rivalFrame(st.words);
    if (st.plaza < 1) {
      if (st.duo) { duo.play(0, play, t); duo.mate(mate.rival?.on ? mate.rival.play : null, t); duo.step(t, duet, mate.online); } else if (st.open >= 0.5) front(singing ? 'voz' : studio.partOf(tune ?? sel), opt.calm);       // com a cortina abrindo, para a troca ser vista
      drawYard(c, t, { beat: beat / stride(chart.beats), mult: Math.min(4, play.level + 1), star: play.spOn, fire: moons.fire, scared: play.rock < 333, solo: within(chart.solos, now), sing: within(sings, now), voice: gape(jaw, now), lead: within(leads, now), ...lens(now), lamp: feel.lamp(now, glow) });
      if (singing) canto.paint(c, play, now, SPEEDS[opt.speed]); else drawBoard(c, play, chart, now, SPEEDS[opt.speed]);
      feel.draw(c, now, glow);
      drawHud(c, play, now, len, byHand && maos.signs ? SIGNS.map(s => s.key) : touch || byHand || singing ? null : input.keys.map(k => k.slice(3)), match && mate, st);
      if (st.words && !byHand) drawCue(c, play, motion.by, now, shown.still);
      const n = countAt(entry, now);
      if (n) drawCount(c, n, now, entry);
    }
    if (st.plaza) drawPlaza(c, st, touch, shown.bar);
    if (st.dark) drawDark(c, st.dark);
    if (air && st.plaza < 1) handFrame();
    if (match) netFrame(t, cmds.includes('pause'));
    else if (attempt && cmds.includes('pause')) attemptQuit(t);
    if (screen !== 'jogo') return;
    if (play.failed) close(true);
    else if (heard >= Math.min(len - 300, trial?.end ?? Infinity)) { if (singing) canto.step(now, play, true); close(play.failed); }
    else if (cmds.includes('pause') || cmds.includes('blur')) pause();
  } else if (screen === 'intro' && intro.training) {
    drawYard(c, t, { beat: intro.lesson.now / cat.texts.train.beat, mult: 2, star: false });
    intro.frame(c, t);
  } else if (screen === 'assistindo') {
    menuPad();
    if (screen === 'assistindo') stands.frame(c, t, SPEEDS[opt.speed]);
  } else if (screen === 'cena') {
    menuPad();
    if (historia.causo && !historia.ready) drawYard(c, t, { beat: t / 520, mult: 3, star: false, menu: true });      // sem os desenhos, o quintal fica atrás do texto
    historia.frame(c, t);
  } else if (screen === 'aula') {
    drawYard(c, t, { beat: treino.drill.now / 500, mult: 2, star: treino.drill.play.spOn, fire: treino.fire });
    treino.frame(c, t);
  } else if (screen === 'arranjo') {
    menuPad();
    drawYard(c, t, { beat: t / 520, mult: 2, star: false });
    if (screen === 'arranjo') arranjo.frame(c, padsNow());
  } else {
    menuPad();
    if (screen === 'plateia') stands.tick(t);
    if (screen !== 'pausa' && screen !== 'fim') front('guitarra', opt.calm);
    drawYard(c, t, { beat: t / 520, mult: 3, star: false, menu: true, fail: screen === 'fim' && play?.failed });
    const k = (t - ended) / 700;                            // depois do resultado, a cortina abre de novo por trás
    if (screen === 'fim' && !match && !opt.calm && k < 1) { shut(c, Math.max(0, k) ** 2 * 1.3 - 0.0001); lintel(c); }
  }
}
function drawEnd(t) {
  const { failed, now, ms } = ending, k = Math.min(1, (t - ending.t) / ms), len = (tune ?? sel).length_ms;
  drawYard(c, t, { beat: beatOf(now) / stride(chart.beats), mult: 1, star: false, scared: failed, sing: false });
  if (singing) canto.paint(c, play, now, SPEEDS[opt.speed]); else drawBoard(c, play, chart, now, SPEEDS[opt.speed]);
  drawHud(c, play, now, len, null, null, { calm: false, fall: 1, open: 1 - k * k * (3 - 2 * k), words: false });
  if (k >= 1) finish(failed);
}

/* ------------------------------------------------ on-line */

const ranked = () => net?.open && opt.name && !byHand && !singing && !kitOf(sel) && !sel?.own && (!auto || local);
const result = failed => ({ score: play.score, hits: play.hits, misses: play.misses, best: play.best, failed });
const node = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
/** Recado das telas da internet. calm: não é erro, só notícia. */
function warn(text, calm = false) { if (text && !calm) tick('erro'); $('#online-aviso').textContent = $('#salas-aviso').textContent = $('#sala-aviso').textContent = $('#torneio-aviso').textContent = text; }

function netFrame(t, quit) {
  // Pela ligação direta, 20 vezes por segundo; o servidor recebe sempre, e mais vezes quando é o único caminho
  const here = Math.round(snd.position()), now = here - match.off;      // com outra gravação, o tempo que vale é o da música combinada
  let direct = t - directAt < 200;
  if (t - directAt >= 50 || !direct) {
    const m = { n: ++sentN, at: now, score: play.score, combo: play.combo, mult: play.mult, rock: Math.round(play.rock) };
    if (voice.state(pack(m))) { directAt = t; direct = true; }
  }
  if (t - sentAt >= (direct ? 200 : 100)) { sentAt = t; net.send({ t: 'state', n: ++sentN, at: now, score: play.score, combo: play.combo, mult: play.mult, rock: Math.round(play.rock), swing: play.swing }); }
  stands.step(t, play);
  const dt = Math.min(200, t - (match.seen ?? t)); match.seen = t;
  for (const q of mate.crowd ?? [mate]) {
    if (!mate.crowd) q.score = ghost.look(now); else if (q.ghost) q.score = q.ghost.look(now);
    if (q.want !== undefined) q.rock = glide(q.rock, q.want, dt);
  }
  match.slip = here - (net.now(true) - match.at);           // quanto a música daqui fugiu da hora combinada
  snd.pace((match.pace ??= new Chase()).step(t, match.slip));
  voice.pad(input.prevPad >> 10 & 1);                     // L3 do controle
  if (!quit) return;
  if (t - quitAt < 2500) return leaveRoom();
  quitAt = t;
  say('De novo para sair', performance.now());
}
function netEnd(failed) {
  stands.end(play);
  net.send({ t: 'end', ...result(failed) });
  if (screen !== 'jogo') return;
  $('#fim-titulo').textContent = mate?.crowd ? 'Esperando a turma terminar' : 'Esperando a outra pessoa terminar';
  $('#fim-estrelas').textContent = '';
  $('#fim-dados').hidden = true;
  $('#fim-dupla').replaceChildren();
  $('#fim-solo').hidden = true; $('#fim-sala').hidden = false;
  show('fim');
}
/** Placar da outra pessoa, de qualquer um dos dois caminhos: vale o mais novo. */
function mateState(m) {
  if (!mate || !m) return;
  if (m.n === undefined) m = { ...m, n: ghost.n + 1, at: Math.round(snd.position()) - (match?.off ?? 0) };        // servidor antigo ou sala da mesma Wi-Fi
  if (!ghost.push(m)) return;
  Object.assign(mate, { mult: m.mult, combo: m.combo, want: m.rock });
  duo?.heard(m, performance.now());
}
function leaveRoom() {
  if (room?.cup) { room = match = mate = net.room = null; snd.stop(); loading?.abort(); snd.ambience(true); return cups.leave(); }      // sair da partida é desistir do torneio
  net?.leave(); voice?.room(null); talk?.room(null); block?.update(null); room = match = mate = null; snd.stop(); loading?.abort(); toMenu('menu');
}

/* Tentativa do torneio da semana: a partida de sempre, sozinha, sem pausa. O fim vai para o servidor, que diz o que valeu. */
async function attemptPlay(m) {
  const song = turned(cat.songs.find(s => s.id === m.song), 'guitarra'), me = attempt = { ...m, song };
  if (!song || !cups.on) { attemptStop(); return warn(song ? '' : 'Esta versão do jogo não tem a música do torneio. Atualize a página.'); }
  quitAt = 0;
  if (await load(song) && attempt === me) restart(FULL);
}
function attemptQuit(t) {
  if (t - quitAt >= 2500) { quitAt = t; return say('De novo para sair e perder a tentativa', performance.now()); }
  attemptStop(); snd.ambience(true);
}
function attemptStop() {
  const { id } = attempt;
  attempt = null; snd.stop(); cups.open(); loading?.abort();
  cups.end(id, { score: 0, hits: 0, misses: 0, best: 0, failed: true });
}
function attemptEnd(failed) {
  const { id } = attempt;
  attempt = null;
  $('#fim-titulo').textContent = failed ? phrase('over') : `${play.score.toLocaleString('pt-BR')} pontos`;
  $('#fim-estrelas').textContent = 'Mandando o placar...';
  $('#fim-dados').hidden = true; $('#fim-dupla').replaceChildren();
  $('#fim-solo').hidden = true; $('#fim-sala').hidden = false; $('#fim-sair-sala').hidden = true;
  $('#fim-voltar').textContent = 'Ver o torneio';
  if (failed) snd.over();
  show('fim');
  cups.end(id, result(failed));
}
function attemptDone(title, more, gains) {
  if (screen !== 'fim' || match || attempt) return;
  if (!play.failed) $('#fim-titulo').textContent = `${play.score.toLocaleString('pt-BR')} pontos. ${title}`;
  $('#fim-estrelas').textContent = more;
  $('#fim-ganhos').append(...gains);
}

const onNet = {
  open: () => { warn(''); cups?.back(); gente?.at(screen); },
  back: () => { if (!match) return; say('Você voltou!', performance.now()); if (mate?.rival) net.send(mate.rival.ask()); },
  lost: () => {
    gente?.lost(); roda?.lost();
    if (attempt || cups.sent) return cups.lost();            // a tentativa não depende da conexão: o placar vai quando ela voltar
    const cup = cups.on || room?.cup;
    if (cup) { room = match = mate = null; snd.stop(); loading?.abort(); show('torneio'); }
    cups.lost();
    const was = cup || room || match || $('#online').open || $('#galeria').open;
    voice?.room(null); talk?.room(null); block?.update(null);
    if (room || match) { room = match = mate = null; snd.stop(); loading?.abort(); toMenu('menu'); openOnline(); }
    if (was) warn('Sem conexão com o servidor. Tente de novo.');
  },
  err: m => {
    if (m.code === 'sala' && room?.cup) { room = match = mate = null; snd.stop(); loading?.abort(); return cups.open(); }      // o servidor reiniciou no meio, ou a queda foi longa: a chave diz o que houve
    if (m.code === 'torneio-sumiu') return cups.gone(m.text);
    warn(m.text); gente?.err(m); roda?.err(m);
    if (m.code === 'sala' && room) { voice?.room(null); talk?.room(null); block?.update(null); room = match = mate = null; toMenu('menu'); openOnline(); }
    if (m.code === 'placar' && screen === 'fim') $('#fim-ranking').textContent = m.text;
  },
  week: m => { if (!cups.week) warn(''); cups.gotWeek(m); }, 'week-play': m => attemptPlay(m), 'week-done': m => cups.done(m), cup: m => cups.got(m), 'cup-live': m => cups.scores(m), 'cup-top': m => cups.top(m),
  room: m => {
    const fresh = !room;
    if (fresh) { saidWay = null; noHand = false; warn(''); }
    room = m;
    if (m.cup) { voice.room(null); if (mate) mate.online = m.players[1 - m.you].online; return; }      // torneio: sem sala de espera, e sem voz com quem não se conhece
    tellWay();
    records.room(m);
    voice.room(m);
    talk.room(m);
    block.update(m).then(() => room && drawRoom());
    $('#online').close(); $('#galeria').close(); $('#salas').close();
    if (fresh && m.you === 0 && wanted && m.mode !== wanted) net.send({ t: 'set', mode: wanted });
    const other = m.players[1 - m.you];
    if (mate && !mate.crowd && other) mate.online = other.online;
    if (m.phase === 'sala' && match && screen !== 'fim') { match = null; snd.stop(); loading?.abort(); }
    if (['menu', 'musicas', 'carregando', 'jogo'].includes(screen) && m.phase === 'sala') show('sala');
    drawRoom();
    if (screen === 'sala' && voice.talk) tips.offer($('#sala'), [...m.list && own.some(s => s.notes.some(n => n)) ? ['bloco'] : [], ...m.players.length > 1 ? ['voz'] : []]);
  },
  left: m => warn(`${m.name} saiu da sala.`, true),
  papo: m => talk.got(m), 'papo-on': m => talk.got(m), 'papo-reported': m => talk.got(m),
  load: async m => {
    warn('');
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    snd.stop();
    const mine = block.source(m.song), song = mine?.song ?? turned(cat.songs.find(s => s.id === m.song), m.part), other = room.players[1 - room.you], me = match = { ...m, song, off: mine?.off ?? 0, diffs: room.players.map(p => p.diff), seat: room.you };
    mate = m.players ? { you: m.you, crowd: m.players.map((p, i) => ({ n: p.n, name: perfil.shown(m.players, i), pic: p.pic, score: 0, mult: 1, rock: 500, how: 0 })) }
      : { name: perfil.shown(room.players, 1 - room.you), pic: other.pic, wear: other.wear, online: true, score: 0, mult: 1, combo: 0, rock: 500 };
    ghost = new Ghost(); sentN = 0;
    byHand = false; singing = m.part === 'voz';
    match.late = behind(m.hear, m.part, room.players.filter((p, i) => i !== room.you).map(p => p.part));       // ouvindo alguém cantar, a música daqui vai um tico atrás
    voice.hold(match.late ? new Map(room.players.filter((p, i) => i !== room.you && p.part === 'voz').map(p => [room.size > 2 ? p.n : undefined, LEAD - (p.lag ?? 0)])) : null);
    duo = mate.crowd ? null : new Duo(room.players.map((p, i) => ({ name: perfil.shown(room.players, i), part: p.part })), room.you, m.mode);
    if (await load(song) && match === me) {
      byHand = !singing && handed() && maos.live && await maos.ready();
      if (singing) {                                        // o microfone já abriu no Pronto; se agora falhar, a partida segue, calada
        canto.free = false;
        const why = chart.melody ? await canto.ready(auto) : 'Esta música ficou sem a melodia da voz.';
        if (why) say(why, performance.now());
        if (match === me && m.hear) voice.sing(canto.got?.getAudioTracks()[0]);
      }
      if (match !== me) return;
      $('#carga-nome').textContent = mate.crowd ? 'Esperando a turma' : `Esperando ${other.name}`; net.send({ t: 'loaded' });
    }
  },
  go: m => { if (match && chart) { quitAt = 0; match.at = m.at + match.late - match.off; restart(FULL); } },
  ...Object.fromEntries(['me', 'people', 'who', 'friends', 'friend', 'chat', 'said', 'reported', 'daring', 'dared', 'dare-end'].map(t => [t, m => gente?.got(m)])),
  ...Object.fromEntries(['yard', 'yard-said', 'yard-dots', 'yard-reported', 'yard-off'].map(t => [t, m => roda?.got(m)])),
  suggest: m => block.suggested(m),
  rooms: m => drawLobby(m.list, m.live),
  meme: m => memes.hear(m, m.name),
  ice: m => voice.signal(m), rtc: m => voice.signal(m),
  state: m => { mateState(m); if (match && play && m.team !== undefined) play.rock = m.team; },
  team: m => { if (match && play) play.rock = m.rock; },
  crowd: m => {
    if (!mate?.crowd || m.list.length !== mate.crowd.length) return;
    const at = Math.round(snd.position()) - (match?.off ?? 0);
    m.list.forEach(([score, mult, rock, how], i) => {
      const q = mate.crowd[i], g = q.ghost ??= new Ghost();
      g.push({ n: g.n + 1, at, score, combo: +!how, mult, rock }); Object.assign(q, { mult, want: rock, how });      // quem parou de tocar não anda sozinho
    });
    if (play && m.team !== undefined) play.rock = m.team;
  },
  aimed: m => { if (match && screen === 'jogo') say(`O feitiço pegou ${m.name}`, performance.now()); },
  hurt: m => { if (match && screen === 'jogo') { duo?.hurt(m.power); play.hurt(singing && m.power === 'corda' ? 'breu' : m.power); snd.play('uivo', 0.6, 0.7); } },
  result: m => {
    if (m.cup) { room = net.room = null; if (!match) return; loading?.abort(); }        // sem partida: já tinha desistido
    snd.stop();
    voice.hold(null);
    if (match && !singing) records.result(m, chart, match.diffs, match.seat, match.lanes, auto).catch(e => console.warn('marcas:', e.message));
    match = mate = null;
    const dare = m.mode === 'desafio', tie = m.mode !== 'dupla' && !m.winner, many = m.players.length > 2, order = m.players.map((p, i) => i), what = dare ? 'desafio' : 'duelo';
    const them = many ? null : room?.players[1 - room.you]?.id;      // na turma, o perfil de cada um se abre na sala
    if (many) order.sort((a, b) => m.players[a].place - m.players[b].place);
    $('#fim-titulo').textContent = m.failed ? phrase('over') : m.mode === 'dupla' ? many ? 'Eita turma arretada!' : 'Eita dupla arretada!' : tie ? 'Empate!' : m.won ? `Você venceu o ${what}!` : `${perfil.shown(m.players, many ? order[0] : 1 - m.you)} venceu o ${what}`;
    $('#fim-estrelas').textContent = m.mode === 'dupla' ? `${m.team.toLocaleString('pt-BR')} pontos` : '';
    $('#fim-dados').hidden = true;
    const t = $('#fim-dupla');
    t.classList.toggle('turma', many);
    t.replaceChildren(...order.map(i => { const p = m.players[i], r = document.createElement('tr'), who = node('th', ''); if (i === m.you) r.className = 'eu'; if (many) r.append(node('td', `${p.place}º`)); who.append(look(p, many ? 26 : 36), `${perfil.shown(m.players, i)}${m.players.some(q => (q.part ?? 'guitarra') !== 'guitarra') ? `, ${PARTS[p.part ?? 'guitarra'].toLowerCase()}` : ''}`); r.append(who, node('td', p.score.toLocaleString('pt-BR')), node('td', p.left ? 'saiu' : p.failed ? 'apagou' : p.pct === null ? '' : `${p.pct}%`)); return r; }));
    if (m.total) $('#fim-estrelas').textContent += `${$('#fim-estrelas').textContent ? '. ' : ''}No bloco: ${m.total.toLocaleString('pt-BR')} pontos`;
    $('#fim-solo').hidden = true; $('#fim-sala').hidden = false;
    $('#fim-voltar').textContent = m.cup ? 'Ver a chave' : m.more ? 'Próxima música' : dare && room?.players.length > 1 ? 'Revanche' : 'Voltar pra sala';
    $('#fim-perfil').hidden = !them || !gente?.data.id; $('#fim-perfil').onclick = () => gente.see(them);
    $('#fim-sair-sala').hidden = !!m.cup;
    if (m.cup) setTimeout(() => { if (screen === 'fim' && !match && !room) cups.open(); }, 8000);      // a chave não espera
    if (m.cup && m.tie) $('#fim-titulo').textContent = `Empate nos pontos! ${m.won ? 'Você passou' : 'Passou a outra pessoa'}: vale quem errou menos`;
    show('fim');
  },
  rank: m => { if (screen === 'fim') $('#fim-ranking').textContent = `${m.place}º lugar no ranking`; },
  begin: m => { begun = m.part; },
  top: m => records.top(m),
};

/** O rosto de alguém da sala, com os adornos de quem os tem. */
const look = (p, size) => (p.wear ? vida.face(size, p.pic, p.wear) : perfil.wear(node('span', ''), p.pic));
/** Quem vai cantar: o microfone abre e fecha já no Pronto, para a permissão não pegar ninguém no meio da largada. */
async function tryMic() {
  warn('');
  canto.asking = true;
  const why = await canto.ready(auto), lag = Math.max(0, Math.min(1000, Math.round(canto.late)));
  canto.asking = false; canto.shut();
  if (!room || match) return;
  if (why) warn(why); else net.send({ t: 'ready', on: true, lag });
}
function drawTalk(on) { if (!(room?.size > 2)) $('#sala-gente').children[1 - (room?.you ?? 0)]?.classList.toggle('falando', on); }
/** Na sala grande, quem fala: na lista da sala e na placa da partida. */
function drawWho(n) {
  const on = !!voice.who.get(n)?.on, i = room?.size > 2 ? room.players.findIndex(p => p.n === n) : -1, q = mate?.crowd?.find(q => q.n === n);
  if (i >= 0) $('#sala-gente').children[i]?.classList.toggle('falando', on);
  if (q) { q.talking = on; q.mask = voice.maskOf(n); }
}
function drawRoom() {
  const host = room.you === 0, me = room.players[room.you], house = cat.songs.find(s => !s.own && s.id === room.song), parts = me.part && house ? studio.mapsOf(house) : [], two = parts.length > 1,      // servidor antigo não manda part
    sings = room.hear !== undefined && !!canto && !!(house ? house.melody : block.source(room.song)?.song.melody), all = sings ? [...parts.length ? parts : ['guitarra'], 'voz'] : parts;      // servidor antigo não sabe de quem canta
  $('#sala-codigo').textContent = room.room;
  const size = room.size ?? 2, many = size > 2, lack = size - room.players.length;
  $('#sala-gente').classList.toggle('turma', many);
  $('#sala-tela').hidden = many;
  $('#sala-gente').replaceChildren(...[...room.players, ...lack > 0 ? [null] : []].map((_, i) => {
    const p = room.players[i];
    const li = node('li', '', [p?.ready && 'pronto', many && p && voice.who.get(p.n)?.on && 'falando'].filter(Boolean).join(' ')), say = node('span', p ? `${perfil.shown(room.players, i)}${i === room.you ? ' (você)' : ''}: ${!p.online ? 'caiu, esperando voltar' : `${p.part === 'voz' ? 'canta, ' : two ? `${PARTS[p.part]}, ` : ''}${cat.difficulties[p.diff]}, ${p.ready ? 'pronto' : 'escolhendo'}${howOf(p)}`}` : many ? `${lack === 1 ? 'Falta 1 pessoa' : `Faltam ${lack} pessoas`}. Dá para começar sem encher.` : room.open ? 'Esperando alguém entrar pela lista ou com o código...' : 'Esperando alguém entrar com o código...');
    if (p) li.append(look(p, many ? 32 : 40));
    li.append(say);
    if (p?.id && i !== room.you && gente?.data.id) { const b = node('button', 'Perfil'); b.type = 'button'; b.setAttribute('aria-label', `Perfil de ${p.name}`); b.onclick = () => gente.see(p.id); li.append(b); }
    return li;
  }));
  const song = $('#sala-musica');
  const free = room.list && voice.talk && voice.linked(room), mine = free ? cat.songs.filter(s => s.own) : [], key = mine.map(s => s.id + s.title).join('|'), now = block.from.get(room.song);
  if (!song.options.length || song.dataset.own !== key) {     // as do jogo e, em seguida, as da pessoa
    song.replaceChildren(...cat.songs.filter(s => !s.own).map(s => new Option(s.title, s.id)));
    if (mine.length) { const g = node('optgroup', ''); g.label = 'Minhas Músicas'; g.append(...mine.map(s => new Option(s.title, s.id))); song.append(g); }
    song.dataset.own = key;
  }
  song.querySelector('[data-bloco]')?.remove();
  const listed = mine.some(s => s.id === now);
  if (block.card(room.song) && !listed) { const o = new Option(block.card(room.song).title, room.song); o.dataset.bloco = 1; song.append(o); }
  song.value = listed ? now : room.song; song.disabled = !host || room.list?.length > 1;
  $('#abrir-bloco').hidden = !free;      // servidor antigo, ou navegador sem ligação direta
  const row = (box, list, now, key, off) => $(box).replaceChildren(...list.map(([v, label]) => {
    const b = node('button', label);
    b.type = 'button'; b.disabled = off && v !== now; b.setAttribute('aria-pressed', v === now);
    b.onclick = () => !off && net.send({ t: key === 'diff' || key === 'part' ? key : 'set', [key]: v });
    return b;
  }));
  const dare = room.mode === 'desafio';
  $('#sala-quantos').hidden = $('#sala-quantos-nome').hidden = !room.sizes || dare;      // servidor antigo só tem sala de duas
  if (room.sizes) row('#sala-quantos', (host ? room.sizes : [size]).map(n => [n, n]), size, 'size', !host);
  row('#sala-modo', dare ? [['desafio', 'Desafio por pontos']] : [['dupla', many ? 'Turma junta' : 'Dupla'], ['duelo', 'Duelo']], room.mode, 'mode', !host);
  $('#sala-entrada').hidden = $('#sala-entrada-nome').hidden = typeof room.open !== 'boolean' || lack < 1 || dare;      // cheia, tanto faz
  row('#sala-entrada', [[false, 'Só com o código'], [true, 'Qualquer pessoa']], room.open, 'open', !host);
  row('#sala-trilhas', LANES.filter(l => l !== 3 || room.three).map(l => [l, l]), room.lanes, 'lanes', !host);
  $('#sala-parte').hidden = $('#sala-parte-nome').hidden = all.length < 2;
  row('#sala-parte', all.map(k => [k, k === 'voz' ? 'Cantar' : house ? PARTS[k] : 'Tocar']), me.part, 'part', false);
  const singer = room.players.some(p => p.part === 'voz');
  $('#sala-ouvir').hidden = $('#sala-ouvir-nome').hidden = !singer;
  row('#sala-ouvir', [[false, 'Só quem canta'], [true, 'Todo mundo']], room.hear, 'hear', !host);
  $('#sala-setas').hidden = $('#sala-setas-nome').hidden = !room.arrows;      // servidor antigo
  row('#sala-setas', [['cada', 'Cada um'], ['com', 'Com'], ['sem', 'Sem']], room.arrows, 'arrows', !host);
  $('#sala-mao').hidden = $('#sala-mao-nome').hidden = !room.hands;
  row('#sala-mao', [['cada', 'Livre'], ['dedos', 'Polegares'], ['mao', 'Gestos na câmera']], room.hands, 'hands', !host);
  row('#sala-diff', cat.difficulties.map((d, i) => [i, d]), me.diff, 'diff', room.same && !host);
  if (typeof room.same === 'boolean' && !dare && (host || room.same)) {        // servidor antigo não manda
    const b = node('button', 'Iguais');
    b.type = 'button'; b.title = many ? 'Mesma dificuldade para todos' : 'Mesma dificuldade para os dois'; b.disabled = !host; b.setAttribute('aria-pressed', room.same); b.setAttribute('aria-label', b.title);
    b.onclick = () => net.send({ t: 'set', same: !room.same });
    $('#sala-diff').append(b);
  }
  $('#sala-dica').textContent = dare ? 'Sem feitiço: ganha quem fizer mais pontos.' : room.mode === 'dupla' ? many ? 'O ponteiro ROCHEDA é de todos: a turma segura as pontas de quem errar.' : 'O ponteiro ROCHEDA é dos dois: um segura as pontas do outro.' : `Acerte as frases de estrela para ganhar feitiços e solte com Espaço.${many ? ' O feitiço pega quem está na frente.' : ''}`;
  if (room.arrows === 'com') $('#sala-dica').textContent = 'Com setas: arraste na tela ou aponte o manche. Teclado e MIDI tocam sem.';
  else if (room.arrows === 'sem') $('#sala-dica').textContent = 'Sem setas: ninguém arrasta.';
  if (room.hands === 'mao') $('#sala-dica').textContent = handed() ? 'Encoste o polegar num dedo: cada dedo toca uma cor. A imagem fica neste aparelho.' : 'No celular, gestos na câmera. No computador, como de costume.';
  if (singer) $('#sala-dica').textContent = me.part === 'voz' ? room.hear ? 'Você canta, e a sala ouve a sua voz enquanto a música toca. Use fone.' : 'Você canta no microfone. A sua voz não sai deste aparelho.' : room.hear ? 'Você vai ouvir quem canta, no tempo da música.' : 'Quem canta aparece no placar. A voz fica no aparelho de quem canta.';
  const ask = free && room.players.length > 1 ? block.open() : [];
  if (ask.length) $('#sala-dica').textContent = `Vem direto do aparelho da outra pessoa e fica em Minhas Músicas.${block.sees}`;
  $('#sala-pronto').textContent = ask.length ? `Receber ${ask.length === 1 ? 'a música' : `${ask.length} músicas`}, ${block.size(ask)}` : me.ready ? 'Esperar' : 'Pronto';
  $('#sala-pronto').disabled = room.players.length < 2 || opening;
}

/** Salas esperando gente: a pública abre com um toque; a privada pede as letras. Embaixo, as públicas em jogo (live), para assistir; servidor antigo não as manda. */
function drawLobby(list, live = []) {
  if (!$('#salas').open) return;
  const at = [...$('#salas-lista').querySelectorAll('button')].indexOf(document.activeElement);
  const line = (data, pic, name, song, more, act) => {
    const li = node('li', ''), b = node('button', ''), who = node('span', name);
    b.type = 'button'; Object.assign(b.dataset, data);
    who.append(node('small', `${cat.songs.find(s => s.id === song)?.title ?? 'Música da pessoa'}, ${more}`));
    b.append(perfil.wear(node('span', ''), pic), who, node('b', act));
    li.append(b);
    return li;
  };
  $('#salas-lista').replaceChildren(
    ...list.map(r => line({ dono: r.name, ...r.open && { sala: r.id } }, r.pic, r.name, r.song, `${r.max > 2 ? `${r.players} de ${r.max}, ` : ''}${r.mode === 'dupla' ? r.max > 2 ? 'turma' : 'dupla' : 'duelo'}, ${r.lanes} trilhas`, r.open ? 'Pública: entrar' : 'Privada: com código')),
    ...live.map(r => line({ palco: r.id }, r.players[0].pic, r.players.map((_, i) => perfil.shown(r.players, i)).join(' e '), r.song, `${r.mode}${r.n ? `, ${r.n} assistindo` : ''}`, 'Em jogo: assistir')));
  $('#salas-lista').querySelectorAll('button')[at]?.focus();
  $('#salas-aviso').textContent = list.length || live.length ? '' : 'Ninguém esperando agora. Crie uma sala pública e quem chegar entra com você.';
}

function setupRecords() {
  records = new Records({
    songs: () => cat.songs, diffs: cat.difficulties, lanes: LANES, map: mapOf, best: bestAt, net: () => net, me: () => [opt.name || 'Eu', opt.pic ?? ''],
    chart: async s => (s.own ? (await studio.open(s.id)).chart : partChart(await (await fetch(DATA + s.chart)).json(), s.part)),
  });
  for (const id of ['abrir-ranking', 'abrir-recordes', 'fim-recordes']) $(`#${id}`).onclick = () => records.open(screen === 'fim' ? tune : sel, opt.diff, opt.lanes, screen === 'menu');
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
  const first = { name: opt.nick, pic: opt.pic };           // sorteados em vida.js, e os mesmos até a pessoa trocar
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
  drawProfile = () => { if (opt.name) name.value = opt.name; draw(); };
}
let drawProfile = () => {};

let wanted = null;                                         // modo escolhido no menu, para a sala que a pessoa criar
function openOnline(mode) {
  if (mode) wanted = mode;
  $('#online-titulo').textContent = wanted === 'duelo' ? 'Duelo de Viola' : 'Co-op na Fogueira';
  $('#online-modo').textContent = wanted === 'duelo' ? 'Um contra o outro: frase de estrela vira feitiço.' : 'Os dois na mesma fogueira: um segura as pontas do outro.';
  rail($('#online .rumo'), wanted === 'duelo' ? '#abrir-duelo' : '#abrir-dupla', to => to && $('#online').close());
  if (!$('#online').open) { $('#online').showModal(); if (mode) tips.offer($('#online'), ['letras']); }
}

function setupNet(url) {
  if (!url || (auto && !local)) return;                                // sem servidor configurado, o jogo segue só no aparelho
  net = new Net(url, (t, m) => hearRival(t, m) || stands.hear(t, m) || onNet[t]?.(m));
  block = new Block({ cat, own: () => own, saved: async (...m) => { own.push(await studio.receive(...m, own.length ? own[own.length - 1].order + 1 : 0)); await studio.fill(own); mergeOwn(); }, send: m => net.send(m), link: () => voice.talk, linked: r => voice.linked(r), always: on => { if (on) { opt.take = true; store(); drawOptions(); } return !!opt.take; }, changed: text => { if (text) warn(text); if (room) drawRoom(); } });
  stands = new Stands({ net, cat, opt, block, load, show, chart: () => chart, beat: beatOf, screen: () => screen, playing: () => !!match, out: warn, quit: () => toMenu('menu'), ask: () => openOnline(),
    acts: now => ({ beat: beatOf(now) / stride(chart.beats), solo: within(chart.solos, now), sing: within(sings, now), voice: gape(jaw, now), lead: within(leads, now), ...lens(now) }),
    chords: () => { sung(worded() && lyrics || []); setChords(merged(chart.chords ?? [])); } });
  block.crew = (t, m) => t === 'meme' ? room?.players.length === 2 && memes.hear(m, perfil.shown(room.players, 1 - room.you)) : records.news(t, m, block.share);
  memes = new MemeBox({ opt, store, server: url, send: m => net.send(m), near: m => ['direta', 'retransmitida'].includes(voice.talk?.link) && block.share.meme(m), screen: () => screen, inside: () => !!room && !room.cup, told: () => panel.draw() });
  drawOptions();
  voice = new Voice({ opt, store, share: block.share, send: m => net.send(m), state: s => mateState(unpack(s)), hear: on => { if (mate) { mate.talking = on; mate.voice = voice.mask; mate.mask = FILTERS[voice.other].id; } snd.lower(on && opt.vduck && !opt.vmute && !match?.late);      // cantando, a voz é parte da música
    drawTalk(on); }, who: drawWho });
  cups = new Torneio({ net, opt, cat, store, vida, show, warn, done: attemptDone, wake: () => snd.wake(), menu: () => toMenu('menu') });
  document.querySelectorAll('.precisa-rede').forEach(e => { e.hidden = false; });
  $('#sala-plateia').after(view.button());
  const name = $('#apelido');
  setupProfile();
  const go = m => {
    const nick = perfil.clean(name.value);
    if (nick.length < 2) return warn('Escolha um nome de 2 a 20 letras.');
    opt.name = opt.nick = nick;
    store();
    snd.wake();
    warn('Chamando o servidor... Se ele estava dormindo, leva até um minuto.', true);
    net.enter({ ...m, v: 3, name: opt.name, pic: opt.pic, wear: vida.prize.wear, part: 'auto' });
  };
  $('#abrir-dupla').onclick = () => { warn(''); openOnline('dupla'); };
  $('#abrir-duelo').onclick = () => { warn(''); openOnline('duelo'); };
  $('#criar').onclick = () => go({ t: 'create' });
  $('#entrar').onsubmit = e => { e.preventDefault(); go({ t: 'join', room: $('#codigo').value.trim().toUpperCase() }); };
  let looking = 0, aim = false;                            // aim: volta direto para o campo das letras
  $('#ver-salas').onclick = () => {
    $('#online').close(); $('#salas-lista').replaceChildren(); $('#salas-aviso').textContent = 'Procurando...'; $('#salas').showModal();
    const look = () => net.ask({ t: 'rooms' });
    look(); clearInterval(looking);
    looking = setInterval(() => { if (!document.hidden) { if (net.open) look(); else net.connect(); } }, 4000);
  };
  $('#salas').addEventListener('close', () => { clearInterval(looking); if (room || stands.code) return; openOnline(); if (aim) $('#codigo').focus(); aim = false; });
  $('#fechar-salas').onclick = () => $('#salas').close();
  $('#salas-criar').onclick = () => go({ t: 'create', open: true });
  $('#salas-lista').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.sala) return go({ t: 'join', id: b.dataset.sala });
    if (b.dataset.palco) { snd.wake(); stands.enter({ id: b.dataset.palco }); $('#salas').close(); return openOnline(); }      // a janela de entrar mostra o andamento
    aim = true; $('#salas').close(); warn(`A sala de ${b.dataset.dono} é privada: peça as quatro letras.`, true);
  };
  $('#fechar-online').onclick = () => $('#online').close();
  $('#online').addEventListener('close', () => { if (stands.code && !stands.seat && !room) stands.leave(); });      // quem sai desiste da plateia que ainda não respondeu
  $('#sala-musica').onchange = e => {
    const id = e.target.value;
    if (cat.songs.some(s => s.own && s.id === id)) block.put(id, true).catch(x => { warn(x.message); if (room) drawRoom(); });
    else if (id !== room.song) net.send({ t: 'set', song: id });
  };
  $('#bloco').addEventListener('close', () => { if (room) drawRoom(); });      // desistiu da música: o seletor volta para a da sala
  $('#sala-pronto').onclick = () => { snd.wake(); if (room.list && voice.talk && room.players.length > 1 && block.open().length) { block.receive(); return drawRoom(); } const on = !room.players[room.you].ready; if (on && room.players[room.you].part === 'voz') return tryMic(); if (on && handed() && !maos.live) return camera(); net.send({ t: 'ready', on }); };
  $('#sala-sair').onclick = $('#fim-sair-sala').onclick = leaveRoom;
  $('#fim-voltar').onclick = () => { if (!room && !match) cups.open(); else if (room && !match) { const again = room.mode === 'desafio' && room.players.length > 1; show('sala'); drawRoom(); if (again && !room.players[room.you].ready) $('#sala-pronto').click(); } };
  setupCloud(url);
  gente = new Gente({ net, opt, cat, store, vida, cloud: () => cloud, wake: () => snd.wake(), song: () => (sel && !sel.own ? sel : null), free: () => !match && !attempt && !trial && !room && !ending && ['menu', 'musicas', 'fim', 'quintal'].includes(screen), known: m => roda.known(m) });
  roda = folk.roda = new RodaView({ net, opt, gente, folk, cloud: () => cloud });
  net.hello = () => gente.hello();
  talk = new Conversa({ net, opt, store, screen: () => screen });
  $('#nuvem').addEventListener('close', () => gente.notice());
  if (opt.name || cloud.on) { net.connect(); gente.same(); }                     // já deixa o servidor acordado para o ranking
}

/* ------------------------------------------------ meu progresso */

/** Liga cloud.js aos dados do jogo. Recorde vai só com o número da música: título e notas ficam aqui. */
function setupCloud(url) {
  const whole = n => Math.max(0, Math.round(n) || 0);
  let draw = () => {};
  cloud = new Cloud({
    url, busy: () => !!match || !!attempt || !!ending || !!loading || ['jogo', 'pausa', 'carregando'].includes(screen) || !!intro?.training, change: () => { draw(); gente?.same(); },
    read: () => {
      const best = {};
      for (const [k, b] of Object.entries(opt.best)) { const now = k.endsWith('/2') && k.split('/').length === 4, id = now ? k.slice(0, -2) : k; if (now || !best[id]) best[id] = [now ? whole(b.score) : 0, Math.max(whole(b.stars), best[id]?.[1] ?? 0), now ? whole(b.pct) : 0]; else best[id][1] = Math.max(best[id][1], whole(b.stars)); }
      return { set: Object.fromEntries(SETTINGS.filter(k => opt[k] !== undefined && opt[k] !== '').map(k => [k, opt[k]])), best, car: { ...opt.campanha.won, ...opt.causo && { causo: opt.causo } }, seen: Object.fromEntries([...opt.intro ? ['intro'] : [], ...opt.tips].map(k => [k, 1])), got: Object.fromEntries([...(vida?.prize.got ?? []).map(k => [k, Date.now()]), ...(botoes?.pieces ?? []).map(k => [k, 1])]) };
    },
    write: p => {
      for (const [k, [v]] of Object.entries(p.set ?? {})) if (SETTINGS.includes(k) && typeof v === typeof ({ name: '', pic: '', vfx: '', vvol: 0, vroom: true, vduck: true }[k] ?? opt[k]) && (k !== 'pic' || perfil.faces().includes(v))) opt[k] = v;
      for (const [k, [score, stars, pct]] of Object.entries(p.best ?? {})) {
        if (k.startsWith('meu-') && !own.some(s => k.startsWith(`${mapOf(s)}/`))) continue;       // música que este aparelho não tem
        const at = score ? `${k}/2` : k, old = opt.best[at];
        if (!old || score > old.score || stars > old.stars) opt.best[at] = { score: Math.max(score, old?.score ?? 0), stars: Math.max(stars, old?.stars ?? 0), pct: score > (old?.score ?? 0) ? pct : old?.pct ?? pct };
      }
      opt.campanha = joinWon(opt.campanha, Object.fromEntries(Object.entries(p.car ?? {}).filter(([k]) => k.startsWith('meu-'))));
      opt.intro ||= !!p.seen?.intro;
      if (historia) opt.causo = tidyStory(Math.max(opt.causo, p.car?.causo ?? 0), historyTexts.scenes.length);
      opt.tips = [...new Set([...opt.tips, ...Object.keys(p.seen ?? {}).filter(k => k in cat.texts.tips || /^(li|cv)\./.test(k))])];
      store();
      if (!SPEEDS[opt.speed]) opt.speed = 0;
      choices('.op-speed', SPEEDS.map((x, i) => [i, speedName(i)]), 'speed', drawChoice);
      vida?.join(Object.keys(p.got ?? {})); botoes?.join(Object.keys(p.got ?? {}));
      drawOptions(); drawProfile(); drawList();
      if (voice?.talk) voice.apply();
    },
  });
  draw = vaultScreen(cloud, () => { opt.name ||= perfil.clean($('#apelido').value); store(); net.connect(); });
}

/* ------------------------------------------------ estúdio */

const NEW_TAB = '+';
let own = [], working = 0;
const waiting = [];                                          // quem espera a vez no Estúdio, na ordem
async function openOwn(song) {
  const got = block?.source(song.id), f = got ?? await studio.open(song.id);
  if (!f) throw new Error('sumiu');
  rack.use(studio.partOf(song));                                               // uma conquista de agora há pouco pode ter trazido um pedal
  await snd.loadFile(f.audio, cat.lead_ms, got || singing && (!opt.coro || canto.free) ? null : f.lifts?.[singing ? 'voz' : studio.partOf(song)], singing);
  return [f.chart];
}
// A aba da música é um nome: igual ao de uma aba do projeto, entra nela; senão, cria outra
// Música sem notas aparece só no estúdio
function mergeOwn() {
  const base = cat.categories.filter(k => !k.own), extra = [], ready = own.filter(s => s.notes.some(n => n));
  places(own, opt.order).forEach((t, i) => { own[i].place = t; });      // sozinha, na aba do artista ou do gênero (tags.js)
  cat.songs = [...cat.songs.filter(s => !s.own), ...ready];
  for (const s of ready) {
    let k = [...base, ...extra].find(k => k.name.toLowerCase() === s.place.toLowerCase());
    if (!k) extra.push(k = { id: `minha-${s.place.toLowerCase()}`, name: s.place, own: true });
    s.category = k.id;
  }
  cat.categories = [...base, ...extra];
  if (!['todas', 'minhas'].includes(tab) && !cat.categories.some(k => k.id === tab)) tab = 'todas';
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
// Apaga os recordes de uma música; com now, só os das versões do instrumento de agora que não existem mais: nem as notas de agora, nem as de antes, nem as do outro gerador
const forget = (id, now) => {
  const keep = now && [now, ...now.back && now.wasRev !== undefined ? [{ ...now, rev: now.wasRev }] : [], ...now.twin ? [{ ...now, rev: now.twinRev }] : []].map(s => `${mapOf(s)}/`);
  for (const k of Object.keys(opt.best)) if ((k.startsWith(`${id}/`) || k.startsWith(`${id}~`)) && !(now && (k.endsWith('/voz') || keep.some(m => k.startsWith(m)) || (/^[^/.]*(\.\w+)?/.exec(k)[1] ?? '') !== other(now)))) delete opt.best[k];
  store();
};
/** Uma conversão por vez: enquanto anda, não entra outra nem se edita. */
function hold(by) {
  working += by;
  for (const b of document.querySelectorAll('#estudio-escolher, #estudio-branco, [id^="editar-"]')) b.disabled = !!working;
  if (!working) waiting.shift()?.();
}
const renoted = (id, diff) => { const s = own.find(x => x.id === id); if (!s) return; Object.assign(s, diff); if (s.hand) forget(id, s); mergeOwn(); };       // só quem edita zera, e o editor avisa antes
/** Espera acabar o que está andando e toma a vez. A conta e a troca são no mesmo passo: dois pedidos nunca entram juntos. */
const turn = async () => { while (working) await new Promise(ok => { waiting.push(ok); }); hold(1); };
/** O recado do Estúdio, na lista e na janela de arrumar. */
const tell = t => { $('#estudio-aviso').textContent = $('#arrumar-aviso').textContent = t; };
const band = {
  turn, free: () => hold(-1), busy: id => redo.on(id), lead: () => cat.lead_ms, find: id => cat.songs.find(s => s.id === id), say: t => tell(t),
  done: (id, diff) => { const s = own.find(x => x.id === id); if (s) { Object.assign(s, diff); mergeOwn(); } },
  changed: () => { drawChoice(); drawStudio(); }, use: (s, k) => { setPart(s, k); store(); drawList(); }, sings: s => !!canto && (s.own || canSing(s)), sing: s => canto.open(s),
};
const redo = new Redo({ changed: () => mine.draw(), lead: band.lead, turn, free: band.free, done: band.done }), parts = new Parts(band, $('#partes'));
const editor = new Editor({
  box: $('#editor'), get names() { return cat.difficulties; }, lead: () => cat.lead_ms, offset: () => opt.offset, lanes: () => opt.lanes,
  records: s => Object.keys(opt.best).some(k => k.startsWith(`${mapOf(s)}/`)),
  saved: renoted, test: startTrial, lrc: s => searchLrc(lyricsApi, s, (s.length_ms - cat.lead_ms) / 1000),
  close: text => { snd.stop(); show(under); openStudio(); const s = own.find(x => x.id === editor.song.id); if (s) openTidy(s); tell(text); snd.ambience(true); $('#arrumar .editar')?.focus(); },
});
function openEditor(s) {
  $('#arrumar').close(); if ($('#estudio').open) $('#estudio').close();
  snd.ambience(false);
  show('editor');
  editor.open(s);
}
/** Há algo novo para esta música? As notas que a pessoa editou não contam. */
const outdated = s => s.notes.some(n => n) && studio.lacks(s).length > (s.hand ? 1 : 0);
const mine = new Minhas({
  own: () => own, stars: s => bestOf(s)?.stars ?? 0, picture: studio.picture, lead: () => cat.lead_ms, sel: () => sel, fix: s => openTidy(s),
  note: s => { const now = redo.doing(s.id) || parts.doing(s); return now ? now.replace(/^./, c => c.toUpperCase()) : !s.notes.some(n => n) ? 'Sem notas' : ''; }, old: outdated,
  open: s => { $('#estudio').close(); sel = s; if (!songs().includes(s)) tab = 'todas'; drawList(); show('musicas'); steps.go(SHEET); steps.origin = () => { if (under !== 'menu') show(under); openStudio(true); }; },
  rename: async (list, name) => { for (const s of list) s.artist = renamed(s.artist, name); await studio.save(...list); mergeOwn(); },
});
let under = 'menu';                                           // a tela embaixo de Minhas Músicas: o Início, ou a Campanha, de onde se veio buscar uma
let tidying = '';                                             // a música da janela de arrumar
function openStudio(same = false) {
  if (!working) tell('');
  mine.rail(); if (!same) { mine.reset(); under = screen === 'campanha' ? screen : 'menu'; } drawStudio();
  if (!$('#estudio').open) $('#estudio').showModal();
  mine.tight();
  (same && $('#estudio-lista [aria-current=true]') || [...document.querySelectorAll('#estudio-primeira, #estudio-modo [aria-pressed=true], #fechar-estudio')].find(b => b.getClientRects().length)).focus({ preventScroll: true });
}
function openTidy(s) { tidying = s.id; if (!working) $('#arrumar-aviso').textContent = ''; drawTidy(); if (!$('#arrumar').open) $('#arrumar').showModal(); $('#arrumar-titulo').focus(); }
function drawStudio() {
  mine.draw(); drawTidy();
  tabPicker($('#estudio-aba'), opt.tab || 'Minhas músicas', v => { opt.tab = v; store(); drawStudio(); });
  $('#estudio-ordem').replaceChildren(...Object.entries({ artista: 'Por artista', genero: 'Por gênero', aba: 'Só as minhas' }).map(([k, name]) => { const b = node('button', name); b.type = 'button'; b.dataset.v = k; b.setAttribute('aria-pressed', opt.order === k); b.onclick = () => { opt.order = k; store(); mergeOwn(); $(`#estudio-ordem [data-v=${k}]`).focus(); }; return b; }));
  $('#estudio-partes').textContent = named(picks(opt.parts)).replace(/^./, c => c.toUpperCase());
}
/** Tudo o que se muda numa música. Cada campo vale ao sair dele. */
function drawTidy() {
  const s = own.find(x => x.id === tidying), i = own.indexOf(s), box = $('#arrumar-corpo');
  if (!s) { if ($('#arrumar').open) $('#arrumar').close(); return box.replaceChildren(); }
  const act = (text, go, off, label = `${text} ${s.title}`) => { const b = node('button', text); b.type = 'button'; b.disabled = !!off; b.setAttribute('aria-label', label); b.onclick = go; return b; };
  const fields = () => [...box.querySelectorAll('input')], busy = document.activeElement, at = fields().indexOf(busy), mark = at < 0 ? [] : [busy.selectionStart, busy.selectionEnd];     // o que a pessoa já escrevia noutro campo quando a janela se refaz, e o que estava marcado
  const line = (name, e) => { const l = node('label', ''); l.append(node('span', name), e); return l; }, field = (key, label) => {
    const f = document.createElement('input');
    f.value = s[key] ?? ''; f.maxLength = key === 'genre' ? 30 : 60; f.setAttribute('aria-label', `${label} de ${s.title}`);
    f.onchange = async () => { s[key] = f.value.trim() || (key === 'title' ? s.title : ''); await studio.save(s); mergeOwn(); };
    f.onkeydown = e => { if (e.key === 'Enter') f.blur(); };
    return line(label, f);
  };
  const where = document.createElement('select');
  where.setAttribute('aria-label', `Aba de ${s.title}`);
  const tabs = line('Aba', where);
  tabPicker(where, s.tab, async v => { s.tab = v; await studio.save(s); mergeOwn(); });
  if (s.place && s.place !== s.tab) where.selectedOptions[0].textContent = `${s.place} (sozinha)`;
  const swap = d => async () => { [own[i], own[i + d]] = [own[i + d], own[i]]; own.forEach((x, k) => { x.order = k; }); await studio.save(...own); mergeOwn(); };
  const kill = async () => {
    if (!await ask({ title: 'Apagar a música?', text: `${s.title} sai deste aparelho, com as notas e os recordes dela. Não dá para desfazer.`, yes: 'Apagar' })) return;
    await studio.remove(s.id);
    forget(s.id); redo.drop(s.id);
    try { localStorage.removeItem(`letra:${s.id}`); } catch { /* sem letra guardada */ }
    own = own.filter(x => x !== s);
    const seen = screen === 'musicas' && sel?.id === s.id;
    mergeOwn();
    if (seen) steps.gone(); else $(own.length ? '#estudio-lista button' : '#estudio-primeira')?.focus();
  };
  const bar = node('div', '', 'botoes'), other = redo.other(s), edit = act('Editar notas', () => openEditor(s), working, `Editar as notas de ${s.title}`);
  edit.id = `editar-${s.id}`; edit.className = 'editar';
  bar.append(edit, ...other ? [act(other[0], other[1], working, `${other[0]}: ${s.title}`)] : [], act('Subir', swap(-1), !i), act('Descer', swap(1), i === own.length - 1), act('Apagar', kill));
  const go = act('Tocar', () => { $('#arrumar').close(); if ($('#estudio').open) $('#estudio').close(); sel = s; begin(); }, !s.notes[opt.diff]);
  go.className = 'principal';
  box.replaceChildren(field('title', 'Nome'), field('artist', 'Artista'), field('genre', 'Gênero'), tabs, node('small', `${mmss(s.length_ms - cat.lead_ms)}, ${s.notes.some(n => n) ? `notas: ${s.notes.map((n, d) => `${cat.difficulties[d]} ${n}`).join(', ')}` : 'sem notas'}`), parts.row(s), redo.row(s), bar, go);
  const f = at < 0 ? null : fields()[at];
  if (!f) return;
  f.focus();
  if (f.value !== busy.value) { f.value = busy.value; f.onblur = f.onchange; }       // valor posto daqui não dispara o change
  f.setSelectionRange(...mark);
}
/** Um arquivo do aparelho entra nas músicas da pessoa. Se já estava, devolve a que está. O erro vem com o texto pronto. empty: só batidas e acordes, as notas são da pessoa. */
async function takeIn(f, step, signal, meta, want, empty = false) {
  const old = own.find(s => s.src === `${f.name}|${f.size}`);
  if (old) return old;
  meta ??= await studio.names(f); want ??= picks(opt.parts);
  hold(1);
  try {
    const s = await studio.convert(f, { ...meta, tab: opt.tab || 'Minhas músicas', order: own.length ? own[own.length - 1].order + 1 : 0 }, cat.lead_ms, step, empty, signal, want);
    own.push(s);
    mergeOwn();
    return s;
  } catch (e) { throw new Error(studio.why(e.code)); } finally { hold(-1); }
}
async function addFiles(files, empty) {
  const say = tell, bad = [];
  let good = 0, plain = 0;
  hold(1);
  const want = empty ? undefined : opt.parts ? picks(opt.parts) : await choose($('#estudio-instrumentos'), ['guitarra'], true);
  if (want === null) return hold(-1);
  if (want && !opt.parts) { opt.parts = want; store(); drawStudio(); }
  for (const [i, f] of files.entries()) {
    const meta = await studio.names(f), which = files.length > 1 ? ` (${i + 1} de ${files.length})` : '';
    if (own.some(s => s.src === `${f.name}|${f.size}`)) { bad.push(`${meta.title}: já está na lista.`); continue; }
    try {
      say(`Abrindo ${meta.title}${which}...`);
      const s = await takeIn(f, (v, what) => say(`${what || 'Escutando'}: ${meta.title}${which}, ${Math.round(v * 100)}%`), undefined, meta, want, empty);
      good++;
      if (s.gen === 1) plain++;
    } catch (e) { bad.push(`${meta.title}: ${e.message}`); }
  }
  hold(-1);
  tick(good ? 'certo' : 'erro');
  say([good && `${good === 1 ? '1 música pronta' : `${good} músicas prontas`} para ${empty ? 'editar' : 'tocar'}.`, plain && 'Não consegui separar os instrumentos desta vez, e as notas seguem a banda inteira. Com internet, toque em Atualizar música.', ...bad].filter(Boolean).join(' '));
}
async function setupStudio() {
  $('#abrir-estudio').onclick = () => { openStudio(); tips.offer($('#estudio'), [...heard ? ['acorde'] : [], ...own.length ? ['notas'] : [], ...forDisc().length > 2 ? ['disco'] : []]); };
  $('#fechar-estudio').onclick = () => { if (!mine.back()) $('#estudio').close(); };
  $('#estudio-mais').onclick = () => { $('#mais-minhas').showModal(); $('#mais-titulo').focus(); }; $('#fechar-mais').onclick = () => $('#mais-minhas').close();
  $('#fechar-arrumar').onclick = () => $('#arrumar').close(); $('#abrir-arrumar').onclick = () => openTidy(sel); $('#estudio-primeira').onclick = () => $('#estudio-escolher').click();
  new ResizeObserver(() => mine.tight()).observe($('#estudio > header'));
  $('#estudio-partes').onclick = async () => { const l = await choose($('#estudio-instrumentos'), picks(opt.parts)); if (l) { opt.parts = l; store(); drawStudio(); } $('#estudio-partes').focus(); };
  let blank = false;
  $('#estudio-escolher').onclick = () => { blank = false; $('#estudio-arquivos').click(); };
  $('#estudio-branco').onclick = () => { $('#mais-minhas').close(); blank = true; $('#estudio-arquivos').click(); };
  $('#estudio-arquivos').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f, blank); };
  $('#estudio-guardar').onclick = async () => {
    $('#mais-minhas').close();
    const say = tell;
    say('Juntando as músicas...');
    hold(1);                                                // apagar no meio deixaria a cópia sem a música
    try { save(await studio.backup(own), 'minhas-musicas-guitarrero.zip'); say('Cópia pronta: guarde o arquivo baixado.'); } catch (e) { say(studio.why(e.code)); }
    hold(-1);
  };
  $('#estudio-trazer').onclick = () => { $('#mais-minhas').close(); $('#estudio-copia').click(); };
  $('#estudio-copia').onchange = async e => {
    const f = e.target.files[0], say = tell;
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
  setupClean();
  setupTuner();
  setupFix();
  own = await studio.list();
  studio.fill(own).then(n => { if (n && !document.activeElement?.closest('#arrumar')) mergeOwn(); });
  mergeOwn();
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
      const audio = s.own ? await f.audio.arrayBuffer() : await (await load(AUDIO + s.audio)).arrayBuffer(), low = f?.parts?.baixo?.chart, chart = s.own ? { ...f.chart, ...low && { parts: { baixo: low } } } : await (await load(DATA + s.chart)).json();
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
function setupDisc() {
  $('#abrir-disco').onclick = () => { $('#mais-minhas').close(); $('#estudio').close(); if (!burning && !burnt) { drawDisc(); $('#disco-aviso').textContent = ''; } $('#disco').showModal(); };
  $('#fechar-disco').onclick = () => { $('#disco').close(); openStudio(true); };
  $('#disco-nome').oninput = dropDisc;
  $('#disco-fazer').onclick = makeDisc;
  burner.clean();                                           // sobra de um disco de outra visita
}

/* ------------------------------------------------ espaço e limpeza */

function setupClean() {
  cleanScreen({
    own: () => own, cloud: () => cloud, ready: () => !!burnt, drop: dropDisc,
    tick: k => tick(k),
    held: () => (match || room || loading || !['menu', 'musicas'].includes(screen) ? 'Saia da partida ou da sala para apagar.' : burning ? 'Espere o disco de PS1 ficar pronto.'
      : working ? 'Espere acabar o que está andando em Minhas músicas.' : cloud?.entering ? 'Espere a conta responder.' : ''),
    gone: ids => {
      for (const id of ids) { forget(id); redo.drop(id); try { localStorage.removeItem(`letra:${id}`); } catch { /* sem letra guardada */ } }
      records.forget(ids);
      own = own.filter(s => !ids.includes(s.id));
      mergeOwn();
    },
    wipe: () => { opt.best = {}; cloud?.forget(); records.forget(); store(); drawList(); },
    reset: base => {
      Object.assign(opt, base, { lugares: {} }); motion.reset(); setGraphics(-1);
      choices('.op-speed', SPEEDS.map((x, i) => [i, speedName(i)]), 'speed', drawChoice);
      $('#atraso').value = opt.offset; $('#atraso-valor').textContent = `${opt.offset} ms`;
      drawOptions(); view.draw(); drawList();
      if (voice?.talk) voice.apply();
    },
  });
}
/** Afinar a voz (#76): só pelo menu, para nunca disputar o microfone com a voz da sala. */
function setupTuner() {
  const held = () => (match || room || loading || !['menu', 'musicas'].includes(screen) ? 'Saia da partida ou da sala para afinar a voz.' : '');
  if (!hears()) return;
  const tune = tunerScreen({ opt, store, held, quiet: on => snd.ambience(!on && onMenu()) });
  canto = new Canto({
    hush: () => voice?.sing(null), opt, store, tune, start: s => { sel = s; begin(true); }, best: s => opt.best[sungKey(s)], level: () => cat.difficulties[opt.diff], lost: text => { if (screen === 'jogo' && singing) pause(text); },
    find: async (s, step, signal) => {
      if (working) step(0, 'Na fila: começa quando a outra música acabar');
      await turn();
      try { signal?.throwIfAborted(); Object.assign(s, await studio.findMelody(s.id, cat.lead_ms, step, signal)); } catch (e) { Object.assign(s, e.diff); throw new Error(studio.why(e.code)); } finally { hold(-1); }
      drawChoice();
    },
  });
  drawChoice();
}

/* ------------------------------------------------ toque */

function toCanvas(e) {
  const r = canvas.getBoundingClientRect(), k = Math.min(r.width / (W + 2 * side()), r.height / H);
  return [(e.clientX - r.left - (r.width - W * k) / 2) / k, (e.clientY - r.top - (r.height - H * k) / 2) / k];
}
const slide = (what, e) => { if (screen === 'arranjo') { const [x, y] = toCanvas(e); arranjo.touch(what, e.pointerId, x + side(), y); e.preventDefault(); } return screen === 'arranjo'; };
canvas.addEventListener('pointerdown', e => {
  if (slide('down', e)) { try { canvas.setPointerCapture(e.pointerId); } catch { /* evento sintético */ } return; }
  if (screen !== 'jogo' && screen !== 'aula' && !intro.training) return;
  const [x, y] = toCanvas(e);
  if (document.body.hasAttribute('data-entrada')) return input.cmds.push('star');
  if (screen === 'jogo' && tapRival(x, y)) return;
  if (screen === 'jogo' && starAt(x, y, play) || treino?.star && starAt(x, y, treino.drill.play)) return input.cmds.push('star');
  const l = input.kit ? pieceAt(x, y) : laneAt(x, y, screen === 'jogo' ? play.lanes : input.lanes);
  if (l !== null) { try { canvas.setPointerCapture(e.pointerId); } catch { /* evento sintético */ } input.finger(e.pointerId, l, x, y); if (buttons() && padAt(x, y) !== l) input.went.set(e.pointerId, 2); }
  e.preventDefault();
});
canvas.addEventListener('pointermove', e => {
  if (slide('move', e)) return;
  const p = screen === 'jogo' ? play : treino?.drill?.play;
  if (p || intro?.training) input.drag(e.pointerId, ...toCanvas(e), [e.clientX < 8 || e.clientX > innerWidth - 8, e.clientY > innerHeight - 8], p ? laneAt(...toCanvas(e), p.lanes) : null, p?.glide ?? null);
  if (p && buttons()) input.roll(e.pointerId, padAt(...toCanvas(e)), ...toCanvas(e), p);
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { if (!slide('up', e)) input.finger(e.pointerId, null); });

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
    if (apk) box.append(link('Baixar para Android (.apk)', apk.browser_download_url, apk.size, 'Android 9 ou mais novo'));
  } catch {
    box.replaceChildren(link('Abrir a página de downloads', ROM.page, 0, 'no GitHub'), ...ROM.extra.map(f => link(f.name, f.url, f.size)));
    $('#rom-versao').textContent = '';
  }
}

/* ------------------------------------------------ tocar com gestos */

function drawHandButtons() { drawChoice(); panel?.draw(); }
let openHand = () => {};
function setupHand() {
  if (!sees()) return;
  const box = $('#mao');
  maos = new Maos(box, {
    save: (on, fix) => { if (!room) opt.hand = on; opt.handFix = fix; store(); drawHandButtons(); if (screen === 'musicas') drawList(); },
    close: () => { box.close(); if (opt.hand && screen === 'musicas' && steps?.at === PART) steps.go(DIFF); }, star: () => { if (screen === 'jogo' && air) input.cmds.push('star'); }, lost: () => { air = null; if (match) { if (byHand) say('A câmera parou: toque sem os gestos!', performance.now()); byHand = false; noHand = true; } else if (screen === 'jogo' && byHand) pause('A câmera parou.'); }, offset: () => opt.offset,
    mode: m => { opt.handMode = m; store(); drawHandButtons(); if (screen === 'musicas') drawList(); }, learn: l => { opt.signs = l; store(); }, arm: k => { opt.arm = k; store(); }, room: () => !!(match || room),
  }, { fix: opt.handFix, mode: opt.handMode, known: opt.signs, arm: opt.arm });
  box.onclose = () => { if (maos.shown) maos.leave(); if (!opt.hand || screen !== 'musicas') maos.close(); };
  openHand = () => { $('#opcoes').close(); box.showModal(); maos.open(opt.lanes); if (opt.hand) maos.start(); };
  document.querySelectorAll('.abrir-mao').forEach(b => { b.onclick = openHand; });
  maos.camera.look(eyeOf(opt.olhar));
  const look = olhar($('#olhar'), {
    maos: () => maos, eye: () => eyeOf(opt.olhar), set: e => { opt.olhar = e.join(' '); store(); maos.camera.look(e); drawn = 0; },
    closed: () => { if (!(byHand && screen === 'pausa') && !(opt.hand && screen === 'musicas')) maos.close(); },
  });
  document.querySelectorAll('.abrir-olhar').forEach(b => { b.onclick = () => { $('#opcoes').close(); look(); }; });
  drawHandButtons();
}
const small = document.createElement('canvas'); small.width = 300; small.height = 168;
let drawn = 0, idle = 0;
/** O quadrinho com a mão, fora da esteira: entre o medalhão e a botija ou, em pé, embaixo da letra. */
function handFrame() {
  const room = eyeOf(opt.olhar)[2], at = spot(tall(), room) ?? (maos.signs || maos.arm ? spot(tall(), 1) : null);       // em Libras ele mostra também o sinal que vem
  if (!at) return;
  const [, y, w, h] = at, x = at[0] - side();
  if (drawn !== maos.camera.last) { drawn = maos.camera.last; maos.frame(small.getContext('2d'), 300, 168); }
  c.drawImage(small, x, y, w, h);
  mold(c, x, y, w, h);
}

/* ------------------------------------------------ início */

/** A apresentação só aparece sozinha para quem nunca jogou: com recorde ou música própria, a pessoa já conhece o jogo. */
function welcome() { show('intro'); intro.start(); }
function setupIntro() {
  const T = cat.texts;
  tips = new Tips(T, () => opt.tips, l => { opt.tips = l; store(); });
  intro = new Intro({
    texts: T, touch, input, buzz: (ms, force) => { if (opt.buzz) input.buzz(ms, force); }, level: () => cat.difficulties[opt.diff], busy: () => !!working,
    house: () => cat.songs.find(s => !s.own), convert: takeIn, late: s => { if (onMenu()) tips.show(here(), T.ready.title, `${s.title}. ${T.ready.list}`); },
    play: s => { tab = 'todas'; sel = s; if (!s.notes[opt.diff]) opt.diff = Math.max(0, s.notes.findIndex(n => n)); store(); drawList(); begin(); }, leave: to => { drawList(); show(to); }, seen: () => { if (!opt.intro) { opt.intro = true; store(); } },
  });
}

/** A esteira volta a ser a da partida em pausa, depois do treino e do arranjo dos botões. */
function giveBack() { if (play) { sung(worded() && lyrics || []); setChords(mended); setMoons(moons); shown.kit = !!play.kit; input.reset(play.lanes, play.kit); } }
function setupArranjo() {
  arranjo = new Arranjo({
    opt, store, show, calm: () => opt.calm,
    lend: () => { resetView(); setLyrics([]); setChords([]); shown.pins = false; },
    leave: to => { drawOptions(); resetView(); giveBack(); if (to === 'menu') drawList(); show(to); panel.back(); },
  });
}
function setupCampanha() {
  campanha = new Campanha({
    opt, store, songs: () => own, levels: () => cat.difficulties, add: () => $('#abrir-estudio').click(), close: () => { drawList(); show('menu'); },
    begin: s => { tab = 'todas'; sel = s; onTour(); },
  });
  $('#abrir-campanha').onclick = () => show('campanha');
}

/** O treino dos gestos, pelo menu, pela pausa ou pelo convite do resultado. A partida em pausa fica como está: a lição tem a dela. */
function setupTreino(T) {
  treino = new Treino({
    T, touch, input, motion, show, on: ev => { if (ev === 'miss') snd.miss(); else if (ev === 'snap') snd.snap(); else if (ev === 'star') snd.star(); }, buzz: (ms, force) => { if (opt.buzz) input.buzz(ms, force); }, calm: () => opt.calm,
    lesson: l => {                                          // a esteira como a lição pede; depois, como estava
      motion.lend(!!l?.act);
      drawOptions();
      if (l?.pins) shown.pins = true;
      if (l?.up) { wantTall(true); document.body.setAttribute('data-em-pe', ''); }
      resetView(); setLyrics([]); setChords([]);
      if (!l) giveBack();
    },
    leave: to => { if (to === 'menu') drawList(); show(to); },
    seen: () => opt.tips, see: k => { if (!opt.tips.includes(k)) { opt.tips = [...opt.tips, k]; store(); } },
    has: k => k === 'shake' ? motion.able : touch && k in opt, isOn: k => k === 'shake' ? motion.on : opt[k] ?? true,
    turn: async (k, on) => { if (k === 'shake') return motion.turn(on); opt[k] = on; store(); drawOptions(); },
    camera: maos && (libras => { maos.mode = libras ? 'libras' : 'pinca'; maos.on.mode(maos.mode); $('#mao').showModal(); maos.open(opt.lanes); if (opt.hand) maos.start(); }),
  });
  document.querySelectorAll('.abrir-treino').forEach(b => { b.onclick = () => treino.open(screen); });
}

/** A história da carreira: a lista pelo menu, e a cena nova pelo resultado. */
function setupHistoria(texts, dolls, files) {
  historyTexts = texts;
  historia = new Historia({ T: texts, dolls, files, opt, store, show, calm: () => opt.calm });
  const b = node('button', ''), i = node('i', '');
  i.dataset.peca = 'boi'; b.append(i, node('b', texts.open), node('small', 'Capítulo 1'));
  b.type = 'button'; b.id = 'abrir-historia'; b.onclick = () => historia.open();
  $('#abrir-quintal').before(b);                            // o Quintal segue colado no menu, a uma seta de distância
}

/** O rosto e o nome no canto do menu: abrem a página da pessoa. */
function drawBadge() {
  const b = $('#abrir-vida');
  b.replaceChildren(vida.face(44), node('span', vida.name));
  b.setAttribute('aria-label', `Sua página: ${vida.name}`);
  b.onclick = () => vida.open();
}

function setup() {
  logo.setAttribute('role', 'img'); logo.setAttribute('aria-label', 'Guitarrêro');
  choices('.op-speed', SPEEDS.map((x, i) => [i, speedName(i)]), 'speed', drawChoice);
  sel = songs()[0] ?? null;
  setupSteps();
  drawList();
  document.querySelectorAll('#itens .linha').forEach(b => {
    b.onfocus = () => { document.querySelectorAll('#itens .linha').forEach(x => x.setAttribute('aria-current', x === b)); $('#dica').textContent = b.dataset.dica; };
    b.onpointerenter = e => { if (e.pointerType === 'mouse') b.focus({ preventScroll: true }); };
  });
  $('#abrir-musicas').onclick = () => show('musicas');
  $('#voltar-menu').onclick = back;
  $('#seguir').onclick = goOn;
  setupBack(() => screen === 'menu' || screen === 'abertura');
  tick = listen(clicks, { play: snd.nav, still: () => ['jogo', 'aula', 'cena', 'assistindo'].includes(screen) || $('#afinar').open || screen === 'editor' && snd.sounding(), asks: ['pergunta', 'meme-pede', 'receber', 'chamado'] });
  $('#tocar').onclick = begin;
  $('#de-novo').onclick = () => begin(singing);
  $('#cancelar').onclick = () => { if (match) leaveRoom(); else if (attempt) attemptStop(); else if (loading) loading.abort(); else if (stands?.code) show('plateia'); else { maos?.close(); canto?.shut(); singing = false; drawList(); toList(); } };
  $('#voltar').onclick = resume;
  $('#fim-proxima').onclick = playNext;
  setupOptions();
  setupArranjo();
  setupRecords();
  setupHand();
  $('#botao-pausa').onclick = () => { if (match || attempt) input.cmds.push('pause'); else pause(); };
  document.querySelectorAll('.recomecar').forEach(b => { b.onclick = () => { if (sel && !match && !attempt && mapOf(sel) !== mapOf(tune)) begin(singing); else aim(restart); }; });
  document.querySelectorAll('.sair').forEach(b => { b.onclick = toMenu; });
  $('#abrir-rom').onclick = openRom;
  $('#fechar-rom').onclick = () => $('#rom').close();
  const off = $('#atraso');
  off.value = opt.offset;
  const label = () => { $('#atraso-valor').textContent = `${opt.offset} ms`; };
  off.oninput = () => { opt.offset = +off.value; label(); store(); };
  label();
  addEventListener('keydown', e => { if (e.code === 'Escape' && screen === 'pausa' && !e.repeat && !document.querySelector('dialog[open]')) resume(); });
  addEventListener('pointerdown', () => snd.wake().then(() => onMenu() && snd.ambience(true)), { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); previa.away(); maos?.close(); } });
}

try {
  const server = fetch(`${DATA}server.json`).then(r => r.json()).catch(() => ({}));
  const words = fetch(`${DATA}phrases.json`).then(r => r.json()).then(setPhrases);
  const hello = fetch(`${DATA}apresenta.json`).then(r => r.json());
  const yardTexts = fetch(`${DATA}quintal.json`).then(r => r.json());
  const life = fetch(`${DATA}vida.json`).then(r => r.json());
  const drills = fetch(`${DATA}treino.json`).then(r => r.json()), stomps = fetch(`${DATA}pedais.json`).then(r => r.json()), pieces = fetch(`${DATA}oficina.json`).then(r => r.json()), story = Promise.all(['causo', 'causo-bonecos', 'causo-arquivos'].map(f => fetch(`${DATA}${f}.json`).then(r => r.json())));
  const nicks = fetch(`${DATA}nomes.json`).then(r => r.json()).then(perfil.setNames);
  [cat] = await Promise.all([fetch(`${DATA}catalog.json`).then(r => r.json()), loadArt(gpu($('#quintal'), sharp)).then(() => loadYard($('#quintal'))),
    ...['Germania One', 'Sancreek'].map(f => document.fonts.load(`20px "${f}"`))]);
  await words; await nicks;
  cat.texts = await hello;
  cat.songs = cat.songs.map(s => turned(s, opt.inst[s.id]));
  c = canvas.getContext('2d', { alpha: yardGL() });
  folk = new Folk(await yardTexts, opt, () => (document.querySelector('dialog[open]') ? '' : screen), show, touch);
  venueNow();
  setupIntro();
  vida = new Vida(await life, opt, store, cat);
  vida.setup($('#vida'), () => { drawBadge(); $('#apelido').value = vida.name; perfil.wear($('#rosto'), opt.pic); });
  setup();
  rack = new Pedaleira(await stomps, opt, { store, snd, got: () => vida.prize.got, names: id => vida.prizes([id])[0], lifted: () => own.some(s => s.lifts?.length), parts: PARTS });
  rack.setup($('#pedaleira')); vida.pedals = ids => rack.won(ids);
  $('#abrir-pedaleira').onclick = () => { $('#opcoes').close(); rack.open(); };
  botoes = new Botoes(await pieces, { got: () => vida.prize.got, names: id => vida.prizes([id])[0], calm: () => opt.calm, stock: (g, l) => spr(g, `GEM${l}`, 0, 0, 256, 192), changed: () => cloud?.touch() });
  rack.decor = new Enfeite(rack.table, botoes, { got: () => vida.prize.got, names: id => vida.prizes([id])[0] }); rack.decor.setup($('#enfeite'));
  botoes.setup($('#botoes')); vida.pieces = (...a) => botoes.finish(...a);
  $('#abrir-botoes').onclick = () => { $('#opcoes').close(); botoes.open(); };
  botoes.dress();
  setupTreino(await drills);
  setupHistoria(...await story);
  setupCampanha();
  drawBadge();
  dressIcons(vida.bits);
  await setupStudio();
  setupNet((local && new URLSearchParams(location.search).get('servidor')) || (await server).url || (local ? 'http://localhost:8787' : ''));
  if (opt.intro || own.length || Object.keys(opt.best).length) { intro.home.seen(); show('menu'); gente?.notice(); } else welcome();
  requestAnimationFrame(frame);
} catch (e) {
  console.error(e);
  $('#abertura').textContent = 'O jogo não carregou. Recarregue a página.';
}
// Leitura do estado para o teste automático (tests/web_e2e.cjs)
window.guitarrero = { previa, get sample() { return sample; }, peeking: snd.peeking, navOf: snd.navOf, sounding: () => snd.sounding(), motion, get strike() { return strike; }, crowd, get stands() { return stands; }, get memes() { return memes; }, get folk() { return folk; }, get roda() { return roda; }, get records() { return records; }, yardCost, yardGL, get detail() { return detail; }, get screen() { return screen; }, get play() { return play; }, get steps() { return steps; }, get botoes() { return botoes; }, get pads() { return padsNow(); }, get vida() { return vida; }, get cups() { return cups; }, get gente() { return gente; }, get intro() { return intro; }, get treino() { return treino; }, get historia() { return historia; }, get campanha() { return campanha; }, get saying() { return saying(); }, get lyric() { return lyricAt(snd.position() - opt.offset); }, get mate() { return mate; }, get duo() { return duo; }, get voice() { return voice; }, get block() { return block; }, get match() { return match; }, get ghost() { return ghost; }, get net() { return net; }, get chart() { return chart; }, get rack() { return rack; }, get maos() { return maos; }, get air() { return air; }, get canto() { return canto; }, get singing() { return singing; }, get moons() { return moons; }, get moves() { return moves; }, get editor() { return editor; }, now: () => snd.position() - opt.offset };
