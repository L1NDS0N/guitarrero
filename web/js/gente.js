// Tela de quem joga pela internet (#111): lista, perfil, desafio, amigos e chat particular. O que se sabe e as falas estão em pals.js. Igual a PalsScreen.java.
// A pessoa só se apresenta ao servidor depois de ler o aviso de que aparece na lista (opt.folk), e só com a conta sem senha.
import { DAYS, Pals, LETTERS, friendButton, line, pal, people, record, secs, status } from './pals.js';
import { LANES } from './game.js';
import * as perfil from './perfil.js';

const $ = s => document.querySelector(s), el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const num = n => n.toLocaleString('pt-BR');
const when = t => { const d = new Date(t), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? h : `${d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')} ${h}`; };

export class Gente {
  data = new Pals(); #ui; #view = 'lista'; #tab = 'lista'; #said = ''; #sent = ''; #sure = null; #c = 0; #look = 0; #retry = 0; #want = null; #pick = null; #busy = false; #alone = false;
  /** ui: { net, opt, cat, store, vida, cloud, wake, free, song } — free(): dá para mostrar um convite agora; song(): a música da casa em foco */
  constructor(ui) {
    this.#ui = ui;
    $('#abrir-gente').hidden = false;
    $('#abrir-gente').onclick = () => this.open();
    $('#jogadores-lista-aba').onclick = () => this.go('lista'); $('#jogadores-amigos-aba').onclick = () => this.go('amigos');
    $('#jogadores-voltar').onclick = () => (this.#alone && this.#view === 'perfil' || this.#view === 'lista' || this.#view === 'amigos' || !this.data.id ? $('#jogadores').close() : this.go(this.#view === 'conversa' && this.data.who ? 'perfil' : this.#tab));
    $('#jogadores').addEventListener('close', () => { clearInterval(this.#look); this.#alone = false; this.data.talk = null; this.#say(''); });
    $('#jogadores').addEventListener('cancel', e => { if (this.#view === 'conversa' || this.#view === 'perfil' && !this.#alone) { e.preventDefault(); $('#jogadores-voltar').click(); } });
    $('#jogadores-conta').onclick = () => { $('#jogadores').close(); $('#abrir-nuvem').click(); };
    $('#jogadores-aparecer').onclick = () => this.#agree(true); $('#jogadores-esconder').onclick = () => this.#agree(false);
    $('#jogadores-mostra').onclick = () => ui.net.send({ t: 'me-set', show: !this.data.show }); $('#jogadores-chat').onclick = () => ui.net.send({ t: 'me-set', chat: !this.data.chat });
    $('#jogadores-escreve').onsubmit = e => { e.preventDefault(); this.#write(); };
    $('#chamado-sim').onclick = () => { const d = this.data.dare; ui.wake(); $('#chamado').close('sim'); if (d) ui.net.send({ t: 'dare-back', id: d.id, on: true }); };
    $('#chamado-nao').onclick = () => $('#chamado').close('');
    $('#chamado').addEventListener('close', () => { const d = this.data.dare; if (d && $('#chamado').returnValue !== 'sim') { this.data.dare = null; ui.net.send({ t: 'dare-back', id: d.id, on: false }); } });
    setInterval(() => this.#tick(), 500);
    this.badge();
  }
  get open_() { return $('#jogadores').open; }

  /* ---------------------------------------------- conta e conexão */

  /** O cumprimento que abre a conexão; nulo se a pessoa não tem conta ou ainda não leu o aviso. */
  hello() {
    const { opt, vida, cloud } = this.#ui, key = cloud()?.key;
    return key && opt.folk ? { t: 'me', key, name: opt.name || vida.name, pic: opt.pic, ...this.#want ?? {} } : null;
  }
  /** A conta, o nome ou o rosto podem ter mudado: apresenta-se de novo se preciso. */
  same() {
    const m = this.hello(), s = m ? `${m.key}/${m.name}/${m.pic}` : '';
    if (s === this.#sent) return;
    this.#sent = s;
    if (m) this.#ui.net.ask(m); else { if (this.data.id) this.#ui.net.send({ t: 'me', name: 'Ninguém' }); this.data.clear(); this.badge(); }
    if (this.open_) this.draw();
  }
  /** Aviso a quem já tem conta, ou acabou de criar: uma vez, no menu, sem nada por cima. */
  notice() { const { opt, cloud } = this.#ui; if (cloud()?.key && !opt.folk && document.body.dataset.tela === 'menu' && !document.querySelector('dialog[open]')) this.open(); }
  #agree(show) { const { opt, store } = this.#ui; opt.folk = true; this.#want = { show }; store(); this.#sent = ''; this.same(); this.#say('Chamando o servidor... Se ele estava dormindo, leva até um minuto.'); this.draw(); }
  lost() {
    const w = this.data.talk?.wait[0];
    if (w) $('#jogadores-texto').value ||= w.text;
    this.data.clear(); this.badge(); clearTimeout(this.#retry); if (this.open_) { this.#view = this.#tab; this.#say('Sem conexão com o servidor. Tentando de novo...'); this.draw(); } if (this.hello()) this.#retry = setTimeout(() => { if (!document.hidden) this.#ui.net.connect(); else addEventListener('visibilitychange', () => this.#ui.net.connect(), { once: true }); }, 8000 + Math.random() * 8000);
  }

  /** Mudou de tela: com música em andamento, ninguém chama nem avisa. */
  at(screen) {
    const on = ['jogo', 'pausa', 'carregando', 'intro'].includes(screen);
    if (this.data.id && on !== this.#busy) { this.#busy = on; this.#ui.net.send({ t: 'busy', on }); }
    if (!on && this.data.dare) this.#invite();
  }
  open() { this.#ui.net.connect(); this.same(); if (!this.open_) $('#jogadores').showModal(); this.go(this.data.news && this.data.id ? 'amigos' : 'lista'); }
  go(view, id) {
    const { net } = this.#ui;
    this.#view = view; this.#sure = null; this.#say('');
    if (view === 'lista' || view === 'amigos') { this.#tab = view; this.data.who = null; }
    if (view !== 'conversa') this.data.talk = null;
    clearInterval(this.#look);
    if (this.data.id) {
      if (view === 'lista') { const ask = () => !document.hidden && net.send({ t: 'people' }); ask(); this.#look = setInterval(ask, 5000); }
      if (view === 'amigos') net.send({ t: 'friends' });
      if (view === 'perfil' && id) { this.data.who = null; net.send({ t: 'who', id }); }
      if (view === 'conversa') net.send({ t: 'chat', id });
    }
    this.draw();
    if (view === 'perfil' || view === 'conversa') $('#jogadores-voltar').focus({ preventScroll: true });
  }
  /** O perfil de alguém da sala ou do resultado. */
  see(id) { if (!this.open_) { $('#jogadores').showModal(); this.#alone = true; } this.go('perfil', id); }

  /* ---------------------------------------------- do servidor */

  got(m) {
    const { net } = this.#ui, f = this.data, back = m.t === 'said' && m.err && f.talk?.wait.find(w => w.c === m.c), text = f.got(m, performance.now());
    if (back) $('#jogadores-texto').value ||= back.text;           // não saiu: volta para onde foi escrita
    if (m.t === 'me') {
      if (m.id) {
        if (this.#want && this.#want.show !== m.show) net.send({ t: 'me-set', ...this.#want });       // já tinha perfil de outro aparelho: vale o que escolheu agora
        this.#want = null; this.#busy = false; this.at(document.body.dataset.tela);
        if (this.open_ && !f.list) this.go(this.#tab); else if (this.open_) this.draw();
      } else if (this.open_) { this.#say('A conta deste aparelho não foi reconhecida. Abra Meu progresso, nas Opções.'); this.draw(); }
    }
    if (m.t === 'said' && !m.me && !m.err && f.talk?.id === m.id && this.open_) net.send({ t: 'read', id: m.id, n: m.n });
    if (m.t === 'dared' || m.t === 'dare-end') this.#invite();
    if (m.t === 'reported') { this.go('lista'); this.#say('Denúncia enviada. Essa pessoa foi bloqueada e não encontra mais você.'); }
    if (text) this.#say(text);
    this.badge();
    if (this.open_) this.draw();
  }
  err(m) { if (this.open_) { this.#say(m.text); this.draw(); } }
  badge() { const n = this.data.id ? this.data.news : 0, b = $('#abrir-gente'); b.querySelector('b').textContent = n ? `Jogadores (${n})` : 'Jogadores'; b.setAttribute('aria-label', n ? `Jogadores: ${n} ${n === 1 ? 'novidade' : 'novidades'}` : 'Jogadores'); }
  #say(t) { this.#said = t; $('#jogadores-aviso').textContent = t; }

  #invite() {
    const d = this.data.dare, box = $('#chamado');
    if (!d || !this.#ui.free()) { if (box.open) box.close('sim'); return; }
    const song = this.#ui.cat.songs.find(s => s.id === d.song);
    if (!song) { this.data.dare = null; return this.#ui.net.send({ t: 'dare-back', id: d.id, on: false }); }
    perfil.wear($('#chamado-rosto'), d.pic);
    $('#chamado-titulo').textContent = `${d.name} desafia você`;
    $('#chamado-texto').textContent = `${song.title}, ${this.#ui.cat.difficulties[d.diff]}, ${d.lanes} notas. Sem feitiço: ganha quem fizer mais pontos.`;
    if (!box.open) { box.returnValue = ''; box.showModal(); }
    this.#tick();
  }
  #tick() {
    const now = performance.now(), f = this.data, had = !!f.dare, mine = !!f.mine;
    f.tick(now);
    if (f.dare) $('#chamado-tempo').textContent = `Vale por mais ${secs(f.dare.until - now)}`; else if (had) this.#invite();
    if (f.mine && this.open_) this.#wait(); else if (mine && this.open_) this.draw();
  }

  /* ---------------------------------------------- desenho */

  /** O que não tem volta pede dois toques. */
  #twice(key, text, go) { const b = el('button', '', this.#sure === key ? 'Tem certeza?' : text); b.type = 'button'; b.onclick = () => { if (this.#sure !== key) { this.#sure = key; return this.draw(); } this.#sure = null; go(); }; return b; }
  #row(p, text, go) {
    const b = el('button', p.online === false ? 'fora' : '', perfil.wear(el('span'), p.pic), el('span', 'nome', p.name, el('small', '', text)));
    b.type = 'button'; b.dataset.id = p.id; b.onclick = go;
    return el('li', p.news || p.state === 'asks' ? 'novo' : '', b);
  }
  draw() {
    const { data: f } = this, { opt, cloud, net } = this.#ui, has = !!cloud()?.key, v = !has ? 'fora' : !opt.folk ? 'aviso' : !f.id ? 'chama' : this.#view, see = (id, on) => { $(id).hidden = !on; }, box = $('#jogadores');
    const held = document.activeElement?.closest?.('#jogadores [data-id]')?.dataset.id;
    see('#jogadores-fora', v === 'fora'); see('#jogadores-novo', v === 'aviso');
    see('#jogadores-abas', v === 'lista' || v === 'amigos');
    $('#jogadores-lista-aba').setAttribute('aria-pressed', v === 'lista'); $('#jogadores-amigos-aba').setAttribute('aria-pressed', v === 'amigos');
    $('#jogadores-amigos-aba').textContent = f.news ? `Amigos (${f.news})` : 'Amigos';
    see('#jogadores-lista', v === 'lista'); see('#jogadores-amigos', v === 'amigos'); see('#jogadores-perfil', v === 'perfil'); see('#jogadores-conversa', v === 'conversa'); see('#jogadores-pe', v === 'lista' || v === 'amigos');
    box.dataset.vista = v;
    $('#jogadores-titulo').textContent = v === 'conversa' && f.talk ? f.talk.name : v === 'perfil' && f.who ? f.who.name : 'Jogadores';
    const inside = v === 'conversa' || v === 'perfil' && !this.#alone;
    $('#jogadores-voltar').textContent = inside ? 'Voltar' : 'Fechar'; $('#jogadores-voltar').classList.toggle('voltar', inside);
    if (v === 'chama' && !this.#said) this.#say('Chamando o servidor... Se ele estava dormindo, leva até um minuto.');
    for (const [id, on] of [['#jogadores-mostra', f.show], ['#jogadores-chat', f.chat]]) { $(id).setAttribute('aria-checked', on); $(`${id} b`).textContent = on ? 'Ligado' : 'Desligado'; }
    if (v === 'lista') {
      $('#jogadores-quantos').textContent = f.list ? people(f.total, f.show) : 'Procurando...';
      $('#jogadores-todos').replaceChildren(...(f.list ?? []).map(p => this.#row(p, line(p), () => this.go('perfil', p.id))));
      see('#jogadores-mais', f.list && f.total > f.list.length); $('#jogadores-mais').onclick = () => { clearInterval(this.#look); net.send({ t: 'people', at: f.list.length }); };
    }
    if (v === 'amigos') {
      $('#jogadores-nenhum').textContent = f.friends.length ? '' : 'Ninguém ainda. Abra o perfil de quem está jogando e toque em Adicionar amigo.';
      $('#jogadores-lista-amigos').replaceChildren(...f.friends.map(p => this.#row(p, pal(p), () => this.go('perfil', p.id))));
      see('#jogadores-bloqueados', f.blocked.length);
      $('#jogadores-lista-bloqueados').replaceChildren(...f.blocked.map(p => { const b = el('button', '', 'Desbloquear'); b.type = 'button'; b.setAttribute('aria-label', `Desbloquear ${p.name}`); b.onclick = () => net.send({ t: 'block', id: p.id, on: false }); return el('li', '', perfil.wear(el('span'), p.pic), el('span', 'nome', p.name), b); }));
    }
    if (v === 'perfil') this.#profile();
    if (v === 'conversa') this.#talk();
    if (held) box.querySelector(`[data-id="${held}"]`)?.focus({ preventScroll: true });
  }
  #profile() {
    const { net, cat, opt, vida, wake } = this.#ui, w = this.data.who, box = $('#jogadores-perfil'), button = (text, go, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = go; return b; };
    if (!w) return box.replaceChildren(this.#said ? '' : 'Buscando...');
    const house = cat.songs.filter(s => !s.own), kids = [], p = this.#pick ??= { song: (this.#ui.song() ?? house[0]).id, diff: opt.diff, lanes: opt.lanes };
    kids.push(el('div', 'quem', vida.face(72, w.pic, []), el('div', '', el('b', '', status(w)), el('span', '', record(w)))));
    if (!w.blocked) {
      const can = w.online && !w.busy && !this.data.mine, dare = button('Desafiar', () => { wake(); this.#say(''); net.send({ t: 'dare', id: w.id, ...p }); }, 'principal'), row = (list, key, name) => { const d = el('div', 'opcoes', ...list.map(([v, t]) => { const b = button(String(t), () => { p[key] = v; this.draw(); }); b.setAttribute('aria-pressed', p[key] === v); return b; })); d.setAttribute('role', 'group'); d.setAttribute('aria-label', name); return d; };
      dare.id = 'jogadores-desafiar'; dare.disabled = !can;
      if (w.online) {
        const pick = el('select'); pick.append(...house.map(s => new Option(s.title, s.id))); pick.value = p.song; pick.setAttribute('aria-label', 'Música do desafio'); pick.onchange = () => { p.song = pick.value; };
        const set = el('div', 'desafio', el('h3', '', 'Desafio por pontos'), el('small', '', 'Mesma música e mesma dificuldade, sem feitiço. Ganha quem fizer mais pontos.'), ...house.length > 1 ? [pick] : [], row(cat.difficulties.map((d, i) => [i, d]), 'diff', 'Dificuldade'), row(LANES.map(l => [l, `${l} notas`]), 'lanes', 'Notas'), dare);
        if (this.data.mine) set.append(el('p', 'espera'), button('Desistir do convite', () => net.send({ t: 'dare-off' })));
        kids.push(set);
      }
      const acts = el('div', 'botoes');
      if (w.friend === 'yes') { const t = button('Conversar', () => this.go('conversa', w.id)); t.id = 'jogadores-conversar'; acts.append(t, this.#twice('amigo', friendButton('yes'), () => net.send({ t: 'friend', id: w.id, on: false }))); }
      else { const b = button(friendButton(w.friend), () => net.send({ t: 'friend', id: w.id, on: w.friend !== 'asked' })); b.id = 'jogadores-amizade'; acts.append(b); if (w.friend === 'asks') acts.append(button('Recusar', () => net.send({ t: 'friend', id: w.id, on: false }))); }
      kids.push(acts);
    }
    if (w.best.length) kids.push(el('h3', '', 'Recordes nas músicas do jogo'), el('table', '', ...w.best.map(b => el('tr', '', el('th', '', cat.songs.find(s => s.id === b.song)?.title ?? '', el('small', '', `${cat.difficulties[b.diff]}, ${b.lanes} notas`)), el('td', '', `${num(b.score)} pontos`)))));
    const got = vida.prizes(w.got);
    kids.push(el('h3', '', got.length ? `Conquistas (${got.length})` : 'Conquistas'), el('p', '', got.length ? got.join(', ') : 'Nenhuma ainda.'));
    const bad = el('div', 'botoes');
    if (w.blocked) bad.append(button('Desbloquear', () => { net.send({ t: 'block', id: w.id, on: false }); net.send({ t: 'who', id: w.id }); }));
    else bad.append(this.#twice('bloquear', 'Bloquear', () => { net.send({ t: 'block', id: w.id, on: true }); this.go(this.#tab); this.#say(`Pronto: você e ${w.name} não se encontram mais por aqui.`); }), this.#twice('denunciar', 'Denunciar', () => net.send({ t: 'report', id: w.id })));
    kids.push(bad);
    if (!w.blocked) kids.push(el('small', '', 'Denunciar bloqueia na hora e guarda uma cópia da conversa por 30 dias, para quem cuida do jogo ler.'));
    box.replaceChildren(...kids);
    this.#wait();
  }
  #wait() { const e = $('#jogadores-perfil .espera'), m = this.data.mine; if (e && m) e.textContent = `Esperando ${m.name} responder: ${secs(m.until - performance.now())}`; else if (m && !e && this.#view === 'perfil' && this.data.who?.online) this.#profile(); }
  #talk() {
    const t = this.data.talk, log = $('#jogadores-falas');
    $('#jogadores-escreve').hidden = !t || t.off || !this.data.chat;
    if (!t) return log.replaceChildren(...this.#said ? [] : [el('li', 'vazio', 'Abrindo a conversa...')]);
    const end = log.scrollHeight - log.scrollTop - log.clientHeight < 40 || log.dataset.id !== t.id;
    log.dataset.id = t.id;
    log.replaceChildren(...t.list.map(m => el('li', m.me ? 'eu' : '', el('span', '', m.text), el('small', '', `${m.me ? 'Você' : t.name}, ${when(m.at)}`))), ...t.wait.map(w => el('li', 'eu indo', el('span', '', w.text), el('small', '', 'Enviando...'))));
    if (!t.list.length && !t.wait.length) log.append(el('li', 'vazio', 'Nenhuma mensagem. Diga oi!'));
    $('#jogadores-prazo').textContent = !this.data.chat ? 'Seu chat está desligado.' : t.off ? `${t.name} desligou o chat.` : `Cada mensagem some ${DAYS} dias depois de enviada. Conversa denunciada pode ser lida por quem cuida do jogo e fica guardada por 30 dias.`;
    if (end) log.scrollTop = log.scrollHeight;
  }
  #write() {
    const box = $('#jogadores-texto'), text = [...box.value.trim()].slice(0, LETTERS).join(''), t = this.data.talk;
    if (!text || !t) return;
    if (!this.#ui.net.open) return this.#say('Sem conexão agora. Sua mensagem continua escrita aqui.');
    this.#say(''); box.value = '';
    this.data.write(text, ++this.#c);
    this.#ui.net.send({ t: 'say', id: t.id, text, c: this.#c });
    this.draw(); $('#jogadores-falas').scrollTop = $('#jogadores-falas').scrollHeight; box.focus();
  }
}
