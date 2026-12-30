// Trabalhador de band.js: ou roda redes e mede faixas ('net', 'run', 'measure', 'beat'), ou guarda o som, escreve as notas ('sound', 'piece', 'give', 'next', 'part', 'again', 'hear') e entrega a faixa de um instrumento ('stem'). Com as faixas guardadas de outra vez, 'kept' toma o lugar de 'sound', e 'cut' reparte as medidas.
import { Engine, Sound, pack, pour, spans } from './separa.js';
import { hushed, listen, measure, rhythm, share } from './ear.js';

let engine, sound, names, stems, want, ready = 0;
const all = () => Object.fromEntries(names.map((k, i) => [k, stems[i]]));
const DO = {
  net({ module, name, file }) { engine ??= new Engine(module); engine.load(name, file); },
  run({ name, mag }) { return engine.run(name, mag); },
  measure,
  beat({ mix }) { return rhythm(mix); },
  sound({ module, left, right, length, names: list, want: parts, done = [] }) {      // done: os trechos que já estavam prontos (pack), do primeiro em diante. length no lugar do som: quem separa é outro, e os trechos vêm em 'next'
    sound = left ? new Sound(module, left, right) : spans(length); names = list; want = parts; stems = names.map(() => new Float32Array((left?.length ?? length) >> 1));
    done.forEach((p, s) => { pour(p, stems, ready); ready = sound.until(s); });
    return sound.count;
  },
  part({ s }) { return pack(stems, s ? sound.until(s - 1) : 0, sound.until(s)); },
  again({ s }) { return share(all(), want, s ? sound.until(s - 1) : 0, sound.until(s)); },      // as medidas de um trecho que já estava pronto
  piece({ s }) { return sound.piece(s); },
  give({ s, outs }) {                                       // soma o trecho e devolve o que já dá para medir das faixas
    sound.give(s, outs, stems);
    const last = ready;
    return share(all(), want, last, ready = sound.until(s));
  },
  next({ s, part }) { const last = ready; pour(part, stems, last); return share(all(), want, last, ready = sound.until(s)); },      // um trecho que o motor nativo separou
  stem({ name }) { return stems[names.indexOf(name)]; },     // vai embora daqui: pede-se uma vez
  kept({ stems: list, want: parts }) { names = Object.keys(list); stems = Object.values(list); want = parts; },
  cut({ was, upto }) { return share(all(), want, was, upto); },
  hear({ mix, lead, was, got, held, by }) { sound = null; const own = all(); return { charts: listen(mix, own, want, lead, v => postMessage({ v }), was, got, held, by), quiet: hushed(mix, own) }; },
};
onmessage = ({ data }) => {
  try { const out = DO[data.op](data); postMessage({ out }, ArrayBuffer.isView(out) ? [out.buffer] : Array.isArray(out) ? out.map(x => x.pcm.buffer) : []); }
  catch (e) { if (!e.code) console.warn(`separador, ${data.op}: ${e.stack}`); postMessage({ error: e.code || (e.message === 'rede' ? 'rede' : e.message === 'memoria' || e instanceof RangeError || e instanceof WebAssembly.RuntimeError ? 'parou' : String(e)) }); }
};
