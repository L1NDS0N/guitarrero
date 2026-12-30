// O instrumento escolhido toca mais alto: a faixa separada dele, guardada em Opus, é somada por cima da gravação inteira.
// As contas são as de Lift.java, conferidas por tests/lift_test.mjs. Quem toca é sound.js; quem guarda, studio.js.
import { RATE } from './transcribe.js';

/** Quanto o instrumento sobe na partida, e com o fogo azul aceso. Mudou aqui, mude em Lift.java. */
export const PLAY = 0.25, BLUE = 0.60;
/** No erro (#185): a faixa é subtraída, e o instrumento some da gravação; o resto da música fica em REST. Sem a faixa, baixa tudo junto, até ALONE. */
export const GONE = -1, REST = 0.70, ALONE = 0.45;
const BITS = 32000, FULL = 48000;                           // Opus: bits por segundo (medidos na #166: as notas saem iguais em 98%, com um terço a menos de espaço) e taxa em que ele trabalha

/* ------------------------------------------------ soma */

const LEAST = 0.89, KNEE = 0.9;                             // a música desce no máximo 1 dB para caber; acima do joelho, o som dobra em vez de ser cortado
/** Quanto baixar a soma para ela caber: picos da gravação e da faixa. */
export const room = (mix, stem) => Math.max(LEAST, Math.min(1, 1 / Math.max(1e-9, mix + BLUE * stem)));
export const soft = x => { const a = Math.abs(x); return a <= KNEE ? x : Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE))); };
export const peak = d => { let m = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > m) m = a; } return m; };

/* ------------------------------------------------ encaixe */

const REACH = 0.15, SPAN = 2, FAR = 8;                      // segundos que se procura para cada lado; segundos de cada trecho; amostras em que os trechos podem discordar
// Onde b, a partir de at, melhor se encaixa em a: [desvio, quanto de b há em a]. Procura de from a to
function best(a, b, at, n, from, to) {
  let top = -Infinity, k = 0, size = 0;
  const dot = d => { let s = 0; for (let i = Math.max(0, d - at); i < n && at + i - d < a.length; i++) s += a[at + i - d] * b[at + i]; return s; };
  for (let d = from; d <= to; d++) { const s = dot(d); if (s > top) { top = s; k = d; } }
  for (let i = 0; i < n; i++) size += b[at + i] ** 2;
  const l = dot(k - 1), r = dot(k + 1), bend = l - 2 * top + r;
  return [k + (bend < 0 ? (l - r) / bend / 2 : 0), top / size];
}
// Tira o grave, que se parece com ele mesmo em qualquer lugar; by junta amostras, para a primeira procura
function sharp(x, by) { const o = new Float64Array(Math.floor(x.length / by)); let was = 0; for (let i = 0; i < o.length; i++) { let s = 0; for (let k = 0; k < by; k++) s += x[i * by + k]; o[i] = s - was; was = s; } return o; }
/**
 * Quantas amostras a faixa está depois da gravação (as duas em mono, a RATE), medido no trecho mais forte de cada terço da música. null: a faixa não é
 * desta gravação, ou os terços não concordam, e somar daria eco.
 */
export function fit(mix, stem) {
  const STEP = 4, n = Math.min(mix.length, stem.length), span = SPAN * RATE, third = Math.floor(n / 3), reach = Math.ceil(REACH * RATE / STEP), a4 = sharp(mix, STEP), b4 = sharp(stem, STEP), a = sharp(mix, 1), b = sharp(stem, 1), got = [];
  const loud = at => { let s = 0; for (let i = at; i < at + span; i += 3) s += stem[i] ** 2; return s; };
  let most = 0;
  const spots = [0, 1, 2].map(k => { let top = 0, at = -1; for (let i = k * third; i + span <= Math.min(n, (k + 1) * third); i += RATE >> 1) { const s = loud(i); if (s > top) { top = s; at = i; } } most = Math.max(most, top); return [at, top]; });
  for (const [at, power] of spots) if (at >= 0 && power > most / 100) {
    const [d] = best(a4, b4, Math.floor(at / STEP), Math.floor(span / STEP), -reach, reach), near = Math.round(d * STEP);
    got.push(best(a, b, at, span, near - 8, near + 8));
  }
  const good = got.filter(([, share]) => share > 0.5).map(([d]) => d).sort((x, y) => x - y);
  if (!good.length || good.length < got.length || good.at(-1) - good[0] > FAR) return null;
  return good[good.length >> 1];
}

/* ------------------------------------------------ guardar */

const wait = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('o Opus não respondeu')), ms); })]).finally(() => clearTimeout(t)); };
const CRC = Uint32Array.from({ length: 256 }, (_, i) => { let c = i << 24; for (let k = 0; k < 8; k++) c = c << 1 ^ (c < 0 ? 0x04c11db7 : 0); return c; });
/** Pacotes de Opus de 20 ms num arquivo .ogg. skip: amostras do começo a jogar fora; total: quantas são de verdade, a 48000 Hz. */
export function ogg(packets, skip, total) {
  const out = [], text = s => [...s].map(c => c.charCodeAt(0)), tags = text('guitarrero');
  let seq = 0;
  const page = (list, flags, grain) => {
    const laces = list.flatMap(p => [...Array(Math.floor(p.length / 255)).fill(255), p.length % 255]), b = new Uint8Array(27 + laces.length + list.reduce((n, p) => n + p.length, 0)), v = new DataView(b.buffer);
    b.set(text('OggS')); b[5] = flags;
    v.setUint32(6, grain % 2 ** 32, true); v.setUint32(10, grain / 2 ** 32, true); v.setUint32(14, 0x67746172, true); v.setUint32(18, seq++, true);
    b[26] = laces.length; b.set(laces, 27);
    let at = 27 + laces.length, c = 0;
    for (const p of list) { b.set(p, at); at += p.length; }
    for (const x of b) c = c << 8 ^ CRC[c >>> 24 ^ x];
    v.setUint32(22, c, true);
    out.push(b);
  };
  const head = new Uint8Array(19), h = new DataView(head.buffer);
  head.set(text('OpusHead')); head[8] = 1; head[9] = 1; h.setUint16(10, skip, true); h.setUint32(12, RATE, true);
  page([head], 2, 0);
  page([Uint8Array.from([...text('OpusTags'), tags.length, 0, 0, 0, ...tags, 0, 0, 0, 0])], 0, 0);
  for (let i = 0, list = [], laces = 0; i < packets.length; i++) {
    list.push(packets[i]); laces += Math.floor(packets[i].length / 255) + 1;
    const last = i === packets.length - 1;
    if (last || list.length === 50 || laces + Math.floor(packets[i + 1].length / 255) + 1 > 255) { page(list, last ? 4 : 0, last ? skip + total : (i + 1) * 960); list = []; laces = 0; }
  }
  return new Blob(out, { type: 'audio/ogg' });
}
const UP = 320, DOWN = 147, TAPS = 16;                      // 22050 -> 48000
const WAVE = Array.from({ length: UP }, (_, f) => { const w = Float32Array.from({ length: TAPS }, (_, k) => { const x = k - TAPS / 2 + 1 - f / UP; return (x ? Math.sin(Math.PI * x) / (Math.PI * x) : 1) * Math.cos(Math.PI * x / (TAPS + 1)) ** 2; }), s = w.reduce((a, b) => a + b, 0); return w.map(v => v / s); });
/** n amostras a 48000 Hz a partir da amostra from. */
export function raise(pcm, from, n) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = (from + i) * DOWN, k = Math.floor(p / UP) - TAPS / 2 + 1, w = WAVE[p % UP]; let s = 0; for (let j = 0; j < TAPS; j++) s += (pcm[k + j] ?? 0) * w[j]; out[i] = s; }
  return out;
}
async function opus(pcm) {
  const how = { codec: 'opus', sampleRate: FULL, numberOfChannels: 1, bitrate: BITS };
  if (typeof AudioEncoder !== 'function' || !(await AudioEncoder.isConfigSupported(how)).supported) return null;
  const packets = [], total = Math.floor(pcm.length * UP / DOWN), CHUNK = FULL / 2;
  let skip = 312, bad = null;
  const enc = new AudioEncoder({
    output: (c, meta) => { const d = meta?.decoderConfig?.description; if (d) skip = new DataView(d.buffer ?? d, d.byteOffset ?? 0).getUint16(10, true); const b = new Uint8Array(c.byteLength); c.copyTo(b); packets.push(b); if (c.duration && Math.round(c.duration / 1000) !== 20) bad = new Error(`pacote de ${c.duration} us`); },
    error: e => { bad = e; },
  });
  try {
    enc.configure(how);
    for (let at = 0; at < total + FULL / 10 && !bad; at += CHUNK) {        // um resto de silêncio, para o fim da música sair inteiro
      const data = new AudioData({ format: 'f32-planar', sampleRate: FULL, numberOfFrames: CHUNK, numberOfChannels: 1, timestamp: Math.round(at / FULL * 1e6), data: raise(pcm, at, CHUNK) });
      enc.encode(data); data.close();
      if (enc.encodeQueueSize > 8) await wait(new Promise(ok => { enc.ondequeue = ok; }), 20000);
      else await null;
    }
    await wait(enc.flush(), 60000);
  } finally { if (enc.state !== 'closed') enc.close(); }
  if (bad) throw bad;
  return ogg(packets.slice(0, Math.ceil((skip + total) / 960)), skip, total);
}

// Onde o navegador não grava Opus: ADPCM de 4 bits (IMA), a RATE. Quatro bytes com o tamanho e dois passos por byte
const STEPS = Int32Array.from([7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767]), MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
const TYPE = 'audio/x-adpcm';
function ima(n, code) {                                      // code(i, passo, valor) -> os 4 bits; devolve o som que sai deles
  const out = new Float32Array(n);
  for (let i = 0, v = 0, k = 0; i < n; i++) {
    const s = STEPS[k], c = code(i, s, v), d = (s >> 3) + (c & 4 ? s : 0) + (c & 2 ? s >> 1 : 0) + (c & 1 ? s >> 2 : 0);
    v = Math.max(-32768, Math.min(32767, c & 8 ? v - d : v + d)); k = Math.max(0, Math.min(88, k + MOVE[c & 7]));
    out[i] = v / 32768;
  }
  return out;
}
export function adpcm(pcm) {
  const b = new Uint8Array(4 + Math.ceil(pcm.length / 2));
  new DataView(b.buffer).setUint32(0, pcm.length, true);
  ima(pcm.length, (i, s, v) => {
    let d = Math.max(-1, Math.min(1, pcm[i])) * 32767 - v, c = 0;
    if (d < 0) { c = 8; d = -d; }
    if (d >= s) { c |= 4; d -= s; } if (d >= s >> 1) { c |= 2; d -= s >> 1; } if (d >= s >> 2) c |= 1;
    b[4 + (i >> 1)] |= c << (i & 1) * 4;
    return c;
  });
  return new Blob([b], { type: TYPE });
}
/** A faixa guardada de volta a som, num AudioBuffer de ctx. */
export async function unpack(blob, ctx) {
  const bytes = await blob.arrayBuffer();
  if (blob.type !== TYPE) return ctx.decodeAudioData(bytes);
  const b = new Uint8Array(bytes, 4), out = ctx.createBuffer(1, new DataView(bytes).getUint32(0, true), RATE);
  out.getChannelData(0).set(ima(out.length, i => b[i >> 1] >> (i & 1) * 4 & 15));
  return out;
}
/** Som separado -> .ogg em Opus, ou null se este navegador não o grava. É o que o Android usa. */
export const press = pcm => opus(pcm).catch(e => { console.warn(`faixa em Opus: ${e.message}`); return null; });
/** Som separado e a gravação, em mono a RATE -> { blob, lag } para guardar. null: não encaixa, e a música toca como sempre. */
export async function keep(pcm, mix) {
  for (const make of [press, adpcm]) try {
    const blob = await make(pcm);
    if (!blob) continue;
    const back = await unpack(blob, new OfflineAudioContext(1, 1, RATE)), lag = fit(mix, back.getChannelData(0));
    if (lag !== null) return { blob, lag: lag / RATE };
  } catch (e) { console.warn(`faixa: ${e.message}`); }
  return null;
}
