// Guitarra no braço (#169), em teste: o antebraço é o braço da guitarra e os quatro dedos da outra mão tocam nele. Encostou, vale; saiu do braço, soltou.
// A câmera não vê o toque: vê a ponta do dedo sair do lugar. Cada dedo é comparado com ele mesmo: com o jeito em que pousou (Arm aprende sozinho) ou, para quem quiser acertar melhor, com os dois jeitos mostrados numa aula (Lesson).
// Sem DOM e sem câmera: roda no Node (tests/arm_test.mjs) e na página do Android. Na partida do Android quem lê é o nativo, com Arm.java, igual a Arm.
export const MOST = 4;                                       // uma cor por dedo: com 5 ou 6 cordas, tocam-se 4
const TIP = [8, 12, 16, 20], LOST = 130;                     // do indicador ao mínimo; ms sem ver a mão até soltar tudo
// De 0, no ar, a 1, encostado: onde passa a valer, onde solta, e a partir de quanto uma leitura só já basta. Num celular que lê 8 vezes por segundo, esperar sempre por duas perdia metade dos toques
const TAUGHT = [0.55, 0.3, 0.8], RESTED = [0.42, 0.24, 0.6], SPAN = 0.13, REACH = 1.6, VAIN = 14;      // com a aula e sem ela; o quanto um dedo se afasta ao levantar, até se medir; o mais longe do braço que as pontas podem estar; vezes que os dedos podem se mexer sem valer nenhum toque, até aprender de novo
const CALM = 700, FIRST = 900, POSE = 2000, ALONE = 7000, READS = 4, STILL = 0.035, MOVE = 0.06;      // a aula: ms parado, ms até começar a olhar (no primeiro passo é preciso se ajeitar), ms até aceitar uma mão só, leituras (o celular fraco faz de 4 a 8 por segundo), o quanto pode tremer e o mínimo que cada dedo tem de andar
const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const mid = p => [(p[0][0] + p[5][0] + p[17][0]) / 3, (p[0][1] + p[5][1] + p[17][1]) / 3];
const away = (a, b, wide) => Math.hypot((a[0] - b[0]) * wide, a[1] - b[1]);

/** Onde está cada ponta, contada da base do dedo dela, no rumo e no tamanho da mão: a mão pode andar e girar, e a conta é a mesma. */
export function reach(p, wide) {
  const x = (p[9][0] - p[0][0]) * wide, y = p[9][1] - p[0][1], n = x * x + y * y || 1;
  return TIP.map(t => { const a = (p[t][0] - p[t - 3][0]) * wide, b = p[t][1] - p[t - 3][1]; return [(a * x + b * y) / n, (b * x - a * y) / n]; });
}

/** Leituras paradas dos últimos CALM ms de uma mão, resumidas; ou null. */
function calm(run, t, wide, told) {
  while (run.length > READS && run[0].t < t - CALM) run.shift();
  if (run.length < READS || t - run[0].t < CALM * 0.8) return null;
  const v = run.map(r => reach(r.p, wide)), m = TIP.map((_, f) => [0, 1].map(k => med(v.map(r => r[f][k]))));
  if (told) told.still = Math.min(told.still, med(v.flatMap(r => r.map((q, f) => Math.hypot(q[0] - m[f][0], q[1] - m[f][1])))));
  if (v.some(r => r.some((q, f) => Math.hypot(q[0] - m[f][0], q[1] - m[f][1]) > STILL * 2.5)) && med(v.flatMap(r => r.map((q, f) => Math.hypot(q[0] - m[f][0], q[1] - m[f][1])))) > STILL) return null;
  return { reach: m, points: run.at(-1).p.map((_, i) => [0, 1].map(k => med(run.map(r => r.p[i][k])))) };
}

/** Os dois jeitos que a pessoa mostra: os dedos pousados no braço e, depois, no ar. put() a cada leitura; no fim, .known é o que Arm precisa. */
export class Lesson {
  constructor(t) { this.step = 0; this.from = t; this.runs = [[], []]; this.on = [null, null]; this.known = null; this.weak = -1; }
  /** all[lado]: como em Arm.see. Devolve true quando um passo acabou agora. */
  put(t, all, wide) {
    if (this.known || t - this.from < (this.step ? FIRST : POSE)) return false;
    all.forEach((p, k) => { if (p) this.runs[k].push({ t, p }); else if (p === null) this.runs[k].length = 0; });
    const now = this.runs.map(r => calm(r, t, wide));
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

/** O quanto a mão a toca o antebraço da mão b: 0 com as pontas em cima dele, e mais quanto mais longe. O antebraço segue do punho, para o lado contrário ao dos dedos. */
export function over(a, b, wide) {
  const at = p => [p[0] * wide, p[1]], w = at(b[0]), k = [5, 9, 13, 17].map(i => at(b[i])).reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
  const size = Math.hypot(w[0] - k[0], w[1] - k[1]) || 1, x = (w[0] - k[0]) / size, y = (w[1] - k[1]) / size;
  return TIP.reduce((s, i) => { const p = at(a[i]), u = (p[0] - w[0]) * x + (p[1] - w[1]) * y, v = (p[1] - w[1]) * x - (p[0] - w[0]) * y; return s + (Math.abs(v) + 2 * Math.max(0, -u)) / size / 4; }, 0);
}

/** O leitor da partida. Sem a aula, aprende sozinho: a primeira vez que os quatro dedos ficam parados em cima do braço é o jeito pousado, e afastar-se dele é soltar. */
export class Arm {
  constructor(lanes = 4) { this.lanes = lanes; this.known = null; this.told = { none: 0, one: 0, two: 0, near: 99, still: 9, learned: 0, hits: 0 }; this.reset(); }      // told: só para os registros (laudo.js)
  reset() {
    this.side = [0, 1].map(() => ({ points: null, plays: false }));
    this.down = [0, 0, 0, 0]; this.maybe = [null, null, null, null]; this.was = null; this.seen = -1e9; this.held = 0; this.shift = [0, 0];
    this.free = [false, false, false, false]; this.span = [SPAN, SPAN, SPAN, SPAN]; this.runs = [[], []]; this.vain = 0;
  }
  /** Os dedos que tocam, da esquerda para a direita da tela, como as pistas: serve para canhoto e destro. */
  get order() { const f = [0, 1, 2, 3].slice(0, Math.min(MOST, this.lanes)); return this.known ? f.sort((a, b) => this.known.tips[a][0] - this.known.tips[b][0]) : f; }
  /** Aprendeu só com os dedos pousados, sem a aula. */
  get rested() { return !!this.known && !this.known.off; }

  /** Qual mão toca: com as duas à vista, a que tem as pontas no braço da outra; com uma só, a que está mais perto de onde ela pousou. */
  #who(wide) {
    const [a, b] = this.side.map(s => s.points), k = this.known;
    if (a && b) { const x = over(a, b, wide), y = over(b, a, wide); this.told.near = Math.min(this.told.near, x, y); return Math.min(x, y) > (k ? 2 : 1) * REACH ? -1 : x <= y ? 0 : 1; }
    if (!k || !a && !b) return -1;
    const m = mid(a ?? b), d = away(m, k.hand, wide);
    return (k.arm ? d < away(m, k.arm, wide) : d < k.size * 2.5) ? (a ? 0 : 1) : -1;
  }
  /** Os quatro dedos parados em cima do braço: daqui em diante é esse o jeito pousado. */
  #rest(t, all, wide, who) {
    all.forEach((p, k) => { if (p) this.runs[k].push({ t, p }); else if (p === null) this.runs[k].length = 0; });
    if (who < 0) return;
    const a = calm(this.runs[who], t, wide, this.told), arm = this.side[1 - who].points;
    if (!a || !arm) return;
    this.known = { on: a.reach, off: null, tips: TIP.map(i => a.points[i]), size: away(a.points[0], a.points[9], wide), hand: mid(a.points), arm: mid(arm), wrist: arm[0] };
    this.told.learned++;
    this.shift = [0, 0]; this.free.fill(false); this.span.fill(SPAN); this.vain = 0; this.runs = [[], []]; this.was = null;
  }
  /** De 0, no ar, a 1, encostado. */
  #near(f, v) {
    const k = this.known;
    if (k.off) { const x = k.on[f][0] - k.off[f][0], y = k.on[f][1] - k.off[f][1]; return ((v[0] - k.off[f][0]) * x + (v[1] - k.off[f][1]) * y) / (x * x + y * y); }
    const d = Math.hypot(v[0] - k.on[f][0], v[1] - k.on[f][1]);
    if (d > MOVE * 1.25) this.span[f] += (Math.min(d, 0.3) - this.span[f]) * 0.2;      // o quanto esta pessoa levanta o dedo
    return 1 - d / this.span[f];
  }

  /** Como Hands.see: as mudanças, com a hora de cada uma. Não há gesto de Star Power: vale o toque na tela. */
  see(t, all, wide) {
    const out = [];
    all.forEach((p, i) => { if (p !== undefined) this.side[i].points = p; });
    this.told[['none', 'one', 'two'][this.side.filter(s => s.points).length]]++;
    const who = this.#who(wide);
    this.side.forEach((s, i) => { s.plays = i === who && !!s.points; });
    if (!this.known) { this.#rest(t, all, wide, who); return { events: [], star: false }; }
    const k = this.known, other = who < 0 ? null : this.side[1 - who].points, mine = who >= 0 && all[who];
    if (other && k.wrist) this.shift = [other[0][0] - k.wrist[0], other[0][1] - k.wrist[1]];
    if (mine) {
      const [ON, OFF, SURE] = k.off ? TAUGHT : RESTED, v = reach(mine, wide), now = v.map((v, f) => this.#near(f, v)), was = this.was?.v;
      if (!k.off && !k.used && was && v.some((q, f) => Math.hypot(q[0] - was[f][0], q[1] - was[f][1]) > MOVE)) this.vain++;
      this.order.forEach((f, lane) => {                     // uma leitura clara basta; na dúvida, só vale o que duas seguidas dizem, com a hora da primeira
        const b = now[f], hit = this.down[f] ? b > OFF : b > ON;
        if (b < OFF) this.free[f] = true;
        if (hit === !!this.down[f] || !this.free[f]) { this.maybe[f] = null; return; }      // depois de pousar para aprender, o dedo precisa sair antes de valer
        const line = hit ? ON : OFF, a = this.was?.z[f] ?? b, from = this.was?.t ?? t, at = this.maybe[f] ?? (a === b ? t : from + (t - from) * Math.min(1, Math.max(0, (line - a) / (b - a))));
        if (this.maybe[f] === null && !(hit ? b > SURE : b < 1 - SURE)) { this.maybe[f] = at; return; }
        out.push([at, lane, hit]);
        if (hit) this.told.hits++;
        this.down[f] = hit ? 1 : 0; this.maybe[f] = null; k.used = true;
      });
      this.was = { t, z: now, v }; this.seen = t;
      if (!k.off && !k.used && this.vain >= VAIN) this.known = null;      // os dedos se mexem e nada vale: não era o jeito pousado
    } else if (this.held && t - this.seen > LOST) { this.order.forEach((f, lane) => { if (this.down[f]) out.push([t, lane, false]); }); this.down.fill(0); this.maybe.fill(null); this.was = null; }
    const events = out.sort((a, b) => a[0] - b[0]).map(([at, lane, hit]) => ({ t: at, held: this.held = hit ? this.held | 1 << lane : this.held & ~(1 << lane) }));
    return { events, star: false };
  }
  /** Onde ficam as cores no braço agora, da esquerda para a direita, e a grossura dele: onde os dedos pousaram ou, antes disso, ao longo do antebraço de quem já aparece. null: não há braço à vista. */
  bands(wide) {
    const k = this.known;
    if (k) return { spots: this.order.map(f => [k.tips[f][0] + this.shift[0], k.tips[f][1] + this.shift[1]]), size: k.size };
    const who = this.side.findIndex(s => s.plays), b = (who < 0 ? this.side.find(s => s.points) : this.side[1 - who])?.points;
    if (!b) return null;
    const m = [5, 9, 13, 17].reduce((s, i) => [s[0] + b[i][0] / 4, s[1] + b[i][1] / 4], [0, 0]), x = b[0][0] - m[0], y = b[0][1] - m[1], n = Math.min(MOST, this.lanes);
    return { spots: Array.from({ length: n }, (_, i) => [b[0][0] + x * (0.75 + i * 0.5), b[0][1] + y * (0.75 + i * 0.5)]).sort((p, q) => p[0] - q[0]), size: away(b[0], m, wide) };
  }
}
