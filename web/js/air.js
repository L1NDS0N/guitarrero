// A câmera sempre chega atrasada, e cada imagem com um atraso. Em vez de alargar a janela de acerto, as regras correm LAG ms atrás do som:
// quando o relógio delas passa pela hora do beliscão, ele já chegou, e vale a hora em que foi feito. Air.java é igual, conferido por roteiro.
const SPARE = 12, LEAST = 30, MOST = 400;                    // ms
/** Quanto esperar: cabe o atraso de 95% das imagens. ages: ms entre a imagem e a resposta; fix: o que a pessoa acertou a mais no compasso. */
export function lagOf(ages, fix = 0) {
  const s = [...ages].sort((a, b) => a - b);
  return Math.min(MOST, Math.max(LEAST, Math.round((s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] : 100) + fix + SPARE)));
}
/** O quanto a pessoa saiu do compasso, pelo meio das batidas: vira o fix. Com poucas, ou espalhadas demais, null. */
export function fixOf(offs) {
  const s = [...offs].sort((a, b) => a - b), n = s.length;
  if (n < 5 || s[Math.floor(n * 0.75)] - s[Math.floor(n * 0.25)] > 90) return null;
  return Math.min(200, Math.max(-60, Math.round(s[n >> 1])));
}

const SLOWER = 0.05, FASTER = 0.02;                          // quanto a espera muda por ms: as regras andam 5% mais devagar, ou 2% mais depressa, e ninguém nota
export class Air {
  constructor(lag, fix = 0) { this.lag = this.want = lag; this.fix = fix; this.line = []; this.held = this.last = 0; }
  /** Cada mão tem o seu ritmo: o aviso de uma pode chegar depois do de um instante mais novo da outra, e entra no lugar dele. */
  put(t, held) {
    const line = this.line, at = t - this.fix, diff = held ^ this.last;
    let i = line.length;
    while (i && line[i - 1][0] > at) line[--i][1] ^= diff;
    line.splice(i, 0, [at, (i ? line[i - 1][1] : this.held) ^ diff]);
    this.last = held;
  }
  /** now: o mesmo relógio de put. Como Input.read: pistas seguradas e as apertadas agora. A espera vai aos poucos até want, que muda se a leitura fica mais lenta ou mais rápida no meio da música (#242). */
  read(now) {
    const ms = this.now === undefined ? 0 : Math.max(0, now - this.now);
    this.now = now;
    this.lag += Math.max(-ms * FASTER, Math.min(ms * SLOWER, this.want - this.lag));
    let down = 0;
    while (this.line.length && this.line[0][0] <= now - this.lag) { const h = this.line.shift()[1]; down |= h & ~this.held; this.held = h; }
    return { held: this.held | down, down };
  }
}
