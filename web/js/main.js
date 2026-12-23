import { ROM, DATA, AUDIO } from './config.js';
import { loadArt, cut, W, H } from './art.js';
import { drawYard } from './yard.js';
import { drawBoard, drawHud, laneAt, say, resetView } from './view.js';
import { Play } from './game.js';
import { Input, KEYS } from './input.js';
import * as snd from './sound.js';

const $ = s => document.querySelector(s), canvas = $('#jogo'), c = canvas.getContext('2d', { alpha: false });
const auto = new URLSearchParams(location.search).has('auto');       // o robô joga: usado no teste e como demonstração
const input = new Input();
const touch = matchMedia('(pointer: coarse)').matches;
const SPEEDS = [1, 1.25, 1.5];
const saved = (() => { try { return JSON.parse(localStorage.guitarrero || '{}'); } catch { return {}; } })();
const opt = { diff: 1, lanes: 5, speed: 0, offset: 0, best: {}, ...saved };
const store = () => { try { localStorage.guitarrero = JSON.stringify(opt); } catch { /* navegação privada */ } };

let cat, tab = 'todas', sel = null, play = null, chart = null, screen = 'menu', loading = null, over = 0;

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
  const song = sel;
  loading = new AbortController();
  show('carregando');
  $('#carga-nome').textContent = song.title;
  $('#carga').value = 0;
  $('#carga-erro').hidden = true;
  try {
    await snd.wake();
    const [ch] = await Promise.all([
      fetch(DATA + song.chart, { signal: loading.signal }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }),
      snd.load(AUDIO + song.audio, v => { $('#carga').value = v; }, loading.signal),
    ]);
    chart = ch;
    loading = null;
    restart();
  } catch (e) {
    loading = null;
    if (e.name === 'AbortError') return show('menu');
    $('#carga-erro').hidden = false;
    $('#carga-erro').textContent = 'A música não chegou. Confira a internet e tente de novo.';
  }
}

function restart() {
  play = new Play(chart, opt.diff, opt.lanes, { auto, on: (ev, x) => {
    if (ev === 'miss') snd.miss();
    else if (ev === 'hit') snd.unduck();
    else if (ev === 'star') snd.play('starpower', 1, 0.7);
    else if (ev === 'msg') say(x, performance.now());
  } });
  chart.beatI = 0;
  over = 0;
  resetView();
  input.reset(opt.lanes);
  snd.ambience(false);
  snd.start(0);
  show('jogo');
}

let pausedAt = 0;
function pause() {
  if (screen !== 'jogo') return;
  pausedAt = Math.max(0, snd.position());
  snd.stop();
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
  const k = bestKey(sel), record = !failed && !auto && play.score > (opt.best[k]?.score ?? 0);
  if (record) { opt.best[k] = { score: play.score, stars: play.stars, pct: play.pct }; store(); }
  $('#fim-titulo').textContent = failed ? 'Correu pra dentro de casa!' : play.pct >= 95 ? 'Lenda do Sertão' : play.pct >= 80 ? 'Cabra da Peste' : play.pct >= 60 ? 'Tocador de Viola' : 'Assombrou até os cachorro';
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
  if (down & 1 << 9 && screen === 'pausa') resume();
  if (down & 2 && $('#rom').open) $('#rom').close();
}

function frame(t) {
  requestAnimationFrame(frame);
  if (screen === 'jogo') {
    const now = snd.position() - opt.offset, { held, down, cmds } = input.read();
    if (!snd.running()) return pause();
    play.step(now, held, down);
    if (cmds.includes('star')) play.star();
    drawYard(c, t, { beat: beatOf(now), mult: play.mult, star: play.spOn, scared: play.rock < 333 });
    drawBoard(c, play, chart, now, SPEEDS[opt.speed]);
    drawHud(c, play, now, sel.length_ms, touch ? null : KEYS[opt.lanes].map(k => k.slice(3)));
    if (play.failed) finish(true);
    else if (now >= sel.length_ms - 300) finish(false);
    else if (cmds.includes('pause')) pause();
  } else {
    menuPad();
    drawYard(c, t, { beat: t / 520, mult: 3, star: false, menu: true, fail: screen === 'fim' && play?.failed });
  }
}

/* ------------------------------------------------ toque */

function toCanvas(e) {
  const r = canvas.getBoundingClientRect(), k = Math.min(r.width / W, r.height / H);
  return [(e.clientX - r.left - (r.width - W * k) / 2) / k, (e.clientY - r.top - (r.height - H * k) / 2) / k];
}
canvas.addEventListener('pointerdown', e => {
  if (screen !== 'jogo') return;
  const [x, y] = toCanvas(e);
  if (x > 575 && y > 120 && y < 272) return input.cmds.push('star');
  const l = y > 150 ? laneAt(x, opt.lanes) : null;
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
  $('#cancelar').onclick = () => { if (loading) loading.abort(); else show('menu'); };
  $('#voltar').onclick = resume;
  $('#botao-pausa').onclick = pause;
  document.querySelectorAll('.recomecar').forEach(b => { b.onclick = restart; });
  document.querySelectorAll('.sair').forEach(b => { b.onclick = toMenu; });
  $('#abrir-rom').onclick = openRom;
  $('#fechar-rom').onclick = () => $('#rom').close();
  const off = $('#atraso');
  off.value = opt.offset;
  const label = () => { $('#atraso-valor').textContent = `${opt.offset} ms`; };
  off.oninput = () => { opt.offset = +off.value; label(); store(); };
  label();
  addEventListener('keydown', e => { if (e.code === 'Escape' && screen === 'pausa' && !e.repeat) resume(); });
  addEventListener('pointerdown', () => snd.wake().then(() => screen === 'menu' && snd.ambience(true)), { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
}

canvas.width = W; canvas.height = H;
c.imageSmoothingEnabled = false;
try {
  [cat] = await Promise.all([fetch(`${DATA}catalog.json`).then(r => r.json()), loadArt(),
    ...['Germania One', 'Sancreek'].map(f => document.fonts.load(`20px "${f}"`))]);
  setup();
  show('menu');
  requestAnimationFrame(frame);
} catch (e) {
  console.error(e);
  $('#abertura').textContent = 'O jogo não carregou. Recarregue a página.';
}
// Leitura do estado para o teste automático (tests/web_e2e.cjs)
window.guitarrero = { get screen() { return screen; }, get play() { return play; }, get chart() { return chart; }, now: () => snd.position() - opt.offset };
