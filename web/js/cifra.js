// Acordes tirados das faixas separadas: a guitarra diz o tipo, o baixo diz a raiz, e quando a guitarra sola quem manda é o baixo.
// Voz e bateria não entram na conta. A troca pode cair no contratempo: vale a hora em que os instrumentos trocam.
// É só de quem separa a banda (ear.js); o gerador antigo usa harmony.js. Banco de provas: tools/pipeline/cifra_bench.py.
import { frames } from './harmony.js';
import { FINE, LOW, SPAN, TONES } from './riff.js';
import { RATE } from './transcribe.js';

/** Número de quem achou os acordes, guardado com eles: as notas sem ele têm os do gerador antigo, e o Estúdio oferece acertar. */
export const CIFRA = 1;
const NAME = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], S = 24, FPS = RATE / SPAN;      // S: doze raízes, maior (ou só quinta) e menor
// O que se ouve de cada nota acima da raiz, já com os harmônicos, em acorde maior ou de quinta e em acorde menor
const LOOK = [[1, 0.1, 0.6, 0.1, 0.62, 0.15, 0.12, 1, 0.13, 0.22, 0.2, 0.42], [0.92, 0.08, 0.45, 0.6, 0.33, 0.24, 0.1, 1, 0.1, 0.07, 0.5, 0.3]].map(flat);
const BASS = 1.1, GUITAR = 1.3, SOLO = 0.25;                // peso de cada faixa, e quanto sobra da guitarra no solo
const TURN = [1.7, 2, 1.7, 2];                              // custo de trocar em cada semicolcheia da batida
const BRIEF = 6, NEAR = 4;                                  // em semicolcheias: trecho que pode ser só nota de passagem do baixo, e até onde a troca pode andar
const LATE = 0.35;                                          // entre um acorde e outro, sem prova de nenhum, ainda vale o de antes
const MINOR = 0.13, DIRT = 0.12, BARE = 0.36, FEW = 0.1;    // terça menor que basta; chiado de guitarra com distorção, ou terça maior fraca demais; e a parte de menores abaixo da qual a música é só de quintas (metade do chiado, se der mais)

function flat(v) {                                          // sem a média e com tamanho 1: o chiado, igual em todas as notas, some
  const m = v.reduce((a, x) => a + x, 0) / v.length, w = v.map(x => x - m), size = Math.hypot(...w) || 1;
  return w.map(x => x / size);
}
const tie = (c, i) => { let v = 0; for (let j = 0; j < 12; j++) v += c[(i + j) % 12] * LOOK[i < 12 ? 0 : 1][j]; return v; };      // quanto as doze notas c parecem o acorde i

/** O baixo a cada 23 ms, por autocorrelação: loud, a força, e tall, a altura em semitons com fração (0: sem altura). from, to e at (par): só esses quadros, com pcm da amostra at em diante. */
export function pitches(pcm, fft, from = 0, to = Math.floor((pcm.length >> 1) / (SPAN / 2)), at = 0) {
  const size = 1024, hop = SPAN / 2, rate = RATE / 2, half = Float32Array.from({ length: pcm.length >> 1 }, (_, i) => (pcm[2 * i] + pcm[2 * i + 1]) / 2), n = to - from, loud = new Float64Array(n), tall = new Float64Array(n);
  const re = new Float64Array(size * 2), im = new Float64Array(size * 2), win = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / size)), least = Math.floor(rate / 260), most = Math.floor(rate / 30);
  const wide = Float64Array.from({ length: most + 2 }, (_, k) => { let v = 0; for (let i = 0; i + k < size; i++) v += win[i] * win[i + k]; return v; }), r = k => re[k] / wide[k] * wide[0] / (re[0] + 1e-12);
  for (let t = 0; t < n; t++) {
    const a = (from + t) * hop - size / 2 - at / 2;
    let v = 0;
    for (let i = 0; i < size; i++) v += (half[a + i] || 0) ** 2 * win[i];
    if (!(loud[t] = Math.sqrt(v))) continue;
    re.fill(0); im.fill(0);
    for (let i = 0; i < size; i++) re[i] = (half[a + i] || 0) * win[i];
    fft(re, im);
    for (let k = 0; k < size * 2; k++) { re[k] = re[k] * re[k] + im[k] * im[k]; im[k] = 0; }
    fft(re, im);
    let best = 0;
    for (let k = least; k <= most; k++) best = Math.max(best, r(k));
    if (best < 0.6) continue;
    for (let k = least; k <= most; k++) if (r(k) >= best * 0.9 && r(k) >= r(k - 1) && r(k) >= r(k + 1)) {
      const x = r(k - 1), y = r(k + 1), top = k + (x - y) / (2 * (x - 2 * r(k) + y) || 1);
      tall[t] = 69 + 12 * Math.log2(rate / top / 440);
      break;
    }
  }
  return { loud, tall };
}
/** Nota do baixo em cada quadro de pitches: de 0 a 11, -1 onde ele não soa ou não tem altura. tune: afinação da gravação, em semitons. */
function bassline({ loud, tall }, tune) {
  const top = Float64Array.from(loud).sort()[Math.floor(loud.length * 0.9)];
  return Int8Array.from(tall, (v, t) => (v && loud[t] > 0.15 * top ? (Math.round(v - tune) + 120) % 12 : -1));
}

/** guitar, bass: faixas mono a 22050 Hz; T: tones() da guitarra; ms: instante de cada batida no arquivo; solo[b]: a guitarra sola na batida b; found e deeps: frames(guitar) e pitches(bass), se já estão medidos. -> só as trocas, [[ms, nome]]. */
export function cifra({ guitar, bass, T, fft, found = frames(guitar), deeps = pitches(bass, fft) }, ms, solo) {
  const { n, peaks } = found, cells = (ms.length - 1) * 4, semis = peaks.map(([, k]) => 12 * Math.log2(k * RATE / 8192 / 440) + 69), all = new Float64Array(n * 12);
  let up = 0, side = 0;
  peaks.forEach(([, , m], i) => { const a = 2 * Math.PI * semis[i]; up += m * Math.cos(a); side += m * Math.sin(a); });
  const tune = Math.atan2(side, up) / (2 * Math.PI), low = bassline(deeps, tune);
  peaks.forEach(([t, , m], i) => { const s = semis[i] - tune, note = Math.round(s), off = Math.abs(s - note); if (off <= 0.35) all[t * 12 + note % 12] += m * (1 - off); });
  // Casas de uma semicolcheia: as notas da guitarra e a parte do tempo em que o baixo toca cada nota
  const at = q => { const b = Math.min(ms.length - 2, q >> 2); return ms[b] + (ms[b + 1] - ms[b]) * (q - b * 4) / 4; }, frame = q => Math.max(0, Math.round(at(q) * FPS / 1000));
  const heard = [], deep = [], force = new Float64Array(cells);
  for (let q = 0; q < cells; q++) {
    const h = new Float64Array(12), d = new Float64Array(12), a = Math.min(n - 1, at(q) * RATE / 2048000), z = Math.min(n, at(q + 1) * RATE / 2048000), from = frame(q), to = Math.min(low.length, frame(q + 1));
    for (let t = Math.floor(a); t < z; t++) { const part = (Math.min(z, t + 1) - Math.max(a, t)) / (z - a); for (let i = 0; i < 12; i++) h[i] += all[t * 12 + i] * part; }
    for (let t = from; t < to; t++) if (low[t] >= 0) d[low[t]] += 1 / (to - from);
    heard.push(h); deep.push(d); force[q] = Math.hypot(...h);
  }
  const usual = Float64Array.from(force).sort()[Math.floor(cells * 0.6)] || 1, clean = heard.map(h => flat([...h])), full = q => Math.min(1, force[q] / usual);
  // Caminho mais provável: trocar custa
  const best = new Float64Array(S), back = new Int8Array(cells * S), way = new Int8Array(cells);
  for (let q = 0; q < cells; q++) {
    const w = GUITAR * full(q) * (solo[q >> 2] ? SOLO : 1);
    let top = 0;
    for (let i = 1; i < S; i++) if (best[i] > best[top]) top = i;
    const jump = best[top] - TURN[q & 3];
    for (let i = 0; i < S; i++) { const stay = best[i] >= jump; back[q * S + i] = stay ? i : top; best[i] = (stay ? best[i] : jump) + w * tie(clean[q], i) + BASS * deep[q][i % 12]; }
  }
  for (let q = cells - 1, i = best.indexOf(Math.max(...best)); q >= 0; q--) { way[q] = i; i = back[q * S + i]; }
  // Trechos [casa, acorde, quadro]. O curto que só o baixo pede, com a guitarra no vizinho, é nota de passagem
  const list = [], end = k => list[k + 1]?.[0] ?? cells, strum = (i, a, z) => { let v = 0; for (let q = a; q < z; q++) v += tie(clean[q], i) * full(q); return v; };
  for (let q = 0; q < cells; q++) if ((force[q] > 0.1 * usual || deep[q].some(v => v)) && list[list.length - 1]?.[1] !== way[q]) list.push([q, way[q]]);
  for (let k = 1; k < list.length - 1; k++) {
    const [q, i] = list[k], z = end(k), was = list[k - 1][1], next = list[k + 1][1], a = strum(was, q, z), b = strum(next, q, z);
    if (z - q > BRIEF || Math.max(a, b) <= strum(i, q, z)) continue;
    if (was === next) list.splice(k, 2); else { if (b > a) list[k + 1][0] = q; list.splice(k, 1); }
    k = Math.max(0, k - 2);
  }
  // A hora da troca, com a janela curta de T: o quadro em que o acorde novo passa a explicar melhor o som, de preferência numa colcheia
  const row = new Float64Array(12), proof = (t, i) => 0.8 * tie(row, i) + (low[t] === i % 12 ? 1.6 : 0);
  for (let k = 1; k < list.length; k++) {
    const [q, i] = list[k], was = list[k - 1][1], a = Math.max(list[k - 1][0] + 1, q - NEAR), z = Math.min(end(k) - 1, q + NEAR), len = Math.max(1, frame(q + 1) - frame(q)), lead = solo[q >> 2] ? SOLO : 1;
    let sum = 0, most = -Infinity;                          // sum: quanto o acorde de antes ganha do novo até aqui
    for (let t = frame(a), c = a, last = Math.min(T.n, low.length, frame(z)); t <= last; t++) {
      while (c < z && frame(c + 1) <= t) c++;
      const x = (c + (t - frame(c)) / Math.max(1, frame(c + 1) - frame(c))) / 2, v = sum / len - 2 * Math.abs(x - Math.round(x));
      if (v > most) { most = v; list[k][2] = t; }
      if (t === last) break;
      row.fill(0);
      for (let j = 9; j < Math.min(TONES, 150); j++) row[(LOW + Math.round(j / FINE)) % 12] += Math.max(0, T.all[t * TONES + j] - 0.3);
      row.set(flat([...row]).map(v => v * lead));
      sum += proof(t, was) - proof(t, i) + LATE;
    }
  }
  // O tipo, por todas as vezes que o acorde volta. A terça menor não vem dos harmônicos; a maior vem, e com distorção não se distingue:
  // se quase não há acorde menor na música, é música de quintas, e terça nenhuma se inventa
  const pools = Array.from({ length: S }, () => new Float64Array(12)), long = new Float64Array(S), out = [];
  let hiss = 0, peak = 0, minor = 0, total = 0, major = 0;
  list.forEach(([q, i], k) => { for (let c = q + 1; c < end(k) - 1; c++) if (!solo[c >> 2]) { long[i]++; for (let j = 0; j < 12; j++) pools[i][j] += heard[c][(i + j) % 12]; } });
  const kinds = pools.map((v, i) => {
    const w = [...v].sort((a, b) => a - b), own = Math.max(v[0], v[7]) - w[3], third = v[3] - w[3], m = i >= 12 && third > MINOR * own && third > 0.55 * (v[4] - w[3]);
    hiss += w[2]; peak += w[11]; total += long[i]; if (m) minor += long[i]; else if (own > 0) major += long[i] * (v[4] - w[3]) / own;
    return m ? 'm' : '';
  }), dirt = peak ? hiss / peak : 1, bare = (dirt > DIRT || major < BARE * (total - minor)) && minor <= Math.max(FEW, dirt / 2) * total;
  for (const [q, i, t] of list) { const name = NAME[i % 12] + (bare ? '5' : kinds[i]); if (out[out.length - 1]?.[1] !== name) out.push([Math.round(t === undefined ? at(q) : t * 1000 / FPS), name]); }
  return out;
}

/**
 * Leva para a lista nova o que a pessoa corrigiu na antiga. was: { chords, mended (hora de cada acorde corrigido) }; made: o que o jogo tinha
 * achado sozinho, para listas de antes de haver mended: nome diferente na mesma hora é correção. -> { chords, mended }.
 */
export function keep(list, { chords, mended = [] }, made = []) {
  const out = list.map(x => [...x]), marks = [], found = new Map(made), last = (l, k) => l[k + 1]?.[0] ?? 1e9;
  chords.forEach(([t, name], i) => {
    if (!mended.includes(t) && (found.get(t) ?? name) === name) return;
    let k = -1, most = 0;                                   // o trecho novo que mais tempo divide com o dela
    const end = last(chords, i);
    out.forEach(([a], j) => { const v = Math.min(end, last(out, j)) - Math.max(t, a); if (v > most) { most = v; k = j; } });
    if (k < 0) return;
    const [a, old] = out[k], z = last(out, k);
    if (most > 0.6 * (Math.min(z, Math.max(end, a + 1e5)) - a)) { out[k][1] = name; marks.push(a); return; }
    out.splice(k + (t > a), t > a ? 0 : 1, [Math.max(t, a), name], ...z - end > 200 && end > a ? [[end, old]] : []);      // ela pôs um acorde no meio de um trecho: o resto dele continua
    marks.push(Math.max(t, a));
  });
  return { chords: out, mended: marks };
}
