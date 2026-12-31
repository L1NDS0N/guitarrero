// A tela da conversa no Quintal (#251): os bonecos de quem está lá, balões, nomes e o campo de escrever. As contas estão em roda.js. Igual a RodaScreen.java.
// Só entra quem toca em Conversar; antes disso o Quintal é o de sempre, com a turma (folk.js).
import { LETTERS, SEATS, Roda, people, place, plates } from './roda.js';
import { faces } from './perfil.js';
import { crowd } from './yard.js';

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const button = (text, go, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = go; return b; };
const RULE = 'Quem está no Quintal vê seu nome, seu rosto e o que você escreve. Nada fica guardado, e quem chega depois não lê o que já passou. Para bloquear ou denunciar alguém, toque no boneco.';

export class RodaView {
  data = new Roda(); #ui; #want = false; #c = 0; #sent = 0; #dots = false; #last = null; #who = null; #sure = false; #said = ''; #until = 0; #wait = 0; #tags = []; #puffs = new Map(); #seen = '';
  /** ui: { net, opt, gente, folk, screen, cloud } */
  constructor(ui) {
    this.#ui = ui;
    const room = document.querySelector('#gente');
    this.box = el('div'); this.box.id = 'roda';
    this.enter = button('Conversar', () => this.join(), 'principal'); this.enter.id = 'roda-entrar';
    this.note = el('div', 'papel'); this.note.id = 'roda-aviso'; this.note.hidden = true;
    this.count = el('p'); this.count.id = 'roda-quantos'; this.count.setAttribute('role', 'status');
    this.tell = el('p'); this.tell.id = 'roda-recado'; this.tell.setAttribute('role', 'status');
    this.air = el('div'); this.air.id = 'roda-baloes'; this.air.setAttribute('role', 'log'); this.air.setAttribute('aria-label', 'Conversa');
    this.names = el('div'); this.names.id = 'roda-nomes'; this.names.setAttribute('aria-label', 'Quem está aqui');
    for (let i = 0; i < SEATS; i++) { const b = button('', () => this.pick(i)); b.hidden = true; this.#tags.push(b); this.names.append(b); }
    this.text = el('input'); Object.assign(this.text, { id: 'roda-texto', maxLength: LETTERS, placeholder: 'Diga alguma coisa', autocomplete: 'off', enterKeyHint: 'send' }); this.text.setAttribute('aria-label', 'Sua fala');
    const send = el('button', '', 'Falar'); send.type = 'submit'; send.id = 'roda-falar';
    this.form = el('form', '', this.text, send); this.form.id = 'roda-escreve';
    this.form.onsubmit = e => { e.preventDefault(); this.#write(); };
    this.text.oninput = () => this.#typing();
    this.card = el('div', 'papel'); this.card.id = 'roda-quem'; this.card.hidden = true;
    this.box.append(this.count, this.air, this.names, this.tell, this.form, this.card);
    room.append(this.enter, this.note, this.box);
    for (const t of ['resize', 'scroll']) visualViewport?.addEventListener(t, () => this.#lift());
    addEventListener('keydown', e => {                       // Esc fecha o cartão antes de sair da conversa
      if (e.key === 'Escape' && !this.card.hidden) { e.preventDefault(); e.stopImmediatePropagation(); this.pick(-1); }
      else if (e.key === 'Escape' && !this.note.hidden) { e.preventDefault(); e.stopImmediatePropagation(); this.#ask(null); this.enter.focus(); }
    }, true);
    this.draw();
  }
  get on() { return this.#want; }

  /* ---------------------------------------------- entrar e sair */

  join() {
    const { net, opt, gente, cloud } = this.#ui, me = gente.data;
    if (!cloud()?.key) return this.#ask('Para conversar, guarde antes o seu progresso numa conta. Não pede e-mail nem senha.', 'Abrir minha conta', () => { this.#ask(null); document.querySelector('#abrir-nuvem').click(); });
    if (!opt.folk) return this.#ask(RULE, 'Entrar na conversa', () => { this.#ask(null); gente.agree(false); this.join(); });      // só para a conversa: na lista de jogadores a pessoa segue escondida até querer
    if (me.id && !me.chat) return this.#ask('Seu chat está desligado.', 'Ligar o chat e entrar', () => { this.#ask(null); net.send({ t: 'me-set', chat: true }); me.chat = true; this.join(); });
    this.#want = true;
    crowd.ring(true); crowd.glow(-1);
    this.#say(me.id ? '' : 'Chamando o servidor... Se ele estava dormindo, leva até um minuto.', 90000);
    net.connect(); gente.same();
    if (me.id) net.send({ t: 'yard-in' });
    this.draw();
    if (matchMedia('(pointer: fine)').matches) this.text.focus();
  }
  leave() {
    if (!this.#want) return;
    this.#want = false;
    if (this.#ui.net.open) this.#ui.net.send({ t: 'yard-out' });
    this.data.clear(); this.#dots = false; this.#last = null; this.text.value = '';
    crowd.ring(false); this.pick(-1); this.#say(''); this.draw();
  }
  /** Mudou de tela. */
  at(screen) { if (screen !== 'quintal') { this.leave(); this.#ask(null); } }
  /** A conexão caiu: quem estava dentro volta sozinho assim que ela voltar. */
  lost() {
    if (!this.#want) return;
    if (this.#last) this.text.value ||= this.#last.text;
    this.#last = null; this.data.clear(); this.#say('Sem conexão com o servidor. Tentando de novo...', 90000); this.draw();
  }
  /** Apresentou-se ao servidor, na primeira vez ou de novo: isso tira a pessoa da roda, e ela torna a entrar. */
  known(m) {
    if (!this.#want) return;
    if (m.id) this.#ui.net.send({ t: 'yard-in' }); else { this.leave(); this.#say('A conta deste aparelho não foi reconhecida. Abra Meu progresso, nas Opções.'); }
  }
  err(m) {
    if (!this.#want) return;
    if (['conta', 'chat', 'cheio'].includes(m.code)) { this.leave(); this.#say(m.text); }
    else if (m.code === 'sumiu') { this.pick(-1); this.#say(m.text); }
  }
  got(m) {
    if (!this.#want) return;
    const now = performance.now(), was = this.data.inside, text = this.data.got(m, now);
    if (m.t === 'yard' && !was) this.#say('');
    if (m.t === 'yard-said' && m.c !== undefined && m.c === this.#last?.c) { if (m.err) this.text.value ||= this.#last.text; this.#last = null; }       // não saiu: volta para onde foi escrita
    if (m.t === 'yard-off') this.leave();
    if (m.t === 'yard-reported') this.pick(-1);
    if (text) this.#say(text);
    this.draw();
  }

  /* ---------------------------------------------- falar */

  #write() {
    const text = [...this.text.value.replace(/\s+/g, ' ').trim()].slice(0, LETTERS).join('');
    if (!text) return;
    if (!this.data.inside || !this.#ui.net.open) return this.#say('Ainda sem conexão. Sua fala continua escrita aqui.');
    this.#last = { text, c: ++this.#c }; this.text.value = ''; this.#dots = false;
    this.#ui.net.send({ t: 'yard-say', text, c: this.#c });
  }
  #typing() {
    const on = !!this.text.value.trim(), now = performance.now(), mine = this.data.seats.find(p => p?.me);
    if (!this.data.inside || (on ? this.#dots && now - this.#sent < 2500 : !this.#dots)) return;
    this.#dots = on; this.#sent = now;
    this.#ui.net.send({ t: 'yard-dots', on });
    if (mine) this.data.got({ t: 'yard-dots', id: mine.id, on }, now);
  }

  /* ---------------------------------------------- quem é */

  /** Toque num boneco ou no nome dele; -1 fecha. */
  pick(seat) {
    const p = this.data.seats[seat], { gente, net } = this.#ui;
    this.#who = p && !p.me ? p.id : null; this.#sure = false;
    this.card.hidden = !this.#who;
    if (!this.#who) return this.card.replaceChildren();
    const shut = button('', () => this.pick(-1), 'icone fechar'), bad = button('Denunciar', () => { if (!this.#sure) { this.#sure = true; bad.textContent = 'Tem certeza?'; return; } net.send({ t: 'yard-report', id: p.id }); });
    shut.append(el('i')); shut.setAttribute('aria-label', 'Fechar'); bad.id = 'roda-denunciar';
    const see = button('Ver perfil', () => { this.pick(-1); gente.see(p.id); }); see.id = 'roda-perfil';
    this.card.replaceChildren(shut, el('h2', '', p.name), el('p', '', 'No perfil dá para chamar para um desafio, pedir amizade ou bloquear. Denunciar também bloqueia na hora.'), el('div', 'botoes', see, bad));
    see.focus({ preventScroll: true });
  }
  tap(who) { if (who >= 0 && who < SEATS && this.data.seats[who]) this.pick(who); else this.pick(-1); }

  /* ---------------------------------------------- desenho */

  #ask(text, yes, go) {
    this.note.hidden = !text;
    if (!text) { this.draw(); return this.note.replaceChildren(); }
    const ok = button(yes, go, 'principal'); ok.id = 'roda-sim';
    this.note.replaceChildren(el('h2', '', 'Conversa no Quintal'), el('p', '', text), el('div', 'botoes', button('Agora não', () => this.#ask(null)), ok));
    this.draw(); ok.focus({ preventScroll: true });
  }
  #say(text, ms = 7000) { this.#said = text; this.#until = performance.now() + ms; this.tell.textContent = text; }
  draw() {
    const on = this.#want, f = this.data;
    this.enter.hidden = on || !this.note.hidden || !this.#ui.net;
    document.querySelector('#gente-dica').hidden = on || !this.note.hidden;
    for (const e of [this.count, this.form, this.names, this.air]) e.hidden = !on;
    document.querySelector('#gente').toggleAttribute('data-roda', on);
    this.count.textContent = f.inside ? people(f.total) : '';
    this.#tags.forEach((b, i) => { const p = f.seats[i], text = p ? (p.me ? 'Você' : p.name) : ''; if (b.textContent !== text) b.textContent = text; b.disabled = !!p?.me; b.classList.toggle('eu', !!p?.me); });
    if (this.#who && !f.seats.some(p => p?.id === this.#who)) this.pick(-1);
  }
  /** O teclado do celular cobre a página sem encolhê-la: o campo sobe com ele. */
  #lift() { const v = visualViewport, up = Math.max(0, innerHeight - v.height - v.offsetTop); this.box.style.setProperty('--teclado', `${up > 80 ? up : 0}px`); }

  /** Um quadro. */
  step(t) {
    if (this.#said && t > this.#until) this.#say('');
    if (!this.#want) return;
    const f = this.data, { folk } = this.#ui;
    const pics = faces();
    f.tick(t);
    f.seats.forEach((p, i) => crowd.guest(i, p ? Math.max(0, pics.indexOf(p.pic)) : -1, f.bits(i, t), false));
    const at = f.seats.map((p, i) => { const b = p && crowd.box(i); const s = b && folk.spot(b); return s && s.x > 12 && s.x < innerWidth - 12 ? s : null; });      // quem ainda vem de fora chega sem nome
    this.#tags.forEach((b, i) => { b.hidden = !at[i]; });
    const here = this.#tags.map((b, i) => ({ b, s: at[i] })).filter(({ s }) => s);
    plates(here.map(({ b, s }) => ({ x: s.x, foot: s.foot, w: b.offsetWidth })), innerWidth, here[0]?.b.offsetHeight ?? 0).forEach(([x, y], k) => { here[k].b.style.transform = `translate(${x}px, ${y}px)`; });
    // Os balões: cria e tira só quando mudam; o lugar, a cada quadro
    const all = f.balloons.filter(([i]) => at[i]), live = new Set();
    for (const [i, text] of all) {
      const id = f.seats[i].id; live.add(id);
      let b = this.#puffs.get(id);
      if (!b || b.text !== text) {
        b?.e.remove();
        const e = el('p', text ? '' : 'pensa'); if (text) e.append(el('b', '', f.seats[i].me ? 'Você' : f.seats[i].name), ` ${text}`); else { e.append(el('i'), el('i'), el('i')); e.setAttribute('aria-hidden', 'true'); }
        this.air.append(e); this.#puffs.set(id, b = { e, text, w: e.offsetWidth, h: e.offsetHeight });
      }
    }
    for (const [id, b] of this.#puffs) if (!live.has(id)) { b.e.remove(); this.#puffs.delete(id); }
    const back = document.querySelector('#fechar-quintal').getBoundingClientRect(), list = all.map(([i]) => ({ b: this.#puffs.get(f.seats[i].id), s: at[i] }));
    place(list.map(({ b, s }) => ({ x: s.x, top: s.head, w: b.w, h: b.h })), innerWidth, 8, [back.right + 8, back.bottom + 6]).forEach((p, k) => {
      const { b: { e }, s } = list[k];
      e.style.transform = `translate(${p.x}px, ${p.y}px)`; e.style.zIndex = p.under ? 0 : list.length - k; e.classList.toggle('baixo', p.under);
      e.style.setProperty('--bico', `${Math.max(14, Math.min(p.w - 14, s.x - p.x))}px`); e.style.setProperty('--fio', `${Math.max(0, Math.min(90, s.head - p.y - p.h))}px`);
    });
  }
}
