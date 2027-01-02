// As telas da história da carreira (#168): a lista das cenas do capítulo e a cena, com palco e bonecos no canvas e as falas em HTML.
// Igual a CausoScreen.java; as contas são de causo.js e os textos, de shared/causo.json. Os desenhos (tools/causo.py e palcos.py) só são baixados quando a história é aberta.
import { Causo, DROP, PART, before, open, seen, sway, tidy, watched, won } from './causo.js';
import { H, W, side, tall } from './art.js';

export const FOOT = 268, TALL = 214, UP = 236;              // onde o palco acaba e as falas começam; altura de um boneco; em pé, o que as falas ocupam embaixo
const SIZE = 0.92, GAP = 0.74, DEEP = 0.85;                 // em pé: o tamanho dos bonecos, a distância entre eles e a do cenário
const INVITE = 'cv.causo';                                   // o convite para a primeira cena já foi feito: fica junto das dicas vistas
const VERSE = -196;                                         // onde fica Pitoco enquanto lê
const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const button = (text, cls, go) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = go; return b; };

export class Historia {
  #home; #T; #dolls; #files; #list; #box; #scene = null; #k = 0; #from = 'menu'; #done = null; #last = 0; #art = null; #failed = false; #parts = {}; #run = 0; #was = ''; #page = 0;

  /** home: { T, dolls, files, opt, store, show, calm() }. T, dolls e files são de causo.json, causo-bonecos.json e causo-arquivos.json. */
  constructor(home) {
    this.#home = home; this.#T = home.T; this.#dolls = home.dolls; this.#files = home.files;
    home.opt.causo = tidy(home.opt.causo, this.#T.scenes.length);
    this.#list = document.querySelector('#historia'); this.#box = document.querySelector('#cena');
    this.#build();
    addEventListener('keydown', e => this.#key(e));
  }
  get step() { return this.#home.opt.causo; }
  get causo() { return this.#scene; }
  get ready() { return !!this.#art; }
  get #n() { return this.#T.scenes.length; }

  /** A lista. from: a tela para onde o Voltar leva. */
  open(from = 'menu') { this.#from = from; this.#done = null; this.#stop(); this.#home.show('historia'); this.#turn(Math.floor((this.step >> 1) / PART)); }
  back() {
    if (this.#scene) return this.#end();
    this.#home.show(this.#from);
  }
  /** Direto numa cena, para quem conduz a carreira: done() corre no fim, também se a pessoa pular. Sem done, o fim é a lista. */
  play(k, done = null) {
    this.#k = k; this.#done = done; this.#scene = new Causo(this.#T.scenes[k]); this.#last = 0; this.#was = '';
    this.#home.show('cena');
    this.#load();
  }
  /** Venceu uma música. Devolve o que dizer no resultado e a cena que abriu, ou null. Quem ainda não viu nenhuma é chamado para a primeira, uma vez só. n e at: o tamanho da campanha e onde ela está. */
  win(n = 0, at = 0) {
    const to = won(this.step, this.#n, n, at);
    if (to !== this.step) { this.#save(to); return { k: to / 2, title: this.#T.news, text: to / 2 % PART ? this.#name(to / 2) : this.#T.chapters[to / 2 / PART] }; }
    if (this.step || this.#home.opt.tips.includes(INVITE)) return null;
    this.#home.opt.tips = [...this.#home.opt.tips, INVITE]; this.#home.store();
    return { k: 0, title: this.#T.invite, text: this.#T.about };
  }
  /** A cena que passa antes da música i de n da campanha, ou -1. */
  before(n, i) { return before(this.step, n, i); }
  #name(k) { return `${k % PART + 1}. ${this.#T.scenes[k].name}`; }
  /** Passa para outro capítulo da lista. */
  #turn(page) { this.#page = Math.min(this.#T.chapters.length - 1, Math.max(0, page)); this.#draw(); }
  #save(step) { this.#home.opt.causo = step; this.#home.store(); }
  #stop() { this.#scene = null; this.#art = null; this.#run++; }
  #end() {
    const done = this.#done;
    this.#save(watched(this.step, this.#k));
    this.#stop(); this.#done = null;
    if (done) done(); else { this.#home.show('historia'); this.#turn(Math.floor(this.#k / PART)); }
  }

  /* ------------------------------------------------ os desenhos */
  #file(name) { return `assets/causo/${this.#files[name].file}`; }      // o nome traz a soma do desenho: trocar um não mexe com o que já está em cache
  async #load() {
    const run = ++this.#run, scene = this.#scene.scene, get = async f => { const r = await fetch(this.#file(f)); if (!r.ok) throw new Error(f); return createImageBitmap(await r.blob()); };
    this.#art = null; this.#failed = false; this.#say();
    try {
      const [back, sheet] = await Promise.all([get(scene.place), get('bonecos')]);
      if (run !== this.#run) return;
      // A folha na luz do palco: a cor multiplica o desenho, e o recorte volta a ser o dele
      const c = Object.assign(document.createElement('canvas'), { width: sheet.width, height: sheet.height }), t = c.getContext('2d');
      t.drawImage(sheet, 0, 0);
      t.globalCompositeOperation = 'multiply'; t.fillStyle = `rgb(${scene.light})`; t.fillRect(0, 0, c.width, c.height);
      t.globalCompositeOperation = 'destination-in'; t.drawImage(sheet, 0, 0);
      this.#art = { back, sheet: c };
    } catch (e) {
      if (run !== this.#run) return;
      console.warn(`história: ${e.message}`);
      this.#failed = true;
    }
    this.#say();
  }

  /* ------------------------------------------------ um quadro */
  frame(c, t) {
    const s = this.#scene;
    if (!s) return;
    const dt = Math.min(100, t - (this.#last || t)), ready = this.#art || this.#failed === 'texto';
    this.#last = t;
    if (ready) s.tick(dt);
    c.save();
    c.setTransform(c.canvas.height / H, 0, 0, c.canvas.height / H, c.canvas.width / 2, 0);        // (0, 0) é o meio do alto da tela
    const half = W / 2 + side(), foot = tall() ? H - UP : FOOT, k = tall() ? SIZE : 1, by = tall() ? GAP : 1;
    if (this.#failed !== 'texto') { c.fillStyle = '#0b0a18'; c.fillRect(-half, 0, half * 2, H); }
    if (this.#art) {
      const { back } = this.#art, q = Math.max(tall() ? Math.min(DEEP, (foot + 40) / back.height) : H / back.height * 1.03, half * 2 / back.width * 1.03), top = tall() ? foot + 40 - back.height * q : 0, calm = this.#home.calm();
      const bw = back.width * q, over = tall() ? Math.max(half + 6 - bw, Math.min(-half - 6, -bw * (s.scene.look ?? 0.5))) : -bw / 2;      // em pé só cabe um pedaço do cenário: look diz qual fica no meio
      c.drawImage(back, over + (calm ? 0 : Math.sin(s.at * 0.7 + s.t / 9000) * 5), top, bw, back.height * q);
      if (top > 0) { const g = c.createLinearGradient(0, top, 0, top + 70); g.addColorStop(0, '#0b0a18'); g.addColorStop(1, 'rgba(11,10,24,0)'); c.fillStyle = g; c.fillRect(-half, top, half * 2, 70); }      // em pé, o palco fica embaixo e some no escuro em cima
      if (s.step.verse) this.#doll(c, 'pitoco', tall() ? H < 782 ? -120 : -90 : VERSE, foot, k, 'fala', s.typing && Math.floor(s.t / 105) % 2 === 0, 0, true, DROP);
      else for (const [i, [who, x, pose, age]] of s.cast.entries()) this.#doll(c, who, x * by, foot, k, pose, who === s.step.who && s.mouth, i, who === s.step.who && s.typing, calm ? DROP : age);
      const g = c.createLinearGradient(0, foot - 46, 0, foot + 4);                                  // os bonecos somem no escuro, embaixo
      g.addColorStop(0, 'rgba(11,10,24,0)'); g.addColorStop(1, 'rgba(11,10,24,.92)');
      c.fillStyle = g; c.fillRect(-half, foot - 46, half * 2, 50);
      c.fillStyle = 'rgba(11,10,24,.92)'; c.fillRect(-half, foot + 4, half * 2, H - foot);
    }
    c.restore();
    this.#say();
  }
  #doll(c, who, x, foot, k, pose, wide, i, talk, age) {
    const name = pose ? `${who}_${pose}` : who, p = this.#dolls[name] ?? this.#dolls[who], m = wide && this.#dolls[`${name}_boca`], q = TALL * k / this.#dolls[who][3] * 1.12, calm = this.#home.calm();
    const [dx, dy, r] = calm ? [0, 0, 0] : sway(this.#scene.t + this.#scene.at * 700, i, talk, age), w = p[2] * q, h = p[3] * q;
    c.save();
    c.translate(x + dx * k, foot + 6 - h + dy * k); c.rotate(r);                                      // gira em volta de onde as cordas prendem
    c.drawImage(this.#art.sheet, p[0], p[1], p[2], p[3], -w / 2, 0, w, h);
    if (m) c.drawImage(this.#art.sheet, m[0], m[1], m[2], m[3], -w / 2 + m[4] * q, m[5] * q, m[2] * q, m[3] * q);
    c.restore();
  }

  /* ------------------------------------------------ as falas e os botões */
  #build() {
    const T = this.#T, p = this.#parts;
    p.titulo = el('h2'); p.folheto = el('div', 'papel folheto-verso'); p.fala = el('div', 'papel');
    p.nome = el('b'); p.texto = el('p'); p.lido = el('p', 'so-leitor'); p.lido.setAttribute('role', 'status');
    p.antes = button('‹', 'antes', () => this.#before()); p.antes.setAttribute('aria-label', T.before);
    p.avanca = button(T.next, 'principal', () => this.next()); p.pula = button(T.skip, 'pula', () => this.#end());
    const words = el('div', 'palavras'); words.append(p.nome, p.texto);
    p.fala.append(p.antes, words, p.avanca);
    this.#box.append(p.titulo, p.folheto, p.fala, p.pula, p.lido);
    this.#box.onclick = e => { if (!e.target.closest('button')) this.next(); };                       // tocar em qualquer lugar da cena também avança
  }
  next() {
    const s = this.#scene;
    if (!s) return;
    if (this.#failed === true) return this.#load();
    if (!this.#art && !this.#failed) return;
    if (s.next()) return this.#end();
    this.#say();
  }
  #before() {
    if (this.#failed === true) { this.#failed = 'texto'; this.#say(); return; }                      // os desenhos não vieram: a história segue
    this.#scene?.before(); this.#say();
  }
  /** Só mexe no HTML quando algo mudou. */
  #say() {
    const s = this.#scene, T = this.#T, p = this.#parts;
    if (!s) return;
    const wait = !this.#art && !this.#failed, bad = this.#failed === true, x = s.step, text = wait ? T.loading : bad ? T.failed : s.text, n = wait || bad ? text.length : s.shown, key = `${wait}${bad}|${s.at}|${n}|${s.typing}`;
    if (key === this.#was) return;
    this.#was = key;
    const type = e => { const rest = el('i', 'por-vir', text.slice(n)); rest.setAttribute('aria-hidden', 'true'); e.replaceChildren(text.slice(0, n), rest); };      // o que falta já ocupa o lugar dele: a linha não pula
    const fresh = !wait && !bad, verse = fresh && !!x.verse, last = s.at === s.scene.steps.length - 1;
    p.folheto.hidden = !verse; p.titulo.hidden = verse || !this.#art; p.titulo.textContent = this.#name(this.#k);      // só em pé, no escuro em cima do palco
    p.nome.textContent = !fresh ? s.scene.name : verse ? T.cast.pitoco : x.who ? T.cast[x.who] : '';
    p.nome.hidden = !p.nome.textContent;
    if (verse) { p.texto.textContent = this.#name(this.#k); type(p.folheto); } else type(p.texto);
    p.fala.classList.toggle('som', fresh && !!x.note);
    p.antes.hidden = wait || fresh && !s.at; p.antes.textContent = bad ? T.text : '‹'; p.antes.classList.toggle('longo', bad);
    if (bad) p.antes.removeAttribute('aria-label'); else p.antes.setAttribute('aria-label', T.before);
    p.avanca.disabled = wait; p.avanca.textContent = bad ? T.retry : last && !s.typing ? T.finish : T.next;
    const all = fresh ? `${x.who ? `${T.cast[x.who]}: ` : ''}${s.text}` : text;                        // o leitor de tela recebe a fala inteira, uma vez
    if (p.lido.textContent !== all) p.lido.textContent = all;
  }

  #draw() {
    const T = this.#T, row = el('ol', 'cenas'), step = this.step;
    for (const [k, s] of T.scenes.entries()) {
      if (Math.floor(k / PART) !== this.#page) continue;
      const li = el('li'), can = open(step, k), b = button('', '', () => this.play(k)), state = can ? seen(step, k) ? T.again : T.watch : step >= 2 * k - 1 ? T.locked : T.first;
      b.disabled = !can; b.dataset.cena = s.id; b.style.setProperty('--foto', `url(${new URL(this.#file(s.place), document.baseURI)})`);
      if (can && !seen(step, k)) b.className = 'nova';
      b.append(el('strong', '', this.#name(k)), el('span', '', state));
      li.append(b); row.append(li);
    }
    const pages = el('div', 'capitulos'), turn = (by, sign, name) => { const b = button(sign, 'volta', () => { this.#turn(this.#page + by); this.#list.querySelector(`.capitulos button:nth-child(${by < 0 ? 1 : 2})`).focus({ preventScroll: true }); }); b.setAttribute('aria-label', name); if (!T.chapters[this.#page + by]) b.setAttribute('aria-disabled', true); return b; };
    pages.append(turn(-1, '‹', T.prior), turn(1, '›', T.following));
    this.#list.replaceChildren(button(T.back, 'volta voltar', () => this.back()), el('h2', '', T.chapters[this.#page]), pages, row);
    (row.querySelector('.nova') ?? row.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  }

  #key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const now = document.body.dataset.tela;
    if (e.repeat && (now === 'historia' || now === 'cena') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return; }      // segurar a tecla não aperta de novo o botão com foco
    if (now === 'historia') {
      const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (e.key === 'Escape') this.back(); else if (by) this.#walk(by); else return;
    } else if (now === 'cena') {
      if (e.repeat) return;
      if (e.key === 'Escape') this.back();
      else if (e.key === 'ArrowLeft') this.#before();
      else if (e.key === 'ArrowRight' || (e.key === 'Enter' || e.key === ' ') && e.target.tagName !== 'BUTTON') this.next();
      else return;
    } else return;
    e.preventDefault();
  }
  #walk(by) {
    const all = [...this.#list.querySelectorAll('button:not(:disabled)')], i = all.indexOf(document.activeElement);
    all[(i + by + all.length) % all.length]?.focus();
  }
  /** Botões novos do controle; verdadeiro: eram para cá. */
  pad(down) {
    const now = document.body.dataset.tela;
    if (now !== 'historia' && now !== 'cena') return false;
    if (down & 2) this.back();
    else if (now === 'cena') { if (down & (1 | 1 << 9 | 1 << 15)) this.next(); else if (down & 1 << 14) this.#before(); }
    else if (down & (1 << 12 | 1 << 14)) this.#walk(-1);
    else if (down & (1 << 13 | 1 << 15)) this.#walk(1);
    else if (down & (1 | 1 << 9)) document.activeElement?.click();
    return true;
  }
}
