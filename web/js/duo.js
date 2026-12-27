// Sala de duas pessoas: o músico de cada uma vem para o lado da esteira e faz o que ela faz. A cena é shared/cena/web.c (pair, mood, cast);
// aqui, o que se sabe de cada pessoa. Android: Duo.java, igual e conferido por roteiro (tests/duo_test.mjs).
import { need, POWERS } from './game.js';

export const MISS = 1, STAR = 2, DOWN = 4, HIT = 8, SCARED = 16;       // os mesmos de shared/cena/web.c
export const HUES = ['rgb(70,190,215)', 'rgb(240,130,60)'];             // a cor da primeira pessoa da sala e a da segunda, também iguais lá
const SHOW = 700, PULSE = 90;                                           // ms de braços abertos depois do erro e de tranco no acerto
const soul = () => ({ combo: 0, chain: 0, misses: 0, rock: 500, powers: [], spell: null, exact: false, star: false, down: false, scared: false, hit: -1e9, miss: -1e9 });

export class Duo {
  /** players: as duas pessoas na ordem da sala, com { name, part }; me: qual é a deste aparelho. */
  constructor(players, me, mode) {
    Object.assign(this, { me, duel: mode === 'duelo', souls: [soul(), soul()] });
    this.who = [players[me], players[1 - me]].map(p => ({ name: p.name, part: p.part ?? 'guitarra' }));
    this.hues = [HUES[me], HUES[1 - me]];
  }

  #note(s, combo, missed, t) {
    if (missed || combo < s.combo) s.miss = t; else if (combo > s.combo) { s.hit = t; s.miss = -1e9; }
    s.combo = combo;
  }
  /** Acerto, erro e feitiço exatos, de uma partida que corre aqui: a minha (k = 0) ou a da outra pessoa refeita pelos eventos (k = 1); aí heard e hurt não contam mais. */
  play(k, p, t) {
    const s = this.souls[k];
    this.#note(s, p.combo, p.misses > s.misses, t);
    if (p.powers.length < s.powers.length) s.spell = s.powers[0];
    Object.assign(s, { exact: true, chain: p.chain, powers: [...p.powers], misses: p.misses, star: p.spOn, down: p.failed, scared: p.rock < 333 });
  }
  /** A cada quadro, na sala: a partida da outra pessoa, quando ela está sendo refeita aqui (rival.js); null, volta a valer o placar. */
  mate(p, t) { if (p) this.play(1, p, t); else this.souls[1].exact = false; }
  /** O placar da outra pessoa, que chega de 5 a 20 vezes por segundo: a sequência conta o acerto e o erro; o que passa da dobra dela é o Fogo Assombrado. */
  heard(m, t) {
    const s = this.souls[1];
    if (s.exact) return;
    const combo = m.combo ?? s.combo, k = s.star ? 2 : 1;
    s.chain = combo < s.combo ? combo * k : s.chain + (combo - s.combo) * k;
    this.#note(s, combo, combo === 0 && m.rock < s.rock, t);
    let level = 0;
    while (need(level + 1) <= s.chain) level++;
    Object.assign(s, { rock: m.rock, star: m.mult > 2 ** level, down: this.duel && m.rock <= 0, scared: m.rock < 333 });
  }
  /** A outra pessoa me enfeitiçou. */
  hurt(power) { if (!this.souls[1].exact) this.souls[1].spell = power; }
  /** O que o músico faz agora. */
  mood(k, t) {
    const s = this.souls[k];
    return (t - s.miss < SHOW ? MISS : 0) | (s.star ? STAR : 0) | (s.down ? DOWN : 0) | (t - s.hit < PULSE ? HIT : 0) | (s.scared ? SCARED : 0);
  }

  /** A cada quadro, antes do cenário. stage: duet, em yard.js; online: a outra pessoa está na sala. */
  step(t, stage, online = true) {
    stage.pair(this.who[0].part, this.who[1].part, this.me, this.duel);
    stage.mood(0, this.mood(0, t)); stage.mood(1, online ? this.mood(1, t) : DOWN);
    this.souls.forEach((s, k) => { if (s.spell) stage.cast(k, POWERS.indexOf(s.spell)); s.spell = null; });      // sai de um e chega no outro; só desenho, o efeito não espera
  }
}
