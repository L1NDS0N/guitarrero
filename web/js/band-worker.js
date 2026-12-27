// Trabalhador de band.js: ou roda redes ('net', 'run'), ou guarda o som, escreve as notas ('sound', 'piece', 'give', 'hear') e entrega a faixa de um instrumento ('stem').
import { Engine, Sound } from './separa.js';
import { listen } from './ear.js';

let engine, sound, names, stems;
const DO = {
  net({ module, name, file }) { engine ??= new Engine(module); engine.load(name, file); },
  run({ name, mag }) { return engine.run(name, mag); },
  sound({ module, left, right, names: list }) { sound = new Sound(module, left, right); names = list; stems = names.map(() => new Float32Array(left.length >> 1)); return sound.count; },
  piece({ s }) { return sound.piece(s); },
  give({ s, outs }) { sound.give(s, outs, stems); },
  stem({ name }) { return stems[names.indexOf(name)]; },     // vai embora daqui: pede-se uma vez
  hear({ mix, want, lead, was }) { sound = null; return listen(mix, Object.fromEntries(names.map((k, i) => [k, stems[i]])), want, lead, v => postMessage({ v }), was); },
};
onmessage = ({ data }) => {
  try { const out = DO[data.op](data); postMessage({ out }, out instanceof Float32Array ? [out.buffer] : []); }
  catch (e) { if (!e.code) console.warn(`separador, ${data.op}: ${e.stack}`); postMessage({ error: e.code || (['rede', 'memoria'].includes(e.message) || e instanceof RangeError || e instanceof WebAssembly.RuntimeError ? 'rede' : String(e)) }); }
};
