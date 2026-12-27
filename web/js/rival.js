// A esteira da outra pessoa, em sala de duas: ela manda os eventos da partida (tape.js) e aqui a partida dela é refeita, um pouco atrasada.
// Só lê o tempo de quem joga: nada daqui encosta no relógio, nas regras ou no toque. Contas sem tela, iguais a Rival.java, por roteiro em tests/rival_test.mjs; o desenho está em rivalview.js.
import { Feed, NEAR } from './tape.js';

export const COMPACT = 0, SIDE = 1, OFF = 2, NAMES = ['Compacta', 'Lado a lado', 'Não ver'];
const START = 300, LEAST = 200, MOST = 1200, SPARE = NEAR + 30, KEEP = 40, LOST = 1500;      // atraso no começo, menor e maior; folga até o próximo lote; lotes lembrados; lote de quem ainda está recuperando não conta
export const WIDTH = { 2: 74, 3: 62, 4: 54, 5: 47, 6: 42 }, RIM = 9;     // largura de cada pista, na linha dos alvos, e do trilho
export const HY = 85, FAR = 215, DEPTH = 3.2, TOP = HY + FAR / (1 + DEPTH), TALL = 360 - TOP;      // a mesma perspectiva da esteira grande, que começa em TOP
export const UPRIGHT = 790;                                 // em pé, tela mais curta que isto fica sem a esteira dela: a de quem joga é larga e tomaria o lugar
const FLOOR = 354, AIR = 6;                                 // onde a de lado termina; folga entre as duas e até os botões
const near = FAR / (360 - HY);
export const rim = lanes => WIDTH[lanes] * lanes / 2 + RIM;

/**
 * Lado a lado, onde cabe: { s, cx, x, top }, o tamanho, o meio da esteira de quem joga, o meio da outra e o alto dela; null se encostaria em algo.
 * vw: largura da tela; own: meia largura da esteira de quem joga na linha dos alvos, com os trilhos; round: [x, y, raio] do que não pode ser coberto.
 */
export function place(vw, own, lanes, round) {
  const edge = (y, left) => round.reduce((e, [x, cy, r]) => {
    if (x < vw / 2 !== left || Math.abs(y - cy) >= r) return e;
    const d = Math.sqrt(r * r - (y - cy) * (y - cy));
    return left ? Math.max(e, x + d) : Math.min(e, x - d);
  }, left ? 0 : vw);
  for (const s of [0.62, 0.58, 0.54, 0.5, 0.46, 0.42]) {
    const top = FLOOR - TALL * s;
    let a = 0, b = vw, c = 0;                               // o meio da minha não passa de a para a esquerda, nem o da outra de b para a direita; c: do meio de uma ao da outra
    for (let y = 140; y <= FLOOR; y += 2) {
      const mine = own * (y - HY) / FAR, its = y < top ? 0 : rim(lanes) * s * (360 - (FLOOR - y) / s - HY) / FAR;
      a = Math.max(a, edge(y, true) + mine + AIR);
      if (its) { b = Math.min(b, edge(y, false) - its - AIR); c = Math.max(c, mine + its + AIR); }
    }
    if (b - a < c) continue;
    const cx = Math.min(vw / 2, b - c);
    return { s, cx, x: cx < vw / 2 ? b : (cx + c + b) / 2, top };
  }
  return null;
}
/** Tamanho da compacta: cabe na largura da placa e em tall de altura. */
export const small = (lanes, tall) => Math.min(tall / TALL, 98 * near / 2 / rim(lanes));

/**
 * Letra e medalhões sem entrar em nada: cx, o meio da esteira; left, onde acaba o que está pendurado à esquerda; right, onde começa o da direita.
 * [meio dos medalhões, só os de agora em diante?, meio da letra, largura dela]
 */
export function words(cx, left, right) {
  if (cx - 230 >= left) return [cx - 175, false, cx + 41, 310];
  const m = left + 18, a = m + 62, b = Math.min(cx + 196, right);
  return [m, true, (a + b) / 2, Math.min(310, b - a)];
}

export class Rival {
  /** make(k): a partida da outra pessoa, do começo, com as notas como a tela dela as mudou; off: quanto a gravação daqui está deslocada; lanes: pistas dela. */
  constructor(make, lanes, off = 0) {
    Object.assign(this, { make, lanes, off, mode: COMPACT, feed: new Feed(), play: null, k: -1, delay: START, lags: [], now: -1e9, at: -1e9, spot: null, tight: false, said: false, frame: 16, seen: -1e9, painted: -1e9, key: '' });
  }
  get next() { return this.feed.l.length / 3; }
  /** Há o que mostrar? Jogo antigo do outro lado não manda nada, e fica só o placar. */
  get on() { return this.mode !== OFF && this.next > 0; }
  /** O pedido para a sala: quero ver, a partir do evento que ainda não tenho. */
  ask() { return { t: 'view', on: this.mode !== OFF, n: this.next }; }

  /** Chegou um lote da sala, no tempo now de quem joga aqui. false: falta um pedaço antes dele, é preciso pedir de novo. */
  hear(m, now) {
    if (!this.feed.push(m.n, m.e.map((v, i) => (i % 3 ? v : v + this.off)))) return false;
    if (!this.play || m.k !== this.k) { this.k = m.k; this.play = this.make(m.k); this.feed.i = 0; }
    const lag = now - this.feed.l[this.feed.l.length - 3];
    if (lag < LOST) { this.lags.push(lag); if (this.lags.length > KEEP) this.lags.shift(); }
    return true;
  }
  /** A cada quadro, com o tempo de quem joga aqui. O atraso segue a rede devagar, para a esteira não tremer, e ela nunca volta nem passa do que já chegou. */
  step(now) {
    const dt = Math.max(0, Math.min(100, now - this.now)), want = this.lags.length ? Math.min(MOST, Math.max(LEAST, Math.max(...this.lags) + SPARE)) : START;
    this.now = now;
    this.delay += Math.max(-0.05 * dt, Math.min(0.25 * dt, want - this.delay));
    if (!this.play) return;
    this.at = Math.max(this.at, Math.min(now - this.delay, this.feed.l[this.feed.l.length - 3]));
    this.feed.step(this.play, this.at);
  }
  /** A cada quadro mostrado, na hora t da tela: já é hora de pintar esta esteira de novo? Se faltam quadros, é ela quem perde primeiro. */
  due(t) {
    const dt = Math.min(200, t - this.seen);
    this.seen = t;
    if (dt > 0) this.frame += (dt - this.frame) * 0.1;
    if (t - this.painted < (this.frame < 19 ? 28 : this.frame < 26 ? 61 : 120)) return false;
    this.painted = t;
    return true;
  }
  /** A forma que cabe nesta tela; tall: tela em pé. Devolve quanto a esteira de quem joga chega para o lado. */
  fit(vw, own, round, tall = false) {
    const key = `${this.on} ${this.mode} ${vw} ${own} ${round.length} ${tall}`;
    if (key !== this.key) {
      this.key = key;
      this.spot = this.on && this.mode === SIDE && !tall ? place(vw, own, this.lanes, round) : null;
      this.tight = this.on && this.mode === SIDE && !this.spot;
      this.said = false;
    }
    return this.spot ? this.spot.cx - vw / 2 : 0;
  }
  /** Pediu lado a lado e não coube: true uma vez, para avisar. */
  warn() { return this.tight && !this.said && (this.said = true); }
}
