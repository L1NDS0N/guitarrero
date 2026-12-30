// A barra dos destinos ao lado das telas (#192): cópia da do Início, com a de agora marcada. É Steps.rail, no Android, e a moldura é Stall.java.
/** nav: onde ela vai; here: o id do destino de agora, no Início; go(outro): fecha esta tela, antes de abrir a outra; sem outro, a própria foi tocada. */
export function rail(nav, here, go) {
  nav.replaceChildren(...[...document.querySelectorAll('#itens .linha')].map(o => {
    const b = document.createElement('button'), name = document.createElement('span'), at = here && o.matches(here);
    b.type = 'button'; b.className = 'linha'; b.title = name.textContent = o.textContent; b.hidden = o.hidden;
    b.onclick = () => { go(at ? null : o); if (!at) o.click(); };
    b.append(o.querySelector('i').cloneNode(), name);
    if (at) b.setAttribute('aria-current', 'page');
    return b;
  }));
}
