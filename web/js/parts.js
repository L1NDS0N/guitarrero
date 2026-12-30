// Instrumentos de uma música: os das músicas da casa; os que a pessoa marca uma vez para todas as que trouxer; a lista na escolha da música e a linha de cada uma no Estúdio.
import { MAPS, PARTS } from './band.js';
import { addParts, mapsOf, partOf, partsOf, usePart, why } from './studio.js';

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const names = list => list.map(k => PARTS[k].toLowerCase()).join(', ').replace(/, ([^,]+)$/, ' e $1');

/** O instrumento que se toca, para mostrar na tela; vazio nas músicas da casa nas que vieram de outra pessoa e nas notas do jeito antigo, que são da banda toda. */
export const playing = s => (s.own && s.gen > 1 && PARTS[s.part] || '');

/* ------------------------------------------------ músicas da casa */

// No arquivo, notes é a guitarra e parts, os outros (shared/README.md). Aqui a guitarra entra em parts também, e notes é do instrumento que se toca.
const whole = o => ({ guitarra: { notes: o.notes }, ...o.parts });
const swap = (o, all, part) => ({ ...o, notes: all[part].notes, parts: all });
/** A ficha com outro instrumento: notas, mapa e recorde passam a ser dele. O que a música não tem vale guitarra. */
export function turned(song, part) {
  if (!song || song.own || !song.parts) return song;
  const all = song.part ? song.parts : whole(song), now = all[part] && MAPS.includes(part) ? part : 'guitarra';
  return { ...swap(song, all, now), part: now };
}
/** As notas de um instrumento no lugar de sempre: daí em diante o jogo não precisa saber qual é. */
export function partChart(chart, part = 'guitarra') {
  const all = chart.parts?.guitarra ? chart.parts : whole(chart);
  if (!all[part]?.notes) throw new Error(`sem notas de ${part}`);
  return swap(chart, all, part);
}
/** O campo das mensagens. Guitarra vai sem ele, como antes de haver outro. */
export const asked = song => (partOf(song) === 'guitarra' ? {} : { part: song.part });

/* ------------------------------------------------ Estúdio */

/** Os marcados para as músicas novas. Nunca vazio: sem escolha, guitarra. */
export const picks = list => { const l = MAPS.filter(k => list?.includes(k)); return l.length ? l : ['guitarra']; };
export const named = list => names(list);
/** Pergunta em box quais instrumentos fazer nas músicas que entrarem, desta em diante. Devolve a lista, ou null se a pessoa desistir. now: os de agora; first: há músicas esperando a resposta. */
export function choose(box, now, first) {
  return new Promise(ok => {
    let said = null;                                         // fechar de outro jeito é desistir
    const form = el('form'), set = el('fieldset'), bar = el('div', '', 'botoes'), go = el('button', first ? 'Escutar' : 'Guardar', 'principal'), no = el('button', 'Cancelar'), hint = el('p');
    const title = el('h2', 'Quais instrumentos você quer tocar?'); set.setAttribute('aria-label', title.textContent);
    const checks = MAPS.map(key => {
      const label = el('label'), c = el('input');
      c.type = 'checkbox'; c.value = key; c.checked = now.includes(key);
      label.append(c, ` ${PARTS[key]}`); set.append(label);
      return c;
    });
    const picked = () => checks.filter(c => c.checked).map(c => c.value), end = v => { said = v; box.close(); };
    const tell = () => { go.disabled = !picked().length; hint.textContent = picked().length ? 'Vale para todas as músicas que você trouxer. Outro instrumento se acrescenta depois, em cada música, e a voz para cantar vem sempre junto.' : 'Marque pelo menos um.'; };
    set.onchange = tell; tell();
    hint.setAttribute('role', 'status');
    go.type = 'submit'; no.type = 'button'; no.onclick = () => end(null);
    form.onsubmit = e => { e.preventDefault(); end(picked()); };
    bar.append(no, go); form.append(title, set, hint, bar);
    box.replaceChildren(form); box.addEventListener('close', () => { box.replaceChildren(); ok(said); }, { once: true });
    box.showModal();
    go.focus();
  });
}

/**
 * Instrumento somado a uma música, a pedido: espera a vez, e a pessoa joga enquanto isso.
 * home: { turn() espera a vez e prende o Estúdio, free() solta, busy(id) as notas estão sendo refeitas?, lead(), say(texto), done(id, o que mudou), changed() redesenha, sing(música), use(música, instrumento) }.
 */
export class Parts {
  #jobs = new Map(); #ask = null; #said = '';                // música/instrumento -> { v }; v: andamento, ou null enquanto espera
  constructor(home, box) { this.home = home; this.box = box; box.addEventListener('close', () => { this.#ask = null; this.#said = ''; }); }
  /** Em que pé está o instrumento k: 'pronto', 'fazendo', 'mudo' (quase não toca) ou 'falta'. */
  state(s, k) { return k === 'voz' ? s.quiet?.includes(k) && !s.melody ? 'mudo' : 'pronto' : mapsOf(s).includes(k) ? 'pronto' : this.#jobs.has(`${s.id}/${k}`) ? 'fazendo' : s.quiet?.includes(k) ? 'mudo' : 'falta'; }
  /** O que está sendo feito nesta música, em palavras; vazio: nada. */
  doing(s) { return [...this.#jobs].filter(([k]) => k.startsWith(`${s.id}/`)).map(([k, j]) => `${PARTS[k.split('/')[1]]}: ${j.v === null ? 'na fila' : `${Math.round(j.v * 100)}%`}`).join(', '); }

  async make(s, k) {
    const key = `${s.id}/${k}`, job = { v: null };
    if (this.#jobs.has(key)) return;
    this.#jobs.set(key, job); this.#show();
    await this.home.turn();
    let diff, text;
    try {
      diff = await addParts(s.id, [k], this.home.lead(), (v, what) => { const was = job.v; job.v = v; this.home.say(`${what || 'Escutando'}: ${s.title}, ${Math.round(v * 100)}%`); if (was === null || Math.round(v * 100) !== Math.round(was * 100)) this.#show(); });
      text = `${PARTS[k]} pronto para tocar em ${s.title}.`;
    } catch (e) { text = e.code === 'ausente' ? `${PARTS[k]}: quase não toca em ${s.title}.` : why(e.code); diff = e.diff; }
    this.#jobs.delete(key); this.home.free();
    this.#said = text; this.home.say(text);
    if (diff) this.home.done(s.id, diff);
    this.#show();
  }
  #show() { this.home.changed(); if (this.box.open) this.draw(); }

  /** A lista, na escolha da música: o que está pronto troca na hora, o que falta pergunta antes. */
  open(id) { this.id = id; this.draw(); this.box.showModal(); this.box.querySelector('[aria-current=true]')?.focus(); }
  draw() {
    const s = this.home.find(this.id);
    if (!s) return this.box.close();
    const at = this.box.contains(document.activeElement) ? document.activeElement.dataset.k : null, title = el('h2', 'Instrumento'), list = el('div', '', 'lista-partes'), say = el('p', this.#said), bar = el('div', '', 'botoes');
    title.id = 'partes-titulo'; say.setAttribute('role', 'status');
    const button = (text, k, go, main) => { const b = el('button', text, main ? 'principal' : ''); b.type = 'button'; b.dataset.k = k; b.onclick = go; return b; };
    for (const k of s.own ? [...mapsOf(s).filter(k => k === 'voz').map(() => 'velha'), ...MAPS, 'voz'] : [...mapsOf(s), 'voz']) {
      if (k === 'voz' && !this.home.sings(s)) continue;
      const state = k === 'velha' ? 'pronto' : this.state(s, k), now = k === 'velha' || k !== 'voz' && k === partOf(s), n = now ? s.notes : null;
      const b = button(k === 'velha' ? 'Voz (notas antigas)' : k === 'voz' ? 'Cantar' : PARTS[k], k, () => {
        if (k === 'voz') { this.box.close(); return this.home.sing(s); }
        if (state === 'falta') { this.#ask = k; this.#said = ''; return this.draw(); }
        if (state === 'pronto') { this.box.close(); if (!now) this.home.use(s, k); }
      });
      const job = this.#jobs.get(`${s.id}/${k}`);
      b.append(el('small', state === 'mudo' ? 'Quase não toca nesta gravação' : state === 'falta' ? 'Falta fazer' : state === 'fazendo' ? job.v === null ? 'Na fila' : `Fazendo: ${Math.round(job.v * 100)}%` : k === 'voz' ? 'No microfone' : now ? 'Você toca este' : 'Pronto'));
      b.className = state; b.disabled = state === 'mudo' || state === 'fazendo'; b.setAttribute('aria-current', now);
      list.append(b);
    }
    const k = this.#ask;
    if (k && this.state(s, k) === 'falta') {
      say.textContent = `Fazer as notas de ${PARTS[k].toLowerCase()}? ${s.kept && (k !== 'teclado' || s.lifts?.includes('teclado')) ? 'O jogo já separou esta música, então é rápido.' : 'O jogo escuta a música inteira outra vez, e isso demora alguns minutos.'} Dá para jogar enquanto isso.`;
      bar.append(button('Agora não', 'nao', () => { this.#ask = null; this.draw(); }), button('Fazer', 'fazer', () => { this.#ask = null; this.make(s, k); }, true));
    }
    const shut = button('', 'fechar', () => this.box.close());
    shut.setAttribute('aria-label', 'Fechar'); shut.className = 'icone fechar'; shut.append(el('i'));
    this.box.replaceChildren(shut, title, el('p', s.title), list, say, bar);
    (bar.lastChild ?? [...this.box.querySelectorAll('button')].find(b => b.dataset.k === at && !b.disabled) ?? (at === null ? null : shut))?.focus();
  }

  /** A linha da música, no Estúdio: qual instrumento se toca, e os outros atrás de um botão. */
  row(s) {
    const box = el('div', '', 'instrumentos'), have = mapsOf(s), left = MAPS.filter(k => !have.includes(k)), can = left.filter(k => this.state(s, k) !== 'mudo'), mute = left.filter(k => !can.includes(k));
    if (have.length > 1) {
      const pick = el('select');
      pick.setAttribute('aria-label', `Instrumento de ${s.title}`);
      pick.append(...have.map(k => { const o = el('option', k === 'voz' ? 'Voz (notas antigas)' : PARTS[k]); o.value = k; o.selected = k === partOf(s); return o; }));
      pick.onchange = async () => { if (this.home.busy(s.id)) { pick.value = partOf(s); return this.home.say('Espere a música ficar pronta.'); } try { this.home.done(s.id, await usePart(s.id, pick.value)); } catch (e) { pick.value = partOf(s); this.home.say(why(e.code)); } };
      box.append(pick);
    } else if (have.length) box.append(el('small', `Instrumento: ${PARTS[have[0]].toLowerCase()}`));
    if (have.length && can.length) {
      const more = el('details'), bar = el('div', '', 'botoes');
      more.open = can.some(k => this.state(s, k) === 'fazendo');
      more.append(el('summary', 'Adicionar instrumento'));
      for (const k of can) {
        const job = this.#jobs.get(`${s.id}/${k}`), b = el('button', job ? `${PARTS[k]}: ${job.v === null ? 'na fila' : `${Math.round(job.v * 100)}%`}` : PARTS[k]);
        b.type = 'button'; b.disabled = !!job; b.setAttribute('aria-label', `Fazer as notas de ${PARTS[k].toLowerCase()} de ${s.title}`);
        b.onclick = () => this.make(s, k);
        bar.append(b);
      }
      more.append(bar);
      if (mute.length) more.append(el('small', `Quase não toca nesta gravação: ${names(mute)}.`));
      box.append(more);
    }
    return box;
  }
}
