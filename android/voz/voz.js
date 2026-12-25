// Ligação direta e voz do aplicativo: rtc.js, igual ao da web, dentro do WebView do sistema. WebVoice.java chama run(comando) e recebe em app.say.
import { Talk, able, from } from './rtc.js';
// A busca que o AudioWorklet faz por conta própria pode não passar pelo WebViewClient, que é quem entrega os arquivos do APK: lê aqui e entrega pronto
from.filters = fetch('filters.js').then(r => r.text()).then(t => URL.createObjectURL(new Blob([t], { type: 'text/javascript' })));
from.filters.catch(() => {});
const say = o => app.say(JSON.stringify(o));
const talk = able() ? new Talk({ send: m => say({ t: 'send', m }), on: (t, o) => say(typeof o === 'string' ? { t, s: o } : { ...o, t }) }) : null;
window.run = c => ({ set: () => talk.set(c.o), peer: () => talk.peer(c.you), signal: () => talk.signal(c.m), press: () => talk.press(c.on), hear: () => talk.hear(c.on), state: () => talk.state(c.s) })[c.k]();
say({ t: 'pronto', ok: !!talk });
