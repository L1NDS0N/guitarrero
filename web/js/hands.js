// A mão na frente da câmera vira pistas. Entram os 21 pontos por mão do MediaPipe (camera.js); sai o que cada mão belisca.
// Sem DOM e sem câmera: roda no Node, nos testes, e é o mesmo código no WebView do Android.
export const PRESS = 0.33, FREE = 0.5;                       // distância das pontas pelo tamanho da mão: encostou, soltou. No meio, vale o que já estava
const TIP = [8, 12, 16], LOST = 130, NEAR = 1000;            // indicador, médio e anelar; ms sem ver a mão até soltar; ms em que ainda se sabe de que lado ela estava
const OPEN = 300, HIGH = 0.3;                                // as duas mãos abertas no alto da imagem por este tempo soltam o Star Power
/** Pista de cada dedo (0 indicador, 1 médio, 2 anelar), do meio da esteira para fora; -1, o dedo não toca nada. */
export const laneOf = (side, finger, lanes) => { const left = lanes + 1 >> 1, l = side ? left + finger : left - 1 - finger; return side ? (l < lanes ? l : -1) : l; };

const far = (p, a, b, wide) => Math.hypot((p[a][0] - p[b][0]) * wide, p[a][1] - p[b][1]);
/** Quanto falta para o polegar encostar em cada dedo. Só na imagem, sem a profundidade: ela erra mais do que ajuda. */
export function gaps(p, wide) {
  const size = Math.max(far(p, 0, 9, wide), far(p, 5, 17, wide) * 1.2) || 1;
  return TIP.map(t => far(p, 4, t, wide) / size);
}
const open = (p, wide) => [8, 12, 16, 20].every(t => far(p, t, 0, wide) > far(p, t - 2, 0, wide) * 1.12) && Math.min(...gaps(p, wide)) > FREE;
const middle = p => (p[0][0] + p[5][0] + p[17][0]) / 3;

export class Hands {
  constructor(lanes = 5) { this.lanes = lanes; this.reset(); }
  reset() { this.side = [0, 1].map(() => ({ x: 0, seen: -1e9, finger: -1, lane: -1, gap: null, t: 0, points: null })); this.now = [-1, -1]; this.up = this.held = 0; }

  /** De quem é cada mão. Com as duas na imagem, a da esquerda é a esquerda; com uma, a que estava ali, ou a metade da tela. */
  #who(t, all) {
    if (all.length > 1) return [...all].sort((a, b) => middle(a) - middle(b)).slice(0, 2);
    if (!all.length) return [];
    const x = middle(all[0]), off = this.side.map(s => t - s.seen < NEAR ? Math.abs(s.x - x) : 1);
    return (off[0] === off[1] ? x > 0.5 : off[1] < off[0]) ? [undefined, all[0]] : [all[0]];
  }

  /** O que a mão k está fazendo: a pista, ou -1, e desde quando, entre a imagem de antes e esta. Muda s. Signs (libras.js) troca só isto. */
  touch(s, k, p, t, wide) {
    const gap = gaps(p, wide).map((g, f) => laneOf(k, f, this.lanes) < 0 ? 9 : g), near = gap.indexOf(Math.min(...gap)), was = s.finger;
    if (gap[near] < PRESS && (was < 0 || gap[was] > PRESS)) s.finger = near;        // de um dedo para o outro sem abrir a mão também vale
    else if (was >= 0 && gap[was] > FREE) s.finger = -1;
    let at = t;
    if (s.finger !== was) {
      const f = s.finger >= 0 ? s.finger : was, line = s.finger >= 0 ? PRESS : FREE, a = s.gap?.[f] ?? gap[f], b = gap[f];
      if (a !== b) at = s.t + (t - s.t) * Math.min(1, Math.max(0, (line - a) / (b - a)));
    }
    s.gap = gap;
    return [s.finger < 0 ? -1 : laneOf(k, s.finger, this.lanes), at];
  }

  /** t: quando a imagem foi feita. all: mãos em pontos [x, y], já como no espelho. wide: largura da imagem pela altura.
   *  Devolve as mudanças, [{ t, held }], com a hora em que cada uma aconteceu; e star. */
  see(t, all, wide) {
    const out = [], who = this.#who(t, all);
    this.side.forEach((s, k) => {
      const p = who[k];
      s.points = p ?? null;
      if (!p && t - s.seen <= LOST) return;
      const [lane, at] = p ? this.touch(s, k, p, t, wide) : [-1, t];
      if (!p) Object.assign(s, { finger: -1, gap: null }); else Object.assign(s, { x: middle(p), seen: t, t });
      if (lane !== s.lane) { out.push([at, k, lane]); s.lane = lane; }
    });
    const events = out.sort((a, b) => a[0] - b[0]).map(([at, k, lane]) => {
      this.now[k] = lane;
      this.held = this.now.reduce((m, l) => l < 0 ? m : m | 1 << l, 0);
      return { t: at, held: this.held };
    });
    const both = this.side.every(s => s.points && s.points[12][1] < HIGH && open(s.points, wide));
    if (!both) this.up = 0; else if (this.up === 0) this.up = t;
    const star = this.up > 0 && t - this.up >= OPEN;
    if (star) this.up = -1;                                  // uma vez só: é preciso baixar as mãos para soltar outro
    return { events, star };
  }
}
