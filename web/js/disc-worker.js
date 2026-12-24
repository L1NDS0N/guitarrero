// Nivela o volume e monta a faixa de CD fora da tela, que continua respondendo
import { cdTrack } from './disc.js';
onmessage = ({ data: { L, R, lead } }) => { const out = cdTrack(L, R, lead); postMessage(out, [out.buffer]); };
