// Tela Opções: os assuntos à esquerda, os ajustes do assunto no meio e, à direita, o que é o escolhido. Igual a OptionsScreen.java, conferido por tests/options_test.mjs.
// O que liga e desliga está em OPTIONS, na main.js; ajuste novo que não estiver num assunto daqui aparece em Tela.

export const SUBJECTS = [                                   // na ordem da tela; assunto sem nada para mostrar some
  ['jogo', 'Jogo', ['split', 'slide', 'tie', 'moon', 'arrow', 'pins', 'sample', 'rever']],
  ['tela', 'Tela', ['bar', 'lyrics', 'chords', 'tint', 'strings', 'calm', 'up']],
  ['som', 'Som', ['theme', 'cry', 'clicks', 'buzz', 'hum', 'wide']],
  ['salas', 'Salas e voz', ['rival', 'vroom', 'tuner', 'take', 'memes', 'memeOut']],
  ['controle', 'Controle', ['botoes', 'pads', 'moves', 'gest', 'shake', 'lean', 'hand', 'eye']],
  ['aparelho', 'Aparelho', ['graficos', 'place', 'cam', 'silent', 'cloud', 'space', 'bells', 'rom', 'about']],
];
export const OTHERS = [                                     // chave, nome, legenda: os que abrem uma tela ou têm mais de dois valores
  ['arrow', 'Notas com seta', 'Algumas notas pedem para arrastar o dedo para onde a seta aponta. Escolha em quais dificuldades.'],
  ['rever', 'Rever a apresentação', 'As boas-vindas e o treino, desde o começo. Nada do que você já tem se perde.'],
  ['place', 'Cenário', 'O quintal, a feira na praça ou a encruzilhada à meia-noite, com o cruzeiro e as almas.'],
  ['theme', 'Música do menu', 'A viola e o violão que tocam no menu. Na partida eles se calam.'],
  ['clicks', 'Sons do menu', 'Um toque de corda ao passar, abrir, voltar e trocar um ajuste. Na partida, nenhum.'],
  ['cam', 'Câmera do quintal', 'Automática chega perto nos solos e antes do refrão. Com Menos movimento, fica parada.'],
  ['tuner', 'Afinar a voz (teste)', 'Mostra a nota da sua voz e mede o atraso do microfone. Nada é gravado.'],
  ['botoes', 'Botões na tela', 'Fliperama, lado a lado ou livre, com cada botão onde você quiser. Com a tela deitada.'],
  ['pads', 'Configurar controle', 'Ensine as cores da sua guitarrinha ou do seu instrumento MIDI, e experimente.'],
  ['shake', 'Sacudir quebra a garrafa', 'Garrafa cheia? Um tranco no aparelho solta o fogo azul. Inclinar ondula a nota longa.'],
  ['lean', 'Inclinar ondula a nota', 'O quanto o celular inclina até a nota longa ondular. Solta: um tantinho já basta. Firme: bastante.'],
  ['rival', 'Tela da outra pessoa', 'A esteira de quem toca com você: pequena no canto, do lado da sua, ou nenhuma.'],
  ['hand', 'Tocar com gestos', 'Na frente da câmera, sem encostar na tela: com a pinça dos dedos ou com letras de Libras.'],
  ['eye', 'Câmera dos gestos', 'Fps, resolução e tamanho da câmera, e a velocidade da leitura medida neste aparelho.'],
  ['graficos', 'Gráficos', 'O quanto o jogo capricha no desenho. Mais leve, ele corre melhor em celular fraco.'],
  ['cloud', 'Guardar meu progresso', 'Recordes, conquistas e ajustes na internet, para continuar em outro aparelho. Sem senha.'],
  ['bells', 'Avisos', 'O que o jogo avisa com ele fechado, e a que horas. No máximo um por dia.'],
  ['rom', 'Baixar para PS1 e Android', 'O jogo para o seu celular, e o disco para o PlayStation 1 ou o emulador.'],
  ['about', 'Sobre e atualização', 'A versão que você tem, se há uma nova, e os registros de erro, para copiar.'],
  ['space', 'Espaço e limpeza', 'Quanto cada coisa ocupa neste aparelho, e como apagar o que você não quer mais.'],
];
export const NOW = 'Vale na hora, até no meio da música, pela pausa.', LATER = 'Vale a partir da próxima partida.';
/** O que abre outra tela e não cabe no meio de uma partida: na pausa aparece apagado, com o porquê. A lista é a mesma em todo lugar (#274). */
export const OUTSIDE = ['rever', 'tuner', 'hand', 'cloud', 'space', 'bells', 'rom', 'about'], SHUT = 'Só fora da música. Saia da partida para abrir.';
export const LATE = ['gest', 'split', 'slide', 'tie', 'moon', 'arrow'], QUIET = ['theme', 'clicks', 'rival', 'vroom', 'take', 'memes', 'memeOut', 'hand'];       // quando vale: os de LATE, na partida seguinte; os de QUIET não dizem nada
// Um pedaço da tela de verdade, para os que ganham com isso, na ordem da folha web/assets/opcoes.webp (tools/opcoes_art.py)
export const PICTURES = ['split', 'arrow', 'rever', 'bar', 'lyrics', 'chords', 'tint', 'strings', 'calm', 'buzz', 'hum', 'silent', 'wide', 'pads', 'shake'];

const $ = s => document.querySelector(s);
const PHONE = ['pads', 'bells', 'about'];
const ID = { rever: 'rever', rom: 'abrir-rom', tuner: 'abrir-afinar', cloud: 'abrir-nuvem', shake: 'op-sacudir', lean: 'op-inclinar', rival: 'op-tela', place: 'op-cenario', cam: 'op-camera', graficos: 'graficos', arrow: 'op-setas', theme: 'op-tema', clicks: 'op-cliques', botoes: 'abrir-arranjo' }, SPIN = ['arrow', 'theme', 'clicks', 'shake', 'lean', 'rival', 'place', 'cam', 'graficos'], CLASS = { hand: 'abrir-mao', eye: 'abrir-olhar', space: 'abrir-limpeza' };       // é por eles que as outras telas acham o seu botão

/** home: options (OPTIONS), ready(k) aparece agora?, state(k) -> [valor, ligado?, como se lê em voz alta] ou null, name(k), said(k) recado no lugar da legenda, act(k), menu() no menu?, tip(). */
export function optionsScreen(home) {
  const box = $('#opcoes'), exit = $('#fechar-opcoes'), big = $('#opcoes-mudar'), away = ['mao', 'olhar', 'nuvem', 'limpeza', 'afinar', 'rom'].map(id => $(`#${id}`));
  const node = (tag, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  const known = SUBJECTS.flatMap(s => s[2]), items = new Map([...home.options, ...OTHERS].map(o => [o[0], o])), flips = new Set(home.options.map(o => o[0]));
  const chosen = {}, rows = new Map(), tabs = new Map();
  let now = SUBJECTS[0][0], keys = false, left = false;       // keys: está andando pelo teclado ou pelo controle; left: foi a uma tela aberta daqui, e volta quando ela fechar

  for (const [id, name, list] of SUBJECTS) {
    const tab = node('button', '', name), panel = node('div');
    tab.type = 'button'; tab.id = `assunto-${id}`; panel.id = `ajustes-${id}`; panel.dataset.assunto = id;
    tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', panel.id); panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', tab.id);
    tab.onfocus = () => { if (now !== id) { now = id; draw(); } };
    tab.onclick = e => { now = id; draw(); if (!e.detail) { keys = true; row().focus(); } };       // Enter e o botão do controle entram na lista
    for (const k of id === 'tela' ? [...list, ...[...flips].filter(k => !known.includes(k))] : list) if (items.has(k) && !PHONE.includes(k)) {       // guitarrinha, MIDI, avisos com o jogo fechado e a versão do aplicativo: só no Android
      const opens = !flips.has(k) && !SPIN.includes(k), line = node(opens ? 'button' : 'div', 'ajuste'), b = opens ? line : node('button'), v = node('b');
      b.type = 'button'; b.id = ID[k] ?? ''; if (CLASS[k]) b.classList.add(CLASS[k]);
      b.setAttribute('aria-describedby', 'opcoes-texto');
      line.append(node('span')); b.append(v);
      if (!opens) line.append(b); else if (k !== 'rever' && k !== 'botoes') b.setAttribute('aria-haspopup', 'dialog');
      if (SPIN.includes(k)) b.dataset.som = 'muda';
      if (flips.has(k)) { b.dataset.opt = k; b.setAttribute('role', 'switch'); }
      const choose = () => { if (chosen[id] !== k) { chosen[id] = k; draw(); } };
      line.addEventListener('click', e => { choose(); if (shut(k)) e.stopImmediatePropagation(); }, true); b.addEventListener('focus', choose);        // no nome, o toque mostra a legenda; no valor, já muda
      if (!opens || k === 'rever' || k === 'botoes') b.onclick = () => home.act(k); else b.addEventListener('click', () => { left = true; });
      panel.append(line); rows.set(k, { id, line, b, v });
    }
    $('#opcoes-assuntos').append(tab); $('#opcoes-lista').append(panel); tabs.set(id, tab);
  }
  const shown = id => [...rows].filter(([k, r]) => r.id === id && !r.line.hidden).map(([k]) => k), row = () => rows.get(chosen[now]).b;

  const shut = k => OUTSIDE.includes(k) && !home.menu();
  function draw() {
    for (const [k, r] of rows) {
      const name = home.name(k) ?? items.get(k)[1], state = home.state(k);
      r.line.hidden = !home.ready(k); if (shut(k)) r.b.setAttribute('aria-disabled', 'true'); else r.b.removeAttribute('aria-disabled');
      r.line.firstChild.textContent = name; r.v.textContent = state?.[0] ?? ''; r.v.classList.toggle('sim', !!state?.[1]);
      r.b.setAttribute('aria-label', state && !flips.has(k) ? `${name}: ${state[2] ?? state[0]}` : name);
      if (flips.has(k)) r.b.setAttribute('aria-checked', state[1]);
    }
    for (const [id, tab] of tabs) tab.hidden = !shown(id).length;
    if (tabs.get(now).hidden) now = [...tabs].find(([, t]) => !t.hidden)[0];
    const list = shown(now), k = list.includes(chosen[now]) ? chosen[now] : chosen[now] = list[0], state = home.state(k), at = PICTURES.indexOf(k);
    for (const [id, tab] of tabs) { tab.setAttribute('aria-selected', id === now); $(`#ajustes-${id}`).hidden = id !== now; }
    for (const [i, r] of rows) r.line.toggleAttribute('data-escolhido', i === k);
    $('#opcoes-assunto').textContent = tabs.get(now).textContent;
    $('#opcoes-nome').textContent = rows.get(k).line.firstChild.textContent;
    $('#opcoes-texto').textContent = home.said(k) || items.get(k)[2];
    $('#opcoes-foto').hidden = at < 0; $('#opcoes-foto').style.backgroundPosition = `0 ${at / (PICTURES.length - 1) * 100}%`;
    $('#opcoes-agora').hidden = !state; $('#opcoes-valor').textContent = state?.[0] ?? '';
    big.textContent = SPIN.includes(k) ? 'Trocar' : !flips.has(k) ? 'Abrir' : state[1] ? 'Desligar' : 'Ligar';
    big.hidden = shut(k);
    $('#opcoes-quando').textContent = shut(k) ? SHUT : LATE.includes(k) ? LATER : QUIET.includes(k) || !state ? '' : NOW;
  }

  /** Setas e direcional: os assuntos, a lista e o botão grande, da esquerda para a direita. */
  function walk(dx, dy) {
    const tip = box.querySelector('.folheto button'), rail = [exit, ...[...tabs.values()].filter(t => !t.hidden)], list = shown(now).map(k => rows.get(k).b), f = document.activeElement, i = rail.indexOf(f), j = list.indexOf(f);
    const step = (l, at) => l[Math.max(0, Math.min(l.length - 1, at + dy))].focus();
    keys = true;
    if (tip) tip.focus();
    else if (i >= 0) { if (dy) step(rail, i); else if (dx > 0) row().focus(); }
    else if (j >= 0) { if (dy) step(list, j); else (dx < 0 ? tabs.get(now) : big.hidden ? f : big).focus(); }
    else if (f === big) { if (dx <= 0) row().focus(); }
    else tabs.get(now).focus();
  }
  /** Da lista volta ao assunto; do assunto, sai. */
  function up() {
    if (!keys || $('#opcoes-rumo').contains(document.activeElement)) return false;
    tabs.get(now).focus();
    return true;
  }
  function open(again) {
    if (box.open) return;
    left = keys = false;
    draw(); box.showModal(); (again ? row() : tabs.get(now)).focus();
    if (!again) home.tip();
  }
  box.addEventListener('pointerdown', () => { keys = false; });
  box.addEventListener('keydown', e => {
    const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (go) walk(...go);
    if (go || e.key === 'Escape' && up()) e.preventDefault();
  });
  big.onclick = () => row().click();
  exit.onclick = () => box.close();
  document.querySelectorAll('.abrir-opcoes').forEach(b => { b.onclick = () => open(false); });
  // De volta de uma tela aberta daqui: depois dos outros ouvintes, que ainda arrumam a saída dela
  for (const d of away) d.addEventListener('close', () => setTimeout(() => { if (left && home.menu() && !document.querySelector('dialog[open]')) open(true); }));
  draw();
  return {
    draw, back: () => open(true),
    pad(down) {
      if (down & 0xf << 12) walk((down >> 15 & 1) - (down >> 14 & 1), (down >> 13 & 1) - (down >> 12 & 1));
      if (down & (1 | 1 << 9)) { keys = true; document.activeElement?.click(); }
      if (down & 2 && !up()) box.close();
    },
  };
}
