// Instrumentos de uma música: os das músicas da casa e, nas do Estúdio, a pergunta ao trazer músicas (quais escutar agora; os outros ficam para depois) e a linha de cada uma.
import { PARTS } from './band.js';
import { addParts, partOf, partsOf, usePart, why } from './studio.js';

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
  const all = song.part ? song.parts : whole(song), now = all[part] ? part : 'guitarra';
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

/** Pergunta em box quais instrumentos escutar em count músicas. Devolve a lista, ou null se a pessoa desistir. last: a escolha da outra vez. */
export function choose(box, count, last) {
  return new Promise(ok => {
    const form = el('form'), set = el('fieldset'), bar = el('div', '', 'botoes'), go = el('button', count > 1 ? `Escutar as ${count} músicas` : 'Escutar a música', 'principal'), no = el('button', 'Cancelar'), hint = el('p');
    set.append(el('legend', count > 1 ? 'Quais instrumentos destas músicas você quer tocar?' : 'Quais instrumentos desta música você quer tocar?'));
    const checks = Object.entries(PARTS).map(([key, name]) => {
      const label = el('label'), c = el('input');
      c.type = 'checkbox'; c.value = key; c.checked = last.includes(key);
      label.append(c, ` ${name}`); set.append(label);
      return c;
    });
    const picked = () => checks.filter(c => c.checked).map(c => c.value), end = v => { box.replaceChildren(); box.hidden = true; ok(v); };
    const tell = () => { const rest = Object.keys(PARTS).filter(k => !picked().includes(k)); go.disabled = !picked().length; hint.textContent = !picked().length ? 'Marque pelo menos um.' : rest.length ? `Ficam para depois: ${names(rest)}. Dá para pedir em cada música.` : ''; };
    set.onchange = tell; tell();
    hint.setAttribute('role', 'status');
    go.type = 'submit'; no.type = 'button'; no.onclick = () => end(null);
    form.onsubmit = e => { e.preventDefault(); end(picked()); };
    bar.append(go, no); form.append(set, hint, bar);
    box.replaceChildren(form); box.hidden = false;
    form.scrollIntoView?.({ block: 'nearest' });
    go.focus();
  });
}

/** A linha da música: qual instrumento se toca e quais ainda faltam. home: { lock, busy(id) as notas estão sendo refeitas?, lead, say, done(id, o que mudou) }. */
export function partRow(s, home) {
  const box = el('div', '', 'instrumentos'), have = partsOf(s), left = Object.keys(PARTS).filter(k => !have.includes(k));
  if (have.length > 1) {
    const pick = el('select');
    pick.setAttribute('aria-label', `Instrumento de ${s.title}`);
    pick.append(...have.map(k => { const o = el('option', PARTS[k]); o.value = k; o.selected = k === partOf(s); return o; }));
    pick.onchange = async () => { if (home.busy(s.id)) { pick.value = partOf(s); return home.say('Espere as notas novas ficarem prontas.'); } try { home.done(s.id, await usePart(s.id, pick.value)); } catch (e) { pick.value = partOf(s); home.say(why(e.code)); } };
    box.append(pick);
  } else if (have.length) box.append(el('small', `Instrumento: ${PARTS[have[0]].toLowerCase()}`));
  if (have.length && left.length) {
    const more = el('details'), bar = el('div', '', 'botoes');
    more.append(el('summary', `Faltam ${left.length}: ${names(left)}`));
    for (const k of left) {
      const b = el('button', `Fazer ${PARTS[k].toLowerCase()}`);
      b.type = 'button'; b.setAttribute('aria-label', `Fazer as notas de ${PARTS[k].toLowerCase()} de ${s.title}`);
      b.onclick = async () => {
        if (!home.lock(true)) return home.say('Espere acabar a conversão que está andando.');
        b.disabled = true;
        let diff, text;
        try {
          diff = await addParts(s.id, [k], home.lead(), (v, what) => home.say(`${what || `Escutando ${s.title}`}: ${Math.round(v * 100)}%`));
          text = `Notas de ${PARTS[k].toLowerCase()} prontas em ${s.title}. Escolha o instrumento na música.`;
        } catch (e) { text = why(e.code); b.disabled = false; }
        home.lock(false); home.say(text);
        if (diff) home.done(s.id, diff);
      };
      bar.append(b);
    }
    more.append(bar); box.append(more);
  }
  return box;
}
