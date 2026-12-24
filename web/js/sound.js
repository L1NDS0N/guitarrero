// Web Audio: a música é o relógio da partida; os efeitos ficam prontos na memória.
let ctx, music, duck, fx = {}, node = null, buf = null, startAt = 0, offset = 0, silence = 0, lastMiss = 0, amb = null, missNode = null;

export async function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    duck = ctx.createGain();
    duck.connect(ctx.destination);
    for (const n of ['miss', 'ambience', 'starpower', 'gameover'])
      fetch(`assets/${n}.mp3`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => { fx[n] = b; }).catch(() => {});
  }
  if (ctx.state !== 'running') await ctx.resume();
}

function shot(name, rate = 1, vol = 1, loop = false) {
  if (!ctx || !fx[name]) return null;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = fx[name]; s.playbackRate.value = rate; s.loop = loop; g.gain.value = vol;
  s.connect(g).connect(ctx.destination);
  s.start();
  return { s, g };
}
export const play = shot;

// O "IUUUH!" muda de tom a cada erro e não atropela o anterior
export function miss() {
  duck.gain.setTargetAtTime(0.18, ctx.currentTime, 0.01);
  if (ctx.currentTime - lastMiss < 0.45) return;
  lastMiss = ctx.currentTime;
  if (missNode) missNode.g.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
  missNode = shot('miss', 0.9 + Math.random() * 0.28, 0.55);
  if (missNode) { missNode.g.gain.setTargetAtTime(0, ctx.currentTime + 1.1, 0.12); missNode.s.stop(ctx.currentTime + 1.9); }
}
export const unduck = () => duck.gain.setTargetAtTime(1, ctx.currentTime, 0.01);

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

export function start(at = 0, delay = 0) {                      // delay em ms: largada combinada das salas
  stop();
  node = ctx.createBufferSource();
  node.buffer = buf;
  node.connect(duck);
  duck.gain.cancelScheduledValues(0);
  duck.gain.value = 1;
  startAt = ctx.currentTime + Math.max(0.08, delay / 1000);
  offset = at;
  node.start(startAt + Math.max(0, silence - at) / 1000, Math.max(0, at - silence) / 1000);
}
export function stop() {
  if (node) { node.onended = null; try { node.stop(); } catch { /* ainda não tinha começado */ } node.disconnect(); node = null; }
}
export const running = () => ctx?.state === 'running';

// Posição que está saindo na caixa de som agora, em ms
export function position() {
  const t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  return offset + (t - startAt) * 1000;
}
