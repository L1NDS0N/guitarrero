// "Tocar com a mão" no aplicativo: maos.js, igual ao da web, dentro do WebView do sistema. Conversa com Hand.java: app.say conta, run obedece.
import { from } from './camera.js';
import { Maos } from './maos.js';
const say = o => app.say(JSON.stringify(o));
const small = document.querySelector('#quadro'), wasm = String(from.wasm);

// Um trabalhador pode buscar os arquivos dele sem passar pelo WebViewClient, que é quem os entrega: a página lê e passa prontos.
for (const k of ['worker', 'bundle', 'loader']) from[k] = URL.createObjectURL(await (await fetch(from[k])).blob());
// O motor, que na primeira vez vem da internet, fica pronto para o trabalhador no fim da leitura que mostra o progresso
const net = fetch;
globalThis.fetch = async url => {
  const r = await net(url);
  if (url !== wasm || !r.ok) return r;
  const parts = [];
  return new Response(r.body.pipeThrough(new TransformStream({
    transform(v, out) { parts.push(v); out.enqueue(v); },
    flush() { from.wasm = URL.createObjectURL(new Blob(parts, { type: 'application/wasm' })); },
  })));
};

const maos = new Maos(document.querySelector('.papel'), {
  save: (on, fix) => { if (on) console.log(`ligada: leitor em ${maos.camera.cost} ms`); say({ k: 'salvar', on, fix }); }, close: () => say({ k: 'sair' }), lost: () => { rest(); say({ k: 'caiu' }); },
  offset: () => offset, mode: mode => say({ k: 'modo', mode }), learn: known => say({ k: 'aprendeu', known }),
  star: () => { if (maos.air) say({ k: 'star' }); }, event: (t, held) => { if (maos.air) say({ k: 'e', age: performance.now() - t, held }); },
});
let turn = 0, seen = 0, offset = 0;
function rest() {                                            // a partida acabou; a câmera, se estava pronta, segue ligada
  turn++;
  if (maos.name === 'abrindo') { maos.camera.close(); maos.name = 'fora'; }
  maos.air = maos.waiting = null; document.body.className = '';
}
function paint(mine) {
  if (mine !== turn) return;
  const w = Math.round(innerWidth * devicePixelRatio), h = Math.round(innerHeight * devicePixelRatio), size = small.width !== w || small.height !== h;
  if (size) { small.width = w; small.height = h; }
  if (size || seen !== maos.camera.last) { seen = maos.camera.last; maos.frame(small.getContext('2d'), w, h); }
  requestAnimationFrame(() => paint(mine));
}
async function play({ n, lanes, fix, mode = 'pinca' }) {
  rest();
  const mine = turn;
  maos.shown = false; maos.fix = fix; maos.mode = mode;
  document.body.className = 'jogo';
  const tick = setInterval(() => { if (mine === turn) say({ k: 'anda', v: maos.bar.value, text: maos.say.textContent }); else clearInterval(tick); }, 200), ok = await maos.ready();
  clearInterval(tick);
  if (mine !== turn) return;
  if (!ok || !maos.live) return say({ k: 'aberta', n, ok: false, why: maos.say.textContent });
  const { lag } = maos.play(lanes);
  console.log(`partida: espera de ${lag} ms, ${Math.round(maos.camera.rate)} imagens por segundo`);
  say({ k: 'aberta', n, ok: true, lag, fix });
  paint(mine);
}
function open({ lanes, fix, on, offset: sound, mode = 'pinca', known = [] }) {
  rest();
  maos.fix = fix; maos.mode = mode; offset = sound;
  maos.school.known = known; maos.school.pick([0, 1, 2, 3, 4, 5].find(l => !known.includes(l)) ?? 0);
  maos.open(lanes);
  if (on) maos.start();
}
globalThis.run = o => {
  if (o.k === 'abrir') open(o);
  else if (o.k === 'vez') maos.next = o.mask;
  else if (o.k === 'voltar') maos.leave();
  else if (o.k === 'tocar') play(o);
  else { rest(); if (o.k === 'fechar') maos.camera.close(); }
};
say({ k: 'pronto' });
