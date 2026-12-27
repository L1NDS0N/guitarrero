// Som -> notas de cada instrumento: baixa as redes que separam a banda (uma vez só), reparte o trabalho entre os núcleos e chama ear.js.
// Tudo no aparelho: a música não sai daqui. O Android abre este mesmo arquivo numa página invisível (android/ouvido/).
export const PARTS = { guitarra: 'Guitarra', baixo: 'Baixo', bateria: 'Bateria', teclado: 'Teclado', voz: 'Voz' };
/** O que a página do Android troca: endereço do trabalhador, a gaveta do navegador e quantos trabalhadores. */
export const from = { worker: null, box: true, crew: 0 };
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
    all.set(value, n); n += value.length; got(value.length, true);
  }
  if (n !== size || !await good(all.buffer)) throw fail('rede');
  await box?.put(url, new Response(all)).catch(() => {});   // sem espaço: baixa de novo da próxima vez
  return all.buffer;
}

function worker() {                                         // um trabalhador; ask() espera a resposta de cada pedido, na ordem
  const w = from.worker ? new Worker(from.worker, { type: 'module' }) : new Worker(new URL('./band-worker.js', import.meta.url), { type: 'module' }), wait = [];
  const fall = e => { for (const x of wait.splice(0)) x.no(e); };
  w.onmessage = ({ data }) => { if (data.v !== undefined) return wait[0]?.step?.(data.v); const x = wait.shift(); if (data.error) x.no(fail(data.error)); else x.ok(data.out); };
  w.onerror = w.onmessageerror = e => { e.preventDefault?.(); console.warn(`separador: ${e.message ?? 'mensagem ilegível'}`); fall(fail('rede')); };
  return { ask: (op, data, move = [], step) => new Promise((ok, no) => { wait.push({ ok, no, step }); w.postMessage({ op, ...data }, move); }), stop: () => { w.terminate(); fall(fail('cancelada')); } };
}

/**
 * sound: { mix (mono, 22050 Hz), left, right (44100 Hz) }: passam a ser daqui. want: instrumentos. step(de 0 a 1, texto do que está fazendo).
 * was: os acordes guardados, como em listen (ear.js), para não perder o que a pessoa corrigiu.
 * give(instrumento, faixa): recebe o som separado, em mono a 22050 Hz, de cada um que ganhou notas (lift.js).
 * Devolve { instrumento: notas, ou null se quase não toca }. Erros com .code: 'rede' (não deu para baixar ou rodar), 'muda', 'cancelada'.
 */
export async function hearBand({ mix, left, right }, want, lead, step = () => {}, signal, was, give) {
  if (signal?.aborted) throw fail('cancelada');
  if (!able()) throw fail('rede');
  const crew = [], stop = () => crew.forEach(w => w.stop()), names = want.includes('teclado') ? [...NETS, 'teclado'] : NETS;
  signal?.addEventListener('abort', stop);
  try {
    let module, files;
    try {
      const list = await fetch(new URL('redes.json', HOME), { signal }).then(r => (r.ok ? r.json() : Promise.reject(fail('rede')))), total = names.reduce((n, k) => n + list[k].size, 0);
      let sum = 0;
      const got = (n, far) => { sum += n; step(0.15 * sum / total, far ? `Baixando o separador de instrumentos (${Math.round(total / 1e6)} MB, só na primeira vez)` : ''); };
      const code = await fetch(new URL(WebAssembly.validate(new Uint8Array(FAST)) ? 'rapido.wasm' : 'motor.wasm', HOME), { signal }).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(fail('rede'))));
      [module, ...files] = await Promise.all([WebAssembly.compile(code), ...names.map(k => fetchNet(k, list[k], got, signal))]);
    } catch (e) { if (!signal?.aborted) console.warn(`separador, baixar: ${e.stack}`); throw fail(signal?.aborted ? 'cancelada' : typeof e.code === 'string' ? e.code : 'rede'); }
    const cores = navigator.hardwareConcurrency || 2, n = Math.min(from.crew || (cores >= 4 && (navigator.deviceMemory ?? 8) >= 4 ? 4 : cores >= 2 ? 2 : 1), names.length);
    const ear = worker(), team = Array.from({ length: n }, worker), of = names.map((_, i) => team[i % n]);
    crew.push(ear, ...team);
    if (signal?.aborted) throw fail('cancelada');
    await Promise.all(names.map((name, i) => of[i].ask('net', { module, name, file: files[i] }, [files[i]])));
    const count = await ear.ask('sound', { module, left, right, names }, [left.buffer, right.buffer]);
    let next = ear.ask('piece', { s: 0 });
    for (let s = 0; s < count; s++) {
      const mag = await next;
      next = s + 1 < count ? ear.ask('piece', { s: s + 1 }) : null;
      next?.catch(() => {});                                // quem responde é o await da próxima volta
      const outs = await Promise.all(names.map((name, i) => of[i].ask('run', { name, mag })));
      await ear.ask('give', { s, outs }, outs.map(o => o.buffer));
      step(0.15 + 0.7 * (s + 1) / count, 'Separando os instrumentos');
    }
    team.forEach(w => w.stop());
    const charts = await ear.ask('hear', { mix, want, lead, was }, [mix.buffer], v => step(0.85 + 0.14 * v, 'Escrevendo as notas'));
    if (give) for (const k of want) if (charts[k]) { await give(k, await ear.ask('stem', { name: k })); if (signal?.aborted) throw fail('cancelada'); }
    step(1, 'Escrevendo as notas');
    return charts;
  } finally { signal?.removeEventListener('abort', stop); stop(); }
}
