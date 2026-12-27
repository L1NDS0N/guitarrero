// Escolinha de Libras: a pessoa vê o sinal, imita vendo a própria mão, e três acertos o põem na música. Sem pressa e sem erro que custe.
// maos.js a mostra no lugar dos pinos, na web e na página do Android.
import { SIGNS } from './libras.js';
const HOLD = 450, TIMES = 3, NEXT = 1500;                    // ms parada no sinal para valer; acertos para aprender; pausa até a próxima letra
export const ENOUGH = 2;                                     // com uma letra só não há o que tocar
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; if (tag === 'button') e.type = 'button'; return e; };

export class Escola {
  /** known: pistas já aprendidas, na ordem. learned(lista): guardar. */
  constructor(known, learned) {
    this.known = known; this.learned = learned;
    this.box = el('div', '', 'escola');
    this.list = el('div', '', 'letras'); this.list.setAttribute('role', 'group'); this.list.setAttribute('aria-label', 'Letras');
    this.list.append(...SIGNS.map((s, l) => { const b = el('button'), i = el('i'); i.style.setProperty('--n', l); b.append(i, el('b', s.key), el('small', s.color)); b.onclick = () => this.pick(l); return b; }));
    this.big = el('i', '', 'sinal'); this.name = el('b', '', 'nome'); this.how = el('span'); this.fire = el('span', '', 'acertos'); this.fire.setAttribute('role', 'img');
    this.now = el('div', '', 'ensino'); this.now.append(this.big, this.name, this.how, this.fire);
    this.box.append(this.list, this.now);
    this.pick(Math.max(0, SIGNS.findIndex((_, l) => !known.includes(l))));
  }
  get ready() { return this.known.length >= ENOUGH; }
  pick(l) { this.at = l; this.good = this.known.includes(l) ? TIMES : 0; this.from = 0; this.free = false; this.next = 0; this.draw(); }
  draw() {
    const s = SIGNS[this.at];
    [...this.list.children].forEach((b, l) => { const ok = this.known.includes(l); b.setAttribute('aria-pressed', l === this.at); b.classList.toggle('sabe', ok); b.setAttribute('aria-label', `${SIGNS[l].key}, ${SIGNS[l].color}${ok ? ', aprendida' : ''}`); });
    this.big.style.setProperty('--n', this.at);
    this.name.textContent = `${s.key} de ${s.color}`; this.how.textContent = s.how;
    this.fire.textContent = '●'.repeat(this.good) + '○'.repeat(TIMES - this.good); this.fire.setAttribute('aria-label', `${this.good} de ${TIMES} acertos`);
  }
  /** O que as câmeras veem agora: held, as letras das duas mãos; hands, quantas mãos aparecem. Devolve o recado para a pessoa. */
  step(t, held, hands) {
    const s = SIGNS[this.at], on = held >> this.at & 1;
    if (this.next) { if (t < this.next) return `Aprendeu o ${s.key}! Ele já entra na música.`; const l = SIGNS.findIndex((_, k) => !this.known.includes(k)); if (l >= 0) this.pick(l); else this.next = 0; }
    if (!on) { this.from = 0; this.free = true; } else if (this.free) {      // entre um acerto e outro, a mão desfaz o sinal
      this.from ||= t;
      if (t - this.from >= HOLD) {
        this.free = false; this.from = 0;
        if (this.good < TIMES && ++this.good === TIMES) { this.known = [...this.known, this.at].sort((a, b) => a - b); this.learned(this.known); this.next = t + NEXT; }
        this.draw();
      }
    }
    if (!hands) return 'Mostre uma das mãos para a câmera.';
    if (on) return this.free ? 'Isso! Segure um pouco.' : this.good < TIMES ? 'Certo! Desfaça a mão e faça de novo.' : 'Certo!';
    const other = SIGNS.findIndex((_, l) => held >> l & 1);
    return other >= 0 ? `Isso parece o ${SIGNS[other].key}. ${s.how}` : `Faça como no desenho, que é o seu espelho: a mão direita fica assim.`;
  }
}
