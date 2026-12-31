// Relógio e placar entre dois aparelhos. Android: Sync.java, igual e conferido por roteiro.
const KEEP = 60000, MOST = 40, AGE = 0.0002, SLEW = 0.005;

/** Relógio do servidor visto daqui, no estilo NTP. Tempos em ms de um relógio que nunca salta (performance.now). */
export class SyncClock {
  constructor() { this.clear(); }
  clear() { this.l = []; this.want = this.off = this.last = 0; this.rtt = Infinity; }

  /** Uma resposta: hora daqui na ida, hora de lá, hora daqui na volta. */
  add(sent, server, got) {
    this.l.push([got - sent, server - (sent + got) / 2, got]);
    while (this.l.length > MOST || got - this.l[0][2] > KEEP) this.l.shift();
    // Quanto mais rápida a resposta, menos a rede pode ter errado; amostra velha vale menos, porque os relógios andam em passos diferentes
    const cost = s => s[0] + (got - s[2]) * AGE;
    this.rtt = Math.min(...this.l.map(s => s[0]));
    const min = Math.min(...this.l.map(cost));
    let sum = 0, all = 0;
    for (const s of this.l) { const w = 1 / (1 + (cost(s) - min) ** 2); sum += w; all += w * (s[1] - this.l[0][1]); }
    this.want = this.l[0][1] + all / sum;
  }

  /** Hora do servidor. Com hold (partida em curso), a correção é de no máximo 5 ms por segundo; fora dela, imediata. */
  now(t, hold = false) {
    const max = hold ? Math.max(0, t - this.last) * SLEW : Infinity;
    this.off += Math.max(-max, Math.min(max, this.want - this.off));
    this.last = t;
    return t + this.off;
  }
}

const AHEAD = 400, SPAN = 2500, LATE = 1000;

/** Placar da outra pessoa: a mensagem mais nova vale, e entre uma e outra ele segue no ritmo recente por pouco tempo. */
export class Ghost {
  constructor() { this.n = -1; this.at = 0; this.score = this.shown = 0; this.mult = 1; this.combo = 0; this.rock = 500; this.l = []; this.over = 0; }

  /** Devolve false se a mensagem chegou atrasada ou repetida. m.at: tempo da música lá. */
  push(m) {
    if (m.n <= this.n) return false;
    this.n = m.n; this.at = m.at; this.score = m.score; this.mult = m.mult; this.combo = m.combo; this.rock = m.rock;
    this.l.push([m.at, m.score]);
    while (this.l.length > 2 && m.at - this.l[1][0] >= SPAN) this.l.shift();
    return true;
  }

  /** Placar para mostrar no tempo now da música. Só anda para trás se ficou um segundo acima do verdadeiro. */
  look(now) {
    const a = this.l[0], b = this.l[this.l.length - 1];
    let v = this.score;
    if (b && b[0] - a[0] >= 500 && this.combo > 0) v += (b[1] - a[1]) / (b[0] - a[0]) * Math.max(0, Math.min(AHEAD, now - this.at));
    v = Math.floor(v);
    if (v >= this.shown) this.over = now;
    if (v >= this.shown || now - this.over > LATE) this.shown = v;
    return this.shown;
  }
}

/** O ponteiro de outra pessoa anda até o valor que chegou, em vez de pular; dt em ms. */
export const glide = (v, want, dt) => (Math.abs(want - v) < 1 ? want : v + (want - v) * (1 - Math.exp(-dt / 120)));

const WINDOW = 600, FROM = 12, TILL = 4, STEP = 0.005, MOST_STEPS = 4;
/**
 * A música daqui na hora combinada com a sala. slip: quantos ms ela está adiante (positivo) ou atrás da hora. Devolve a velocidade a que deve tocar:
 * 1, ou até 2% a mais ou a menos, de meio em meio por cento, que mal se ouve. Vale a do meio das medidas de WINDOW ms, para uma leitura ruim não mexer em nada.
 */
export class Chase {
  constructor() { this.l = []; this.speed = 1; }
  step(t, slip) {
    this.l.push([t, slip]);
    while (t - this.l[0][0] > WINDOW) this.l.shift();
    if (t - this.l[0][0] < WINDOW * 0.8) return this.speed;
    const s = this.l.map(v => v[1]).sort((a, b) => a - b), mid = s[s.length >> 1], far = Math.abs(mid);
    if (far <= TILL || this.speed === 1 && far < FROM) return this.speed = 1;
    return this.speed = 1 - Math.sign(mid) * Math.min(MOST_STEPS, Math.ceil(far / 25)) * STEP;
  }
}

/** Placar em uma linha curta para a ligação direta, e a volta (null se não servir). */
export const pack = m => [m.n, m.at, m.score, m.combo, m.mult, m.rock].join();
export function unpack(s) {
  if (typeof s !== 'string' || !/^\d{1,7},-?\d{1,8}(,\d{1,10}){4}$/.test(s)) return null;
  const [n, at, score, combo, mult, rock] = s.split(',').map(Number);
  return mult >= 1 && rock <= 1000 ? { n, at, score, combo, mult, rock } : null;
}

/**
 * Cantar na sala: quem ouve a voz toca LEAD ms atrás de quem canta, e ela chega na hora certa da música. É uma folga fixa, maior que o caminho de uma
 * boa ligação: o microfone, medido por quem canta, a rede e o preparo do som. O que sobra dela a voz espera em rtc.js (hold).
 */
export const LEAD = 400;
/** Quanto esta pessoa toca atrás: só quem não canta, e só com alguém cantando para todos. */
export const behind = (hear, part, others) => (hear && part !== 'voz' && others.includes('voz') ? LEAD : 0);
