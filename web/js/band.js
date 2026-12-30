// Som -> notas de cada instrumento: baixa as redes que separam a banda (uma vez só), reparte o trabalho entre os núcleos e chama ear.js.
// Tudo no aparelho: a música não sai daqui. O Android abre este mesmo arquivo numa página invisível (android/ouvido/).
export const PARTS = { guitarra: 'Guitarra', baixo: 'Baixo', bateria: 'Bateria', teclado: 'Teclado', voz: 'Voz' };
/** Os que viram notas para os dedos. A voz não: ela é para cantar (#165). */
export const MAPS = Object.keys(PARTS).filter(k => k !== 'voz');
/** O que a página do Android troca: endereço do trabalhador, a gaveta do navegador, quantos trabalhadores, e se há alguém jogando agora (aí só um deles trabalha). */
export const from = { worker: null, box: true, crew: 0, busy: () => false };
/** Tempo de cada etapa da última música, em segundos: { redes, separar, notas }. */
export const took = {};
/** Nome da gaveta do navegador onde as redes ficam. */
export const BOX = 'guitarrero-ouvido';
const NETS = ['voz', 'bateria', 'baixo', 'guitarra'], HOME = new URL('../assets/ouvido/', import.meta.url);
const fail = code => Object.assign(new Error(code), { code });
// Dois módulos vazios, só para perguntar se o navegador entende SIMD e SIMD com soma e multiplicação juntas
const SIMD = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11];
const FAST = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 19, 1, 17, 0, 65, 0, 253, 15, 65, 0, 253, 15, 65, 0, 253, 15, 253, 133, 2, 11];
export const able = () => typeof WebAssembly === 'object' && WebAssembly.validate(new Uint8Array(SIMD));

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function fetchNet(name, { size, sha }, got, signal) { // da gaveta do navegador ou do site, sempre conferida
  const url = new URL(`${name}.net?${sha.slice(0, 12)}`, HOME), box = from.box ? await globalThis.caches?.open(BOX).catch(() => null) : null, good = async b => b.byteLength === size && (!crypto.subtle || hex(await crypto.subtle.digest('SHA-256', b)) === sha);
  const kept = await box?.match(url).then(r => r?.arrayBuffer()).catch(() => null);
  if (kept && await good(kept)) { got(size); return kept; }
  const r = await fetch(url, { signal });
  if (!r.ok) throw fail('rede');
  const all = new Uint8Array(size), pipe = r.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await pipe.read();
    if (done) break;
    if (n + value.length > size) throw fail('rede');
    all.set(value, n); n += value.length; got(value.length, r.headers.get('X-Guardado') !== '1');      // no aplicativo, quem guarda é o Java, e diz se já tinha
  }
  if (n !== size || !await good(all.buffer)) throw fail('rede');
  await box?.put(url, new Response(all)).catch(() => {});   // sem espaço: baixa de novo da próxima vez
  return all.buffer;
}

function worker() {                                         // um trabalhador; ask() espera a resposta de cada pedido, na ordem
  const w = from.worker ? new Worker(from.worker, { type: 'module' }) : new Worker(new URL('./band-worker.js', import.meta.url), { type: 'module' }), wait = [];
  let over = false;                                         // encerrado: quem ainda pede algo ouve que foi cancelado
  const fall = e => { for (const x of wait.splice(0)) x.no(e); };
  w.onmessage = ({ data }) => { if (data.v !== undefined) return wait[0]?.step?.(data.v); const x = wait.shift(); if (!x) return; if (data.error) x.no(fail(data.error)); else x.ok(data.out); };
  w.onerror = w.onmessageerror = e => { e.preventDefault?.(); console.warn(`separador: ${e.message ?? 'mensagem ilegível'}`); fall(fail('parou')); };
  return { ask: (op, data, move = [], step) => new Promise((ok, no) => { if (over) return no(fail('cancelada')); wait.push({ ok, no, step }); w.postMessage({ op, ...data }, move); }), stop: () => { over = true; w.terminate(); fall(fail('cancelada')); } };
}

const AHEAD = 4;                                            // trechos abertos por vez: mais que isso só ocupa memória
/** O que quem ficou livre faz agora: { s, i } do trecho mais antigo de uma rede que ele já abriu; se não há, o mais antigo que pode abrir. spans: { s, todo: redes que faltam começar }; has: as redes dele; may: se pode abrir a rede i. */
export function pick(spans, has, may = () => true) {
  for (const { s, todo } of spans) for (const i of todo) if (has.has(i)) return { s, i };
  for (const { s, todo } of spans) for (const i of todo) if (may(i)) return { s, i };
  return null;
}
// Reparte trechos, redes e medidas numa fila só: núcleo rápido pega mais, e ninguém espera o mais lento. Devolve o que listen (ear.js) recebe pronto em got.
// first: quantos trechos já vieram prontos de outra vez; save(trecho, faixas): guarda cada um que fica pronto. far(trecho): quem separa é outro, e entrega as faixas de cada um; aqui só se mede.
export function separate({ ear, team, count, names, mix, open, step, first = 0, save, far }) {
  return new Promise((ok, no) => {
    const got = { beat: null, bands: {}, tones: {}, peaks: {}, deeps: {} }, spans = [], has = new Map(team.map(w => [w, new Set()])), idle = new Set();
    const own = async (w, i) => { if (!has.get(w).has(i)) { has.get(w).add(i); await open(w, i); } };
    const may = (w, i) => has.get(w).size < 2 || ![...has.values()].some(h => h.has(i));      // duas redes por trabalhador bastam para ninguém parar, e cada uma ocupa 10 MB; a que ninguém abriu, alguém tem de abrir
    const gauge = async (w, { pcm, ...x }) => { (got[x.kind][x.key] ??= []).push({ from: x.from, ...await w.ask('measure', { pcm, ...x }, [pcm.buffer]) }); };
    const extra = [async w => { got.beat = await w.ask('beat', { mix }); }];
    let given = first, pouring = false;
    for (let s = 0; s < first; s++) { spans.push({ s, todo: [], outs: [], miss: names.length }); extra.push(async w => { for (const x of await ear.ask('again', { s })) await gauge(w, x); }); }
    const more = () => {                                    // abre os trechos seguintes
      for (let s = spans.length; s < Math.min(count, given + AHEAD); s++) { const x = { s, todo: [], outs: [], miss: names.length }; spans.push(x); ear.ask('piece', { s }).then(mag => { x.mag = mag; x.todo = names.map((_, i) => i); feed(); }).catch(no); }
    };
    const pour = async () => {                              // soma na ordem os trechos que já passaram por todas as redes
      if (pouring) return;
      pouring = true;
      while (spans[given]?.miss === 0) {
        const { s, outs } = spans[given];
        spans[given].outs = spans[given].mag = null;
        for (const x of await ear.ask('give', { s, outs }, outs.map(o => o.buffer))) extra.push(w => gauge(w, x));
        if (save) await save(s, await ear.ask('part', { s }));
        given++; step(given / count); more(); feed();
      }
      pouring = false; feed();
    };
    const net = async (w, { s, i }) => {
      const x = spans[s];
      x.todo.splice(x.todo.indexOf(i), 1);
      await own(w, i);
      x.outs[i] = await w.ask('run', { name: names[i], mag: x.mag });
      x.miss--; pour().catch(no);
    };
    const work = (w, task) => { idle.delete(w); task(w).then(() => { idle.add(w); feed(); }).catch(no); };
    const feed = () => {
      const room = from.busy() ? 1 : team.length;            // com música na esteira, um só: os núcleos rápidos ficam para o jogo
      for (const w of [...idle]) {
        if (team.length - idle.size >= room) return;
        const task = extra.shift(), at = task ? null : pick(spans, has.get(w), i => may(w, i));
        if (task) work(w, task); else if (at) work(w, w => net(w, at));
      }
      if (given < count || pouring || idle.size < team.length) return;
      for (const all of [got.bands, got.tones, got.peaks, got.deeps]) for (const list of Object.values(all)) list.sort((x, y) => x.from - y.from);
      ok(got);
    };
    if (far) {
      for (const w of team) idle.add(w);
      feed();
      (async () => { while (given < count) { const s = given, part = await far(s); for (const x of await ear.ask('next', { s, part }, [part.buffer])) extra.push(w => gauge(w, x)); given++; step(given / count); feed(); } })().catch(no);
      return;
    }
    team.forEach((w, i) => work(w, () => own(w, i % names.length)));
    more();
  });
}

const WINDOW = 30;                                          // segundos de faixa guardada que se medem por vez: repartir a música toda de uma vez dobraria a memória
// O mesmo got de separate, tirado de faixas que já estavam separadas
async function remeasure(ear, team, mix) {
  const got = { beat: null, bands: {}, tones: {}, peaks: {}, deeps: {} }, jobs = [async w => { got.beat = await w.ask('beat', { mix }); }];
  let at = 0;
  await Promise.all(team.map(async (w, i) => {
    while (!i || !from.busy()) {
      if (jobs.length) { await jobs.shift()(w); continue; }
      if (at >= mix.length) return;
      const was = at, upto = at += WINDOW * 22050;
      for (const { pcm, ...x } of await ear.ask('cut', { was, upto: upto >= mix.length ? Infinity : upto })) jobs.push(async w => { (got[x.kind][x.key] ??= []).push({ from: x.from, ...await w.ask('measure', { pcm, ...x }, [pcm.buffer]) }); });
    }
  }));
  for (const all of [got.bands, got.tones, got.peaks, got.deeps]) for (const list of Object.values(all)) list.sort((x, y) => x.from - y.from);
  return got;
}

/**
 * sound: { mix (mono, 22050 Hz), left, right (44100 Hz) }: passam a ser daqui. want: instrumentos. step(de 0 a 1, texto do que está fazendo).
 * was: os acordes guardados, como em listen (ear.js), para não perder o que a pessoa corrigiu.
 * give(instrumento, faixa): recebe o som separado, em mono a 22050 Hz, de cada um que toca, pedido ou não (lift.js).
 * kept: { instrumento: faixa } de outra vez, já no lugar: aí não se baixa nem se separa nada, e give não é chamado. held e by: como em listen.
 * half: { done: [trechos prontos, de outra vez], save(trecho, faixas) }: continua de onde parou, com as mesmas notas.
 * motor: { has(rede), begin(left, right, redes): se serve, split(trecho em que começa), far(trecho) }: o separador nativo do Android, com as mesmas notas; com ele, erro 'motor'.
 * Devolve { charts: { instrumento: notas, ou null se quase não toca }, names: as faixas desta separação, quiet: as que quase não tocam }. Erros com .code: 'rede' (não deu para baixar), 'parou' (faltou memória, ou um trabalhador caiu), 'velho' (não roda aqui), 'muda', 'cancelada'.
 */
export async function hearBand({ mix, left, right }, want, lead, step = () => {}, signal, was, give, kept = null, held = null, by = null, half = null, motor = null) {
  if (signal?.aborted) throw fail('cancelada');
  if (!kept && !able()) throw fail('velho');
  const crew = [], stop = () => crew.forEach(w => w.stop()), names = kept ? Object.keys(kept) : want.includes('teclado') ? [...NETS, 'teclado'] : NETS;
  signal?.addEventListener('abort', stop);
  try {
    const start = performance.now();
    let module, files, got;
    if (!kept) try {
      const list = await fetch(new URL('redes.json', HOME), { signal }).then(r => (r.ok ? r.json() : Promise.reject(fail('rede')))), total = names.reduce((n, k) => n + list[k].size, 0);
      let sum = 0;
      const got = (n, far) => { sum += n; step(0.15 * sum / total, far ? `Baixando o separador de instrumentos (${Math.round(total / 1e6)} MB, só na primeira vez)` : ''); };
      const code = await fetch(new URL(WebAssembly.validate(new Uint8Array(FAST)) ? 'rapido.wasm' : 'motor.wasm', HOME), { signal }).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(fail('rede'))));
      [module, ...files] = await Promise.all([WebAssembly.compile(code), ...names.map(k => (motor?.has(k) ? got(list[k].size) : fetchNet(k, list[k], got, signal)))]);
      if (motor && !await motor.begin(left, right, names)) { motor = null; files = await Promise.all(names.map((k, i) => files[i] ?? fetchNet(k, list[k], () => {}, signal))); }
    } catch (e) { if (!signal?.aborted) console.warn(`separador, baixar: ${e.stack}`); throw fail(signal?.aborted ? 'cancelada' : typeof e.code === 'string' ? e.code : 'rede'); }
    const lap = (t => k => { const now = performance.now(); took[k] = Math.round((now - t) / 100) / 10; t = now; })(start);
    lap('redes');
    const cores = navigator.hardwareConcurrency || 2, mem = navigator.deviceMemory, n = from.crew || (cores < 2 ? 1 : cores < 4 || mem < 4 ? 2 : mem ? 4 : 3);      // sem saber da memória (Safari, Firefox), um a menos
    const ear = worker(), team = Array.from({ length: n }, worker);
    crew.push(ear, ...team);
    if (signal?.aborted) throw fail('cancelada');
    if (kept) { step(0.1, 'Abrindo o que já foi separado'); await ear.ask('kept', { stems: kept, want }, Object.values(kept).map(v => v.buffer)); got = await remeasure(ear, team, mix); }
    else {
      const length = left.length, old = (half?.done ?? []).map(p => p.buffer);
      if (motor) left = right = files = null;
      const count = await ear.ask('sound', { ...(motor ? { length } : { module, left, right }), names, want, done: half?.done }, motor ? old : [left.buffer, right.buffer, ...old]), first = Math.min(count, half?.done.length ?? 0);
      motor?.split(first);
      got = await separate({ ear, team, count, names, mix, open: (w, i) => w.ask('net', { module, name: names[i], file: files[i] }), step: v => step(0.15 + 0.7 * v, 'Separando os instrumentos'), first, save: half?.save, far: motor?.far });
    }
    team.forEach(w => w.stop());
    lap('separar');
    const { charts, quiet } = await ear.ask('hear', { mix, lead, was, got, held, by }, [mix.buffer], v => step(0.85 + 0.1 * v, 'Escrevendo as notas'));
    if (give && !kept) for (const [i, k] of names.entries()) if (!quiet.includes(k)) {
      step(0.95 + 0.05 * i / names.length, 'Guardando cada instrumento');
      await give(k, await ear.ask('stem', { name: k })); if (signal?.aborted) throw fail('cancelada'); }
    lap('notas');
    step(1, 'Escrevendo as notas');
    return { charts, names, quiet };
  } finally { signal?.removeEventListener('abort', stop); stop(); }
}
