// "Espaço e limpeza" (web/js/clean.js) sem navegador: página, banco e gavetas de mentira. Nada fora da lista some, desistir não apaga, com algo
// andando não apaga, e falha no meio desfaz tudo. Grava as opções de fábrica para o Android conferir as dele (tests/android_test.sh).
import assert from 'node:assert';
import fs from 'node:fs';

/* ------------------------------------------------ página de mentira: só o que a tela usa */

const all = [];
class El {
  constructor(tag) { this.tag = tag; this.kids = []; this.on = {}; this.cls = ''; this.words = ''; this.attrs = {}; all.push(this); }
  set className(v) { this.cls = v; }
  set textContent(v) { this.words = v; this.kids = []; }
  get textContent() { return this.words + this.kids.map(k => k.textContent).join(''); }
  append(...k) { this.kids.push(...k); for (const x of k) x.up = this; }
  replaceChildren(...k) { this.words = ''; this.kids = []; this.append(...k); }
  setAttribute(k, v) { this.attrs[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, f) { this.on[k] = f; }
  all() { return this.kids.flatMap(k => [k, ...k.all()]); }
  querySelectorAll(s) { return this.all().filter(e => e.tag === s); }
  querySelector(s) { return this.querySelectorAll(s)[0]; }
  closest(tag) { let e = this; while (e && e.tag !== tag) e = e.up; return e; }
  focus() { document.activeElement = this; }
  click() { assert(!this.disabled, `botão desligado: ${this.textContent}`); return this.onclick?.(); }
  showModal() { this.open = true; }
  close() { this.open = false; this.on.close?.(); }
}
const root = new El('body'), make = (tag, id, cls = '', up = root) => { const e = new El(tag); e.id = id; e.cls = cls; up.append(e); return e; };
globalThis.document = {
  createElement: tag => new El(tag),
  querySelector: s => root.all().find(e => `#${e.id}` === s),
  querySelectorAll: s => root.all().filter(e => s === 'dialog[open]' ? e.tag === 'dialog' && e.open : e.cls.split(' ').includes(s.slice(1))),
};
globalThis.matchMedia = () => ({ matches: false });
const box = make('dialog', 'limpeza'), options = make('dialog', 'opcoes'), studioBox = make('dialog', 'mais-minhas');
let vault = 0, back = 0;
make('button', '', 'abrir-limpeza', options); make('button', '', 'abrir-limpeza', studioBox);
make('button', 'abrir-nuvem').onclick = () => { vault++; }; make('button', 'abrir-estudio').onclick = () => { back++; };

/* ------------------------------------------------ banco, gavetas e pasta de mentira */

let base = { songs: new Map(), files: new Map() }, broken = null;       // broken: a operação que falha, contando de trás para a frente
const request = go => { const r = {}; queueMicrotask(() => { try { r.result = go(); r.onsuccess?.(); } catch (e) { r.error = e; r.onerror?.(); } }); return r; };
globalThis.indexedDB = { open: () => request(() => ({
  transaction(_, mode) {
    const draft = { songs: new Map(base.songs), files: new Map(base.files) }, t = {}; let dead = false, pending = 0;
    const end = () => setTimeout(() => { if (!dead && !pending) { dead = true; if (mode === 'readwrite') base = draft; t.oncomplete?.(); } });
    t.abort = () => { dead = true; t.error = new Error('caiu'); t.onabort?.(); };
    const op = go => { pending++; return request(() => { pending--; end(); if (mode === 'readwrite' && broken !== null && !broken--) { broken = null; throw new Error('disco'); } return go(); }); };
    t.objectStore = n => ({ get: k => op(() => draft[n].get(k)), getAll: () => op(() => [...draft[n].values()]), delete: k => op(() => { draft[n].delete(k); }), put: (v, k) => op(() => { draft[n].set(k ?? v.id, v); }) });
    return t;
  },
})) };
const boxes = { 'guitarrero-ouvido': new Map([['voz.net', 5838160], ['baixo.net', 5838160]]), 'outra-gaveta': new Map([['x', 10]]) };
globalThis.caches = {
  has: async n => n in boxes, delete: async n => delete boxes[n],
  open: async n => ({ keys: async () => [...boxes[n].keys()], match: async k => ({ blob: async () => ({ size: boxes[n].get(k) }) }) }),
};
const drawers = { 'disco-ps1': [70e6, 3e6], 'outra-pasta': [5] };
const folder = { getDirectoryHandle: async n => { if (!drawers[n]) throw new Error('NotFound'); return { async *values() { for (const s of drawers[n]) yield { getFile: async () => ({ size: s }) }; } }; }, removeEntry: async n => { delete drawers[n]; } };
Object.defineProperty(globalThis, 'navigator', { value: { storage: { getDirectory: async () => folder } }, configurable: true });

const { cleanScreen, BASE, DATA, kept, names, received, size } = await import('../web/js/clean.js');

/* ------------------------------------------------ contas */

assert.deepStrictEqual([0, 1, 999, 1000, 1001, 99999, 1e5, 29190800].map(size), ['0 KB', '1 KB', '1 KB', '1 KB', '2 KB', '100 KB', '0,1 MB', '29,2 MB']);
assert.strictEqual(names([1, 2, 3, 4, 5].map(n => ({ title: `m${n}` }))), 'm1, m2, m3 e mais 2');
assert(received({ src: `sala|${'a'.repeat(64)}` }) && !received({ src: 'sala|123' }) && !received({}), 'recebida');
assert.deepStrictEqual(DATA, ['guitarrero', 'guitarreroConta', 'guitarrero-marcas', 'vida', 'oficina', 'guitarrero-memes']);
assert.strictEqual(kept({ guitarrero: '{}', 'letra:a': 'é', outro: 'x'.repeat(99) }), 12 + 7 + 2);
// As opções de fábrica são as do jogo: opção nova que não estiver nem em BASE nem aqui para o teste
const main = fs.readFileSync(new URL('../web/js/main.js', import.meta.url), 'utf8'), voice = ['voice', 'memebox'].map(f => fs.readFileSync(new URL(`../web/js/${f}.js`, import.meta.url), 'utf8')).join('\n');
const NOT = ['best', 'ritmo', 'name', 'nick', 'pic', 'intro', 'tips', 'causo', 'campanha', 'order', 'inst', 'hand', 'handFix', 'handMode', 'signs', 'arm', 'folk', 'papo', 'lugares'], fresh = Function('matchMedia', 'saved', `return {${/^const opt = \{(.*)\};/m.exec(main)[1]}}`)(matchMedia, {});
for (const [, k, v] of voice.matchAll(/opt\.(\w+) \?\?= ([^;]+);/g)) fresh[k] = Function(`return ${v}`)();
fresh.shake = (await import('../web/js/tilt.js')).NORMAL;     // motion.js
for (const k of NOT) delete fresh[k];
assert.deepStrictEqual(BASE, fresh);

/* ------------------------------------------------ a tela */

const S = [['meu-a', 'Coco', 300000, 'Trio - Coco.mp3|300000'], ['meu-ab', 'Baião', 900000, `sala|${'b'.repeat(64)}`], ['meu-c', 'Frevo', 100, `sala|${'c'.repeat(64)}`], ['meu-d', 'Xote', 500000, 'x|1']];
let own, held = '', cloud = null, disc = false, wiped = 0, reset = null;
const ticks = [];                                            // os sons (#189): a pergunta, o não pode, o deu certo e o deu errado
function fill() {
  base = { songs: new Map(), files: new Map() }; own = [];
  for (const [id, title, n, src] of S) { const s = { id, title, src }; own.push(s); base.songs.set(id, s); base.files.set(id, { audio: { size: n }, chart: { notes: [] }, prev: { chart: {} }, parts: {} }); }
  base.files.get('meu-d').audio.size = 500000;
}
fill();
globalThis.localStorage = { guitarrero: '{"best":{}}', 'letra:meu-a': '{}', outro: 'de outra página' };
cleanScreen({ own: () => own, tick: k => { ticks.push(k); }, held: () => held, cloud: () => cloud, ready: () => disc, drop: () => { disc = false; }, wipe: () => { wiped++; }, reset: b => { reset = b; }, gone: ids => { own = own.filter(s => !ids.includes(s.id)); } });
console.warn = () => { };                                    // as falhas de propósito
const wait = () => new Promise(ok => setTimeout(ok, 30)), press = async re => { const b = box.querySelectorAll('button').filter(e => !e.hidden && re.test(e.attrs['aria-label'] ?? e.textContent)); assert.strictEqual(b.length, 1, `${re}: ${b.length} em ${box.textContent}`); b[0].click(); await wait(); };
const show = async (i = 0) => { document.querySelectorAll('.abrir-limpeza')[i].click(); await wait(); }, has = re => assert.match(box.textContent, re), ids = () => [[...base.songs.keys()].join(), [...base.files.keys()].join()];
const everything = () => JSON.stringify([ids(), Object.keys(boxes), Object.keys(drawers), localStorage, wiped, reset]);

await show();
assert(box.open && !options.open); has(/Separador de instrumentos11,7 MB/); has(/Provisórios73,0 MB/); has(/Baiãorecebida, 0,9 MB.*Xote0,5 MB.*Coco0,3 MB.*Frevorecebida, 1 KB/);
const start = everything(), kill = () => box.querySelectorAll('button').find(b => b.id === 'limpeza-apagar');
assert(kill().disabled, 'sem nada marcado, não apaga');
// Desistir, de qualquer jeito, não apaga
await press(/^Só as recebidas \(2\)/); assert.strictEqual(kill().textContent, 'Apagar 2 músicas, 0,9 MB');
await press(/^Apagar 2/); has(/Baião, Frevo\. Somem deste aparelho o som, as notas e os recordes delas/);
assert.strictEqual(document.activeElement.textContent, 'Deixar como está'); assert.strictEqual(everything(), start, 'perguntar não apaga');
await press(/^Deixar/); assert.strictEqual(everything(), start); assert.strictEqual(kill().textContent, 'Apagar 2 músicas, 0,9 MB', 'a escolha continua');
await press(/^Apagar 2/); box.close(); await wait(); assert.strictEqual(everything(), start, 'Esc é um não'); assert.strictEqual(back, 0);
await show(); assert(kill().disabled, 'abrir de novo começa sem nada marcado');
for (const re of [/^Apagar: Sep/, /^Limpar: Prov/, /^Apagar recordes/, /^Opções ao/]) { await press(re); await press(/^Deixar/); }
assert.strictEqual(everything(), start);
// Com algo andando nada some, nem se começou com a pergunta aberta
held = 'Espere.';
for (const re of [/^Apagar: Sep/, /^Limpar: Prov/, /^Apagar recordes/, /^Opções ao/]) { await press(re); has(/Espere\./); }
held = ''; await press(/^Marcar todas/); await press(/^Apagar 4/); held = 'Espere.'; await press(/^Apagar,/); has(/Espere\./); held = '';
assert.strictEqual(everything(), start, 'apagou com algo andando');
// Falha em qualquer ponto da troca: ficha e som continuam juntos, e a lista também
for (let i = 0; i < 4; i++) { broken = i; await press(/^Apagar \d/); await press(/^Apagar,/); has(/Não deu para apagar/); assert.strictEqual(everything(), start, `falha ${i}`); assert.strictEqual(own.length, 4); }
// O sim: só o que foi marcado
assert.deepStrictEqual(ticks.slice(-2), ['pergunta', 'erro']); assert(ticks.includes('nao') && !ticks.includes('certo'));
await press(/^Desmarcar todas/); await press(/^Só as recebidas/); await press(/^Apagar 2/); await press(/^Apagar,/); has(/2 músicas apagadas, 0,9 MB livres/); assert.strictEqual(ticks.at(-1), 'certo');
assert.deepStrictEqual(ids(), ['meu-a,meu-d', 'meu-a,meu-d']); assert.deepStrictEqual(own.map(s => s.id), ['meu-a', 'meu-d']);
disc = true; await press(/^Limpar: Prov/); has(/pronto nesta visita/); await press(/^Limpar,/); assert.deepStrictEqual(Object.keys(drawers), ['outra-pasta']); assert(!disc);
await press(/^Apagar: Sep/); await press(/^Apagar, 11,7/); assert.deepStrictEqual(Object.keys(boxes), ['outra-gaveta']);
await press(/^Opções ao/); await press(/^Voltar ao/); assert.deepStrictEqual(reset, BASE); assert.strictEqual(wiped, 0);
cloud = { on: true }; await press(/^Apagar recordes/); has(/voltariam sozinhos/); await press(/^Abrir Meu/); assert.deepStrictEqual([wiped, vault, box.open], [0, 1, false], 'com a conta ligada, leva a ela');
cloud = null; await show(1); await press(/^Apagar recordes/); await press(/^Apagar os/); assert.strictEqual(wiped, 1);
await press(/^Fechar$/); assert.strictEqual(back, 1, 'volta a Minhas músicas');
assert.deepStrictEqual(ids(), ['meu-a,meu-d', 'meu-a,meu-d']);

if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(BASE));
console.log('  ok   limpeza: só some o que está na lista, depois do sim; falha no meio desfaz tudo');
