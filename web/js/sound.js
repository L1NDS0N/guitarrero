// Web Audio: a música é o relógio da partida; os efeitos ficam prontos na memória.
let ctx, music, duck, under, fx = {}, node = null, buf = null, startAt = 0, offset = 0, silence = 0, rate = 1, lastMiss = 0, amb = null, missNode = null, other = false, open = null, isOpen = false;

export async function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    duck = ctx.createGain();
    under = ctx.createGain();     // a música, para baixar quando alguém fala
    duck.connect(under).connect(ctx.destination);
    for (const n of ['miss', 'miss2', 'go', 'ambience', 'starpower', 'gameover', 'fim', 'cem'])
      fetch(`assets/${n}.mp3`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => { fx[n] = b; }).catch(() => {});
  }
  if (ctx.state !== 'running') await ctx.resume();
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

// Uivo e "taca o pau, doido!", quando a garrafa quebra
export function star() { shot('starpower', 1, 0.6); shot('go', 1, 0.75); }

// Game over: a pancada e, passada a tranca, o "taca o pau, doido!"
let goNode = null;
export function over() { shot('gameover', 1, 0.9); goNode = shot('go', 1, 0.8, false, 1.0); }

// Música terminada; com 100%, a frase sobe e vem o rojão (tools/end_sfx.py). Sair ou tocar de novo cala
export function done(all) { goNode = shot(all ? 'cem' : 'fim', 1, 0.55); }

// O "IUUUH!" muda de tom a cada erro e não atropela o anterior
export function miss() {
  duck.gain.setTargetAtTime(0.18, ctx.currentTime, 0.01);
  if (ctx.currentTime - lastMiss < 0.45) return;
  lastMiss = ctx.currentTime;
  if (missNode) missNode.g.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
  missNode = shot((other = !other) ? 'miss' : 'miss2', 0.9 + Math.random() * 0.28, 0.55);
  if (missNode) { missNode.g.gain.setTargetAtTime(0, ctx.currentTime + 1.1, 0.12); missNode.s.stop(ctx.currentTime + 1.9); }
}
export const unduck = () => duck.gain.setTargetAtTime(1, ctx.currentTime, 0.01);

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
  if (on) {
    open ??= opener();
    clearTimeout(open.off);
    if (!open.on) { open.on = true; open.ins.forEach(n => duck.connect(n)); }
  } else open.off = setTimeout(() => { open.on = false; open.ins.forEach(n => duck.disconnect(n)); }, 3000);     // parado não gasta bateria
  open.out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, on ? 0.12 : 0.5);
}

/** Música mais baixa enquanto a outra pessoa fala. */
export function lower(on) { under?.gain.setTargetAtTime(on ? 0.45 : 1, ctx.currentTime, on ? 0.06 : 0.35); }

export function ambience(on) {
  if (on && !amb && fx.ambience) amb = shot('ambience', 1, 0.35, true);
  if (!on && amb) { amb.s.stop(); amb = null; }
}

// Música do estúdio: arquivo da pessoa, com o silêncio da largada feito na hora
export async function loadFile(blob, lead) {
  buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  silence = lead;
}

// Baixa e decodifica uma música, avisando o progresso (0 a 1)
export async function load(url, onProgress, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const total = +r.headers.get('content-length') || 0, parts = [];
  let got = 0;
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
  node.connect(duck);
  duck.gain.cancelScheduledValues(0);
  duck.gain.value = 1;
  startAt = ctx.currentTime + Math.max(0.08, delay / 1000);
  offset = at;
  node.start(startAt + Math.max(0, silence - at) / 1000 / rate, Math.max(0, at - silence) / 1000);
}
export function stop() {
  wide(false);
  try { goNode?.s.stop(); } catch { /* já tinha acabado */ } goNode = null;   // "de novo" ou sair antes do grito: ele não vem atrás
  if (node) { node.onended = null; try { node.stop(); } catch { /* ainda não tinha começado */ } node.disconnect(); node = null; }
}
/** Atraso da caixa de som, em ms. */
export const latency = () => (ctx.outputLatency || ctx.baseLatency || 0) * 1000;
export const running = () => ctx?.state === 'running';

// Posição que está saindo na caixa de som agora, em ms
export function position() {
  const t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  return offset + (t - startAt) * 1000 * rate;
}
/** Para o microfone de quem canta (canto.js): o relógio de áudio, e em que ponto da música ele estava em t segundos, sem descontar a caixa de som: o atraso medido em tuner.js já a conta. */
export const context = () => ctx;
export const at = t => offset + (t - startAt) * 1000 * rate;
