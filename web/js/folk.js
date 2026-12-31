// A turma no menu: mouse por cima ou toque acende a silhueta e diz quem é; clique ou segundo toque, e a pessoa reage.
// "Quintal" recolhe o menu e mostra todos; ali as setas passam de um para o outro. Igual a Folk.java. Durante a música, nada disto vale.
import { crowd } from './yard.js';
import { W, H, side } from './art.js';

export const STAY = 6000;                                    // quanto o nome fica depois do toque

export class Folk {
  lit = -1; /** a conversa aberta (rodaview.js): aí os toques e as setas são dela */ roda = null; #until = 0; #now = 0; #opt; #T; #screen; #go; #tag;

  /** screen() diz a tela, ou nada com uma janela aberta; go(tela) troca de tela. */
  constructor(texts, opt, screen, go, touch) {
    this.#T = texts; this.#opt = opt; this.#screen = screen; this.#go = go;
    const el = (tag, id, text) => Object.assign(document.createElement(tag), { id, textContent: text }), room = el('section', 'gente', '');
    const open = el('button', 'abrir-quintal', ''), back = el('button', 'fechar-quintal', texts.back); back.classList.add('voltar');
    open.type = back.type = 'button';
    open.append(Object.assign(document.createElement('i')), el('b', '', texts.open), el('small', '', texts.sub)); open.firstChild.dataset.peca = 'candeeiro';
    room.dataset.in = 'quintal'; room.hidden = true;
    room.setAttribute('aria-label', texts.open);
    room.append(back, el('p', 'gente-dica', touch ? texts.touch : texts.mouse));
    this.#tag = el('p', 'quem', '');
    this.#tag.setAttribute('role', 'status');
    document.querySelector('#canto').append(open);
    document.querySelector('#abrir-vida').before(room, this.#tag);
    open.onclick = () => go('quintal');
    back.onclick = () => go('menu');
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && this.#on() && !this.roda?.on) this.#light(this.#find(e), Infinity); });
    addEventListener('pointerdown', e => { if (this.#on() && !this.#over(e)) if (this.roda?.on) { e.preventDefault(); this.roda.tap(this.#find(e)); } else this.tap(this.#find(e), e.pointerType === 'mouse'); });
    addEventListener('keydown', e => {
      if (screen() !== 'quintal' || this.roda?.on && e.key !== 'Escape' || e.target.id?.startsWith('roda-') && e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
      const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (by) this.next(by);
      else if (e.key === 'Escape') go('menu');
      else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && e.target.tagName !== 'BUTTON') this.poke();
      else return;
      e.preventDefault();
    });
  }
  #on() { return ['menu', 'quintal'].includes(this.#screen()); }
  #over(e) { return !!e.target.closest?.('button, a, dialog, input, .papel, .quadro, .folheto, #itens, #continuar'); }      // o que está por cima do quintal
  /** O menu cobre a tela toda; o quintal cabe nela inteiro. */
  #scale() { return this.#screen() === 'quintal' ? Math.min(innerWidth / (W + 2 * side()), innerHeight / H) : Math.max(innerWidth / W, innerHeight / H); }
  #find(e) {
    const k = this.#scale();
    return this.#over(e) ? -1 : crowd.at((e.clientX - innerWidth / 2) / k + W / 2, (e.clientY - innerHeight / 2) / k + H / 2);
  }
  #light(who, until) {
    if (who !== this.lit) { this.lit = who; crowd.glow(who); }
    this.#until = until;
  }

  tap(who, sure) {
    const same = who >= 0 && (sure || who === this.lit);
    this.#light(who, sure ? Infinity : this.#now + STAY);
    if (same) this.poke();
  }
  poke() { if (this.lit >= 0) crowd.poke(this.lit, this.#opt.calm ? 0 : this.#screen() === 'quintal' ? 2 : 1); }
  /** Setas: o vizinho de lá ou de cá. */
  next(by) {
    const all = this.#T.names.map((n, i) => [i, crowd.box(i)]).filter(([, b]) => b).sort(([, a], [, b]) => a[0] + a[2] / 2 - b[0] - b[2] / 2).map(([i]) => i), i = all.indexOf(this.lit);
    if (all.length) this.#light(all[i < 0 ? (by > 0 ? 0 : all.length - 1) : (i + by + all.length) % all.length], Infinity);
  }
  /** Botões novos do controle; verdadeiro: eram para cá. */
  pad(down) {
    if (this.#screen() !== 'quintal') return false;
    if (this.roda?.on) { if (down & 2) this.#go('menu'); return true; }
    if (down & (1 << 12 | 1 << 14)) this.next(-1);
    else if (down & (1 << 13 | 1 << 15)) this.next(1);
    else if (down & 1 << 9 && this.roda) this.roda.join();
    else if (down & (1 | 1 << 9)) this.poke();
    else if (down & 2) this.#go('menu');
    return true;
  }
  /** Onde a caixa de alguém cai na página: o meio, o alto da cabeça e o pé. */
  spot(b) { const k = this.#scale(); return { x: (b[0] + b[2] / 2 - W / 2) * k + innerWidth / 2, head: (b[1] - H / 2) * k + innerHeight / 2, foot: (b[1] + b[3] - H / 2) * k + innerHeight / 2 }; }
  /** Um quadro: o nome acompanha a pessoa. */
  step(t) {
    this.#now = t;
    if (this.lit < 0) { this.#tag.hidden = true; return; }
    const b = crowd.box(this.lit);
    if (!this.#on() || !b || t > this.#until) return this.#light(-1, 0);
    const k = this.#scale(), tag = this.#tag, x = (b[0] + b[2] / 2 - W / 2) * k + innerWidth / 2, y = (b[1] - H / 2) * k + innerHeight / 2;
    tag.hidden = false;
    if (tag.textContent !== this.name) tag.textContent = this.name;
    const half = tag.offsetWidth / 2 + 8;
    tag.style.transform = `translate(${Math.min(innerWidth - half, Math.max(half, x))}px, ${Math.max(tag.offsetHeight + 64, y - 6)}px) translate(-50%, -100%)`;
  }
  get name() { return this.#T.names[this.lit] ?? ''; }
}
