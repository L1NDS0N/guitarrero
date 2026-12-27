// Telas do chat da sala (#111): a conversa inteira na sala e no resultado; durante a música, frases de um toque e um balão com o que chega.
// O que se sabe está em papo.js, e o protocolo, em server/README.md. Igual a PapoScreen.java.
import { LETTERS } from './pals.js';
import { Papo, QUICK } from './papo.js';
import * as perfil from './perfil.js';

const $ = s => document.querySelector(s), el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

export class Conversa {
  papo = new Papo(); #ui; #room = null; #people = 0; #sure = 0; #shut = 0; #said = '';
  /** ui: { net, opt, store, screen, crowd } */
  constructor(ui) {
    this.#ui = ui;
    $('#abrir-papo').onclick = $('#fim-papo').onclick = () => { this.papo.read(); this.#sure = 0; this.#said = ''; $('#papo').showModal(); this.draw(); };
    $('#fechar-papo').onclick = () => $('#papo').close();
    $('#papo').addEventListener('close', () => this.draw());
    $('#papo-liga').onclick = () => { ui.opt.papo = !ui.opt.papo; ui.store(); this.#hello(); };
    $('#papo-escreve').onsubmit = e => { e.preventDefault(); const box = $('#papo-texto'), text = [...box.value.trim()].slice(0, LETTERS).join(''); if (!text) return; if (!ui.net.open) return this.#say('Sem conexão agora. Sua mensagem continua escrita aqui.'); this.#say(''); box.value = ''; ui.net.send({ t: 'papo', text }); };
    $('#frases-lista').append(...QUICK.map(t => { const b = el('button', '', t); b.type = 'button'; b.onclick = () => { ui.net.send({ t: 'papo', text: t }); this.#quick(false); }; return b; }));
    $('#frases').onclick = () => this.#quick($('#frases-lista').hidden);
    this.draw();
  }
  #hello() { this.#ui.net.send({ t: 'papo-on', on: this.#ui.opt.papo }); }
  #say(t) { this.#said = t; this.draw(); }
  #quick(on) { clearTimeout(this.#shut); if (document.activeElement?.closest?.('#frases, #frases-lista')) document.activeElement.blur(); $('#frases-lista').hidden = !on; if (on) this.#shut = setTimeout(() => this.#quick(false), 5000); }      // sem foco: Espaço é do jogo
  /** A cada mensagem "room", ou nulo ao sair. */
  room(m) {
    if (m?.cup) m = null;
    const code = m?.room ?? null, n = m?.players.length ?? 0;
    if (code !== this.#room) { this.papo.clear(); this.#said = ''; $('#papo').close(); }
    if (m && (code !== this.#room || n !== this.#people)) { this.#room = code; this.#people = n; this.#hello(); }
    this.#room = code; this.#people = n;
    this.draw();
  }
  got(m) {
    const text = this.papo.got(m, performance.now(), $('#papo').open);
    if (text) this.#said = text; else if (m.t === 'papo') this.#said = '';
    this.draw();
    if (this.papo.last) setTimeout(() => this.draw(), 6100);
  }
  /** Mudou de tela, ou chegou algo. */
  draw() {
    const p = this.papo, here = this.#ui.screen(), can = !!this.#room && p.on !== null, last = p.bubble(performance.now());
    for (const id of ['#abrir-papo', '#fim-papo']) { $(id).hidden = !can; $(id).textContent = p.label(); }
    const crowd = this.#ui.crowd();                         // o botão desce com o placar da turma, e as frases abrem por cima dele
    $('#frases').style.setProperty('--turma', crowd); $('#frases-lista').classList.toggle('turma', crowd > 0);
    $('#frases').hidden = !(can && p.on && p.others && here === 'jogo'); if ($('#frases').hidden) this.#quick(false);
    $('#balao').hidden = !last || !['sala', 'jogo', 'fim', 'carregando'].includes(here);
    if (last) { perfil.wear($('#balao-rosto'), last.pic); $('#balao-texto').textContent = `${last.name}: ${last.text}`; }
    if (!$('#papo').open) return;
    const log = $('#papo-falas');
    log.replaceChildren(...p.list.map(m => {
      if (m.me) return el('li', 'eu', el('span', '', m.text));
      const b = el('button', '', this.#sure === m.n ? 'Denunciar e não ler mais?' : 'Denunciar'); b.type = 'button'; b.onclick = () => { if (this.#sure !== m.n) { this.#sure = m.n; return this.draw(); } this.#sure = 0; this.#ui.net.send({ t: 'papo-report', n: m.n }); };
      return el('li', '', el('small', '', m.name), el('span', '', m.text), b);
    }));
    log.scrollTop = log.scrollHeight;
    $('#papo-escreve').hidden = !p.on || !p.others;
    $('#papo-dica').textContent = this.#said || p.hint(this.#people) || 'Some quando a sala fecha. Denunciar guarda uma cópia por 30 dias, para quem cuida do jogo ler.';
    $('#papo-liga').setAttribute('aria-checked', this.#ui.opt.papo); $('#papo-liga b').textContent = this.#ui.opt.papo ? 'Ligado' : 'Desligado';
  }
}
