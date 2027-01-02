// Imagem da câmera -> 21 pontos de uma mão, numa conta só do jogo: redes do MediaPipe Hands (Google, Apache 2.0) no motor shared/mao/mao.c.
// Cada mão tem o seu Olho, no seu trabalhador (hand-worker.js): uma não espera a outra. Achada a mão, a busca, que é o caro, para:
// cada imagem começa de onde ela estava na anterior. Sem DOM: roda no Node, nos testes.
const PALM = 0.35, NEW = 0.3, SURE = 0.5;                    // confiança para dizer que há uma palma; que é mesmo uma mão, na primeira leitura; e que o que se segue ainda é ela
const REACH = 2.6, RISE = -0.5, GRIP = 2, LIFT = -0.1;      // o quadrado da mão a partir da palma e, depois, dos próprios pontos: tamanho e quanto sobe
const BASE = [0, 1, 2, 3, 5, 6, 9, 10, 13, 14, 17, 18];     // pontos que não balançam com os dedos

const LOOK = [null, [0, 1], [0, 0.8], [-1, 1], [1, 1]];       // no braço, a mão pode estar em qualquer lugar, e menor: cada busca olha um recorte, de onde a onde na imagem e de que tamanho (#293)
const CALM = 1000, OFTEN = 250, LONG = 4000, SELDOM = 700;   // ms sem mão até a busca, que é cara, ficar mais espaçada, e de quanto em quanto; depois de mais tempo, mais ainda
/** Vale procurar a mão nesta imagem, de t? seen: a última vez que se viu a mão; tried: a última busca. */
export const search = (t, seen, tried) => t - seen <= CALM || t - tried >= (t - seen > LONG ? SELDOM : OFTEN);

const nets = new WeakMap();
function unpack(file) {
  if (nets.has(file)) return nets.get(file);
  const at = new DataView(file), n = at.getUint32(4, true);
  if (at.getUint32(0) !== 0x4d414f31) throw new Error('rede');
  const o = { nets: JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, n))), from: 8 + n };
  nets.set(file, o);
  return o;
}

class Net {
  constructor(x, file, name) {
    const { nets, from } = unpack(file), net = nets[name], put = w => {      // pesos em meia precisão -> floats
      if (!w) return 0;
      const half = x.alloc(w[1] * 2), full = x.alloc(w[1] * 4);
      if (!half || !full) throw new Error('memoria');
      new Uint16Array(x.memory.buffer, half, w[1]).set(new Uint16Array(file, from + w[0] * 2, w[1]));
      x.widen(half, full, w[1]);
      return full;
    };
    const base = x.alloc(net.room * 4), at = o => base + o * 4;
    if (!base) throw new Error('memoria');
    Object.assign(this, { x, size: net.size, input: at(net.x), out: net.out.map(e => e.map(([o, shape]) => [at(o), shape])) });
    this.steps = net.steps.map(s => {
      const [a, b] = s.x.map(at), y = at(s.y), w = s.w?.map(put);
      if (s.op === 'conv1') return () => x.conv1(a, s.n, s.ic, ...w, y, s.oc, ...s.c);
      if (s.op === 'first') return () => x.first(a, s.size, s.k, s.s, ...w, y, s.oc, ...s.c);
      if (s.op === 'block') { const e = s.e?.map(put) ?? [0, 0], d = s.d.map(put), p = s.p?.map(put) ?? [0, 0]; return () => x.block(a, s.size, s.ic, ...e, s.mc, s.k, s.s, ...d, ...p, y, s.oc, ...s.c); }
      if (s.op === 'add') { const alpha = put(s.alpha); return () => x.add(b ? a : 0, s.ac, y, s.ch, s.n, alpha); }
      if (s.op === 'mean') return () => x.mean(a, s.n, s.ch, y);
      return () => x[s.op](a, s.size, s.ch, y);              // pool e twice
    });
  }
  run() { for (const go of this.steps) go(); }
  /** Saída k, parte i: os números e quantos floats vão de um ponto ao outro (os canais ocupam múltiplos de 8). */
  read(k, i = 0) { const [p, shape] = this.out[k][i], ch = shape.at(-1), step = ch + 7 & ~7; return [new Float32Array(this.x.memory.buffer, p, shape.slice(0, -1).reduce((a, b) => a * b, 1) * step), step, shape]; }
}
const sigmoid = v => 1 / (1 + Math.exp(-v));

export class Olho {
  constructor(module, file) {
    this.x = new WebAssembly.Instance(module, {}).exports;
    this.palm = new Net(this.x, file, 'palma'); this.hand = new Net(this.x, file, 'pontos');
    this.box = null; this.room = this.looks = 0;
  }
  /** Troca a rede dos pontos por outra, mais fina ou mais leve, já aberta uma vez ou não. */
  use(name, file) { this.hand = (this.hands ??= { leve: this.hand })[name] ??= new Net(this.x, file, 'pontos'); }
  /** pic: { data, kind, w, h, planes: [[onde, passo]...], turn } como sai da câmera, ver hand-worker.js. Copia para dentro do motor. */
  load(pic) {
    if (pic.data.length > this.room) { this.pixels = this.x.alloc(this.room = pic.data.length + 64); if (!this.pixels) throw new Error('memoria'); }
    new Uint8Array(this.x.memory.buffer, this.pixels, pic.data.length).set(pic.data);
    this.pic = pic;
    const side = pic.turn % 180 !== 0;
    this.w = side ? pic.h : pic.w; this.h = side ? pic.w : pic.h;      // em pé, como a pessoa a vê
  }
  /** Um quadrado da imagem em pé: centro, lado e giro, para a entrada de uma rede. */
  #cut(net, { x, y, size, angle }, round) {
    const p = this.pic, n = net.size, k = size / n, c = Math.cos(angle) * k, s = Math.sin(angle) * k, half = (n - 1) / 2;
    // (i, j) da entrada -> ponto da imagem em pé -> ponto da imagem como ela veio
    let X = [x - half * c + half * s - 0.5, c, -s], Y = [y - half * s - half * c - 0.5, s, c];
    const flip = (v, len) => [len - 1 - v[0], -v[1], -v[2]];
    if (p.turn === 90) [X, Y] = [Y, flip(X, p.h)]; else if (p.turn === 180) [X, Y] = [flip(X, p.w), flip(Y, p.h)]; else if (p.turn === 270) [X, Y] = [flip(Y, p.w), X];
    const [a, u, v] = p.planes, at = q => q ? this.pixels + q[0] : 0;
    this.x.crop(at(a), p.kind, p.w, p.h, a[1], at(u), p.kind === 1 ? at(u) + 1 : at(v), u?.[1] ?? 0, ...X, ...Y, n, round ? 1 : 0, net.input);
    for (let i = 0; i < 2; i++) this.x.soft?.(net.input, n);   // com uma passada só, no escuro a mão ainda some (#266); o motor guardado no navegador pode ser o de antes, sem isto
  }
  /** Procura uma palma na faixa de from a to da largura (0 a 1), fora da outra mão (other, os pontos dela); devolve o quadrado da mão, ou null. */
  find(from = 0, to = 1, other = null, look = null) {
    const spot = i => [other[i][0] * this.w, other[i][1] * this.h], far = other && Math.hypot(spot(0)[0] - spot(9)[0], spot(0)[1] - spot(9)[1]) * 0.7, busy = other && [0, 1].map(k => (spot(0)[k] + spot(5)[k] + spot(17)[k]) / 3);
    const w = (to - from) * this.w, short = Math.min(this.w, this.h), size = look ? short * look[1] : Math.max(w, this.h), x0 = (from + to) / 2 * this.w - size / 2 + (look ? look[0] * (this.w - short) / 2 : 0), y0 = this.h / 2 - size / 2 + (look ? look[0] * (this.h - short) / 2 : 0);
    this.#cut(this.palm, { x: x0 + size / 2, y: y0 + size / 2, size, angle: 0 }, false);
    this.palm.run();
    let best = -Math.log(1 / PALM - 1), at = null;
    for (const [i, grid, per] of [[0, 24, 2], [1, 12, 6]]) {
      const [s, step] = this.palm.read(1, i);
      for (let c = 0; c < grid * grid; c++) for (let a = 0; a < per; a++) if (s[c * step + a] > best) {
        const x = (c % grid + 0.5) / grid * size + x0, y = ((c / grid | 0) + 0.5) / grid * size + y0;
        if (x < from * this.w || x > to * this.w || other && Math.hypot(x - busy[0], y - busy[1]) < far) continue;      // é da outra mão
        best = s[c * step + a]; at = [i, grid, c, a];
      }
    }
    if (!at) return null;
    const [i, grid, c, a] = at, [r, step] = this.palm.read(0, i), v = k => r[c * step + a * 18 + k] / this.palm.size;
    const px = (k, q) => ((k ? (c / grid | 0) : c % grid) + 0.5) / grid + q, X = q => x0 + px(0, q) * size, Y = q => y0 + px(1, q) * size;
    const angle = Math.atan2(Y(v(9)) - Y(v(5)), X(v(8)) - X(v(4))) + Math.PI / 2, side = Math.max(v(2), v(3)) * size;      // do pulso à base do dedo médio
    return { x: X(v(0)) - Math.sin(angle) * RISE * v(3) * size, y: Y(v(1)) + Math.cos(angle) * RISE * v(3) * size, size: side * REACH, angle };
  }
  /** Lê os 21 pontos dentro do quadrado, em pontos da imagem; null se ali não há mão. */
  points(box, sure = SURE) {
    this.#cut(this.hand, box, true);
    this.hand.run();
    if (sigmoid(this.hand.read(1)[0][0]) < sure) return null;
    const p = this.hand.read(0)[0], n = this.hand.size, c = Math.cos(box.angle), s = Math.sin(box.angle), k = box.size / n;
    return Array.from({ length: 21 }, (_, i) => { const x = p[i * 3] - n / 2, y = p[i * 3 + 1] - n / 2; return [box.x + (x * c - y * s) * k, box.y + (x * s + y * c) * k]; });
  }
  /** O quadrado da próxima imagem, tirado dos pontos desta. */
  #around(p) {
    const mid = [0, 1].map(k => ((p[5][k] + p[13][k]) / 2 + p[9][k]) / 2), angle = Math.atan2(mid[1] - p[0][1], mid[0] - p[0][0]) + Math.PI / 2, c = Math.cos(angle), s = Math.sin(angle);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const i of BASE) { const x = p[i][0] * c + p[i][1] * s, y = p[i][1] * c - p[i][0] * s; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0, h = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2 + LIFT * h;
    return { x: x * c - y * s, y: x * s + y * c, size: Math.max(w, h) * GRIP, angle };
  }
  /** A mão desta faixa: 21 pontos de 0 a 1, ou null. go: pode procurá-la, se não está onde estava. */
  see(from, to, other, go = true) {
    let p = this.box && this.points(this.box), box = null;
    if (!p && go && (box = this.find(from, to, other, from === 0 && to === 1 ? LOOK[this.looks++ % LOOK.length] : null))) p = this.points(box, NEW);
    this.box = p ? this.#around(p) : null;
    return p && p.map(([x, y]) => [x / this.w, y / this.h]);
  }
}
