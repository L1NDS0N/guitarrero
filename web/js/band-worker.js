// Trabalhador de band.js: ou roda redes e mede faixas ('net', 'run', 'measure', 'beat'), ou guarda o som, escreve as notas ('sound', 'piece', 'give', 'hear') e entrega a faixa de um instrumento ('stem'). Com as faixas guardadas de outra vez, 'kept' toma o lugar de 'sound', e 'cut' reparte as medidas.
import { Engine, Sound } from './separa.js';
import { hushed, listen, measure, rhythm, share } from './ear.js';

let engine, sound, names, stems, want, ready = 0;
const all = () => Object.fromEntries(names.map((k, i) => [k, stems[i]]));
const DO = {
  net({ module, name, file }) { engine ??= new Engine(module); engine.load(name, file); },
  run({ name, mag }) { return engine.run(name, mag); },
  measure,
  beat({ mix }) { return rhythm(mix); },
  sound({ module, left, right, names: list, want: parts }) { sound = new Sound(module, left, right); names = list; want = parts; stems = names.map(() => new Float32Array(left.length >> 1)); return sound.count; },
  piece({ s }) { return sound.piece(s); },
  give({ s, outs }) {                                       // soma o trecho e devolve o que já dá para medir das faixas
    sound.give(s, outs, stems);
    const last = ready;
    return share(all(), want, last, ready = sound.until(s));
  },
  stem({ name }) { return stems[names.indexOf(name)]; },     // vai embora daqui: pede-se uma vez
  kept({ stems: list, want: parts }) { names = Object.keys(list); stems = Object.values(list); want = parts; },
  cut({ was, upto }) { return share(all(), want, was, upto); },
  hear({ mix, lead, was, got, held, by }) { sound = null; const own = all(); return { charts: listen(mix, own, want, lead, v => postMessage({ v }), was, got, held, by), quiet: hushed(mix, own) }; },
};
onmessage = ({ data }) => {
  try { const out = DO[data.op](data); postMessage({ out }, out instanceof Float32Array ? [out.buffer] : Array.isArray(out) ? out.map(x => x.pcm.buffer) : []); }
  catch (e) { if (!e.code) console.warn(`separador, ${data.op}: ${e.stack}`); postMessage({ error: e.code || (['rede', 'memoria'].includes(e.message) || e instanceof RangeError || e instanceof WebAssembly.RuntimeError ? 'rede' : String(e)) }); }
};
