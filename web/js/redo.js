// Notas de cada música do Estúdio: refazer com o gerador de agora, no instrumento que a pessoa escolher, e voltar às de antes. Avisa dos recordes antes de agir.
import { PARTS } from './band.js';
import { BLUE, PLAY } from './lift.js';
import { addParts, flat, partOf, partsOf, redo, redoChords, redoLift, stale, undo, untuned, usePart, why } from './studio.js';

const OF = { guitarra: 'da guitarra', baixo: 'do baixo', bateria: 'da bateria', teclado: 'do teclado', voz: 'da voz' }, THE = { guitarra: 'a guitarra mais alta', baixo: 'o baixo mais alto', bateria: 'a bateria mais alta', teclado: 'o teclado mais alto', voz: 'a voz mais alta' };
const DOING = { 'as notas': ['Refazendo as notas', 'ficam as de antes'], 'os acordes': ['Refazendo os acordes', 'ficam os de antes'], 'o som': ['Separando os instrumentos', 'a música toca como antes'] };
const ASK = {
  refazer: ['Refazer', k => `O jogo escuta a música de novo e troca as notas ${OF[k]} nas quatro dificuldades. Os recordes ${OF[k]} nesta música são apagados, porque com outras notas os pontos não se comparam. Os acordes também são refeitos, menos os que você corrigiu; a letra e as batidas que você acertou ficam, e as notas de agora ficam guardadas para voltar.`],
  fazer: ['Fazer', (k, now) => `O jogo escuta a música de novo e escreve as notas ${OF[k]}. As notas ${OF[now]} e os recordes delas ficam guardados: dá para trocar de instrumento quando quiser.`],
  voltar: ['Voltar', () => 'As notas de antes voltam, com os acordes, a letra e as batidas de então, e as de agora ficam guardadas no lugar delas. Os recordes desta música são apagados, porque com outras notas os pontos não se comparam.'],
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
      p.max = 1; p.value = this.#run.v; p.setAttribute('aria-label', `${DOING[this.#run.what][0]} de ${s.title}`);
      say.textContent = `${DOING[this.#run.what][0]}. Se a página fechar, ${DOING[this.#run.what][1]}.`;
      act('Parar', () => this.#run?.stop.abort());
      box.append(say, p, bar);
    } else if (ask) {
      const what = this.#asking[1], now = partOf(s), have = partsOf(s), text = el('p', '', 'aviso');
      let part = now;
      const go = act('', () => { this.#asking = null; if (what === 'refazer') this.#start(s, part); else this.#back(s); }, true);
      const tell = () => { const own = what === 'refazer' && !have.includes(part) ? ASK.fazer : ask; text.textContent = own[1](part, now); go.textContent = own === ASK.fazer ? `Fazer as notas ${OF[part]}` : `${own[0]} e apagar os recordes`; go.setAttribute('aria-label', `${go.textContent}: ${s.title}`); };
      act('Deixar como está', () => this.#ask(s, null));
      if (what === 'refazer') {
        const label = el('label', 'Qual instrumento você quer tocar? '), pick = el('select');
        pick.append(...Object.entries(PARTS).map(([k, name]) => { const o = el('option', k === now ? `${name} (o que você toca agora)` : have.includes(k) ? `${name} (já tem notas)` : name); o.value = k; o.selected = k === now; return o; }));
        pick.onchange = () => { part = pick.value; tell(); };
        label.append(pick); box.append(label);
      }
      tell();
      box.append(text, bar);
    } else {
      say.textContent = this.#said?.[0] === s.id ? this.#said[1] : !empty && stale(s) ? 'Estas notas são de uma versão antiga do jogo.' : untuned(s) ? 'Os acordes são de uma versão antiga do jogo. Acertar não mexe nas notas nem nos recordes.' : flat(s) ? `O jogo pode tocar ${THE[partOf(s)]}: ${Math.round(PLAY * 100)}%, e ${Math.round(BLUE * 100)}% com o fogo azul. Não mexe nas notas nem nos recordes.` : '';
      if (stale(s) || s.hand) act(empty ? 'Criar as notas' : 'Refazer as notas', () => (empty ? this.#start(s) : this.#ask(s, 'refazer')));
      if (untuned(s)) act('Acertar os acordes', () => this.#chords(s));
      else if (flat(s)) act(`Deixar ${THE[partOf(s)]}`, () => this.#lift(s));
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
    this.#at[s.id].querySelector('select, button')?.focus();
  }
  #end(s, text, diff) {
    if (!this.#at[s.id]) return;                             // apagada no meio
    this.#said = [s.id, text];
    if (diff) this.home.done(s.id, diff); else this.#draw(s);
  }
  #start(s, part = partOf(s)) {
    return this.#work(s, 'as notas', async (put, ...how) => {
      const fresh = part !== partOf(s) && !partsOf(s).includes(part);
      if (fresh) put(await addParts(s.id, [part], this.home.lead(), ...how));
      if (part !== partOf(s)) put(await usePart(s.id, part));
      if (!fresh) put(await redo(s.id, this.home.lead(), ...how));
      return `Notas novas prontas. Você está tocando ${PARTS[part].toLowerCase()}.`;
    });
  }
  #chords(s) { return this.#work(s, 'os acordes', async (put, ...how) => { put(await redoChords(s.id, this.home.lead(), ...how)); return 'Acordes novos prontos. As notas e os recordes são os mesmos.'; }); }
  #lift(s) { return this.#work(s, 'o som', async (put, ...how) => { put(await redoLift(s.id, this.home.lead(), ...how)); return `Pronto: na partida você ouve ${THE[partOf(s)]}.`; }); }
  async #work(s, what, go) {                                 // go(o que mudou na ficha, andamento, parar) -> aviso do fim
    if (!this.home.lock(true)) return this.#end(s, 'Espere acabar a conversão que está andando.');
    const run = this.#run = { id: s.id, what, v: 0, stop: new AbortController() };
    this.#said = null;
    this.#draw(s);
    const step = v => { run.v = v; run.bar.value = v; };
    let text, diff;
    try { text = await go(d => { diff = { ...diff, ...d }; }, step, run.stop.signal); } catch (e) { text = why(e.code); }
    this.#run = null;
    this.home.lock(false);
    this.#end(s, text, diff);
  }
  async #back(s) {
    try { const diff = await undo(s.id); this.#end(s, 'As notas de antes voltaram.', diff); } catch (e) { this.#end(s, why(e.code)); }
  }
}
