// A câmera sempre chega atrasada, e cada imagem com um atraso. Em vez de alargar a janela de acerto, as regras correm LAG ms atrás do som:
// quando o relógio delas passa pela hora do beliscão, ele já chegou, e vale a hora em que foi feito. Air.java é igual, conferido por roteiro.
const SPARE = 12, LEAST = 30, MOST = 260;                    // ms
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

export class Air {
  constructor(lag, fix = 0) { this.lag = lag; this.fix = fix; this.line = []; this.held = this.last = 0; }
  /** Cada mão tem o seu ritmo: o aviso de uma pode chegar depois do de um instante mais novo da outra, e entra no lugar dele. */
  put(t, held) {
    const line = this.line, at = t - this.fix, diff = held ^ this.last;
    let i = line.length;
    while (i && line[i - 1][0] > at) line[--i][1] ^= diff;
    line.splice(i, 0, [at, (i ? line[i - 1][1] : this.held) ^ diff]);
    this.last = held;
  }
  /** now: o mesmo relógio de put. Como Input.read: pistas seguradas e as apertadas agora. */
  read(now) {
    let down = 0;
    while (this.line.length && this.line[0][0] <= now - this.lag) { const h = this.line.shift()[1]; down |= h & ~this.held; this.held = h; }
    return { held: this.held | down, down };
  }
}
