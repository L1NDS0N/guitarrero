// Pinta fora da tela, um pedido de cada vez, para o jogo não engasgar (atelie.js).
import { paint } from './atelie.js';

let last = Promise.resolve();
onmessage = ({ data: { id, job } }) => {
  last = last.then(() => paint(job)).then(out => postMessage({ id, out }, out.map(o => o.px.buffer)), e => postMessage({ id, error: e.message }));
};
postMessage({ ready: true });
