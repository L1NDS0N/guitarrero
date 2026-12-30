// Notas de cada música do Estúdio: o botão Atualizar música, que faz numa escuta só o que faltar (notas, acordes e volume), a volta às notas de antes e a troca pelo mapa do outro gerador. Nada disso apaga recorde: cada mapa guarda os seus.
import { addTwin, curable, lacks, partOf, undo, update, useTwin, why } from './studio.js';

const WHAT = { notas: 'notas melhores', acordes: 'acordes mais certos', volume: 'o seu instrumento mais alto na partida' };
const READY = 'O mapa da IA está pronto, e já é o que toca. O de sempre ficou guardado, com os recordes dele.';
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const join = list => list.join(', ').replace(/, ([^,]+)$/, ' e $1');

export class Redo {
  #at = {}; #asking = null; #run = null; #said = null;      // #at: a linha de cada música na tela; #asking: a que espera saber o que fazer com as notas da pessoa; #said: [id, aviso]
  /** lead(): silêncio das notas; turn() espera a vez e prende o Estúdio, free() solta; done(id, o que mudou na ficha); changed() o andamento mudou. */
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
  /** O botão do mapa do outro gerador (#159, área de testes): [texto, o que faz], ou null se ele não serve para esta música. */
  other(s) { return s.twin ? [s.maker ? 'Usar o mapa de sempre' : 'Usar o mapa da IA', () => this.#swap(s)] : curable(s) ? ['Testar o mapa da IA', () => this.#start(s, false, true)] : null; }
  on(id) { return this.#run?.id === id; }
  /** O que está sendo feito nesta música, em palavras; vazio: nada. */
  doing(id) { return !this.on(id) ? '' : this.#run.v === null ? 'Na fila' : `Atualizando: ${Math.round(this.#run.v * 100)}%`; }
  /** A música foi apagada: para a conversão dela e esquece o que se disse. */
  drop(id) {
    if (this.#run?.id === id) this.#run.stop.abort();
    if (this.#said?.[0] === id) this.#said = null;
    if (this.#asking === id) this.#asking = null;
    delete this.#at[id];
  }
  #draw(s) { this.#at[s.id]?.replaceWith(this.row(s)); this.home.changed?.(); }
  #end(s, text, diff) {
    if (!this.#at[s.id]) return;                             // apagada no meio
    this.#said = [s.id, text];
    if (diff) this.home.done(s.id, diff); else this.#draw(s);
  }
  /** other: em vez de atualizar, faz o mapa do outro gerador. */
  async #start(s, mine, other = false) {
    if (this.#run) return this.#end(s, 'Uma música de cada vez: espere a outra acabar.');
    const run = this.#run = { id: s.id, v: null, stop: new AbortController() }, { signal } = run.stop, rev = s.rev ?? 0, had = s.notes.some(n => n);
    this.#said = null; this.#draw(s);
    await this.home.turn();
    let text, diff;
    try {
      if (signal.aborted) throw Object.assign(new Error('cancelada'), { code: 'cancelada' });
      run.v = 0; this.#draw(s);
      const say = v => { const was = run.v; run.v = v; if (run.bar) run.bar.value = v; if (Math.round(v * 100) !== Math.round(was * 100)) this.home.changed?.(); };
      diff = other ? await addTwin(s.id, this.home.lead(), say, signal) : await update(s.id, this.home.lead(), say, signal, mine);
      text = other ? READY : !had ? 'Notas prontas.' : (diff.rev ?? rev) !== rev ? 'Música atualizada, com notas novas. Os recordes de antes ficaram guardados com as notas de antes.' : 'Música atualizada. As notas e os recordes são os mesmos.';
    } catch (e) { text = why(e.code); diff = e.diff; }
    this.#run = null;
    this.home.free();
    this.#end(s, text, diff);
  }
  async #swap(s) {
    try { const diff = await useTwin(s.id); this.#end(s, diff.maker ? 'Você está com o mapa da IA.' : 'Você está com o mapa de sempre.', diff); } catch (e) { this.#end(s, why(e.code)); }
  }
  async #back(s) {
    try { const diff = await undo(s.id); this.#end(s, 'As notas de antes voltaram, com os recordes delas.', diff); } catch (e) { this.#end(s, why(e.code)); }
  }
}
