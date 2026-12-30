// O som de cada gesto (#207): a seta puxa a nota, a lua abre o wah ou dá a volta, o slide escorrega, a ligada estala, e o fogo azul mergulha.
// Só na faixa separada do instrumento, antes da pedaleira (pedal.js), e só no som: regra, pontos e relógio não mudam.
// Igual a Gesto.java, amostra por amostra, conferido por tests/gesto_test.mjs. Aqui não entra nada do navegador: Sound também roda dentro do AudioWorklet.
const TAU = 2 * Math.PI, EVERY = 16;                        // de quantas em quantas amostras se refazem as contas caras
const IN = 0.015, LEVEL = 0.12, KEEP = 0.12, LOOK = 0.045, WAIT = 2.5;       // segundos: entrar e sair; a medida do volume; o que fica guardado; o que se olha para achar o tom; o máximo de uma lua parada
const MORE = 1.45;                                          // o instrumento vem à frente durante o gesto

/** Os gestos. OPEN e SHUT: a gravação já tem o bend ou o slide naquele ponto, e o gesto realça em vez de dobrar por cima. */
export const UP = 1, DOWN = 2, LEFT = 3, RIGHT = 4, HALF = 5, FULL = 6, RISE = 7, FALL = 8, TIE = 9, DIVE = 10, OPEN = 11, SHUT = 12;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = x => { const v = clamp(x, 0, 1); return v * v * (3 - 2 * v); };

/** O efeito, uma amostra por vez. l e r: o quanto do instrumento vai para cada lado. */
export class Sound {
  l = 0; r = 0;
  #rate; #ring; #at = 0; #kind = 0; #next = null; #t = 0; #len = 0; #w = 0; #out = false; #n = 0;
  #span = 1; #p = 0; #step = 0; #left = 1; #right = 1; #late = 0; #slip = 0; #g = 0; #q = 0; #h = 0; #s1 = 0; #s2 = 0; #dull = 0; #back = 0; #a = 0; #z = 0; #in = 0; #got = 0; #gain = 1; #vol = 1;
  #pos = 0; #to = 0; #won = false;
  constructor(rate) { this.#rate = rate; this.#ring = new Float64Array(Math.ceil(KEEP * rate) + 4); }
  get idle() { return this.#kind === 0; }
  /** Começa um gesto, que tem len segundos até a próxima nota. Um de cada vez: o de antes sai primeiro, e a ligada não interrompe ninguém. */
  start(kind, len) {
    if (kind === TIE && this.#kind !== 0) return;
    this.#to = 0; this.#won = false;
    if (this.#kind === 0) this.#go(kind, len); else { this.#next = [kind, len]; this.#out = true; }
  }
  /** Quanto da volta o dedo já deu, de 0 a 1; won: a lua valeu, e o som termina a volta. */
  turn(part, won) { this.#to = Math.max(this.#to, won ? 1 : part); this.#won ||= won; }
  /** O gesto escapou. */
  cut() { this.#out = true; this.#next = null; }
  #go(kind, len) {
    this.#kind = kind; this.#len = len; this.#t = this.#w = this.#n = this.#p = this.#pos = this.#late = this.#slip = this.#s1 = this.#s2 = this.#a = this.#z = this.#in = this.#got = 0;
    this.#out = false; this.#gain = this.#vol = this.#left = this.#right = 1;
    if (kind <= DOWN || kind >= RISE && kind <= FALL || kind === DIVE) this.#span = this.#cycle();
  }
  /** A janela que muda o tom: um número inteiro de ciclos da nota, para as duas leituras somarem certo. O tom é achado aqui, no som que acabou de passar. */
  #cycle() {
    const by = Math.max(1, Math.round(this.#rate / 11025)), hz = this.#rate / by, size = this.#ring.length, n = Math.floor(LOOK * hz), low = Math.floor(hz / 500), top = Math.ceil(hz / 41), all = n + top + 1, x = new Float64Array(all);
    for (let i = 0; i < all; i++) { let s = 0; for (let k = 0; k < by; k++) s += this.#ring[(this.#at - (all - i) * by + k + size * 2) % size]; x[i] = s; }
    const like = new Float64Array(top + 2);
    let best = 0;
    for (let g = low - 1; g <= top + 1; g++) {
      let s = 0, a = 1e-9, b = 1e-9;
      for (let i = top + 1; i < all; i++) { s += x[i] * x[i - g]; a += x[i] * x[i]; b += x[i - g] * x[i - g]; }
      like[g] = s / Math.sqrt(a * b); if (g >= low && g <= top) best = Math.max(best, like[g]);
    }
    let cycle = 0.01 * hz;                                  // chiado ou silêncio: qualquer janela serve
    if (best > 0.3) for (let g = low; g <= top; g++) if (like[g] > 0.9 * best && like[g] >= like[g - 1] && like[g] >= like[g + 1]) {      // o primeiro pico alto; os outros são oitavas dele
      const bend = like[g - 1] - 2 * like[g] + like[g + 1];
      cycle = g + (bend < 0 ? (like[g - 1] - like[g + 1]) / bend / 2 : 0); break;
    }
    return Math.max(1, Math.floor(LOOK * hz / cycle)) * cycle * by;
  }
  #read(late) {
    const size = this.#ring.length, p = this.#at - clamp(late, 0, size - 3) - 1 + size, k = Math.floor(p), f = p - k;
    return this.#ring[k % size] * (1 - f) + this.#ring[(k + 1) % size] * f;
  }
  /** As contas caras: como está o gesto neste instante. */
  #shape() {
    const k = this.#kind, t = this.#t, len = this.#len, r = this.#rate;
    let semi = 0, hz = 0, res = 3, side = 0, late = 0, end = len;
    if (k === UP) semi = 2 * ease(t / 0.14) + 0.35 * ease((t - 0.22) / 0.2) * Math.sin(TAU * 5.5 * t);
    else if (k === DOWN) { end = Math.min(len, 0.75); semi = -5 * (ease(t / (0.35 * end)) - ease((t - 0.55 * end) / (0.45 * end))); }
    else if (k === RISE || k === FALL) { end = 0.24; semi = (k === RISE ? -4 : 4) * (1 - ease(t / 0.22)); }
    else if (k === DIVE) { end = 0.75; semi = -12 * clamp(t / 0.6, 0, 1) ** 1.3; this.#vol = 1 - 0.7 * ease((t - 0.5) / 0.2); }
    else if (k === LEFT || k === RIGHT) {                   // o lado e, para quem ouve num alto-falante só, o tom que cede enquanto a nota passa
      end = Math.max(len, 0.45); const go = ease(t / 0.18) - ease((t - end + 0.22) / 0.22);
      side = (k === LEFT ? -0.95 : 0.95) * go; late = 0.008 * go * r;
    } else if (k === OPEN || k === SHUT) { end = Math.min(len, 0.45); const go = ease(t / end); hz = 450 * 2 ** (2.7 * (k === OPEN ? go : 1 - go)); }
    else if (k === HALF) { hz = 380 * 2 ** (2.8 * Math.sin(Math.PI * this.#pos)); res = 4.5; end = WAIT; }
    else if (k === FULL) {
      const th = TAU * this.#pos; end = WAIT; this.#back = 0.5 - 0.5 * Math.cos(th);
      late = 0.01 * this.#back * r; side = 0.95 * Math.sin(th); this.#vol = 1 - 0.4 * this.#back; this.#dull = 1 - Math.exp(-TAU * 900 / r);
    } else { end = 0.12; this.#g = 1 - Math.exp(-TAU * 1100 / r); }
    this.#slip = (late - this.#late) / EVERY;                // o atraso anda a cada amostra: aos degraus, chiaria
    this.#step = semi ? (1 - 2 ** (semi / 12)) / this.#span : 0;
    if (hz) { this.#g = Math.tan(Math.PI * Math.min(hz, r * 0.4) / r); this.#q = 1 / res; this.#h = 1 / (1 + this.#g * (this.#g + this.#q)); }
    const a = (side + 1) * Math.PI / 4; this.#left = Math.cos(a) * Math.SQRT2; this.#right = Math.sin(a) * Math.SQRT2;
    if (t >= end || this.#won && this.#pos >= 1) this.#out = true;
  }
  step(s) {
    const size = this.#ring.length, r = this.#rate;
    this.#ring[this.#at] = s; this.#at = (this.#at + 1) % size;
    if (this.#kind === 0) { this.l = this.r = s; return; }
    const k = this.#kind;
    if (k === HALF || k === FULL) this.#pos = Math.min(this.#to, this.#pos + 1 / ((k === HALF ? 0.45 : 0.8) * r));       // o som segue o dedo, sem pular
    if (this.#n === 0) this.#shape();
    this.#n = (this.#n + 1) % EVERY; this.#t += 1 / r;
    this.#w += (this.#out ? -1 : 1) / (IN * r);
    if (this.#w >= 1) this.#w = 1;
    let y = s;
    if (k === TIE) {                                        // o ataque: só o agudo da nota, que some em centésimos
      this.#a += (s - this.#a) * this.#g; this.#z += (s - this.#a - this.#z) * 0.7;
      y = s + this.#z * 4 * Math.exp(-this.#t / 0.045);
    } else if (k === HALF || k >= OPEN) {
      const v1 = this.#h * (this.#s1 + this.#g * (s - this.#s2)), v2 = this.#s2 + this.#g * v1;
      this.#s1 = 2 * v1 - this.#s1; this.#s2 = 2 * v2 - this.#s2;
      y = v1 * this.#q * 0.82 + s * 0.18;
      const u = 1 / Math.min(LEVEL * r, this.#t * r);       // no volume de quem entrou
      this.#in += (s * s - this.#in) * u; this.#got += (y * y - this.#got) * u;
      this.#gain += (clamp(Math.sqrt((this.#in + 1e-8) / (this.#got + 1e-8)), 0.5, 6) - this.#gain) * Math.min(1, 200 / r);
      y *= this.#gain * MORE;
    } else if (k === LEFT || k === RIGHT || k === FULL) {
      y = this.#read(this.#late += this.#slip);
      if (k === FULL) { this.#a += (y - this.#a) * this.#dull; this.#z += (this.#a - this.#z) * this.#dull; y += (this.#z - y) * 0.8 * this.#back; }
      y *= MORE * this.#vol;
    } else {
      this.#p += this.#step; this.#p -= Math.floor(this.#p);
      const o = this.#p < 0.5 ? this.#p + 0.5 : this.#p - 0.5, a = Math.sin(Math.PI * this.#p), b = Math.sin(Math.PI * o);
      y = (this.#read(this.#p * this.#span) * a * a + this.#read(o * this.#span) * b * b) * MORE * this.#vol;
    }
    this.l = s + (y * this.#left - s) * this.#w; this.r = s + (y * this.#right - s) * this.#w;
    if (this.#out && this.#w <= 0) { this.l = this.r = s; this.#kind = 0; if (this.#next) { const [kind, len] = this.#next; this.#next = null; this.#go(kind, len); } }
  }
}

const SHORT = 0.26, LONG = 1.4, LATE = 0.08;                // segundos de um gesto; o som só muda uns 80 ms depois do dedo
/** Quem percebe os gestos que valeram, a cada quadro, e os conta ao som. all: as notas do Expert, para nenhum gesto entrar na nota seguinte; moves: o que a gravação já faz (moves.js), ou null. */
export class Watch {
  constructor(all, moves) { this.all = all.map(n => n[0]); this.moves = moves; this.i = 0; this.blue = false; this.moon = null; this.won = null; }
  #len(now) { while (this.i < this.all.length && this.all[this.i] < now + 60) this.i++; return clamp(((this.all[this.i] ?? 1e9) - now) / 1000 - LATE, SHORT, LONG); }
  /** lanes: quantas pistas. O nome do gesto, ou 0. */
  #kind(n) {
    if (n.tie) return TIE;
    const real = this.moves?.some(m => m[2] !== 3 && Math.abs((n.from ? m[1] : m[0]) - n.ms) <= 3);
    if (n.from) { const up = n.mask > n.from.mask; return real ? up ? OPEN : SHUT : up ? RISE : FALL; }
    const d = n.pull?.includes(2) ? UP : n.pull?.includes(4) ? DOWN : 0;
    if (d) return real ? d === UP ? OPEN : SHUT : d;
    const s = n.pull?.[0] ? 0 : 1;
    return n.pull ? (n.pull[s] === 1) === (s === 0) ? RIGHT : LEFT : 0;
  }
  /** to: { gesture(kind, len), turn(part, won), cut() }. */
  step(now, play, moons, to) {
    if (play.spOn && !this.blue) to.gesture(DIVE, 1);
    else if (play.gest) { const k = this.#kind(play.gest); if (k) to.gesture(k, this.#len(now)); }
    this.blue = play.spOn; play.gest = null;
    const won = moons.won && moons.won !== this.won ? moons.won.m : null, m = moons.hand ?? won, on = m && (won || moons.part > 0.05);
    this.won = moons.won;
    if (on && this.moon !== m) { this.moon = m; to.gesture(m.kind === 2 ? FULL : HALF, WAIT); }
    if (on) to.turn(won ? 1 : moons.part, !!won); else if (this.moon && !m) to.cut();
    if (won || !m) this.moon = null;
  }
}
