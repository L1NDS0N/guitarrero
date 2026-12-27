// Separa os instrumentos e escreve as notas no aplicativo: band.js, igual ao da web, dentro do WebView do sistema. Conversa com WebEar.java por app.
import { from, hearBand, took } from './band.js';
import { press } from './lift.js';
import { RATE } from './transcribe.js';
// Um trabalhador pode buscar os arquivos dele sem passar pelo WebViewClient, que é quem os entrega: lê aqui e monta tudo pronto
const done = {};
for (const f of ['ear-fit', 'moves-fit', 'harmony', 'transcribe', 'moves', 'riff', 'cifra', 'ear', 'separa', 'band-worker']) {
  const text = await (await fetch(`js/${f}.js`)).text();
  done[f] = URL.createObjectURL(new Blob([text.replace(/from '\.\/([a-z-]+)\.js'/g, (_, k) => `from '${done[k]}'`)], { type: 'text/javascript' }));
}
from.worker = done['band-worker'];
from.box = false;                                           // quem guarda as redes é o Java
from.crew = (navigator.hardwareConcurrency || 2) < 8 ? 2 : (navigator.deviceMemory ?? 4) >= 8 ? 5 : navigator.deviceMemory < 4 ? 3 : 4;      // cada um ocupa uns 70 MB
from.busy = () => app.playing();                            // sobra processador para quem está jogando enquanto isso
// A faixa do instrumento vai em Opus; quem a encaixa na gravação é o Java, com o decodificador que vai tocá-la
async function stem(part, pcm) {
  const blob = await press(pcm);
  if (!blob) return;                                        // sem ela, a música toca como sempre
  const r = new FileReader(), url = await new Promise((ok, no) => { r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  app.stem(part, url.slice(url.indexOf(',') + 1));
}
const { want, lead, was } = JSON.parse(app.job()), stop = new AbortController(), step = (v, text) => { if (!app.at(v, text || '')) stop.abort(); };
try {
  let full;
  try { full = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await (await fetch('som')).arrayBuffer()); } catch { throw Object.assign(new Error('formato'), { code: 'rede' }); }      // o Java tenta do jeito dele
  const ctx = new OfflineAudioContext(1, Math.ceil(full.duration * RATE), RATE), src = ctx.createBufferSource();
  src.buffer = full; src.connect(ctx.destination); src.start();
  const mix = (await ctx.startRendering()).getChannelData(0).slice(), side = c => full.getChannelData(Math.min(c, full.numberOfChannels - 1)).slice(), left = side(0), right = side(1);
  full = src.buffer = null;
  const open = performance.now() / 1000;                    // a página nasce junto com o pedido
  const ms = Math.round(mix.length / RATE * 1000), charts = await hearBand({ mix, left, right }, want, lead, step, stop.signal, was, stem);
  for (const c of Object.values(charts)) if (c) c.length_ms = ms + lead;      // a duração, que só esta página sabe
  const s = v => Math.round(v), text = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')} de música em ${s(performance.now() / 1000)} s (abrir ${s(open + took.redes)}, separar ${s(took.separar)}, notas ${s(took.notas)})`;
  console.log(`ouvido: ${text}, com ${from.crew} trabalhadores`); app.took(text);
  app.done(JSON.stringify(charts));
} catch (e) { console.log(`ouvido: ${e.message}`); app.fail(e.code || 'rede'); }
