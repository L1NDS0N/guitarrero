// Web Audio: a música é o relógio da partida; os efeitos ficam prontos na memória.
import { FILES } from './clicks.js';
import { RIFF, riff } from './pedal.js';
import { ALONE, BLUE, GONE, PLAY, REST, peak, room, soft, unpack } from './lift.js';

let ctx, music, duck, under, fx = {}, node = null, buf = null, startAt = 0, offset = 0, silence = 0, rate = 1, lastMiss = 0, amb = [], open = null, isOpen = false, missed = false;
let stomp = null, chains = [], amp = null, live = false, swung = [false, 0];           // a pedaleira (pedal.js): o AudioWorklet pronto, os pedais e o amplificador ligados e o último balanço dito
let lift = null;                                            // a faixa do instrumento, somada por cima da música: { buf, lag, bus, gain, node }

const SCREAMS = ['miss', 'miss2', 'miss3'], VOICES = ['lobisomem', 'saci', 'papagaio', 'alma', 'et', 'boitata', 'radio'].map(v => `-${v}`);       // os gritos do erro e os filtros de voz por que eles também passam: tools/gritos.py

export async function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    duck = ctx.createGain();
    duck.channelCountMode = 'explicit';                     // música mono sai igual dos dois lados: sem isto, os lados do fogo azul (E - D) pendiam para a esquerda
    under = ctx.createGain();     // a música, para baixar quando alguém fala
    duck.connect(under).connect(ctx.destination);
    for (const n of ['taca', 'taca-saci', 'taca-et', 'taca-lobisomem', 'azul', 'roxo', 'ambience', 'gameover', 'snap', 'wrong', 'fim', 'cem', 'uivo', 'alavanca', 'volta', 'fogueira', 'coruja', 'angola', ...FILES.map(f => `nav/${f}`), ...SCREAMS.flatMap(s => ['', ...VOICES].map(v => `gritos/${s}${v}`))])
      fetch(`assets/${n}.mp3`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => { fx[n] = b; if (dark && n in NIGHT) ambience(true); }).catch(() => {});
  }
  if (ctx.state !== 'running') await ctx.resume();
  // sem o AudioWorklet (página sem https, navegador antigo), a música toca sem pedais; e ninguém espera por ele
  stomp ??= Promise.resolve(ctx.audioWorklet?.addModule(new URL('./pedal.js', import.meta.url))).then(() => { ready = !!ctx.audioWorklet; }, e => console.warn(`pedaleira: ${e.message}`));
}

function shot(name, rate = 1, vol = 1, loop = false, delay = 0) {
  if (!ctx || !fx[name]) return null;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = fx[name]; s.playbackRate.value = rate; s.loop = loop; g.gain.value = vol;
  s.connect(g).connect(ctx.destination);
  s.start(ctx.currentTime + delay);
  return { s, g };
}
export const play = shot;
/** Um som de navegação (clicks.js), abaixo da prévia e da trilha. */
export const nav = (name, vol) => shot(`nav/${name}`, 1, vol);
/** Para os testes: que som de navegação é este pedaço da memória. */
export const navOf = buffer => FILES.find(f => fx[`nav/${f}`] === buffer);
navOf.ready = () => FILES.every(f => fx[`nav/${f}`]);

// Quando a garrafa quebra: o vidro e o "taca o pau, doido!" por cima do uivo, num arquivo só (tools/gritos.py). Cada fogo tem a sua voz: no azul, a alma penada; com o verde
// aceso, green, o fogo fica roxo, que é o do lobisomem
export function star(green = false) { err(green ? 'roxo' : 'azul', 1, 0.6); }

// Game over: a pancada e, passada a tranca, o "taca o pau, doido!" como foi gravado
let goNode = null;
export function over() { shot('gameover', 1, 0.9); goNode = shot('taca', 1, 0.8, false, 1.0); }

// Música terminada; com 100%, a frase sobe e vem o rojão (tools/end_sfx.py). Sair ou tocar de novo cala
export function done(all) { goNode = shot(all ? 'cem' : 'fim', 1, 0.55); }

// O "IUUUH!" muda de tom a cada erro. Um não corta o outro: soam até o fim, por cima, no máximo três, e os volumes somados não passam de 1.
// Embaixo de cada um vai a nota errada, seca e curta. Sair, pausar ou recomeçar cala tudo (stop)
export const CRIES = [0.36, 0.24, 0.2], GAP = 0.45;
let cries = [], errs = [], loud = true;
/** O grito desta vez: um dos três, nunca o de antes, e metade das vezes num filtro de voz. Igual a Cries.scream. */
let who = -1;
export function scream(rnd = Math.random) { who = who < 0 ? Math.floor(rnd() * 3) : (who + 1 + Math.floor(rnd() * 2)) % 3; return SCREAMS[who] + (rnd() < 0.5 ? '' : VOICES[Math.floor(rnd() * VOICES.length)]); }
/** Com os gritos ou só com a nota errada (Opções). */
export function shout(on) { loud = on; }
function err(name, rate, vol) {
  const e = shot(name, rate, vol);
  if (!e) return null;
  errs.push(e); e.s.onended = () => { errs = errs.filter(x => x !== e); cries = cries.filter(x => x !== e); };
  return e;
}
// No erro some o instrumento de quem joga, e a banda baixa pouco; no próximo acerto ele volta na hora, ao volume que tinha
function drop(on) {
  if (on === missed) return;
  missed = on;
  duck.gain.setTargetAtTime(on ? lift ? REST : ALONE : 1, ctx.currentTime, 0.01);
  lift?.gain.gain.setTargetAtTime(part(), ctx.currentTime, 0.01);
}
const part = () => (lift?.sung ? isOpen ? 1.3 : 1 : missed ? GONE : isOpen ? BLUE : PLAY);
export function miss() {
  drop(true);
  if (ctx.currentTime - lastMiss < GAP) return;
  lastMiss = ctx.currentTime;
  err('wrong', 0.94 + Math.random() * 0.12, 0.3);
  if (!loud || cries.length >= CRIES.length) return;
  const e = err(`gritos/${scream()}`, 0.9 + Math.random() * 0.28, CRIES[cries.length]);
  if (e) cries.push(e);
}
/** Corda arrebentando, junto do desenho (strings.js). */
export function snap() { err('snap', 1, 0.7); }

// Luas do toque (moons.js; sons de tools/moon_sfx.py). Quando o fogo pega, o "taca o pau" sai na voz e com o barulho dele (tools/gritos.py): saci no laranja, ET no verde e, no roxo, o lobisomem.
// O lobo só uiva no roxo (decisão do dono): dois, um mais grosso.
const HOWL = [[], [['taca-saci', 1, 0.75]], [['taca-et', 1, 0.85]], [], [['uivo', 0.8, 0.34], ['uivo', 1.06, 0.2], ['taca-lobisomem', 1, 0.9]]];
export function howl(fire) { for (const h of HOWL[fire]) err(...h); }
// A alavanca da guitarra: 1, o tom desce com a lua na mão; 2, volta quando o giro termina; 3, a lua escapou, e ela se cala. semis: do mi até o acorde da hora.
let bar = null;
export function whammy(way, semis = 0) {
  if (bar) { bar.g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); bar.s.stop(ctx.currentTime + 0.2); bar = null; }
  const e = way < 3 && err(way === 1 ? 'alavanca' : 'volta', 2 ** (semis / 12), 0.3);
  if (way === 1 && e) { bar = e; const end = e.s.onended; e.s.onended = () => { end(); if (bar === e) bar = null; }; }
}
function hush() { for (const e of errs) { e.g.gain.setTargetAtTime(0, ctx.currentTime, 0.015); e.s.stop(ctx.currentTime + 0.1); } errs = []; cries = []; lastMiss = 0; }
export const unduck = () => drop(false);

// No modo azul a música se abre: por cima do som original, que segue inteiro e no tempo, entram os lados mais largos e uma
// cauda difusa. A cauda é ruído que some aos poucos, diferente em cada ouvido, e por isso espalha sem repetir.
function opener() {
  const r = ctx.sampleRate, n = Math.round(r * 1.5), ir = ctx.createBuffer(2, n, r);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / r, v = (Math.random() * 2 - 1) * Math.min(1, t / 0.03) * Math.exp(-t * 4.2);
      low += (v - low) * Math.max(0.08, 0.6 - t * 0.5);                        // o fim da cauda é mais abafado, como no mato
      d[i] = low;
    }
  }
  const out = ctx.createGain(), tail = ctx.createConvolver(), cut = ctx.createBiquadFilter(), wet = ctx.createGain();
  out.gain.value = 0; wet.gain.value = 0.85;
  tail.buffer = ir; cut.type = 'highpass'; cut.frequency.value = 220;          // o grave fica firme no centro
  cut.connect(tail).connect(wet).connect(out);
  // lados: (E - D) soma num ouvido e subtrai no outro
  const split = ctx.createChannelSplitter(2), side = ctx.createGain(), neg = ctx.createGain(), l = ctx.createGain(), rr = ctx.createGain(), join = ctx.createChannelMerger(2);
  neg.gain.value = -1; l.gain.value = 0.45; rr.gain.value = -0.45;
  split.connect(side, 0); split.connect(neg, 1); neg.connect(side);
  side.connect(l).connect(join, 0, 0); side.connect(rr).connect(join, 0, 1); join.connect(out);
  out.connect(under);
  return { ins: [cut, split], out };
}
export function wide(on) {
  if (!ctx || on === isOpen) return;
  isOpen = on;
  if (!missed) lift?.gain.gain.setTargetAtTime(part(), ctx.currentTime, on ? 0.12 : 0.3);
  if (on) {
    open ??= opener();
    clearTimeout(open.off);
    if (!open.on) { open.on = true; open.ins.forEach(n => duck.connect(n)); }
  } else open.off = setTimeout(() => { open.on = false; open.ins.forEach(n => duck.disconnect(n)); }, 3000);     // parado não gasta bateria
  open.out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, on ? 0.12 : 0.5);
}

/** Música mais baixa enquanto a outra pessoa fala. */
export function lower(on) { under?.gain.setTargetAtTime(on ? 0.45 : 1, ctx.currentTime, on ? 0.06 : 0.35); }

// A noite, só no menu (#51): os grilos quase não se ouvem, a fogueira estala, e de vez em quando, de um lado qualquer, vem a rasga-mortalha
// ou um "tô fraco!". Igual em DeviceSound.java; sons em tools/night_sfx.py
export const NIGHT = { ambience: 0.05, fogueira: 0.3 }, BEASTS = { coruja: 0.12, angola: 0.1 };
let want = false, calmed = false, dark = false, visit = 0, beast = Math.random() < 0.5 ? 'coruja' : 'angola';
export function ambience(on) {
  want = on; dark = on && !calmed && !document.hidden;      // com a página escondida, ou com a prévia tocando, a noite espera
  theme();
  if (!dark) { for (const a of amb) a.s.stop(); amb = []; clearTimeout(visit); visit = 0; return; }
  if (!ctx) return;
  for (const n in NIGHT) if (!amb.some(a => a.of === n)) { const a = shot(n, 1, NIGHT[n], true); if (a) amb.push({ ...a, of: n }); }
  if (!visit) visit = setTimeout(call, 8000 + Math.random() * 12000);
}
globalThis.document?.addEventListener('visibilitychange', () => ambience(want));

/* A prévia do menu (#184, previa.js) toca direto do arquivo, num tocador do navegador: não decodifica a música inteira nem passa pelo relógio da partida. */
let peek = null;
/** Abre o arquivo, e fica pronto para tocar. */
export function peekOpen(blob) {
  peekClose();
  const a = new Audio(), url = URL.createObjectURL(blob);
  peek = { a, url };
  return new Promise((ok, bad) => { a.oncanplay = () => ok(); a.onerror = () => bad(new Error('formato')); a.preload = 'auto'; a.src = url; });
}
/** Toca de um ponto, em ms. A promessa falha se o navegador ainda espera um toque da pessoa. */
export function peekAt(ms) { peek.a.currentTime = ms / 1000; return peek.a.play(); }
export function peekPause() { peek?.a.pause(); }
export function peekClose() {
  if (!peek) return;
  const { a, url } = peek;
  peek = null;
  a.oncanplay = a.onerror = null; a.pause(); a.removeAttribute('src'); a.load();
  URL.revokeObjectURL(url);
}
export const peekPos = () => (peek ? peek.a.ended ? Infinity : peek.a.currentTime * 1000 : 0);
/** O que toca agora na prévia, para os testes. */
export const peeking = () => !!peek && !peek.a.paused;
/** Cala a noite enquanto a prévia toca. */
export function hushNight(on) { calmed = on; ambience(want); }
function call() {
  if (!dark) return;
  const a = shot(beast, 0.95 + Math.random() * 0.1, BEASTS[beast]), side = ctx.createStereoPanner();
  if (a) { side.pan.value = Math.random() * 1.6 - 0.8; a.g.disconnect(); a.g.connect(side).connect(ctx.destination); amb = [...amb.filter(x => x.of), a]; }
  beast = beast === 'coruja' ? 'angola' : 'coruja';
  visit = setTimeout(call, 20000 + Math.random() * 25000);
}

// A trilha do menu (#190; tools/trilha.py) anda com a noite. O arquivo traz uma sobra de cada lado da volta, porque o MP3 desloca o som uns
// milésimos: o laço é de LAP segundos exatos, e onde ele começa não importa. Igual em DeviceTheme.java
export const THEME = [0, 0.2, 0.4, 0.7], LAP = 1600 / 17, SPARE = 0.15;     // o volume de cada escolha em Opções
let level = 2, file = null, tune = null;                    // file: o MP3, buscado uma vez; tune: tocando, ou a caminho
/** O volume escolhido em Opções: 0 desliga. */
export function setTheme(n) { level = n; theme(); }
async function theme() {
  const on = ctx && dark && level && !demo, now = ctx?.currentTime;
  if (tune && !on) { tune.g?.gain.setTargetAtTime(0, now, 0.15); tune.s?.stop(now + 0.9); tune = null; }
  if (!on) return;
  if (tune) { tune.g?.gain.setTargetAtTime(THEME[level], now, 0.1); return; }
  const mine = tune = {};
  try {
    file ??= fetch('assets/tema.mp3').then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); });
    const buffer = await ctx.decodeAudioData((await file).slice(0));       // aberto só enquanto toca: são uns 35 MB
    if (tune !== mine) return;                              // saiu do menu enquanto abria
    const s = mine.s = ctx.createBufferSource(), g = mine.g = ctx.createGain();
    s.buffer = buffer; s.loop = true; s.loopStart = SPARE; s.loopEnd = SPARE + LAP;
    g.gain.value = 0; g.gain.setTargetAtTime(THEME[level], ctx.currentTime, 0.4);
    s.connect(g).connect(under); s.start(0, SPARE);
  } catch (e) { file = null; if (tune === mine) tune = null; console.warn(`trilha do menu: ${e.message}`); }        // sem internet, fica só a noite
}

// Música do estúdio: arquivo da pessoa, com o silêncio da largada feito na hora. own: a faixa do instrumento, { blob, lag }, se houver
// sung: a faixa é a da voz, e dela só se ouve a segunda voz (coro.js), enquanto quem canta afina
export async function loadFile(blob, lead, own = null, sung = false) {
  lift = null;
  buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  silence = lead;
  if (sung && own) try { await ctx.audioWorklet.addModule(new URL('./coro.js', import.meta.url)); } catch (e) { own = null; console.warn(`segunda voz: ${e.message}`); }
  if (own) try { lift = { ...mixer(await unpack(own.blob, ctx), own.lag), sung }; } catch (e) { console.warn(`faixa: ${e.message}`); }      // sem ela, toca como sempre
}
// As duas entram em bus, já no volume que cabe; o que ainda passar do teto dobra em vez de ser cortado. A curva vai até o dobro do teto
let curve = null;
function mixer(own, lag) {
  const bus = ctx.createGain(), bend = ctx.createWaveShaper(), gain = ctx.createGain(), top = Math.max(...Array.from({ length: buf.numberOfChannels }, (_, c) => peak(buf.getChannelData(c))));
  bus.gain.value = room(top, peak(own.getChannelData(0))) / 2;
  bend.curve = curve ??= Float32Array.from({ length: 4001 }, (_, i) => soft((i - 2000) / 1000));
  gain.connect(bus).connect(bend).connect(duck);
  return { buf: own, lag, bus, gain, node: null, fx: null };
}

/* ------------------------------------------------ pedaleira (#202): na nota longa, a faixa do instrumento passa pelos pedais */

let ready = false;                                          // o AudioWorklet carregou
/** Os pedais ligados e o amplificador (amp, de pedal.js), para a próxima largada; com a música tocando, na hora. */
export function setPedals(list, box = null, drums = false) { chains = list; amp = box; live = drums; if (!lift?.sung) lift?.fx?.port.postMessage({ chains, amp, live }); }      // drums: ver live em pedal.js
function pedals(list, amp) {
  if (!ready || !list.length && !amp && !gestures) return null;
  return new AudioWorkletNode(ctx, 'pedaleira', { numberOfOutputs: 2, outputChannelCount: [2, 2], channelCount: 1, channelCountMode: 'explicit', processorOptions: { chains: list, amp, live } });
}
function quit(n) { if (n) { n.port.postMessage({ done: true }); n.disconnect(); } }
/** A nota longa na mão e o balanço, a cada quadro. */
export function sway(held, bend) {
  if (!lift?.fx || lift.sung || held === swung[0] && Math.abs(bend - swung[1]) < 0.01) return;
  swung = [held, bend]; lift.fx.port.postMessage({ held, bend });
}
// O som dos gestos (#207): quem percebe é Watch, em gesto.js; quem faz o som, o mesmo AudioWorklet, na faixa do instrumento
let gestures = true;
/** Ligado em Opções, para a próxima largada. */
export function setGestures(on) { gestures = on; }
/** Há faixa separada para o gesto mexer? */
export const gesturing = () => gestures && !!lift?.fx && !lift.sung;
/** A segunda voz de agora, em semitons; 0 cala. */
export function choir(semi) { if (lift?.sung && lift.fx && semi !== lift.semi) lift.fx.port.postMessage({ semi: lift.semi = semi }); }
const tell = m => { if (gesturing()) lift.fx.port.postMessage(m); };
export const gesto = { gesture: (kind, len) => tell({ gesture: [kind, len] }), turn: (part, won) => tell({ turn: [part, won] }), cut: () => tell({ cut: true }) };
let demo = null;                                            // a prévia: { s, fx, a, b }
export const canPedal = () => ready;
export const pedalsLoaded = () => stomp;
/** Prévia da pedaleira, em repetição. null cala. Trocar os pedais no meio não recomeça o trecho. */
export function hear(list, part, amp = null) {
  const live = part === 'bateria';
  if (!list) { if (demo) { demo.s.stop(); demo.s.disconnect(); quit(demo.fx); demo.out.disconnect(); demo = null; theme(); } return; }
  if (demo) { demo.fx.port.postMessage({ chains: list, amp, live }); return; }
  const s = ctx.createBufferSource(), buf = ctx.createBuffer(1, RIFF * ctx.sampleRate, ctx.sampleRate), out = ctx.createGain(), fx = new AudioWorkletNode(ctx, 'pedaleira', { numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: { chains: list, amp, live } });
  buf.getChannelData(0).set(riff(ctx.sampleRate, part)); s.buffer = buf; s.loop = true; out.gain.value = 1.3;
  s.connect(fx); fx.connect(out, 0); out.connect(ctx.destination); fx.port.postMessage({ held: true, bend: 0 });
  s.start(); demo = { s, fx, out }; theme();
}
export function lean(bend) { demo?.fx.port.postMessage({ held: true, bend }); }

// Baixa e decodifica uma música, avisando o progresso (0 a 1)
export async function load(url, onProgress, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const total = +r.headers.get('content-length') || 0, parts = [];
  let got = 0;
  lift = null;
  for (const rd = r.body.getReader(); ;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onProgress(Math.min(1, got / total));
  }
  const all = new Uint8Array(got);
  parts.reduce((o, p) => (all.set(p, o), o + p.length), 0);
  buf = await ctx.decodeAudioData(all.buffer);
  silence = 0;
}

export function start(at = 0, delay = 0, speed = 1) {           // delay em ms: largada combinada das salas; speed: devagar, no editor (o som desce de tom)
  stop();
  node = ctx.createBufferSource();
  node.buffer = buf;
  node.playbackRate.value = rate = speed;
  node.connect(lift?.bus ?? duck);
  duck.gain.cancelScheduledValues(0);
  duck.gain.value = 1; missed = false;
  startAt = ctx.currentTime + Math.max(0.08, delay / 1000);
  offset = at;
  const when = startAt + Math.max(0, silence - at) / 1000 / rate, from = Math.max(0, at - silence) / 1000;
  node.start(when, from);
  if (!lift) return;
  lift.node = ctx.createBufferSource();                     // na mesma amostra que a música, no mesmo relógio
  lift.node.buffer = lift.buf; lift.node.playbackRate.value = rate;
  lift.gain.gain.cancelScheduledValues(0); lift.gain.gain.value = part();
  lift.fx = lift.sung ? new AudioWorkletNode(ctx, 'coro', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] }) : pedals(chains, amp);
  if (lift.sung) lift.node.connect(lift.fx).connect(lift.gain); else if (lift.fx) { lift.node.connect(lift.fx); lift.fx.connect(lift.gain, 0); lift.fx.connect(lift.bus, 1); } else lift.node.connect(lift.gain);
  swung = [false, 0]; lift.semi = 0;
  lift.node.start(when + Math.max(0, -from - lift.lag) / rate, Math.max(0, from + lift.lag));
}
/** Acerta a hora da música com a da sala (Chase, em sync.js): a gravação e a faixa mudam juntas, e o relógio acompanha. */
export function pace(v) {
  if (!node || v === rate || ctx.currentTime <= startAt + Math.max(0, silence - offset) / 1000 / rate) return;       // a que ainda não soou já tem hora marcada
  const t = ctx.currentTime;
  offset += (t - startAt) * 1000 * rate; startAt = t; rate = v;
  node.playbackRate.value = v; if (lift?.node) lift.node.playbackRate.value = v;
}
export function stop() {
  wide(false); hush();
  try { goNode?.s.stop(); } catch { /* já tinha acabado */ } goNode = null;   // "de novo" ou sair antes do grito: ele não vem atrás
  if (lift?.node) { try { lift.node.stop(); } catch { /* idem */ } lift.node.disconnect(); lift.node = null; quit(lift.fx); lift.fx = null; }
  hear(null);
  if (node) { node.onended = null; try { node.stop(); } catch { /* ainda não tinha começado */ } node.disconnect(); node = null; }
}
/** Atraso da caixa de som, em ms. */
export const latency = () => (ctx.outputLatency || ctx.baseLatency || 0) * 1000;
/** A música da partida, ou a do editor, está tocando. */
export const sounding = () => !!node;
export const running = () => ctx?.state === 'running';

// Posição que está saindo na caixa de som agora, em ms
export function position() {
  const t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  return offset + (t - startAt) * 1000 * rate;
}
/** Para o microfone de quem canta (canto.js): o relógio de áudio, e em que ponto da música ele estava em t segundos, sem descontar a caixa de som: o atraso medido em tuner.js já a conta. */
export const context = () => ctx;
export const at = t => offset + (t - startAt) * 1000 * rate;
