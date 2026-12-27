// Notas de cada música do Estúdio: refazer com o gerador de agora e voltar às de antes. Avisa dos recordes antes de agir.
import { redo, stale, undo, why } from './studio.js';

const ASK = {
  refazer: ['Refazer', 'O jogo escuta a música de novo e troca as notas das quatro dificuldades. Os recordes desta música são apagados, porque com outras notas os pontos não se comparam. Os acordes, a letra e as batidas que você acertou ficam, e as notas de agora ficam guardadas para voltar.'],
  voltar: ['Voltar', 'As notas de antes voltam, com os acordes, a letra e as batidas de então, e as de agora ficam guardadas no lugar delas. Os recordes desta música são apagados, porque com outras notas os pontos não se comparam.'],
};
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };

export class Redo {
  #at = {}; #asking = null; #run = null; #said = null;      // #at: a linha de cada música na tela; #said: [id, aviso]
  /** lead(): silêncio das notas; lock(true): false se já há conversão andando; done(id, o que mudou na ficha). */
  constructor(home) { this.home = home; }

  row(s) {
    const box = this.#at[s.id] = el('div', '', 'notas'), bar = el('div', '', 'botoes'), empty = !s.notes.some(n => n);
    const act = (text, go, main) => { const b = el('button', text, main ? 'principal' : ''); b.type = 'button'; b.setAttribute('aria-label', `${text}: ${s.title}`); b.onclick = go; bar.append(b); return b; };
    const say = el('p'), ask = this.#asking?.[0] === s.id && ASK[this.#asking[1]];
    say.setAttribute('role', 'status');
    if (this.#run?.id === s.id) {
      const p = this.#run.bar = el('progress');
      p.max = 1; p.value = this.#run.v; p.setAttribute('aria-label', `Refazendo as notas de ${s.title}`);
      say.textContent = 'Refazendo as notas. Se a página fechar, ficam as de antes.';
      act('Parar', () => this.#run?.stop.abort());
      box.append(say, p, bar);
    } else if (ask) {
      const what = this.#asking[1], text = el('p', ask[1], 'aviso');
      act(`${ask[0]} e apagar os recordes`, () => { this.#asking = null; if (what === 'refazer') this.#start(s); else this.#back(s); }, true);
      act('Deixar como está', () => this.#ask(s, null));
      box.append(text, bar);
    } else {
      say.textContent = this.#said?.[0] === s.id ? this.#said[1] : !empty && stale(s) ? 'Estas notas são de uma versão antiga do jogo.' : '';
      if (stale(s) || s.hand) act(empty ? 'Criar as notas' : 'Refazer as notas', () => (empty ? this.#start(s) : this.#ask(s, 'refazer')));
      if (s.back) act('Voltar às notas de antes', () => this.#ask(s, 'voltar'));
      if (say.textContent) box.append(say);
      if (bar.children.length) box.append(bar);
      box.hidden = !box.children.length;
    }
    return box;
  }
  on(id) { return this.#run?.id === id; }
  /** A música foi apagada: para a conversão dela e esquece o que se disse. */
  drop(id) {
    if (this.#run?.id === id) this.#run.stop.abort();
    if (this.#said?.[0] === id) this.#said = null;
    if (this.#asking?.[0] === id) this.#asking = null;
    delete this.#at[id];
  }
  #draw(s) { this.#at[s.id]?.replaceWith(this.row(s)); }
  #ask(s, what) {
    const was = this.#asking;
    this.#asking = what && [s.id, what]; this.#said = null;
    if (was && was[0] !== s.id) this.home.redraw();          // a pergunta aberta em outra música fecha
    else this.#draw(s);
    this.#at[s.id].querySelector('button')?.focus();
  }
  #end(s, text, diff) {
    if (!this.#at[s.id]) return;                             // apagada no meio
    this.#said = [s.id, text];
    if (diff) this.home.done(s.id, diff); else this.#draw(s);
  }
  async #start(s) {
    if (!this.home.lock(true)) return this.#end(s, 'Espere acabar a conversão que está andando.');
    const run = this.#run = { id: s.id, v: 0, stop: new AbortController() };
    this.#said = null;
    this.#draw(s);
    let text, diff;
    try {
      diff = await redo(s.id, this.home.lead(), v => { run.v = v; run.bar.value = v; }, run.stop.signal);
      text = 'Notas novas prontas.';
    } catch (e) { text = why(e.code); }
    this.#run = null;
    this.home.lock(false);
    this.#end(s, text, diff);
  }
  async #back(s) {
    try { const diff = await undo(s.id); this.#end(s, 'As notas de antes voltaram.', diff); } catch (e) { this.#end(s, why(e.code)); }
  }
}
