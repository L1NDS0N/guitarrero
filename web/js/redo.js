// Notas de cada música do Estúdio: o botão Atualizar música, que faz numa escuta só o que faltar (notas, acordes e volume), e a volta às notas de antes. Nenhum dos dois apaga recorde: cada mapa guarda os seus.
import { lacks, partOf, undo, update, why } from './studio.js';

const WHAT = { notas: 'notas melhores', acordes: 'acordes mais certos', volume: 'o seu instrumento mais alto na partida' };
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const join = list => list.join(', ').replace(/, ([^,]+)$/, ' e $1');

export class Redo {
  #at = {}; #asking = null; #run = null; #said = null;      // #at: a linha de cada música na tela; #asking: a que espera saber o que fazer com as notas da pessoa; #said: [id, aviso]
  /** lead(): silêncio das notas; turn() espera a vez e prende o Estúdio, free() solta; done(id, o que mudou na ficha); redraw(). */
  constructor(home) { this.home = home; }

  row(s) {
    const box = this.#at[s.id] = el('div', '', 'notas'), bar = el('div', '', 'botoes'), empty = !s.notes.some(n => n), need = lacks(s);
    const act = (text, go, main) => { const b = el('button', text, main ? 'principal' : ''); b.type = 'button'; b.setAttribute('aria-label', `${text}: ${s.title}`); b.onclick = go; bar.append(b); return b; };
    const say = el('p');
    say.setAttribute('role', 'status');
    if (this.#run?.id === s.id) {
      const p = this.#run.bar = el('progress');
      p.max = 1; if (this.#run.v !== null) p.value = this.#run.v; p.setAttribute('aria-label', `Atualizando ${s.title}`);
      say.textContent = this.#run.v === null ? 'Na fila: começa quando a outra música acabar.' : 'Atualizando a música. Se a página fechar, ela continua como estava.';
      act('Parar', () => this.#run?.stop.abort());
      box.append(say, p, bar);
      return box;
    }
    if (this.#asking === s.id) {
      say.textContent = 'Você editou estas notas. Quer trocar pelas novas ou ficar com as suas? As suas ficam guardadas para voltar.'; say.className = 'aviso';
      act('Ficar com as minhas', () => { this.#asking = null; if (need.length > 1 || !s.lifts?.includes(partOf(s))) this.#start(s, false); else this.#draw(s); }, true);
      act('Trocar pelas novas', () => { this.#asking = null; this.#start(s, true); });
    } else {
      say.textContent = this.#said?.[0] === s.id ? this.#said[1] : empty || !need.length ? '' : s.hand && need.includes('notas') && need.length === 1 ? 'Há notas novas para esta música, e você editou as de agora.' : `Atualizar traz ${join(need.map(k => WHAT[k]))}. Seus recordes não se apagam.`;
      if (need.length) act(empty ? 'Criar as notas' : 'Atualizar música', () => { if (s.hand && !empty && need.includes('notas')) { this.#asking = s.id; this.#said = null; this.#draw(s); this.#at[s.id].querySelector('button')?.focus(); } else this.#start(s, false); });
      if (s.back) act('Voltar às notas de antes', () => this.#back(s));
    }
    if (say.textContent) box.append(say);
    if (bar.children.length) box.append(bar);
    box.hidden = !box.children.length;
    return box;
  }
  on(id) { return this.#run?.id === id; }
  /** A música foi apagada: para a conversão dela e esquece o que se disse. */
  drop(id) {
    if (this.#run?.id === id) this.#run.stop.abort();
    if (this.#said?.[0] === id) this.#said = null;
    if (this.#asking === id) this.#asking = null;
    delete this.#at[id];
  }
  #draw(s) { this.#at[s.id]?.replaceWith(this.row(s)); }
  #end(s, text, diff) {
    if (!this.#at[s.id]) return;                             // apagada no meio
    this.#said = [s.id, text];
    if (diff) this.home.done(s.id, diff); else this.#draw(s);
  }
  async #start(s, mine) {
    if (this.#run) return this.#end(s, 'Uma música de cada vez: espere a outra acabar.');
    const run = this.#run = { id: s.id, v: null, stop: new AbortController() }, { signal } = run.stop, rev = s.rev ?? 0, had = s.notes.some(n => n);
    this.#said = null; this.#draw(s);
    await this.home.turn();
    let text, diff;
    try {
      if (signal.aborted) throw Object.assign(new Error('cancelada'), { code: 'cancelada' });
      run.v = 0; this.#draw(s);
      diff = await update(s.id, this.home.lead(), v => { run.v = v; run.bar.value = v; }, signal, mine);
      text = !had ? 'Notas prontas.' : (diff.rev ?? rev) !== rev ? 'Música atualizada, com notas novas. Os recordes de antes ficaram guardados com as notas de antes.' : 'Música atualizada. As notas e os recordes são os mesmos.';
    } catch (e) { text = why(e.code); diff = e.diff; }
    this.#run = null;
    this.home.free();
    this.#end(s, text, diff);
  }
  async #back(s) {
    try { const diff = await undo(s.id); this.#end(s, 'As notas de antes voltaram, com os recordes delas.', diff); } catch (e) { this.#end(s, why(e.code)); }
  }
}
