// Os sons de navegação (#189): um gesto, um som. Quem sabe qual tocar é só este arquivo, igual a Clicks.java e conferido por tests/clicks_test.mjs.
// Cada coisa que o gesto fez dá um palpite (say); no fim dele, vale o de mais peso (take): o botão que abre uma janela toca só o da janela.

/** Do mais leve ao que manda. */
export const ORDER = ['passa', 'entra', 'volta', 'muda', 'desliga', 'liga', 'fecha', 'abre', 'nao', 'certo', 'erro', 'pergunta', 'largada'];
export const WAYS = { passa: 3, entra: 2, volta: 2, muda: 2 }, GAP = 75;       // variações, que se revezam; e, em ms, o mínimo entre dois dos que se repetem
export const VOLUMES = [0, 0.28, 0.7, 1], LEVELS = ['Desligado', 'Baixo', 'Médio', 'Alto'];       // a opção Sons do menu
const OFTEN = ['passa', 'muda'];
export const FILES = ORDER.flatMap(n => (WAYS[n] ? Array.from({ length: WAYS[n] }, (_, i) => n + (i + 1)) : [n]));

export class Clicks {
  level = 2;
  get volume() { return VOLUMES[this.level] ?? VOLUMES[2]; }
  #want = -1; #last = -1e9; #way = {};
  say(kind) { this.#want = Math.max(this.#want, ORDER.indexOf(kind)); }
  /** O som deste gesto, ou ''. still: há música tocando ou o microfone medindo, e só a largada passa. */
  take(t, still = false) {
    const n = ORDER[this.#want];
    this.#want = -1;
    if (!n || !this.volume || still && n !== 'largada' || OFTEN.includes(n) && t - this.#last < GAP) return '';
    this.#last = t;
    if (!WAYS[n]) return n;
    this.#way[n] = ((this.#way[n] ?? -1) + 1) % WAYS[n];
    return n + (this.#way[n] + 1);
  }
}

const BACK = '.voltar, .sair, .fechar, [id^=fechar-], [id$=-voltar], [id$=-sair]', OPEN = 'button, a[href], [role=button], summary, input[type=checkbox], input[type=radio]';
/** O que um botão faz, pelo que ele diz de si: as telas não precisam saber dos sons. */
export function kindOf(b) {
  const is = a => b.getAttribute(a);
  if (b.disabled || is('aria-disabled') === 'true') return 'nao';
  if (is('data-som')) return is('data-som');
  if (is('aria-checked') !== null) return is('aria-checked') === 'true' ? 'desliga' : 'liga';       // lido antes de o botão mudar
  if (b.type === 'checkbox') return b.checked ? 'liga' : 'desliga';                                  // este já mudou
  if (['aria-pressed', 'aria-selected'].some(a => is(a) !== null) || b.type === 'radio') return 'muda';
  return b.matches(BACK) || /^(Voltar|Cancelar|Agora não|Depois)$/.test(b.textContent.trim()) ? 'volta' : 'entra';
}

const WALK = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Home', 'End', 'PageUp', 'PageDown'];
/** Liga os sons à página. play(nome), still(), asks: as janelas que são pergunta. Devolve quem avisa o que não é toque: say('certo'), say('erro'), say('passa'). */
export function listen(clicks, { play, still, asks }) {
  let due = false, walked = -1e9, back = -1e9, shut = -1e9;      // shut: quando soou o fechar de uma janela, até o próximo gesto
  const flush = () => { due = false; const n = clicks.take(performance.now(), still()); if (n) play(n, clicks.volume); if (n === 'fecha') shut = performance.now(); };
  const say = kind => { clicks.say(kind); if (!due) { due = true; setTimeout(flush); } };             // depois do clique e do que ele abriu, no mesmo instante
  for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { shut = -1e9; }, true);
  // Na fileira de capas (data-escolhe), o toque numa que não era a escolhida só a escolhe: quem avisa é a música que mudou
  let fresh = null;
  addEventListener('pointerdown', e => { const b = e.target.closest?.('[data-escolhe] button'); fresh = b?.getAttribute('aria-current') === 'false' ? b : null; }, true);
  addEventListener('click', e => { const b = e.target.closest?.(OPEN), was = fresh; fresh = null; if (b && b !== was) say(kindOf(b)); }, true);
  addEventListener('pointerup', e => { if (e.target.closest?.('button:disabled')) say('nao'); }, true);       // o clique não chega a quem está desligado
  addEventListener('input', e => { if (e.target.matches('input[type=range]')) say('muda'); }, true);
  addEventListener('change', e => { if (e.target.matches('select')) say('muda'); }, true);
  addEventListener('keydown', e => { if (WALK.includes(e.key)) walked = performance.now(); if (e.key === 'Escape') back = performance.now(); }, true);
  addEventListener('focusin', () => { if (performance.now() - walked < 60) say('passa'); });
  /** O controle, que não passa pelo teclado: andou (dir) ou voltou. */
  say.pad = (dir, out) => { shut = -1e9; if (dir) walked = performance.now(); if (out) back = performance.now(); };
  let tela = document.body.dataset.tela;
  new MutationObserver(list => {
    for (const { target: d } of list) {
      if (d.tagName === 'DIALOG') { if (!d.open) say('fecha'); else if (asks.includes(d.id)) say('pergunta'); else if (performance.now() - shut > 150) say('abre'); }      // fechou, e a de baixo volta: é o mesmo gesto
      else if (d.id === 'menu') { if (performance.now() - back < 60) say('volta'); }       // os passos de Jogar são uma tela só
      else if (d === document.body && tela !== d.dataset.tela) { tela = d.dataset.tela; if (tela === 'carregando') say('largada'); else if (performance.now() - back < 60) say('volta'); }
    }
  }).observe(document.body, { subtree: true, attributeFilter: ['open', 'data-tela', 'data-passo'] });
  return say;
}
