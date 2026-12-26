// Tela dos torneios (#109): horários, inscrição, chave com os placares andando, pódio e ranking. As falas estão em cup.js e o protocolo,
// em server/README.md. Igual a CupScreen.java no Android. A partida em si é a de sempre, em main.js.
import { phaseName, phases, words } from './cup.js';
import * as perfil from './perfil.js';

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const num = n => n.toLocaleString('pt-BR'), hour = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const $ = s => document.querySelector(s);

export class Torneio {
  info = null; cup = null; live = null; skew = 0;           // skew: relógio do servidor menos o daqui
  #ui; #phase = -1; #ever = false; #gains = [];               // phase: a fase escolhida no dedo; -1, a que está valendo
  /** ui: { net, opt, store, vida, show, menu, wake, warn } */
  constructor(ui) {
    this.#ui = ui;
    $('#abrir-torneio').onclick = () => this.open();
    $('#torneio-entrar').onclick = () => this.#enter();
    $('#torneio-nome').onkeydown = e => { if (e.key === 'Enter') this.#enter(); };
    $('#torneio-sair').onclick = () => this.leave();
    $('#torneio-voltar').onclick = () => this.close();
    $('#torneio-ranking').onclick = () => { $('#campeoes').showModal(); this.#ask(false); };
    $('#campeoes-mes').onclick = () => this.#ask(false); $('#campeoes-sempre').onclick = () => this.#ask(true);
    $('#fechar-campeoes').onclick = () => $('#campeoes').close();
    setInterval(() => this.on && this.#talk(), 250);
  }
  get on() { return document.body.dataset.tela === 'torneio'; }
  /** Dentro de um torneio que ainda não acabou para ninguém: a conexão tem de voltar se cair. */
  get inside() { return !!this.cup && this.cup.you >= 0 && this.cup.phase !== 'fim'; }

  open() {
    const { net, opt, vida, show, warn } = this.#ui;
    warn(this.info ? '' : 'Chamando o servidor... Se ele estava dormindo, leva até um minuto.');
    $('#torneio-nome').value ||= opt.name || vida.name;
    show('torneio'); this.draw();
    net.watch = true; net.ask({ t: 'cups' });
  }
  close() {
    const { net, menu } = this.#ui;
    if (this.inside) return this.leave();
    net.watch = false; net.send({ t: 'cups', on: false });
    menu();
  }
  leave() { const { net } = this.#ui; net.cup = null; net.send({ t: 'cup-out' }); if (!this.on) this.open(); }
  #enter() {
    const { net, opt, store, warn, wake } = this.#ui, name = perfil.clean($('#torneio-nome').value);
    if (name.length < 2) return warn('Escolha um nome de 2 a 20 letras.');
    opt.name = opt.nick = name; store(); wake(); warn('');
    net.ask({ t: 'cup-enter', name, pic: opt.pic });
  }
  lost() { this.info = this.cup = this.live = null; this.#ui.net.cup = null; if (this.on) this.draw(); }

  /* ---------------------------------------------- do servidor */

  cups(m) { this.info = m; this.skew = m.now - Date.now(); if (this.on) this.draw(); }
  got(m) {
    const { net, opt, vida, warn } = this.#ui, was = this.cup;
    if (was?.at !== m.at) { this.#gains = []; this.#phase = -1; }
    if (was?.rounds.length !== m.rounds.length || was?.phase !== m.phase) { this.live = null; this.#phase = -1; }
    this.cup = m; this.skew = m.now - Date.now();
    net.cup = this.inside && !m.people[m.you].out ? { name: opt.name, pic: opt.pic, key: m.key } : null;
    if (m.you >= 0 && was?.you < 0) warn('');
    if (m.prize) { const g = vida.award(m.prize === 'campeao' ? ['torneio', 'campeao'] : ['torneio']); if (g.length) this.#gains = g; }
    if (this.on) this.draw();
  }
  scores(m) { this.live = m.s; if (this.on) this.#matches(); }
  top(m) {
    if (m.ever !== this.#ever) return;
    $('#campeoes-lista').replaceChildren(...m.list.map((p, i) => el('tr', '', el('td', '', `${i + 1}º`), el('th', '', p.name, this.#stars(p.stars)), el('td', '', p.points === 1 ? '1 ponto' : `${num(p.points)} pontos`))));
    $('#campeoes-vazio').textContent = m.list.length ? '' : 'Ninguém pontuou ainda. O primeiro lugar está livre!';
  }
  #ask(ever) {
    this.#ever = ever;
    $('#campeoes-mes').setAttribute('aria-pressed', !ever); $('#campeoes-sempre').setAttribute('aria-pressed', ever);
    $('#campeoes-lista').replaceChildren(); $('#campeoes-vazio').textContent = 'Buscando...';
    this.#ui.net.ask({ t: 'cup-top', ever });
  }

  /* ---------------------------------------------- desenho */

  #stars(n) { if (!n) return ''; const s = el('span', 'estrela', n > 1 ? ` ★${n}` : ' ★'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', n > 1 ? `campeão ${n} vezes` : 'campeão uma vez'); return s; }
  #talk() {                                                 // o relógio anda sozinho; o resto só muda com o servidor
    if (!this.info) return;
    const w = words(this.info, this.cup, Date.now() + this.skew, hour);
    for (const [id, t] of [['#torneio-titulo', w.title], ['#torneio-fala', w.say], ['#torneio-mais', w.more]]) if ($(id).textContent !== t) $(id).textContent = t;
  }
  draw() {
    const { info, cup } = this, now = Date.now() + this.skew, open = cup?.phase === 'aberto', me = cup?.you >= 0;
    if (!info) { $('#torneio-titulo').textContent = 'Torneios'; $('#torneio-fala').textContent = $('#torneio-mais').textContent = ''; }
    this.#talk();
    $('#torneio-horas').replaceChildren(...(info?.list ?? []).map(t => {
      const here = cup?.at === t && cup.phase !== 'fim', li = el('li', here ? 'agora' : t < now ? 'passou' : '', el('b', '', hour(t)), el('small', '', here ? (open ? 'aberto' : 'valendo') : t < now ? 'já foi' : new Date(t).getDate() === new Date(now).getDate() ? 'hoje' : 'amanhã'));
      return li;
    }));
    $('#torneio-perfil').hidden = !open || me;
    $('#torneio-entrar').hidden = !open || me;
    $('#torneio-sair').hidden = !this.inside || !!cup.people[cup.you].out;
    $('#torneio-voltar').hidden = !$('#torneio-sair').hidden;
    $('#torneio-gente').replaceChildren(...open ? cup.people.map((p, i) => el('li', `${i === cup.you ? 'eu' : ''}${p.on ? '' : ' caiu'}`, perfil.wear(el('span'), p.pic), el('span', '', p.name, this.#stars(p.stars)))) : []);
    const podium = cup?.phase === 'fim' ? cup.people.map((p, i) => [p, i]).filter(([p]) => p.place && p.place <= 3).sort(([a], [b]) => a.place - b.place) : [];
    $('#torneio-podio').replaceChildren(...podium.map(([p, i]) => el('li', `lugar${p.place}${i === cup.you ? ' eu' : ''}`, el('b', '', `${p.place}º`), perfil.wear(el('span'), p.pic), el('span', '', p.name, this.#stars(p.stars + (p.place === 1 && cup.people.length >= info?.star ? 1 : 0))))));
    $('#torneio-ganhos').replaceChildren(...this.#gains);
    this.#matches();
  }
  #matches() {
    const c = this.cup, all = c ? phases(c) : [], last = c ? c.rounds.length - 1 : -1, at = this.#phase < 0 ? last : this.#phase;
    $('#torneio-fases').replaceChildren(...all.map((r, i) => {
      const b = el('button', '', phaseName(r.length));
      b.type = 'button'; b.setAttribute('aria-pressed', i === at); b.onclick = () => { this.#phase = i === last ? -1 : i; this.#matches(); };
      return b;
    }));
    $('#torneio-chave').replaceChildren(...(all[at] ?? []).map((m, k) => {
      if (!m) return el('li', 'vazia', el('span', '', 'A definir'));
      const live = at === last && m.on ? this.live?.[k] : null, li = el('li', m.on ? 'valendo' : '');
      for (const [i, who] of [m.a, m.b].entries()) {
        if (who === null) { li.append(el('div', 'direto', 'passa direto')); continue; }
        const p = c.people[who], s = live?.[i], row = el('div', `${m.w === who ? 'venceu' : m.w === null ? '' : 'perdeu'}${who === c.you ? ' eu' : ''}`, perfil.wear(el('span'), p.pic), el('span', 'nome', p.name, this.#stars(p.stars)), el('b', '', s ? num(s[0]) : m.s ? num(m.s[i]) : ''));
        if (s) { const bar = el('i', ''); bar.style.transform = `scaleX(${s[1] / 1000})`; row.append(el('small', '', `${s[2]}x`), el('span', 'ponteiro', bar)); }
        li.append(row);
      }
      return li;
    }));
  }
}
