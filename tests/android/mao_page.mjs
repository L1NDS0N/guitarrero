// A página de android/mao/ no Node, com câmera e trabalhador de mentira: os arquivos que vão no APK, a conversa com Hand.java e a câmera solta no fim.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const APK = path.resolve(process.argv[2]), WEB = path.resolve('web/assets/mao');
const must = (ok, what) => { if (!ok) throw new Error(what); }, sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what) => { for (let i = 0; i < 1000; i++) { const v = f(); if (v) return v; await sleep(5); } throw new Error(`não chegou: ${what}; ${JSON.stringify(said.slice(-4))}`); };

const said = [], asked = [], real = fetch;
const far = n => { const o = JSON.parse(fs.readFileSync(path.join(APK, 'arquivos.json')))[n], b = o && fs.readFileSync(path.join(WEB, n)); return !!o && b.length === o.size && createHash('sha256').update(b).digest('hex') === o.sha; };
globalThis.app = { say: s => said.push(JSON.parse(s)) };
globalThis.fetch = async url => {
  if (String(url).startsWith('blob:')) return real(url);
  const n = path.basename(String(url)), f = [path.join(APK, n), path.join(WEB, n)].find(f => fs.existsSync(f));
  asked.push(n);
  must(f && (f.startsWith(APK) || ['mao.net', 'fina.net'].includes(n)), `${n} não está no APK`);
  return new Response(fs.readFileSync(f), { headers: { 'Content-Type': /js$/.test(n) ? 'text/javascript' : 'application/octet-stream' } });
};
class El {
  constructor() { this.children = []; this.style = { setProperty() {} }; this.dataset = {}; this.classList = { toggle() {} }; this.textContent = ''; this.className = ''; this.hidden = false; }
  append(...a) { this.children.push(...a); } replaceChildren(...a) { this.children = a; } setAttribute() {} removeAttribute() {}
  getContext() { return new Proxy({}, { get: () => () => {}, set: () => true }); }
}
globalThis.HTMLVideoElement = class extends El {
  videoWidth = 640; videoHeight = 480;
  async play() {}
  requestVideoFrameCallback(f) { setTimeout(() => f(performance.now(), {}), 8); }
};
globalThis.Image = class { complete = true; naturalWidth = 1536; set src(u) { const mold = u.endsWith('/assets/moldura.webp'); must(mold ? fs.existsSync(path.join(APK, '../moldura.webp')) : far(path.basename(u)), `${u} não está entre o que se baixa, ou mudou sem a lista`); if (!mold) pictures.push(u); } };
const papel = new El(), pictures = [], quadro = new El();
globalThis.document = { body: new El(), querySelector: q => q === '#mao' ? papel : quadro, createElement: t => t === 'video' ? new HTMLVideoElement() : new El() };
Object.assign(globalThis, { OffscreenCanvas: function () {}, innerWidth: 200, innerHeight: 112, devicePixelRatio: 3, matchMedia: () => ({ matches: false }), requestAnimationFrame: f => setTimeout(f, 16), createImageBitmap: async () => ({ close() {} }) });
let allowed = true, tracks = [];
Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: async () => {
  if (!allowed) throw Object.assign(new Error(), { name: 'NotAllowedError' });
  const t = { readyState: 'live', stop() { this.readyState = 'ended'; } };
  tracks.push(t);
  return { getTracks: () => [t], getVideoTracks: () => [t] };
} } } });
const LETTER = JSON.parse(fs.readFileSync('tests/maos/letras.json')).find(m => m.pose === 'V').points;
let pinch = false, vee = false, engine = null;
const hand = x => { const p = Array.from({ length: 21 }, () => [x, 0.5]); p[0] = [x, 0.9]; p[5] = [x - 0.05, 0.6]; p[9] = [x, 0.58]; p[17] = [x + 0.08, 0.65]; p[8] = [x - 0.06, 0.4]; p[12] = [x, 0.35]; p[16] = [x + 0.05, 0.4]; p[4] = pinch && x < 0.5 ? [x - 0.06, 0.42] : [x - 0.2, 0.7]; return p; };
globalThis.Worker = class {
  constructor(url) { must(String(url).startsWith('blob:'), 'o trabalhador tem de vir pronto da página'); }
  async postMessage({ module, side, eye, net, t }) {
    if (!module) return t && setTimeout(() => this.onmessage?.({ data: { t, ms: 4, hand: vee ? this.side ? null : LETTER : hand(this.side ? 0.7 : 0.3) } }), 4);
    this.side = side;
    must(eye.startsWith('blob:') && module instanceof WebAssembly.Module, `endereço que o trabalhador não alcança: ${eye}`);
    engine = net.byteLength;
    await sleep(60);
    this.onmessage({ data: { ready: 9 } });
  }
  terminate() {}
};

await import(pathToFileURL(path.join(APK, 'mao.js')));
must(said[0].k === 'pronto' && papel.children.length === 6 && ['base.css', 'maos.css', 'mao.css', 'papel.webp', 'borda.webp'].every(n => fs.existsSync(path.join(APK, n))), 'página pronta, com o desenho dela no APK');
run({ k: 'abrir', lanes: 5, fix: 0, on: false });
await sleep(30);
must(!tracks.length && !document.body.className, 'a câmera só abre quando a pessoa liga');

allowed = false;
run({ k: 'tocar', n: 1, lanes: 5, fix: 0 });
let m = await until(() => said.find(m => m.k === 'aberta'), 'resposta sem permissão');
must(!m.ok && m.n === 1 && /permiss/.test(m.why), 'câmera negada: ' + JSON.stringify(m));

allowed = true; said.length = 0;
run({ k: 'tocar', n: 2, lanes: 5, fix: 7 });
m = await until(() => said.find(m => m.k === 'aberta'), 'câmera aberta');
const sizes = JSON.parse(fs.readFileSync(path.join(APK, 'arquivos.json')));
must(m.ok && m.n === 2 && m.fix === 7 && m.lag >= 30 && m.lag < 140, 'câmera pronta: ' + JSON.stringify(m));
must(engine === sizes['mao.net'].size, 'rede inteira: ' + engine);
must(said.some(m => m.k === 'anda' && m.v > 0) && said.some(m => m.k === 'salvar' && m.on), 'andamento e escolha guardada');
must(document.body.className === 'jogo' && quadro.width === 600, 'quadrinho');
pinch = true;
m = await until(() => said.find(m => m.k === 'e' && m.held), 'beliscão');
must(m.held === 1 << 2 && m.age >= 0 && m.age < 200, 'indicador esquerdo, pista do meio: ' + JSON.stringify(m));
pinch = false;
await until(() => said.at(-1).k === 'e' && said.at(-1).held === 0, 'soltou');

run({ k: 'parar' }); said.length = 0; pinch = true;
await sleep(80);
must(!said.length && tracks.at(-1).readyState === 'live', 'parada, não manda nada e segue ligada');
pinch = false; asked.length = 0;
run({ k: 'tocar', n: 3, lanes: 4, fix: 7 });
await until(() => said.find(m => m.k === 'aberta' && m.n === 3 && m.ok), 'de novo');
must(!asked.length && tracks.length === 2 - 1, 'de novo sem abrir nem baixar outra vez');
tracks.at(-1).onended();
must(said.at(-1).k === 'caiu' && !document.body.className, 'câmera que cai avisa');

run({ k: 'tocar', n: 4, lanes: 5, fix: 0 });
await sleep(5);
run({ k: 'parar' });                                         // desistiu no meio
await sleep(200);
must(!said.some(m => m.n === 4) && tracks.every(t => t.readyState === 'ended'), 'desistir solta a câmera');
run({ k: 'abrir', lanes: 5, fix: 0, offset: 0, on: true, mode: 'libras', known: [1, 2] });
await until(() => said.some(m => m.k === 'salvar'), 'ajuste já ligado');
const [, , tabs, , side] = papel.children, [, , school, say] = side.children, tab = m => tabs.children.find(b => b.dataset.modo === m);
must(!school.hidden && school.children[1].children[1].textContent === 'V de verde', 'escolinha na primeira letra que falta');
for (let i = 0; i < 3; i++) { vee = true; await sleep(700); vee = false; await sleep(150); }       // três acertos: faz, segura e desfaz
m = await until(() => said.find(m => m.k === 'aprendeu'), 'letra aprendida: ' + say.textContent);
must(m.known.join() === '0,1,2', 'o que sabia mais a de agora: ' + m.known);
tab('pinca').onclick(); must(said.at(-1).k === 'modo' && said.at(-1).mode === 'pinca' && school.hidden, 'troca de jeito');
tab('libras').onclick(); must(said.at(-1).mode === 'libras', 'e de volta');
said.length = 0;
run({ k: 'tocar', n: 5, lanes: 5, fix: 0, mode: 'libras' });
await until(() => said.find(m => m.k === 'aberta' && m.n === 5 && m.ok), 'partida em Libras');
run({ k: 'vez', mask: 1 }); vee = true;
m = await until(() => said.find(m => m.k === 'e' && m.held === 1), 'sinal');
must(pictures.length && pictures.every(u => u.endsWith('/sinais.webp')), 'o V na partida, com o desenho no quadrinho: ' + pictures);
vee = false;
run({ k: 'abrir', lanes: 5, fix: 0, offset: 0, on: true, mode: 'pinca', known: [0, 1, 2] });
run({ k: 'voltar' });
must(said.at(-1).k === 'sair', 'Voltar sai da tela');
run({ k: 'fechar' });
must(tracks.every(t => t.readyState === 'ended'), 'fechar solta a câmera');
console.log('  ok   página da mão: arquivos do APK, andamento, beliscões, escolinha, sinais e câmera solta');
process.exit(0);
