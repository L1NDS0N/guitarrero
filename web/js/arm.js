// Guitarra no braço (#169), em teste: o antebraço é o braço da guitarra e os quatro dedos da outra mão tocam nele. Encostou, vale; saiu do braço, soltou.
// A câmera não vê o toque: vê a ponta do dedo sair do lugar. Cada dedo é comparado com ele mesmo: com o jeito em que pousou (Arm aprende sozinho) ou, para quem quiser acertar melhor, com os dois jeitos mostrados numa aula (Lesson).
// Sem DOM e sem câmera: roda no Node (tests/arm_test.mjs) e na página do Android. Na partida do Android quem lê é o nativo, com Arm.java, igual a Arm.
export const MOST = 4;                                       // uma cor por dedo: com 5 ou 6 cordas, tocam-se 4
const TIP = [8, 12, 16, 20], LOST = 130;                     // do indicador ao mínimo; ms sem ver a mão até soltar tudo
// De 0, no ar, a 1, encostado: onde passa a valer, onde solta, e a partir de quanto uma leitura só já basta. Num celular que lê 8 vezes por segundo, esperar sempre por duas perdia metade dos toques
const TAUGHT = [0.55, 0.3, 0.8], RESTED = [0.35, 0.15, 0.55], SPAN = [0.13, 0.18], REACH = 1.6, VAIN = 14;      // com a aula e sem ela; o quanto um dedo se afasta ao levantar, até se medir (mais, se a leitura treme); o mais longe do braço que as pontas podem estar; vezes que os dedos podem se mexer sem valer nenhum toque, até aprender de novo
const CALM = 900, FIRST = 900, POSE = 2000, ALONE = 3500, READS = 4, STILL = 0.05, MOVE = 0.045;      // ms parado; a aula: ms até começar a olhar (no primeiro passo é preciso se ajeitar) e até aceitar uma mão só; leituras (o celular fraco faz de 4 a 8 por segundo), o quanto pode tremer e o mínimo que cada dedo tem de andar
const MISS = 0.3, AGAIN = 1500, SMALL = 0.45, STRAY = 3, GLIDE = 120;      // o quanto a palma pode destoar da que pousou; ms sem a mão até aceitá-la em qualquer lugar; menor que isto perto da outra, não é mão; leituras até trocar de mão; ms com que as cores seguem a mão
const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const mid = p => [(p[0][0] + p[5][0] + p[17][0]) / 3, (p[0][1] + p[5][1] + p[17][1]) / 3];
const away = (a, b, wide) => Math.hypot((a[0] - b[0]) * wide, a[1] - b[1]);
/** O tamanho da mão. Com ela de lado para a câmera, a altura da palma ou a largura encurta; as duas juntas, menos. */
export const sizeOf = (p, wide) => Math.hypot(away(p[9], p[0], wide), away(p[17], p[5], wide)) || 1e-6;
const HOLD = [0, 5, 9, 13, 17];                              // a palma: o que não se mexe quando um dedo levanta

/** O encaixe da mão p em cima da mão r: andar, girar e crescer. Devolve a conta que leva um ponto de p ao lugar dele em r, e o que sobrou de diferença, pelo tamanho de r. */
function fit(p, r, wide) {
  let ax = 0, ay = 0, bx = 0, by = 0, u = 0, v = 0, n = 0, miss = 0;
  for (const i of HOLD) { ax += p[i][0] * wide / 5; ay += p[i][1] / 5; bx += r[i][0] * wide / 5; by += r[i][1] / 5; }
  for (const i of HOLD) { const x = p[i][0] * wide - ax, y = p[i][1] - ay, X = r[i][0] * wide - bx, Y = r[i][1] - by; u += x * X + y * Y; v += x * Y - y * X; n += x * x + y * y; }
  u /= n || 1; v /= n || 1;
  const put = q => { const x = q[0] * wide - ax, y = q[1] - ay; return [x * u - y * v + bx, x * v + y * u + by]; };
  for (const i of HOLD) { const q = put(p[i]); miss += Math.hypot(q[0] - r[i][0] * wide, q[1] - r[i][1]) / 5; }
  return { put, grow: Math.hypot(u, v), miss: miss / sizeOf(r, wide) };
}
/** Onde está cada ponta, contada da base do dedo dela, com a mão p encaixada na mão pose e pelo tamanho dela: a mão pode andar, girar e chegar perto, e a conta é a mesma. Pela altura da palma, como era, a leitura tremia o triplo (#293). */
export function reach(p, pose, wide) { const { put, grow } = fit(p, pose, wide), n = sizeOf(pose, wide) * (grow || 1); return TIP.map(t => { const a = put(p[t]), b = put(p[t - 3]); return [(a[0] - b[0]) / n, (a[1] - b[1]) / n]; }); }
/** Os dedos estão esticados: mão que pode tocar, e não o punho fechado do braço. */
export function open(p, wide) { const n = sizeOf(p, wide); return TIP.filter(t => away(p[t], p[0], wide) > away(p[t - 2], p[0], wide) && away(p[t], p[t - 3], wide) > n * 0.4).length > 2; }

/** Leituras paradas dos últimos CALM ms de uma mão, resumidas: os 21 pontos e o tremor; ou null. */
function calm(run, t, wide, told) {
  while (run.length > READS && run[0].t < t - CALM) run.shift();
  if (run.length < READS || t - run[0].t < CALM * 0.8) return null;
  const pose = run.at(-1).p.map((_, i) => [0, 1].map(k => med(run.map(r => r.p[i][k])))), v = run.map(r => reach(r.p, pose, wide)), m = TIP.map((_, f) => [0, 1].map(k => med(v.map(r => r[f][k]))));
  const far = v.flatMap(r => r.map((q, f) => Math.hypot(q[0] - m[f][0], q[1] - m[f][1]))), shake = med(far);
  if (told) told.still = Math.min(told.still, shake);
  return shake > STILL && far.some(d => d > STILL * 2.5) ? null : { pose, shake };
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
      const on = reach(a.pose, a.pose, wide), off = reach(b.pose, a.pose, wide), far = TIP.map((_, f) => Math.hypot(on[f][0] - off[f][0], on[f][1] - off[f][1]));
      if (far.filter(d => d >= MOVE).length < 2) continue;      // a mão que é o braço, ou a que ainda não saiu dele
      const weak = far.findIndex(d => d < MOVE);
      if (weak >= 0) { this.weak = weak; continue; }
      this.known = { pose: a.pose, off };
      return true;
    }
    return false;
  }
}
/** O que se guardou, conferido; null se não serve, como o de antes do encaixe (#293). */
export function sane(k) {
  const list = (a, n) => Array.isArray(a) && a.length === n && a.every(q => Array.isArray(q) && q.length === 2 && q.every(v => Number.isFinite(v) && Math.abs(v) < 50));
  return k && list(k.pose, 21) && list(k.off, 4) && sizeOf(k.pose, 1) > 0.01 ? { pose: k.pose, off: k.off } : null;
}

/** O quanto a mão a toca o antebraço da mão b: 0 com as pontas em cima dele, e mais quanto mais longe. O antebraço segue do punho, para o lado contrário ao dos dedos. */
export function over(a, b, wide) {
  const at = p => [p[0] * wide, p[1]], w = at(b[0]), k = [5, 9, 13, 17].map(i => at(b[i])).reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
  const size = Math.hypot(w[0] - k[0], w[1] - k[1]) || 1, x = (w[0] - k[0]) / size, y = (w[1] - k[1]) / size;
  return TIP.reduce((s, i) => { const p = at(a[i]), u = (p[0] - w[0]) * x + (p[1] - w[1]) * y, v = (p[1] - w[1]) * x - (p[0] - w[0]) * y; return s + (Math.abs(v) + 2 * Math.max(0, -u)) / size / 4; }, 0);
}

/** O leitor da partida. Sem a aula, aprende sozinho: quatro dedos esticados e parados são o jeito pousado, e afastar-se dele é soltar. Não espera pela mão do braço, que, fechada e de costas, a câmera quase nunca acha (#293). */
export class Arm {
  constructor(lanes = 4) { this.lanes = lanes; this.known = null; this.told = { none: 0, one: 0, two: 0, near: 99, still: 9, learned: 0, hits: 0 }; this.reset(); }      // told: só para os registros (laudo.js)
  reset() {
    this.side = [0, 1].map(() => ({ points: null, plays: false, arm: false }));      // arm: desde que apareceu, esta mão já foi a do braço
    this.down = [0, 0, 0, 0]; this.maybe = [null, null, null, null]; this.was = null; this.seen = -1e9; this.held = 0;
    this.free = [false, false, false, false]; this.span = Array(4).fill(SPAN[0]); this.runs = [[], []]; this.vain = this.stray = 0;
    this.at = null; this.spots = null; this.drawn = 0; this.used = this.sure = false;      // onde a mão que toca estava; onde estão as cores; já valeu um toque desde que se começou; já se viu, com as duas mãos, que o jeito é o da que toca
  }
  /** Os dedos que tocam, da esquerda para a direita da tela, como as pistas: serve para canhoto e destro. */
  get order() { const f = [0, 1, 2, 3].slice(0, Math.min(MOST, this.lanes)); return this.known ? f.sort((a, b) => this.known.pose[TIP[a]][0] - this.known.pose[TIP[b]][0]) : f; }
  /** Aprendeu só com os dedos pousados, sem a aula. */
  get rested() { return !!this.known && !this.known.off; }

  /** As mãos que contam: a outra, muito menor, é engano do leitor. */
  #hands(wide) { const p = this.side.map(s => s.points), n = p.map(q => (q ? sizeOf(q, wide) : 0)); return p.map((q, i) => (q && n[i] >= n[1 - i] * SMALL ? q : null)); }
  /** Qual mão toca: com as duas à vista, a que tem as pontas no braço da outra; senão, a que se parece com a que pousou e está perto de onde ela estava. */
  #who(t, [a, b], wide) {
    const k = this.known;
    if (a && b) {
      const x = over(a, b, wide), y = over(b, a, wide);
      this.told.near = Math.min(this.told.near, x, y);
      if (Math.min(x, y) <= REACH) return x <= y ? 0 : 1;
      return !k || !this.at ? -1 : away(mid(a), this.at, wide) <= away(mid(b), this.at, wide) ? 0 : 1;
    }
    const p = a ?? b, i = a ? 0 : 1;
    if (!p || this.side[i].arm) return -1;
    if (!k) return open(p, wide) ? i : -1;
    return fit(p, k.pose, wide).miss < MISS && (!this.at || t - this.seen > AGAIN || away(mid(p), this.at, wide) < sizeOf(p, wide) * 2) ? i : -1;
  }
  /** Quatro dedos parados: daqui em diante é esse o jeito pousado. */
  #rest(t, who, wide) {
    const a = who >= 0 && calm(this.runs[who], t, wide, this.told);
    if (!a || !open(a.pose, wide)) return false;
    this.known = { pose: a.pose, off: null };
    this.told.learned++;
    this.free.fill(false); this.span.fill(Math.min(SPAN[1], Math.max(SPAN[0], a.shake * 3.5))); this.vain = this.stray = 0; this.runs = [[], []]; this.was = null; this.used = this.sure = false;
    this.at = mid(a.pose); this.seen = t; this.spots = null;
    return true;
  }
  /** De 0, no ar, a 1, encostado. */
  #near(f, v, on) {
    const k = this.known;
    if (k.off) { const x = on[f][0] - k.off[f][0], y = on[f][1] - k.off[f][1]; return ((v[0] - k.off[f][0]) * x + (v[1] - k.off[f][1]) * y) / (x * x + y * y); }
    const d = Math.hypot(v[0] - on[f][0], v[1] - on[f][1]);
    if (d > MOVE * 1.25) this.span[f] += (Math.min(d, 0.3) - this.span[f]) * 0.2;      // o quanto esta pessoa levanta o dedo
    return 1 - d / this.span[f];
  }
  /** Solta tudo o que estava tocado. */
  #drop(t, out) { this.order.forEach((f, lane) => { if (this.down[f]) out.push([t, lane, false]); }); this.down.fill(0); this.maybe.fill(null); this.was = null; }

  /** Como Hands.see: as mudanças, com a hora de cada uma. Não há gesto de Star Power: vale o toque na tela. */
  see(t, all, wide) {
    const out = [];
    all.forEach((p, i) => { if (p !== undefined) { this.side[i].points = p; if (p) this.runs[i].push({ t, p }); else { this.runs[i].length = 0; this.side[i].arm = false; } while (this.runs[i].length > READS && this.runs[i][0].t < t - CALM) this.runs[i].shift(); } });
    this.told[['none', 'one', 'two'][this.side.filter(s => s.points).length]]++;
    const two = this.#hands(wide), lone = two[0] && two[1] ? -1 : two[0] && !this.side[0].arm ? 0 : two[1] && !this.side[1].arm ? 1 : -1;
    let who = this.#who(t, two, wide);
    if (who >= 0 && two[0] && two[1]) { this.side[who].arm = false; this.side[1 - who].arm = true; }
    if (this.known && who >= 0 && two[0] && two[1] && this.at) this.stray = away(mid(two[who]), this.at, wide) > away(mid(two[1 - who]), this.at, wide) ? this.stray + 1 : 0;      // aprendeu a mão do braço, e a que toca chegou depois
    if (this.stray >= STRAY) { this.#drop(t, out); this.stray = 0; if (this.known.off || this.sure) this.at = null; else this.known = null; }      // se o jeito já era dela, só muda a mão
    if (this.known && who >= 0 && two[0] && two[1] && !this.stray) this.sure = true;
    const was = this.known;
    if (!this.known || who < 0 && lone >= 0) { if (this.#rest(t, this.known ? lone : who, wide)) { if (was) { const n = this.known; this.known = was; this.#drop(t, out); this.known = n; } who = -1; } }
    this.side.forEach((s, i) => { s.plays = i === who && !!s.points; });
    const k = this.known, mine = k && who >= 0 && !this.stray && all[who];
    if (mine) {
      const [ON, OFF, SURE] = k.off ? TAUGHT : RESTED, on = reach(k.pose, k.pose, wide), v = reach(mine, k.pose, wide), now = v.map((v, f) => this.#near(f, v, on)), was = this.was?.v;
      if (!k.off && !this.used && was && v.some((q, f) => Math.hypot(q[0] - was[f][0], q[1] - was[f][1]) > MOVE * 1.5)) this.vain++;
      this.order.forEach((f, lane) => {                     // uma leitura clara basta; na dúvida, só vale o que duas seguidas dizem, com a hora da primeira
        const b = now[f], hit = this.down[f] ? b > OFF : b > ON;
        if (b < ON) this.free[f] = true;
        if (hit === !!this.down[f] || !this.free[f]) { this.maybe[f] = null; return; }      // depois de pousar para aprender, o dedo precisa sair antes de valer
        const line = hit ? ON : OFF, a = this.was?.z[f] ?? b, from = this.was?.t ?? t, at = this.maybe[f] ?? (a === b ? t : from + (t - from) * Math.min(1, Math.max(0, (line - a) / (b - a))));
        if (this.maybe[f] === null && !(hit ? b > SURE : b < 1 - SURE)) { this.maybe[f] = at; return; }
        out.push([at, lane, hit]);
        if (hit) this.told.hits++;
        this.down[f] = hit ? 1 : 0; this.maybe[f] = null; this.used = true;
      });
      const { put } = fit(k.pose, mine, wide), to = this.order.map(f => { const q = put(k.pose[TIP[f]]); return [q[0] / wide, q[1]]; }), g = this.spots ? 1 - Math.exp((this.drawn - t) / GLIDE) : 1;      // as cores vão com a mão, presas onde cada dedo pousa
      this.spots = to.map((q, i) => (this.spots ? q.map((v, c) => this.spots[i][c] + (v - this.spots[i][c]) * g) : q)); this.drawn = t;
      this.was = { t, z: now, v }; this.seen = t; this.at = mid(mine);
      if (!k.off && !this.used && this.vain >= VAIN) { this.known = null; this.vain = 0; }      // os dedos se mexem e nada vale: não era o jeito pousado
    } else if (this.held && t - this.seen > LOST) this.#drop(t, out);
    const events = out.sort((a, b) => a[0] - b[0]).map(([at, lane, hit]) => ({ t: at, held: this.held = hit ? this.held | 1 << lane : this.held & ~(1 << lane) }));
    return { events, star: false };
  }
  /** Onde ficam as cores agora, da esquerda para a direita, e a grossura do braço: onde os dedos pousaram; antes disso, embaixo dos dedos da mão aberta ou, com as duas à vista, ao longo do antebraço. null: nenhuma mão à vista. */
  bands(wide) {
    const k = this.known;
    if (k) return { spots: this.spots ?? this.order.map(f => [...k.pose[TIP[f]]]), size: sizeOf(k.pose, wide) };
    const two = this.#hands(wide), n = Math.min(MOST, this.lanes), lone = two[0] && two[1] ? null : two[0] ?? two[1], left = l => l.sort((p, q) => p[0] - q[0]);
    if (lone && open(lone, wide)) return { spots: left(TIP.slice(0, n).map(i => [...lone[i]])), size: sizeOf(lone, wide) };
    const who = this.side.findIndex(s => s.plays), b = lone ?? (who < 0 ? two[0] : two[1 - who]);
    if (!b) return null;
    const m = [5, 9, 13, 17].reduce((s, i) => [s[0] + b[i][0] / 4, s[1] + b[i][1] / 4], [0, 0]), x = b[0][0] - m[0], y = b[0][1] - m[1];
    return { spots: left(Array.from({ length: n }, (_, i) => [b[0][0] + x * (0.75 + i * 0.5), b[0][1] + y * (0.75 + i * 0.5)])), size: sizeOf(b, wide) };
  }
}
