// Guitarra no braço (#169), em teste: o antebraço é o braço da guitarra e os quatro dedos da outra mão tocam nele. Encostou, vale; saiu do braço, soltou.
// A câmera não vê o toque: vê a ponta do dedo sair do lugar. Por isso a pessoa mostra antes os dois jeitos (Lesson), e cada dedo é comparado com o que ele mesmo fez.
// Sem DOM e sem câmera: roda no Node (tests/arm_test.mjs) e é o mesmo código na página do Android.
export const MOST = 4;                                       // uma cor por dedo: com 5 ou 6 cordas, tocam-se 4
const TIP = [8, 12, 16, 20], LOST = 130;                     // do indicador ao mínimo; ms sem ver a mão até soltar tudo
const ON = 0.55, OFF = 0.3;                                  // de 0, no ar, a 1, encostado: onde passa a valer e onde solta
const CALM = 700, FIRST = 900, POSE = 2000, ALONE = 7000, READS = 10, STILL = 0.035, MOVE = 0.06;      // a aula: ms parado, ms até começar a olhar (no primeiro passo é preciso se ajeitar), ms até aceitar uma mão só, leituras, o quanto pode tremer e o mínimo que cada dedo tem de andar
const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const mid = p => [(p[0][0] + p[5][0] + p[17][0]) / 3, (p[0][1] + p[5][1] + p[17][1]) / 3];
const away = (a, b, wide) => Math.hypot((a[0] - b[0]) * wide, a[1] - b[1]);

/** Onde está cada ponta, contada da base do dedo dela, no rumo e no tamanho da mão: a mão pode andar e girar, e a conta é a mesma. */
export function reach(p, wide) {
  const x = (p[9][0] - p[0][0]) * wide, y = p[9][1] - p[0][1], n = x * x + y * y || 1;
  return TIP.map(t => { const a = (p[t][0] - p[t - 3][0]) * wide, b = p[t][1] - p[t - 3][1]; return [(a * x + b * y) / n, (b * x - a * y) / n]; });
}

/** Os dois jeitos que a pessoa mostra: os dedos pousados no braço e, depois, no ar. put() a cada leitura; no fim, .known é o que Arm precisa. */
export class Lesson {
  constructor(t) { this.step = 0; this.from = t; this.runs = [[], []]; this.on = [null, null]; this.known = null; this.weak = -1; }
  /** Leituras paradas dos últimos CALM ms daquela mão, resumidas; ou null. */
  #calm(run, t, wide) {
    while (run.length && run[0].t < t - CALM) run.shift();
    if (run.length < READS || t - run[0].t < CALM * 0.8) return null;
    const v = run.map(r => reach(r.p, wide)), m = TIP.map((_, f) => [0, 1].map(k => med(v.map(r => r[f][k]))));
    if (v.some(r => r.some((q, f) => Math.hypot(q[0] - m[f][0], q[1] - m[f][1]) > STILL * 2.5)) && med(v.flatMap(r => r.map((q, f) => Math.hypot(q[0] - m[f][0], q[1] - m[f][1])))) > STILL) return null;
    return { reach: m, points: run.at(-1).p.map((_, i) => [0, 1].map(k => med(run.map(r => r.p[i][k])))) };
  }
  /** all[lado]: como em Arm.see. Devolve true quando um passo acabou agora. */
  put(t, all, wide) {
    if (this.known || t - this.from < (this.step ? FIRST : POSE)) return false;
    all.forEach((p, k) => { if (p) this.runs[k].push({ t, p }); else if (p === null) this.runs[k].length = 0; });
    const now = this.runs.map(r => this.#calm(r, t, wide));
    if (this.step === 0) {
      if (!now.some(Boolean) || !now.every(Boolean) && t - this.from < ALONE) return false;
      this.on = now; this.step = 1; this.from = t; this.runs = [[], []];
      return true;
    }
    this.weak = -1;
    for (const k of [0, 1]) {
      const a = this.on[k], b = now[k];
      if (!a || !b) continue;
      const far = TIP.map((_, f) => Math.hypot(a.reach[f][0] - b.reach[f][0], a.reach[f][1] - b.reach[f][1]));
      if (far.filter(d => d >= MOVE).length < 2) continue;      // a mão que é o braço, ou a que ainda não saiu dele
      const weak = far.findIndex(d => d < MOVE);
      if (weak >= 0) { this.weak = weak; continue; }
      const arm = this.on[1 - k]?.points ?? null;
      this.known = { on: a.reach, off: b.reach, tips: TIP.map(i => a.points[i]), size: away(a.points[0], a.points[9], wide), hand: mid(a.points), arm: arm && mid(arm), wrist: arm?.[0] ?? null };
      return true;
    }
    return false;
  }
}
/** O que se guardou, conferido; null se não serve. */
export function sane(k) {
  const pair = a => Array.isArray(a) && a.length === 2 && a.every(v => Number.isFinite(v) && Math.abs(v) < 5), four = a => Array.isArray(a) && a.length === 4 && a.every(pair);
  if (!k || ![k.on, k.off, k.tips].every(four) || !pair(k.hand) || !(k.size > 0.01 && k.size < 3) || k.on.some((v, f) => Math.hypot(v[0] - k.off[f][0], v[1] - k.off[f][1]) < MOVE / 2)) return null;
  const arm = pair(k.arm) && pair(k.wrist);
  return { on: k.on, off: k.off, tips: k.tips, size: k.size, hand: k.hand, arm: arm ? k.arm : null, wrist: arm ? k.wrist : null };
}

export class Arm {
  constructor(lanes = 4) { this.lanes = lanes; this.known = null; this.reset(); }
  reset() { this.side = [0, 1].map(() => ({ points: null, plays: false })); this.down = [0, 0, 0, 0]; this.maybe = [null, null, null, null]; this.was = null; this.seen = -1e9; this.held = 0; this.shift = [0, 0]; }
  /** Os dedos que tocam, da esquerda para a direita da tela, como as pistas: serve para canhoto e destro. */
  get order() { const f = [0, 1, 2, 3].slice(0, Math.min(MOST, this.lanes)); return this.known ? f.sort((a, b) => this.known.tips[a][0] - this.known.tips[b][0]) : f; }
  /** É a mão que toca, e não a do braço? Vale a que está mais perto de onde ela pousou; o lado da imagem não diz nada, que as duas se cruzam. */
  #plays(p, wide) { const k = this.known, m = mid(p), d = away(m, k.hand, wide); return k.arm ? d < away(m, k.arm, wide) : d < k.size * 2.5; }

  /** Como Hands.see: as mudanças, com a hora de cada uma. Não há gesto de Star Power: vale o toque na tela. */
  see(t, all, wide) {
    const out = [], k = this.known;
    let mine = null;
    all.forEach((p, i) => {
      if (p === undefined) return;
      const s = this.side[i];
      s.points = p; s.plays = !!(p && k && this.#plays(p, wide));
      if (!p || !k) return;
      if (s.plays) mine = p; else if (k.wrist) this.shift = [p[0][0] - k.wrist[0], p[0][1] - k.wrist[1]];
    });
    if (!k) return { events: [], star: false };
    if (mine) {
      const now = reach(mine, wide).map((v, f) => { const x = k.on[f][0] - k.off[f][0], y = k.on[f][1] - k.off[f][1]; return ((v[0] - k.off[f][0]) * x + (v[1] - k.off[f][1]) * y) / (x * x + y * y); });
      this.order.forEach((f, lane) => {                     // só vale o que duas leituras seguidas dizem, com a hora da primeira: um tremor de uma imagem não toca nada
        const hit = this.down[f] ? now[f] > OFF : now[f] > ON;
        if (hit === !!this.down[f]) { this.maybe[f] = null; return; }
        if (this.maybe[f] === null) {
          const line = hit ? ON : OFF, a = this.was?.z[f] ?? now[f], b = now[f], from = this.was?.t ?? t;
          this.maybe[f] = a === b ? t : from + (t - from) * Math.min(1, Math.max(0, (line - a) / (b - a)));
          return;
        }
        out.push([this.maybe[f], lane, hit]);
        this.down[f] = hit ? 1 : 0; this.maybe[f] = null;
      });
      this.was = { t, z: now }; this.seen = t;
    } else if (this.held && t - this.seen > LOST) { this.order.forEach((f, lane) => { if (this.down[f]) out.push([t, lane, false]); }); this.down.fill(0); this.maybe.fill(null); this.was = null; }
    const events = out.sort((a, b) => a[0] - b[0]).map(([at, lane, hit]) => ({ t: at, held: this.held = hit ? this.held | 1 << lane : this.held & ~(1 << lane) }));
    return { events, star: false };
  }
  /** Onde ficam as cores no braço agora: o meio de cada faixa, da esquerda para a direita. */
  spots() { const k = this.known; return k ? this.order.map(f => [k.tips[f][0] + this.shift[0], k.tips[f][1] + this.shift[1]]) : null; }
}
