// Tela dos torneios (#109). Da semana: os três do dia, a chave de domingo e o ranking. Entre amigos: código, roda e chave ao vivo.
// As falas estão em cup.js e o protocolo, em server/README.md. Igual a CupScreen.java no Android. A partida em si é a de sempre, em main.js.
import { doneWords, phaseName, phases, rules, weekWords, words } from './cup.js';
import { LANES } from './game.js';
import * as perfil from './perfil.js';

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const num = n => n.toLocaleString('pt-BR'), hour = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const $ = s => document.querySelector(s), lost = 'Sem conexão com o servidor. Tente de novo.';
/** A chave deste aparelho no torneio da semana, sorteada na primeira vez. */
const mine = () => (localStorage.semana ??= [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''));

export class Torneio {
  week = null; cup = null; live = null; skew = 0;           // skew: relógio do servidor menos o daqui
  friends = false; sent = null;                              // a aba; e o fim de uma tentativa que ainda não teve resposta
  #ui; #phase = -1; #ever = false; #gains = [];               // phase: a fase escolhida no dedo; -1, a que está valendo
  /** ui: { net, opt, cat, store, vida, show, menu, wake, warn, done } */
  constructor(ui) {
    this.#ui = ui;
    $('#abrir-torneio').onclick = () => this.open();
    $('#torneio-semana').onclick = () => { this.friends = false; this.#phase = -1; ui.warn(''); this.draw(); };
    $('#torneio-amigos').onclick = () => { this.friends = true; this.#phase = -1; ui.warn(''); this.draw(); };
    $('#torneio-abrir').onclick = () => this.#enter({ t: 'cup-new' });
    $('#torneio-codigo').onsubmit = e => { e.preventDefault(); this.#enter({ t: 'cup-enter', code: $('#torneio-letras').value.trim().toUpperCase() }); };
    $('#torneio-entrar').onclick = () => this.#enter({ t: 'cup-enter', code: this.cup.code });
    $('#torneio-comecar').onclick = () => { ui.wake(); ui.net.send({ t: 'cup-go' }); };
    $('#torneio-denovo').onclick = () => ui.net.send({ t: 'cup-again' });
    $('#torneio-jogar').onclick = () => this.#go();
    $('#torneio-sair').onclick = () => this.leave();
    $('#torneio-voltar').onclick = () => this.close();
    $('#torneio-regras').onclick = () => { $('#regras-lista').replaceChildren(...rules(this.week, hour).map(t => el('li', '', t))); $('#regras').showModal(); };
    $('#fechar-regras').onclick = () => $('#regras').close();
    $('#torneio-ranking').onclick = () => { $('#campeoes').showModal(); this.#ask(false); };
    $('#campeoes-mes').onclick = () => this.#ask(false); $('#campeoes-sempre').onclick = () => this.#ask(true);
    $('#fechar-campeoes').onclick = () => $('#campeoes').close();
    setInterval(() => this.on && this.#talk(), 250);
  }
  get on() { return document.body.dataset.tela === 'torneio'; }
  get #seat() { return this.cup?.you >= 0 && !this.cup.people[this.cup.you].out; }

  open() {
    const { net, opt, vida, show, warn } = this.#ui;
    warn(this.week ? '' : 'Chamando o servidor... Se ele estava dormindo, leva até um minuto.', true);
    $('#torneio-nome').value ||= opt.name || vida.name;
    show('torneio'); this.draw();
    net.watch = { t: 'week', key: mine() }; net.ask(net.watch);
  }
  close() {
    const { net, menu } = this.#ui;
    if (this.cup) return this.leave();
    if (!this.sent) net.watch = null;
    net.send({ t: 'week', on: false });
    menu();
  }
  leave() { const { net } = this.#ui; net.cup = this.cup = this.live = null; net.send({ t: 'cup-out' }); if (this.on) this.draw(); else this.open(); }
  /** O nome serve para os dois torneios; devolve nulo se não dá para usar. */
  #name() {
    const { opt, store, warn, wake } = this.#ui, name = perfil.clean($('#torneio-nome').value);
    if (name.length < 2) { warn('Escolha um nome de 2 a 20 letras.'); $('#torneio-nome').focus(); return null; }
    opt.name = opt.nick = name; store(); wake(); warn('');
    return { name, pic: opt.pic };
  }
  #enter(m) { const who = this.#name(); if (who) this.#ui.net.ask({ ...m, ...who }); }
  #go(k) { const who = this.#name(); if (who) this.#ui.net.ask({ t: 'week-go', key: mine(), k, ...who }); }
  /** Fim de uma tentativa: repete até o servidor responder. */
  end(id, result) { const { net } = this.#ui; net.watch = { t: 'week', key: mine() }; this.sent = { t: 'week-end', id, key: mine(), ...result }; net.ask(this.sent); }
  /** Conexão de volta: o placar que faltou vai de novo. */
  back() { if (this.sent) this.#ui.net.send(this.sent); }
  lost() {
    const { net, warn } = this.#ui;
    this.week = this.cup = this.live = net.cup = null;
    if (this.sent) setTimeout(() => { if (this.sent) { net.watch = { t: 'week', key: mine() }; net.ask(this.sent); } }, 5000);
    if (this.on) { this.draw(); warn(lost); }
  }

  /* ---------------------------------------------- do servidor */

  gotWeek(m) {
    if (this.week?.phase !== m.phase || this.week?.rounds?.length !== m.rounds?.length) this.#phase = -1;
    this.week = m; this.skew = m.now - Date.now();
    if (m.crown) this.#prize(['campeao']);
    if (this.on) this.draw();
  }
  #prize(ids) { const g = this.#ui.vida.award(ids); if (g.length) this.#gains = g; return g; }
  done(m) {
    if (this.sent?.id !== m.id) return;
    this.sent = null;
    if (!this.on) this.#ui.net.watch = null;
    this.#ui.done(...doneWords(m), m.ok ? this.#prize(['torneio']) : []);
  }
  got(m) {
    const { net, opt, warn } = this.#ui, was = this.cup;
    if (was?.rounds.length !== m.rounds.length || was?.phase !== m.phase) { this.live = null; this.#phase = -1; }
    this.cup = m; this.skew = m.now - Date.now(); this.friends = true;
    net.cup = this.#seat ? { name: opt.name, pic: opt.pic, code: m.code, key: m.key } : null;
    if (m.you >= 0 && !(was?.you >= 0)) warn('');
    if (this.on) this.draw();
  }
  gone(text) { this.cup = this.live = this.#ui.net.cup = null; if (this.on) this.draw(); this.#ui.warn(text); }
  scores(m) { this.live = m.s; if (this.on) this.#matches(); }
  top(m) {
    if (m.ever !== this.#ever) return;
    $('#campeoes-lista').replaceChildren(...m.list.map((p, i) => el('tr', '', el('td', '', `${i + 1}º`), el('th', '', p.name, this.#stars(p.stars)), el('td', '', p.points === 1 ? '1 ponto' : `${num(p.points)} pontos`))));
    $('#campeoes-vazio').textContent = m.list.length ? '' : 'Os pontos entram no domingo, com o placar final. O primeiro lugar está livre!';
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
    const now = Date.now() + this.skew, w = this.friends ? words(this.cup, now) : weekWords(this.week, now, hour);
    for (const [id, t] of [['#torneio-titulo', w.title], ['#torneio-fala', w.say], ['#torneio-mais', w.more]]) if ($(id).textContent !== t) $(id).textContent = t;
    if (!this.friends && this.week?.list) $('#torneio-dia').querySelectorAll('button').forEach((b, k) => { const x = this.week.list[k]; b.disabled = !x.left || now > x.close; });
  }
  draw() {
    const { friends, cup, week } = this, open = cup?.phase === 'aberto', end = friends ? cup?.phase === 'fim' : week?.phase === 'fim', boss = this.#seat && cup.you === cup.boss, turn = !friends && week?.turn;
    const see = (id, on) => { $(id).hidden = !on; };
    $('#torneio-semana').setAttribute('aria-pressed', !friends); $('#torneio-amigos').setAttribute('aria-pressed', friends);
    see('#torneio-abas', !cup);
    see('#torneio-perfil', friends ? !cup || open && !this.#seat : week?.phase === 'dias' || turn);
    see('#torneio-codigo', friends && !cup); see('#torneio-abrir', friends && !cup);
    see('#torneio-entrar', friends && open && !this.#seat);
    see('#torneio-comecar', friends && open && boss); $('#torneio-comecar').disabled = cup?.people.length < 2;
    see('#torneio-denovo', friends && end && boss);
    see('#torneio-jogar', turn && turn.left > 0 && Date.now() + this.skew < turn.close);
    see('#torneio-sair', friends && cup); $('#torneio-sair').textContent = this.#seat && cup.phase === 'jogando' && !cup.people[cup.you].place ? 'Desistir' : 'Sair';
    see('#torneio-voltar', !(friends && cup)); see('#torneio-ranking', !friends && week); see('#torneio-regras', !friends && week);
    $('#torneio-gente').replaceChildren(...friends && open ? cup.people.map((p, i) => el('li', `${i === cup.you ? 'eu' : ''}${p.on ? '' : ' caiu'}`, perfil.wear(el('span'), p.pic), el('span', '', p.name))) : []);
    this.#setup(friends && open && this.#seat, boss);
    this.#day(!friends && week?.phase === 'dias' ? week.list : []);
    this.#final(!friends && week?.phase === 'dias' ? week.people : []);
    this.#podium(friends ? (end ? cup.people.map((p, i) => ({ ...p, me: i === cup.you })) : []) : end && week.last?.end === week.end ? week.last.top : []);
    $('#torneio-ganhos').replaceChildren(...friends ? [] : this.#gains);
    this.#talk(); this.#matches();
  }
  #podium(l) { $('#torneio-podio').replaceChildren(...l.filter(p => p.place && p.place <= 3).sort((a, b) => a.place - b.place).map(p => el('li', `lugar${p.place}${p.me ? ' eu' : ''}`, el('b', '', `${p.place}º`), perfil.wear(el('span'), p.pic), el('span', '', p.name)))); }
  #title(id) { return this.#ui.cat.songs.find(s => s.id === id)?.title ?? id; }
  /** Os torneios do dia: quem está na frente, como a pessoa está e o botão de tocar. */
  #day(list) {
    const { difficulties } = this.#ui.cat;
    $('#torneio-dia').replaceChildren(...list.map((x, k) => {
      const b = el('button', 'principal', x.left ? `Tocar (${x.left})` : 'Já tocou'), top = el('ol', '', ...x.top.slice(0, 3).map(p => el('li', '', el('span', 'nome', p.name), el('b', '', num(p.score)))));
      b.type = 'button'; b.setAttribute('aria-label', `Tocar o torneio ${difficulties[x.diff]}. ${x.left === 1 ? 'Falta 1 tentativa' : `Faltam ${x.left} tentativas`}`); b.onclick = () => this.#go(k);
      return el('li', '', el('h3', '', difficulties[x.diff]), el('small', '', `${this.#title(x.song)}, ${x.lanes} notas`), x.top.length ? top : el('p', '', 'Ninguém tocou ainda.'), el('p', 'eu', x.place ? `Você: ${x.place}º, ${num(x.score)}` : ''), b);
    }));
  }
  #final(l) { $('#torneio-vagas').replaceChildren(...l.length ? [el('span', '', 'Já na final:'), ...l.map((p, i) => el('span', i === this.week.you ? 'eu' : '', perfil.wear(el('span'), p.pic), p.name))] : []); }
  /** O que se toca no torneio entre amigos. Só quem manda troca. */
  #setup(on, boss) {
    const { cat, net } = this.#ui, c = this.cup, box = $('#torneio-ajuste');
    if (!on) return box.replaceChildren();
    const row = (key, list) => el('div', 'opcoes', ...list.map(([v, label]) => { const b = el('button', '', String(label)); b.type = 'button'; b.disabled = !boss && v !== c[key]; b.setAttribute('aria-pressed', v === c[key]); b.onclick = () => boss && net.send({ t: 'cup-set', [key]: v }); return b; }));
    const songs = cat.songs.filter(s => !s.own), pick = el('select');
    pick.append(...songs.map(s => new Option(s.title, s.id))); pick.value = c.song; pick.disabled = !boss; pick.setAttribute('aria-label', 'Música'); pick.onchange = () => net.send({ t: 'cup-set', song: pick.value });
    box.replaceChildren(...songs.length > 1 ? [pick] : [], row('diff', cat.difficulties.map((d, i) => [i, d])), row('lanes', LANES.map(l => [l, `${l} notas`])));
  }
  #matches() {
    const c = this.friends ? this.cup : this.week, all = c?.rounds ? phases(c) : [], last = !all.length ? -1 : this.friends ? c.rounds.length - 1 : c.turn?.round ?? (c.rounds.findIndex(r => r.some(m => m.w === null)) + 1 || all.length) - 1, at = this.#phase < 0 ? last : this.#phase;
    $('#torneio-fases').replaceChildren(...all.map((r, i) => {
      const b = el('button', '', phaseName(r.length), ...!this.friends ? [el('small', '', ` até ${hour(c.limits[i])}`)] : []);
      b.type = 'button'; b.setAttribute('aria-pressed', i === at); b.onclick = () => { this.#phase = i === last ? -1 : i; this.#matches(); };
      return b;
    }));
    $('#torneio-chave').replaceChildren(...(all[at] ?? []).map((m, k) => {
      if (!m || m.a === null && m.b === null) return el('li', 'vazia', el('span', '', 'A definir'));
      const live = this.friends && at === last && m.on ? this.live?.[k] : null, li = el('li', m.on ? 'valendo' : '');
      for (const [i, who] of [m.a, m.b].entries()) {
        if (who === null) { li.append(el('div', 'direto', this.friends || m.direct ? 'passa direto' : 'a definir')); continue; }
        const p = c.people[who], s = live?.[i], end = m.s?.[i] ?? null, row = el('div', `${m.w === who ? 'venceu' : m.w === null ? '' : 'perdeu'}${who === c.you ? ' eu' : ''}`, perfil.wear(el('span'), p.pic), el('span', 'nome', p.name), el('b', '', s ? num(s[0]) : end !== null ? num(end) : m.w !== null && !m.direct && !this.friends ? 'não tocou' : ''));
        if (s) { const bar = el('i', ''); bar.style.transform = `scaleX(${s[1] / 1000})`; row.append(el('small', '', `${s[2]}x`), el('span', 'ponteiro', bar)); }
        li.append(row);
      }
      return li;
    }));
  }
}
