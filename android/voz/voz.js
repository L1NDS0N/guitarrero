// Ligação direta, voz e envio de músicas do aplicativo: rtc.js e share.js, iguais aos da web, dentro do WebView do sistema.
// WebVoice.java chama run(comando) e recebe em app.say. O som passa em pedaços pelo Java (Block.java); as notas são conferidas aqui.
import { Talk, able, from } from './rtc.js';
import { Share, stamp, cleanChart, align, shift } from './share.js';
// A busca que o AudioWorklet faz por conta própria pode não passar pelo WebViewClient, que é quem entrega os arquivos do APK: lê aqui e entrega pronto
from.filters = fetch('filters.js').then(r => r.text()).then(t => URL.createObjectURL(new Blob([t], { type: 'text/javascript' })));
from.filters.catch(() => {});
const say = o => app.say(JSON.stringify(o));
const read = (f, i) => fetch(`arquivo/${f}/${i}`).then(r => r.arrayBuffer());
const b64 = b => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
let cards = [];
const notes = new Map(), clean = new Map();
const share = new Share({
  store: {
    size: async f => +await app.size(f), read,
    write: async (f, i, b) => { if (f[0] === 'a') return app.write(f, i, b64(b)); if (!notes.has(f)) notes.set(f, []); notes.get(f)[i] = new Uint8Array(b); return true; },
    finish: async f => {
      if (f[0] === 'a') return app.finish(f);
      const c = cards.find(c => f === `n${c.chart}`);
      let chart = null;
      try { chart = c && cleanChart(JSON.parse(await new Blob(notes.get(f)).text()), c); } catch { /* não é JSON */ }
      notes.delete(f);
      if (!chart || await stamp(chart) !== c.chart) return false;
      clean.set(f, chart);
      return app.notes(f, JSON.stringify(chart));
    },
  },
  on: (e, m) => say({ t: 'files', e, ...m }),
});
const talk = able() ? new Talk({ share, send: m => say({ t: 'send', m }), on: (t, o) => say(typeof o === 'string' ? { t, s: o } : { ...o, t }) }) : null;
/** Notas da outra pessoa na gravação daqui: guarda as deslocadas e avisa quanto; sem off, não casam. */
async function fit({ f, mine, ms }) {
  const a = clean.get(f), b = JSON.parse(new TextDecoder().decode(await read(mine, 'tudo'))), off = a && align(a, b), out = a && off !== null ? shift(a, off, ms) : null;
  if (out) await app.notes(mine, JSON.stringify(out));
  say({ t: 'files', e: 'fit', f, off: out ? off : null });
}
// Cantar na sala: o microfone é o do jogo (DeviceMic), e a voz chega em pedaços de 20 ms, tocados em fila para dentro da ligação, nunca no aparelho
let song = null;
function sing(on) {
  song?.c.close(); song = null;
  if (on) { const c = new AudioContext({ sampleRate: 44100 }), out = c.createMediaStreamDestination(); song = { c, out, at: 0 }; c.resume(); }
  return talk.sing(song?.out.stream.getAudioTracks()[0] ?? null);
}
function pcm(b) {
  if (!song) return;
  const { c, out } = song, raw = atob(b), n = raw.length >> 1, s = c.createBuffer(1, n, 44100), d = s.getChannelData(0), now = c.currentTime;
  if (song.at > now + 0.16) return;                          // o aparelho engasgou e os pedaços se juntaram: larga este, para a voz não ficar atrasada
  for (let i = 0; i < n; i++) d[i] = ((raw.charCodeAt(2 * i) | raw.charCodeAt(2 * i + 1) << 8) << 16 >> 16) / 32768;
  const p = c.createBufferSource();
  p.buffer = s; p.connect(out);
  if (song.at < now) song.at = now + 0.04;
  p.start(song.at); song.at += n / 44100;
}
const DO = {
  sing: c => sing(c.on), hold: c => talk.hold(c.l.length ? new Map(c.l.map(([n, v]) => [n ?? undefined, v])) : null),
  set: c => talk.set(c.o), peers: c => talk.peers(c.list), signal: c => talk.signal(c.m), press: c => talk.press(c.on), hear: c => talk.hear(c.on), state: c => talk.state(c.s),
  meme: c => share.meme(c) || say({ t: 'send', m: { t: 'meme', f: c.f, title: c.title } }),      // canal ainda fechado: pela sala
  turma: c => share.tell(c.sheets), offer: c => share.offer(c.files), want: c => { cards = c.cards; share.want(c.files); }, pause: c => share.pause(c.on), slow: c => { share.slow = c.on; }, drop: () => { sing(false); share.drop(); notes.clear(); clean.clear(); }, fit,
};
window.run = c => DO[c.k](c);
window.pcm = pcm;
say({ t: 'pronto', ok: !!talk });
