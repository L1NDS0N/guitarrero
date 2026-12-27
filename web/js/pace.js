// O perfil gráfico Automático: mede o ritmo dos quadros e troca de perfil sem susto. Só contas; igual a Pace.java, conferido por roteiro (tests/pace_test.mjs).
// Vale o quadro do meio de cada segundo: uma engasgada solta, por comprida que seja, não muda nada.
export const LEVELS = 4;                                    // 0 Alto, 1 Médio, 2 Leve, 3 Mínimo
export const MENU = 0, WAIT = 1, FLOW = 2, PLAZA = 3;        // onde o jogo está: menu, partida sem nota na esteira, com nota, na praça da entrada
const SLOW = 25, GASP = 40, CHOKE = 66, FINE = 20;          // ms do quadro do meio: abaixo de 40 por segundo, de 25, de 15; e folgado

export class Pace {
  /** level: o perfil da última vez; fails: quantas subidas seguidas não deram certo. */
  constructor(level = 0, fails = 0) { this.level = level; this.fails = fails; this.ms = []; this.sum = 0; this.bad = 0; this.good = 0; this.skip = 1; this.was = MENU; this.first = null; this.climbed = false; this.tired = false; this.done = false; }
  /** O desenho recomeçou (tela trocada, aplicativo que voltou): o segundo pela metade não vale. */
  rest() { this.ms.length = 0; this.sum = 0; }
  /** Passou um quadro de dt ms. Devolve se o perfil mudou. */
  frame(dt, mood) {
    if (mood !== this.was) {
      const late = !this.done && this.was === FLOW && this.bad >= 4;      // a música rodou pesada: troca agora que não há nota na esteira
      this.was = mood; this.rest(); this.good = 0; this.first = null;
      if (late) return this.fall(1);
      if (mood !== FLOW) this.bad = 0;
    }
    if (this.done || dt <= 0) return false;
    this.ms.push(dt); this.sum += dt;
    if (this.sum < 1000 || this.ms.length < 8) return false;
    const mid = this.ms.sort((a, b) => a - b)[this.ms.length >> 1];
    this.rest();
    if (this.skip) { this.skip--; return false; }           // o primeiro segundo depois de uma troca é lento em qualquer aparelho
    if (mid <= (mood === PLAZA ? CHOKE : SLOW)) {           // na praça o desenho é outro: só conta se estiver travando
      this.bad = 0; this.first = null;
      this.good = mid <= FINE ? this.good + 1 : 0;
      if (this.climbed && this.good >= 20) { this.climbed = false; this.fails = 0; }
      if (mood !== MENU || !this.level || this.climbed || this.tired || this.fails >= 3 || this.good < 8) return false;
      this.level--; this.climbed = true; this.good = 0; this.skip = 1;
      return true;
    }
    this.good = 0; this.bad++;
    this.first ??= [this.level, mid];
    if (this.level === LEVELS - 1) {                        // no mais leve e igual: o peso não era o desenho (economia de bateria, por exemplo)
      if (mood === FLOW || this.bad < 4 || this.first[0] === this.level || mid < this.first[1] * 0.9) return false;
      this.level = this.first[0]; this.done = true;
      return true;
    }
    if (mid > CHOKE ? this.bad < 2 : mood === FLOW ? this.bad < 6 || mid <= GASP : this.bad < 4) return false;
    return this.fall(mid > CHOKE ? 2 : 1);
  }
  fall(by) {
    this.bad = 0; this.skip = 1;
    if (this.level === LEVELS - 1) return false;
    if (this.climbed) { this.fails++; this.climbed = false; this.tired = true; }      // subiu e não deu: nesta abertura não tenta mais
    this.level = Math.min(LEVELS - 1, this.level + by);
    return true;
  }
}
