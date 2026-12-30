// Um passo para trás, igual por todo lado (#192): Esc, o B do controle e o voltar do navegador fazem o mesmo que o botão Voltar da tela.
// O histórico ganha uma entrada só enquanto se está fora do Início: voltar no navegador anda uma tela, e no Início sai da página.

const tops = () => [...document.querySelectorAll('dialog[open]')];
/** Onde Esc ainda não era de ninguém, o botão de sair daquela tela. */
export const EXITS = { carregando: '#cancelar', campanha: '#campanha .voltar', fim: '[data-in=fim] .sair, #fim-sair-sala', sala: '#sala-sair', torneio: '#torneio-voltar, #torneio-sair', plateia: '#plateia-sair', assistindo: '#palco-sair' };

/** Quem está por cima: a janela aberta por último. */
export function top(stack, open) {
  const l = stack.filter(d => open.includes(d));
  for (const d of open) if (!l.includes(d)) l.push(d);
  return l;
}

let stack = [];
/** A janela de cima, ou null. */
export const front = () => top(stack, tops()).at(-1) ?? null;
/** Volta um passo: a janela de cima, ou a tela. */
export function leave() {
  stack = top(stack, tops());
  const d = stack.at(-1), at = d ? (d.contains(document.activeElement) ? document.activeElement : d) : document.activeElement ?? document.body;
  if (!at.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))) return;      // a tela tinha um passo dela para voltar
  if (d?.open && d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close();
}

/** home() diz se está no Início. */
export function setupBack(home) {
  let mine = history.state?.fundo === true, skip = false, due = false;      // mine: a entrada a mais está no alto; skip: fui eu que voltei
  const deep = () => !home() || tops().length > 0;
  const sync = () => {
    due = false;
    if (skip) return;
    if (deep() && !mine) { mine = true; history.pushState({ fundo: true }, ''); }
    else if (!deep() && mine) { mine = false; skip = true; history.back(); }
  };
  const soon = () => { stack = top(stack, tops()); if (!due) { due = true; setTimeout(sync, 60); } };       // trocar de janela fecha uma e abre outra: só vale onde se parou
  addEventListener('popstate', () => {
    if (skip) { skip = false; return soon(); }
    if (!mine) { mine = history.state?.fundo === true; return soon(); }      // o avançar do navegador
    mine = false;
    if (deep()) leave();
    soon();
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.repeat || e.defaultPrevented || tops().length) return;
    const go = [...document.querySelectorAll(EXITS[document.body.dataset.tela] ?? 'none')].find(b => b.offsetParent && !b.disabled);
    if (go) { e.preventDefault(); go.click(); }
  });
  new MutationObserver(soon).observe(document.body, { subtree: true, attributeFilter: ['open', 'data-tela'] });
  soon();
}
