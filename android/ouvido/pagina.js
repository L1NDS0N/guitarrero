// Separa os instrumentos e escreve as notas no aplicativo: band.js, igual ao da web, dentro do WebView do sistema. Conversa com WebEar.java por app.
import { from, hearBand, took } from './band.js';
import { fit, press } from './lift.js';
import { RATE } from './transcribe.js';
// Um trabalhador pode buscar os arquivos dele sem passar pelo WebViewClient, que é quem os entrega: lê aqui e monta tudo pronto
const done = {};
for (const f of ['ear-fit', 'moves-fit', 'harmony', 'transcribe', 'moves', 'riff', 'cifra', 'cura', 'ear', 'separa', 'band-worker']) {
  const text = await (await fetch(`js/${f}.js`)).text();
  done[f] = URL.createObjectURL(new Blob([text.replace(/from '\.\/([a-z-]+)\.js'/g, (_, k) => `from '${done[k]}'`)], { type: 'text/javascript' }));
}
from.worker = done['band-worker'];
from.box = false;                                           // quem guarda as redes é o Java
const { want, lead, was, kept, by, crew } = JSON.parse(app.job());
from.crew = crew || ((navigator.hardwareConcurrency || 2) < 8 ? 2 : (navigator.deviceMemory ?? 4) >= 8 ? 5 : navigator.deviceMemory < 4 ? 3 : 4);      // cada um ocupa uns 70 MB
from.busy = () => app.playing();                            // sobra processador para quem está jogando enquanto isso
// A faixa do instrumento vai em Opus; quem a encaixa na gravação é o Java, com o decodificador que vai tocá-la
async function stem(part, pcm) {
  const blob = await press(pcm);
  if (blob) app.stem(part, await text64(blob));             // sem ela, a música toca como sempre
}
async function text64(blob) {
  const r = new FileReader(), url = await new Promise((ok, no) => { r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  return url.slice(url.indexOf(',') + 1);
}
// Os trechos que ficaram prontos antes de o jogo fechar, e onde pôr os próximos (#172)
async function middle(size) {
  const n = app.half(`${size}|${want.includes('teclado')}`), done = [];
  for (let i = 0; i < n; i++) done.push(new Int16Array(await (await fetch(`meio/${i}`)).arrayBuffer()));
  if (n) console.log(`ouvido: continua do trecho ${n}`);
  return { done, save: async (i, part) => app.piece(i, await text64(new Blob([part]))) };
}
// O separador nativo (Motor.java): recebe o som em 16 bits, com o ganho que o faz caber neles, e devolve cada trecho pronto
const lap = {}, mark = (k, t) => { lap[k] = (lap[k] ?? 0) + performance.now() - t; };
const motor = app.swift() ? {
  has: k => app.has(k),
  async begin(left, right, names) {
    let t = performance.now(); console.log(`lab: até aqui ${t | 0}`);
    let top = 1;
    for (const c of [left, right]) for (const v of c) top = Math.max(top, Math.abs(v));
    const by = 32767 / top, piece = 1 << 19; mark('topo', t); t = performance.now();
    if (!app.begin(left.length, 1 / by, names.join(' '))) return false;
    this.on = true; mark('begin', t);
    for (let at = 0; at < left.length; at += piece) {
      const n = Math.min(piece, left.length - at), out = new Int16Array(n * 2); t = performance.now();
      for (let i = 0; i < n; i++) { out[2 * i] = Math.round(left[at + i] * by); out[2 * i + 1] = Math.round(right[at + i] * by); }
      mark('conta', t); t = performance.now(); const b = await text64(new Blob([out])); mark('texto', t); t = performance.now(); app.sound(at, b); mark('ponte', t);
    }
    console.log(`lab: ${JSON.stringify(lap)}`);
    return true;
  },
  split: first => app.split(first),
  async far(s) {
    try { return new Float32Array(await (await fetch(`pronto/${s}`)).arrayBuffer()); } catch { throw Object.assign(new Error('motor'), { code: 'motor' }); }
  },
} : null;
// As faixas de outra vez, já no lugar. O desvio se mede aqui: o decodificador desta página não corta o começo no mesmo ponto que o do Java
async function opened(mix) {
  const out = {};
  for (const k of kept.names) {
    out[k] = new Float32Array(mix.length);
    if (kept.quiet.includes(k)) continue;
    const pcm = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await (await fetch(`faixa/${k}`)).arrayBuffer())).getChannelData(0), lag = fit(mix, pcm);
    if (lag === null) throw new Error(`a faixa ${k} não encaixa`);
    const at = Math.round(lag), from = Math.max(0, -at);
    out[k].set(pcm.subarray(from + at, at + mix.length), from);
  }
  return out;
}
const stop = new AbortController(), step = (v, text) => { if (!app.at(v, text || '')) stop.abort(); };
try {
  let full;
  try { full = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await (await fetch('som')).arrayBuffer()); } catch { throw Object.assign(new Error('formato'), { code: 'formato' }); }      // o Java tenta do jeito dele
  const ctx = new OfflineAudioContext(1, Math.ceil(full.duration * RATE), RATE), src = ctx.createBufferSource();
  src.buffer = full; src.connect(ctx.destination); src.start();
  const mix = (await ctx.startRendering()).getChannelData(0).slice(), side = c => full.getChannelData(Math.min(c, full.numberOfChannels - 1)).slice(), left = side(0), right = side(1);
  full = src.buffer = null;
  console.log(`lab: som aberto ${performance.now() | 0}`); const open = performance.now() / 1000;                    // a página nasce junto com o pedido
  const ms = Math.round(mix.length / RATE * 1000);
  let got, names = [];                                     // names vazio: nada foi separado agora
  if (kept) try { got = await hearBand({ mix: mix.slice() }, want, lead, step, stop.signal, was, null, await opened(mix), kept.held?.filter(b => b < ms), by); }
  catch (e) { if (e.code === 'cancelada') throw e; console.log(`ouvido, faixas guardadas: ${e.message}`); }       // não abriram: separa de novo
  if (!got) {
    got = await hearBand({ mix, left, right }, want, lead, step, stop.signal, was, stem, null, null, by, await middle(left.length), motor); names = got.names;
    app.whole();
  }
  const { charts, quiet } = got;
  for (const c of Object.values(charts)) if (c) c.length_ms = ms + lead;      // a duração, que só esta página sabe
  const s = v => Math.round(v), text = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')} de música em ${s(performance.now() / 1000)} s (abrir ${s(open + took.redes)}, separar ${s(took.separar)}, notas ${s(took.notas)})`;
  console.log(`ouvido: ${text}, com ${motor?.on ? 'o motor nativo' : `${from.crew} trabalhadores`}`); app.took(text);
  app.done(JSON.stringify({ charts, names, quiet }));
} catch (e) { console.log(`ouvido: ${e.message}`); if (!['cancelada', 'rede', 'parou', 'motor'].includes(e.code)) app.whole(); app.fail(e.code || 'parou'); }
