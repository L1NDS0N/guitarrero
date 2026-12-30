// Tela "Espaço e limpeza", em Opções e em Minhas músicas: quanto cada coisa ocupa, e apagar o que a pessoa não quer mais.
// Só some o que está nomeado aqui, e só depois do sim. Igual a Clean.java e CleanScreen.java.
import { open, remove } from './studio.js';
import { BOX } from './band.js';
import * as burner from './burn.js';

/** Dados do jogo em localStorage, nome por nome, fora as letras (letra:...). vida: números e conquistas (#100); oficina: as peças dos botões (#210). Aqui só se contam. */
export const DATA = ['guitarrero', 'guitarreroConta', 'guitarrero-marcas', 'vida', 'oficina', 'guitarrero-memes'];
/** As opções de fábrica, conferidas com as de main.js, voice.js, memebox.js e motion.js por tests/clean_test.mjs. Nome, rosto, recordes, dicas, a mão na câmera e a conversa (quem desligou não a quer de volta) não são opção. */
export const BASE = { diff: 1, lanes: 4, speed: 0, offset: 0, lyrics: true, silent: false, bar: true, chords: true, tint: true, strings: true, split: true, kit: true, slide: true, tie: true, moon: true, coro: true, arrow: true, pulls: false, pins: false, up: false, botoes: 0, olhar: '0 0 1', graficos: -1, calm: false, take: false, rival: 0, place: 0, theme: 2, shake: 2, lean: 2, buzz: true, hum: true, cry: true, gest: true, clicks: 2, wide: true, cam: 1, moves: true, sample: true,
  vroom: true, vfx: 'normal', vlevel: -45, vvol: 100, vmute: false, vduck: false, vclean: true, memes: true, memeOut: true, memeOk: false, memeVol: 70 };

export const size = n => (n < 1e5 ? `${Math.ceil(n / 1000)} KB` : `${(n / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`);
/** Veio de outra pessoa, numa sala: a aba pode ter mudado, a origem não. */
export const received = s => /^sala\|[0-9a-f]{64}$/.test(s.src ?? '');
const bytes = s => new Blob([s]).size;
/** Quanto os dados do jogo ocupam em store (localStorage). */
export const kept = store => Object.keys(store).filter(k => DATA.includes(k) || k.startsWith('letra:')).reduce((n, k) => n + bytes(k) + bytes(store[k]), 0);
export const names = l => l.slice(0, 3).map(s => s.title).join(', ') + (l.length > 3 ? ` e mais ${l.length - 3}` : '');

async function weigh(song) {                                // o som, as faixas separadas, as notas de agora, as de antes e as dos outros instrumentos
  const f = await open(song.id).catch(() => null);
  if (!f) return 0;
  const { audio, lifts = {}, ...notes } = f;
  return audio.size + Object.values(lifts).reduce((n, l) => n + l.blob.size, 0) + bytes(JSON.stringify(notes));
}
async function nets() {
  try {
    if (!await caches.has(BOX)) return 0;
    const box = await caches.open(BOX), all = await Promise.all((await box.keys()).map(async k => (await (await box.match(k)).blob()).size));
    return all.reduce((a, b) => a + b, 0);
  } catch { return 0; }                                     // página sem gaveta (navegação privada, endereço sem https)
}

/**
 * home: own() músicas, held() por que não dá para apagar agora ou '', gone(ids) as que saíram, wipe() apaga os recordes, reset(opções) põe as de fábrica,
 * ready() há disco pronto nesta visita, drop() larga dele, cloud() a conta ou null.
 */
export function cleanScreen(home) {
  const $ = s => document.querySelector(s), box = $('#limpeza'), marked = new Set();
  const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
  const button = (text, go, main) => { const b = el('button', text, main ? 'principal' : ''); b.type = 'button'; b.onclick = go; return b; };
  const title = el('h2', 'Espaço e limpeza'), body = el('div'), say = el('p');
  let sum = null, ask = null, turn = 0, from = '';          // ask: { title, text, yes, go, done }, a pergunta aberta; from: de onde se abriu
  title.id = 'limpeza-titulo'; say.id = 'limpeza-aviso'; say.setAttribute('role', 'status');
  const end = button('', () => box.close());
  end.id = 'fechar-limpeza'; end.className = 'icone fechar'; end.setAttribute('aria-label', 'Fechar'); end.append(el('i'));
  box.append(end, title, body, say);

  async function measure() {
    const me = ++turn, songs = home.own().slice(), [weights, sound, disc] = await Promise.all([Promise.all(songs.map(weigh)), nets(), burner.left()]);
    if (me !== turn) return;
    const rows = songs.map((song, i) => ({ song, n: weights[i] })).sort((a, b) => b.n - a.n);      // as maiores primeiro
    sum = { rows, songs: weights.reduce((a, b) => a + b, 0), nets: sound, disc, data: kept(localStorage) };
    for (const id of marked) if (!songs.some(s => s.id === id)) marked.delete(id);
    draw();
  }
  function question(q) {
    const why = home.held();
    say.textContent = why;
    home.tick(why ? 'nao' : 'pergunta');
    if (why) return;
    ask = q; draw();
    body.querySelector('button').focus();
  }
  async function yes() {
    const q = ask, why = home.held();                       // de novo: algo pode ter começado com a pergunta aberta
    for (const b of body.querySelectorAll('button')) b.disabled = true;
    let text = why;
    if (!why) try { await q.go(); text = q.done; } catch (e) { console.warn(`limpeza: ${e.message}`); text = 'Não deu para apagar. O que ficou continua na lista.'; }
    if (!why) home.tick(text === q.done ? 'certo' : 'erro');
    ask = null;
    await measure();
    say.textContent = text;
    end.focus();
  }

  const picked = () => sum.rows.filter(r => marked.has(r.song.id));
  function songs() {
    const l = picked(), n = l.length, total = size(l.reduce((a, r) => a + r.n, 0)), ids = l.map(r => r.song.id);
    question({ title: n === 1 ? `Apagar ${l[0].song.title}?` : `Apagar ${n} músicas?`, yes: `Apagar, ${total}`,
      text: `${n > 1 ? `${names(l.map(r => r.song))}. ` : ''}Somem deste aparelho o som, as notas e os recordes ${n === 1 ? 'dela' : 'delas'}. Não dá para desfazer.`,
      go: async () => { await remove(...ids); home.gone(ids); }, done: `${n === 1 ? '1 música apagada' : `${n} músicas apagadas`}, ${total} livres.` });
  }
  const separator = () => question({ title: 'Apagar o separador de instrumentos?', yes: `Apagar, ${size(sum.nets)}`, text: 'Ele é baixado de novo, com internet, na próxima música que você trouxer ou refizer. As notas prontas ficam.',
    go: async () => { await caches.delete(BOX); if (await nets()) throw new Error('gaveta'); }, done: 'Separador apagado.' });
  const temp = () => question({ title: 'Limpar os provisórios?', yes: `Limpar, ${size(sum.disc)}`,
    text: `Some o que sobrou de um disco de PS1.${home.ready() ? ' O que ficou pronto nesta visita sai junto: se você acabou de baixar, confira antes se ele chegou inteiro.' : ''} Músicas e recordes ficam.`,
    go: async () => { home.drop(); await burner.clean(); if (await burner.left()) throw new Error('disco'); }, done: 'Provisórios apagados.' });
  function records() {
    if (home.cloud()?.on) return question({ title: 'Sua conta guarda os recordes', yes: 'Abrir Meu progresso', keep: true,
      text: 'Apagados só aqui, eles voltariam sozinhos. Em Meu progresso, use Apagar conta, ou Desligar este aparelho se quiser que eles continuem nos outros. Depois volte aqui.' });
    question({ title: 'Apagar todos os recordes?', yes: 'Apagar os recordes', go: home.wipe, done: 'Recordes apagados.',
      text: 'Somem os pontos, as estrelas e as marcas da turma de todas as músicas neste aparelho. Músicas, campanha, opções e nome ficam, e o ranking da internet não muda. Não dá para desfazer.' });
  }
  const options = () => question({ title: 'Voltar as opções ao padrão?', yes: 'Voltar ao padrão', go: () => home.reset({ ...BASE, calm: matchMedia('(prefers-reduced-motion: reduce)').matches }), done: 'Opções como no começo.',
    text: `As Opções, a dificuldade, as cordas, a velocidade, o atraso do som e os ajustes da voz voltam ao que eram no começo. Músicas, recordes, nome e rosto ficam.${home.cloud()?.on ? ' Com a conta ligada, os seus outros aparelhos mudam também.' : ''}` });

  function draw() {
    end.hidden = !!ask;
    if (ask) {
      const bar = el('div', '', 'botoes'), go = ask.keep ? () => { from = ''; box.close(); $('#abrir-nuvem').click(); } : yes;
      const no = button(ask.keep ? 'Voltar' : 'Deixar como está', () => { ask = null; draw(); end.focus(); });
      if (ask.keep) no.className = 'voltar';
      bar.append(no, button(ask.yes, go, true));
      const h = el('h3', ask.title), text = el('p', ask.text);
      body.setAttribute('role', 'group'); h.id = 'limpeza-pergunta'; body.setAttribute('aria-labelledby', h.id);
      return body.replaceChildren(h, text, bar);
    }
    body.removeAttribute('role'); body.removeAttribute('aria-labelledby');
    if (!sum) return body.replaceChildren(el('p', 'Somando...'));
    const total = el('ul', '', 'soma'), row = (name, n, text, go) => {
      const li = el('li'), t = el('span', name);
      t.append(el('small', size(n)));
      li.append(t);
      if (text) { const b = button(text, go); b.setAttribute('aria-label', `${text}: ${name}`); b.disabled = !n; li.append(b); }
      total.append(li);
    };
    row('Músicas', sum.songs);
    row('Separador de instrumentos', sum.nets, 'Apagar', separator);
    row('Provisórios', sum.disc, 'Limpar', temp);
    row('Dados do jogo', sum.data);
    const list = el('fieldset'), bar = el('div', '', 'botoes'), more = el('div', '', 'botoes'), kill = button('', songs, true), mine = sum.rows.filter(r => received(r.song)), all = button('', () => { const on = marked.size < sum.rows.length; marked.clear(); if (on) for (const r of sum.rows) marked.add(r.song.id); draw(); $('#limpeza-todas').focus(); });
    all.id = 'limpeza-todas'; kill.id = 'limpeza-apagar';
    const count = () => {
      const l = picked();
      all.textContent = marked.size < sum.rows.length ? 'Marcar todas' : 'Desmarcar todas';
      kill.disabled = !l.length;
      kill.textContent = l.length ? `Apagar ${l.length === 1 ? '1 música' : `${l.length} músicas`}, ${size(l.reduce((a, r) => a + r.n, 0))}` : 'Marque as que quer apagar';
    };
    list.append(el('legend', 'Músicas'), ...sum.rows.map(({ song, n }) => {
      const l = el('label'), c = document.createElement('input');
      c.type = 'checkbox'; c.checked = marked.has(song.id);
      c.onchange = () => { if (c.checked) marked.add(song.id); else marked.delete(song.id); count(); };
      l.append(c, el('span', song.title), el('small', `${received(song) ? 'recebida, ' : ''}${size(n)}`));
      return l;
    }));
    if (mine.length) bar.append(button(`Só as recebidas (${mine.length})`, () => { marked.clear(); for (const r of mine) marked.add(r.song.id); draw(); $('#limpeza-apagar').focus(); }));
    bar.append(all, kill);
    more.append(button('Apagar recordes', records), button('Opções ao padrão', options));
    count();
    body.replaceChildren(total, ...sum.rows.length ? [list, bar] : [], more);
  }

  for (const b of document.querySelectorAll('.abrir-limpeza')) b.onclick = () => {
    from = b.closest('dialog').id; for (const d of document.querySelectorAll('dialog[open]')) d.close();
    marked.clear(); sum = ask = null; say.textContent = '';
    draw(); box.showModal(); measure();
  };
  box.addEventListener('close', () => { ask = null; if (from === 'mais-minhas') $('#abrir-estudio').click(); });      // Esc na pergunta é um não
}
