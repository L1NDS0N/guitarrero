import { ROM, DATA, AUDIO, LYRICS } from './config.js';
import { loadArt, cut, W, H } from './art.js';
import { drawYard, loadYard, yardCost } from './yard.js';
import { singing, drawBoard, drawHud, laneAt, say, saying, setLyrics, setChords, shown, lyricAt, resetView } from './view.js';
import { Play } from './game.js';
import { Input, KEYS } from './input.js';
import * as snd from './sound.js';
import { Net } from './net.js';
import { lyricsFor } from './lyrics.js';
import { Feel } from './feel.js';
import * as studio from './studio.js';
import { phrase, rate, setPhrases } from './phrases.js';

const $ = s => document.querySelector(s), canvas = $('#jogo'), c = canvas.getContext('2d', { alpha: false });
const auto = new URLSearchParams(location.search).has('auto');       // o robô joga: usado no teste e como demonstração
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const input = new Input(), feel = new Feel((ms, force) => input.buzz(ms, force));
const touch = matchMedia('(pointer: coarse)').matches;
const SPEEDS = [1, 1.25, 1.5];
const saved = (() => { try { return JSON.parse(localStorage.guitarrero || '{}'); } catch { return {}; } })();
const opt = { diff: 1, lanes: 5, speed: 0, offset: 0, best: {}, name: '', lyrics: true, silent: false, bar: true, chords: true, tint: true, strings: true, ...saved };
const store = () => { try { localStorage.guitarrero = JSON.stringify(opt); } catch { /* navegação privada */ } };

let cat, tab = 'todas', sel = null, play = null, chart = null, screen = 'menu', loading = null, over = 0;
let net = null, room = null, match = null, mate = null, sentAt = 0, quitAt = 0;   // match: partida on-line em andamento

/* ------------------------------------------------ telas */

function show(name) {
  screen = name;
  document.body.dataset.tela = name;
  document.querySelectorAll('[data-in]').forEach(e => { e.hidden = !e.dataset.in.split(' ').includes(name); });
  input.active = name === 'jogo';
  const focus = document.querySelector(`[data-in~="${name}"] [data-foco]`);
  if (focus) focus.focus({ preventScroll: true });
}

const songs = () => cat.songs.filter(s => tab === 'todas' || s.category === tab);
const mmss = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const bestKey = s => `${s.id}/${opt.diff}/${opt.lanes}`;

function drawTabs() {
  const all = [{ id: 'todas', name: 'Todas as faixas' }, ...cat.categories];
  $('#abas').replaceChildren(...all.map(k => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = k.name; b.setAttribute('aria-pressed', k.id === tab);
    b.onclick = () => { tab = k.id; if (!songs().includes(sel)) sel = songs()[0]; drawTabs(); drawList(); };
    return b;
  }));
}

function drawList() {
  $('#lista').replaceChildren(...songs().map(s => {
    const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), d = document.createElement('small');
    b.type = 'button'; b.setAttribute('aria-pressed', s === sel); b.dataset.id = s.id;
    n.textContent = s.title;
    const best = opt.best[bestKey(s)];
    d.textContent = best ? `${'★'.repeat(best.stars)} ${best.score.toLocaleString('pt-BR')}` : `${s.artist}, ${mmss(s.length_ms)}`;
    b.append(n, d);
    b.onclick = () => { sel = s; drawList(); $(`[data-id="${s.id}"]`).focus({ preventScroll: true }); };
    b.ondblclick = begin;
    li.append(b);
    return li;
  }));
  $('#resumo').textContent = sel ? `${sel.title}: ${sel.notes[opt.diff]} notas` : 'Nenhuma música nesta categoria.';
  $('#tocar').disabled = !sel;
  $('#teclas').textContent = `Teclas: ${KEYS[opt.lanes].map(k => k.slice(3)).join(' ')}. Espaço solta o Star Power. Também funciona com controle e toque.`;
}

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
  if (!sel || loading) return;
  await load(sel);
  if (chart && screen === 'carregando' && !loading && $('#carga-erro').hidden) restart();
}

// Baixa notas e áudio; devolve true quando a música está pronta
async function load(song) {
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
    if (e.name === 'AbortError') { show(room ? 'sala' : 'menu'); return false; }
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

/* ------------------------------------------------ opções */

const OPTIONS = [                                           // chave, nome, explicação
  ['bar', 'Barra de notas', 'O que você já tocou, no topo'], ['lyrics', 'Letra', 'Os versos no tempo da música'],
  ['chords', 'Acordes', 'O de agora e os próximos'], ['tint', 'Cor do acorde', 'Bordas e cordas da esteira'],
  ['strings', 'Cordas vibrando', 'As linhas da esteira se mexem'], ['silent', 'Jogar sem ouvir', 'Luz na borda e vibração na batida'],
];
function drawOptions() {
  feel.on = opt.silent;
  for (const k in shown) shown[k] = opt[k];
  document.querySelectorAll('#opcoes-lista button').forEach(b => { const on = opt[b.dataset.opt]; b.setAttribute('aria-checked', on); b.lastChild.textContent = on ? 'Ligado' : 'Desligado'; });
}
function setupOptions() {
  $('#opcoes-lista').replaceChildren(...OPTIONS.map(([k, name, help]) => {
    const b = document.createElement('button'), t = document.createElement('span'), h = document.createElement('small'), v = document.createElement('b');
    b.type = 'button'; b.dataset.opt = k; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', name); b.title = help;
    t.textContent = name; h.textContent = help; t.append(h); b.append(t, v);
    b.onclick = () => {
      opt[k] = !opt[k];
      store();
      drawOptions();
      if (k === 'silent' && opt.silent) input.buzz(120, 0.8);
      if (k === 'lyrics' && play) { if (opt.lyrics && !lyrics) findLyrics(sel); else setLyrics(opt.lyrics ? lyrics : []); }
    };
    return b;
  }));
  document.querySelectorAll('.abrir-opcoes').forEach(b => { b.onclick = () => $('#opcoes').showModal(); });
  $('#fechar-opcoes').onclick = () => $('#opcoes').close();
  drawOptions();
}

function restart(delay = 0) {
  if (typeof delay !== 'number') delay = 0;
  const lanes = match?.lanes ?? opt.lanes;
  play = new Play(chart, match?.diff ?? opt.diff, lanes, { auto, mode: match?.mode, on: (ev, x) => {
    if (ev === 'miss') { snd.miss(); feel.miss(play.now); }
    else if (ev === 'hit') snd.unduck();
    else if (ev === 'star') snd.play('starpower', 1, 0.7);
    else if (ev === 'msg') say(x, performance.now());
    else if (ev === 'phrase') say(phrase(x), performance.now());
    else if (ev === 'cast') { net.send({ t: 'cast', power: x }); snd.play('starpower', 1.3, 0.6); say('Lá vai feitiço!', performance.now()); }
  } });
  setLyrics(opt.lyrics && lyrics || []);
  setChords(chart.chords);
  chart.beatI = 0;
  over = 0;
  resetView();
  feel.reset();
  input.reset(lanes);
  snd.ambience(false);
  snd.start(Math.max(0, -delay), delay);
  if (!match && ranked()) net.send({ t: 'begin', song: sel.id, diff: opt.diff, lanes });
  show('jogo');
}

let pausedAt = 0;
function pause() {
  if (screen !== 'jogo' || match) return;
  pausedAt = Math.max(0, snd.position());
  snd.stop();
  $('#pausa-frase').textContent = phrase('pause');
  show('pausa');
}
function resume() {
  input.reset(opt.lanes);
  snd.start(pausedAt);
  show('jogo');
}
function toMenu() { snd.stop(); play = null; snd.ambience(true); show('menu'); drawList(); }

function finish(failed) {
  snd.stop();
  $('#fim-ranking').textContent = '';
  if (match) return netEnd(failed);
  $('#fim-dados').hidden = false;
  $('#fim-dupla').replaceChildren();
  $('#fim-solo').hidden = false; $('#fim-sala').hidden = true;
  if (!failed && ranked()) net.send({ t: 'score', name: opt.name, ...result(failed) });
  const k = bestKey(sel), record = !failed && !auto && play.score > (opt.best[k]?.score ?? 0);
  if (record) { opt.best[k] = { score: play.score, stars: play.stars, pct: play.pct }; store(); }
  $('#fim-titulo').textContent = failed ? phrase('over') : rate(play.pct);
  $('#fim-estrelas').textContent = failed ? '' : '★'.repeat(play.stars) + '☆'.repeat(5 - play.stars);
  $('#fim-estrelas').setAttribute('aria-label', failed ? '' : `${play.stars} de 5 estrelas`);
  const rows = [['Pontos', play.score.toLocaleString('pt-BR') + (record ? ' (recorde)' : '')], ['Acertos', `${play.hits} de ${play.notes.length}`], ['Precisão', `${play.pct}%`], ['Maior sequência', play.best]];
  $('#fim-dados').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
  if (failed) snd.play('gameover', 1, 0.9);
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
  if (screen === 'jogo') {
    const now = snd.position() - opt.offset, { held, down, cmds } = input.read();
    if (!snd.running() && !match) return pause();
    play.step(now, held, down);
    if (cmds.includes('star')) play.star();
    const beat = beatOf(now), bi = chart.sceneI;
    chart.barSet ??= new Set(chart.bars);
    feel.step(bi, chart.beats[bi], chart.barSet.has(bi), now);
    drawYard(c, t, { beat, mult: play.mult, star: play.spOn, scared: play.rock < 333, solo: chart.solos.some(([a, b]) => now >= a && now < b), sing: singing(now) });
    drawBoard(c, play, chart, now, SPEEDS[opt.speed]);
    feel.draw(c, now, play.spOn);
    const len = (match?.song ?? sel).length_ms;
    drawHud(c, play, now, len, touch ? null : KEYS[play.lanes].map(k => k.slice(3)), match && mate);
    if (match) netFrame(t, cmds.includes('pause'));
    if (screen !== 'jogo') return;
    if (play.failed) finish(true);
    else if (now >= len - 300) finish(false);
    else if (cmds.includes('pause') || cmds.includes('blur')) pause();
  } else {
    menuPad();
    drawYard(c, t, { beat: t / 520, mult: 3, star: false, menu: true, fail: screen === 'fim' && play?.failed });
  }
}

/* ------------------------------------------------ on-line */

const ranked = () => net?.open && opt.name && !sel?.own && (!auto || local);
const result = failed => ({ score: play.score, hits: play.hits, misses: play.misses, best: play.best, failed });
const node = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
function warn(text) { $('#online-aviso').textContent = $('#sala-aviso').textContent = text; }

function netFrame(t, quit) {
  if (t - sentAt > 200) { sentAt = t; net.send({ t: 'state', score: play.score, combo: play.combo, mult: play.mult, rock: Math.round(play.rock), swing: play.swing }); }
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
function leaveRoom() { net?.leave(); room = match = mate = null; snd.stop(); loading?.abort(); toMenu(); }

const onNet = {
  open: () => warn(''),
  back: () => match && say('Você voltou!', performance.now()),
  lost: () => {
    const was = room || match || $('#online').open;
    if (room || match) { room = match = mate = null; snd.stop(); loading?.abort(); toMenu(); $('#online').showModal(); }
    if (was) warn('Sem conexão com o servidor. Tente de novo.');
  },
  err: m => {
    warn(m.text);
    if (m.code === 'sala' && room) { room = match = mate = null; toMenu(); $('#online').showModal(); }
    if (m.code === 'placar' && screen === 'fim') $('#fim-ranking').textContent = m.text;
  },
  room: m => {
    room = m;
    $('#online').close();
    const other = m.players[1 - m.you];
    if (mate && other) mate.online = other.online;
    if (m.phase === 'sala' && match && screen !== 'fim') { match = null; snd.stop(); loading?.abort(); }
    if (['menu', 'carregando', 'jogo'].includes(screen) && m.phase === 'sala') show('sala');
    drawRoom();
  },
  left: m => warn(`${m.name} saiu da sala.`),
  load: async m => {
    warn('');
    snd.stop();
    const song = cat.songs.find(s => s.id === m.song), other = room.players[1 - room.you], me = match = { ...m, song };
    mate = { name: other.name, online: true, score: 0, mult: 1, combo: 0, rock: 500 };
    if (await load(song) && match === me) { $('#carga-nome').textContent = `Esperando ${other.name}`; net.send({ t: 'loaded' }); }
  },
  go: m => { if (match && chart) { quitAt = 0; restart(m.at - net.now()); } },
  state: m => { if (mate) Object.assign(mate, m); if (match && play && m.team !== undefined) play.rock = m.team; },
  team: m => { if (match && play) play.rock = m.rock; },
  hurt: m => { if (match && screen === 'jogo') { play.hurt(m.power); snd.play('starpower', 0.6, 0.7); } },
  result: m => {
    snd.stop();
    match = mate = null;
    const tie = m.mode === 'duelo' && !m.winner;
    $('#fim-titulo').textContent = m.failed ? phrase('over') : m.mode === 'dupla' ? 'Eita dupla arretada!' : tie ? 'Empate!' : m.won ? 'Você venceu o duelo!' : `${m.winner} venceu o duelo`;
    $('#fim-estrelas').textContent = m.mode === 'dupla' ? `${m.team.toLocaleString('pt-BR')} pontos` : '';
    $('#fim-dados').hidden = true;
    const t = $('#fim-dupla');
    t.replaceChildren(...m.players.map(p => { const r = document.createElement('tr'); r.append(node('th', p.name), node('td', p.score.toLocaleString('pt-BR')), node('td', p.left ? 'saiu' : p.failed ? 'apagou' : p.pct === null ? '' : `${p.pct}%`)); return r; }));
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

function drawRoom() {
  const host = room.you === 0, me = room.players[room.you];
  $('#sala-codigo').textContent = room.room;
  $('#sala-gente').replaceChildren(...[0, 1].map(i => {
    const p = room.players[i];
    return node('li', p ? `${p.name}${i === room.you ? ' (você)' : ''}: ${!p.online ? 'caiu, esperando voltar' : `${cat.difficulties[p.diff]}, ${p.ready ? 'pronto' : 'escolhendo'}`}` : 'Esperando alguém entrar com o código...', p?.ready ? 'pronto' : '');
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
  if (!sel) return;
  $('#ranking-qual').textContent = `${sel.title}, ${cat.difficulties[opt.diff]}, ${opt.lanes} trilhas`;
  $('#ranking-lista').replaceChildren();
  $('#ranking-vazio').textContent = 'Buscando... Se o servidor estava dormindo, leva até um minuto.';
  $('#ranking').showModal();
  if (sel.own) { $('#ranking-vazio').textContent = 'O ranking vale só para as músicas do projeto.'; return; }
  net.ask({ t: 'top', song: sel.id, diff: opt.diff, lanes: opt.lanes });
}

function setupNet(url) {
  if (!url || (auto && !local)) return;                                // sem servidor configurado, o jogo segue só no aparelho
  net = new Net(url, (t, m) => onNet[t]?.(m));
  document.querySelectorAll('.precisa-rede').forEach(e => { e.hidden = false; });
  const name = $('#apelido');
  name.value = opt.name;
  const go = m => {
    opt.name = name.value.trim();
    if (opt.name.length < 2) return warn('Escolha um apelido de 2 a 14 letras.');
    store();
    snd.wake();
    warn('Chamando o servidor... Se ele estava dormindo, leva até um minuto.');
    net.enter({ ...m, name: opt.name });
  };
  $('#abrir-online').onclick = () => { warn(''); $('#online').showModal(); };
  $('#criar').onclick = () => go({ t: 'create' });
  $('#entrar').onsubmit = e => { e.preventDefault(); go({ t: 'join', room: $('#codigo').value.trim().toUpperCase() }); };
  $('#fechar-online').onclick = () => $('#online').close();
  $('#abrir-ranking').onclick = openRanking;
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
function mergeOwn() {
  const base = cat.categories.filter(k => !k.own), extra = [];
  cat.songs = [...cat.songs.filter(s => !s.own), ...own];
  for (const s of own) {
    let k = [...base, ...extra].find(k => k.name.toLowerCase() === s.tab.toLowerCase());
    if (!k) extra.push(k = { id: `minha-${s.tab.toLowerCase()}`, name: s.tab, own: true });
    s.category = k.id;
  }
  cat.categories = [...base, ...extra];
  if (tab !== 'todas' && !cat.categories.some(k => k.id === tab)) tab = 'todas';
  sel = cat.songs.find(s => s.id === sel?.id) ?? songs()[0] ?? null;
  drawTabs(); drawList(); drawStudio();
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
function drawStudio() {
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
      for (const k of Object.keys(opt.best)) if (k.startsWith(`${s.id}/`)) delete opt.best[k];
      store();
      try { localStorage.removeItem(`letra:${s.id}`); } catch { /* sem letra guardada */ }
      own = own.filter(x => x !== s);
      mergeOwn();
    });
    const bar = node('div', '', 'botoes');
    bar.append(act('Tocar', `Tocar ${s.title}`, () => { $('#estudio').close(); sel = s; begin(); }), act('↑', `Subir ${s.title}`, swap(-1), !i), act('↓', `Descer ${s.title}`, swap(1), i === own.length - 1), kill);
    li.append(field('title', 'Nome'), field('artist', 'Artista'), where, node('small', `${mmss(s.length_ms - cat.lead_ms)}, notas: ${s.notes.map((n, d) => `${cat.difficulties[d]} ${n}`).join(', ')}`), bar);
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
  if (!--working) $('#estudio-escolher').disabled = false;
  say([good && `${good === 1 ? '1 música pronta' : `${good} músicas prontas`} para tocar.`, ...bad].filter(Boolean).join(' '));
}
async function setupStudio() {
  $('#abrir-estudio').onclick = () => { drawStudio(); $('#estudio').showModal(); };
  $('#fechar-estudio').onclick = () => $('#estudio').close();
  $('#estudio-escolher').onclick = () => $('#estudio-arquivos').click();
  $('#estudio-arquivos').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f); };
  own = await studio.list();
  mergeOwn();
}

/* ------------------------------------------------ toque */

function toCanvas(e) {
  const r = canvas.getBoundingClientRect(), k = Math.min(r.width / W, r.height / H);
  return [(e.clientX - r.left - (r.width - W * k) / 2) / k, (e.clientY - r.top - (r.height - H * k) / 2) / k];
}
canvas.addEventListener('pointerdown', e => {
  if (screen !== 'jogo') return;
  const [x, y] = toCanvas(e);
  if (x > 555 && y > 120 && y < 272) return input.cmds.push('star');
  const l = y > 150 ? laneAt(x, play.lanes) : null;
  if (l !== null) { try { canvas.setPointerCapture(e.pointerId); } catch { /* evento sintético */ } input.finger(e.pointerId, l); }
  e.preventDefault();
});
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
  const logo = cut('LOGO', 3);
  logo.setAttribute('role', 'img'); logo.setAttribute('aria-label', 'Guitarrêro');
  $('#logo').replaceChildren(logo);
  choices('.op-diff', cat.difficulties.map((d, i) => [i, d]), 'diff', drawList);
  choices('.op-lanes', cat.lanes.map(l => [l, l]), 'lanes', drawList);
  choices('.op-speed', SPEEDS.map((s, i) => [i, `${s === 1 ? '1.0' : s}x`]), 'speed');
  sel = songs()[0] ?? null;
  drawTabs(); drawList();
  $('#tocar').onclick = begin;
  $('#cancelar').onclick = () => { if (match) leaveRoom(); else if (loading) loading.abort(); else show('menu'); };
  $('#voltar').onclick = resume;
  setupOptions();
  $('#botao-pausa').onclick = () => { if (match) input.cmds.push('pause'); else pause(); };
  document.querySelectorAll('.recomecar').forEach(b => { b.onclick = () => restart(); });
  document.querySelectorAll('.sair').forEach(b => { b.onclick = toMenu; });
  $('#abrir-rom').onclick = openRom;
  $('#fechar-rom').onclick = () => $('#rom').close();
  const off = $('#atraso');
  off.value = opt.offset;
  const label = () => { $('#atraso-valor').textContent = `${opt.offset} ms`; };
  off.oninput = () => { opt.offset = +off.value; label(); store(); };
  label();
  addEventListener('keydown', e => { if (e.code === 'Escape' && screen === 'pausa' && !e.repeat && !document.querySelector('dialog[open]')) resume(); });
  addEventListener('pointerdown', () => snd.wake().then(() => screen === 'menu' && snd.ambience(true)), { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
}

canvas.width = W; canvas.height = H;
c.imageSmoothingEnabled = false;
try {
  const server = fetch(`${DATA}server.json`).then(r => r.json()).catch(() => ({}));
  const words = fetch(`${DATA}phrases.json`).then(r => r.json()).then(setPhrases);
  [cat] = await Promise.all([fetch(`${DATA}catalog.json`).then(r => r.json()), loadArt(), loadYard(),
    ...['Germania One', 'Sancreek'].map(f => document.fonts.load(`20px "${f}"`))]);
  await words;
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
window.guitarrero = { yardCost, get screen() { return screen; }, get play() { return play; }, get saying() { return saying(); }, get lyric() { return lyricAt(snd.position() - opt.offset); }, get mate() { return mate; }, get net() { return net; }, get chart() { return chart; }, now: () => snd.position() - opt.offset };
