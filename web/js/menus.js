// Menu em árvore, com a legenda do item em foco. data/menus.json diz o que há em cada tela; `acts`, em main.js, o que cada item faz:
//   go() abre alguma coisa | get() valor escrito, turn(d) muda para o lado d | on() liga e desliga com turn | can() existe agora? | about() legenda viva
// Item novo: texto e lugar em shared/menus.json, e uma linha em `acts`. O que tem nome de tela vira submenu sozinho.
const $ = s => document.querySelector(s);

export class Menus {
  constructor(data, acts, last, store) {
    Object.assign(this, { acts, last, store });
    this.screens = Object.fromEntries(Object.entries(data.telas).filter(([, v]) => v.web).map(([k, v]) => [k, v.web]));
    this.text = { ...data.itens, ...data.web };
    this.path = ['principal'];
  }

  /** Itens da tela que valem agora; submenu sem nada dentro não aparece. */
  items(id) { return this.screens[id].filter(k => (this.acts[k]?.can?.() ?? true) && (!this.screens[k] || this.items(k).length)); }
  name(k) { return this.text[k][0]; }
  get tree() { return this.path[this.path.length - 1]; }

  /** Desenha uma tela; sem dizer qual, a do caminho. O foco volta para a última escolha (`first`: para o primeiro item). */
  draw(id = this.tree, title = id === 'principal' ? '' : this.name(id), first = false) {
    this.id = id;
    const list = this.items(id);
    $('#folha-titulo').textContent = title;
    $('#folha-titulo').hidden = !title;
    $('#voltar-menu').hidden = id === 'principal';
    document.body.dataset.menu = id;
    $('#itens').replaceChildren(...list.map(k => this.row(k)));
    this.refresh();
    const k = !first && list.includes(this.last[id]) ? this.last[id] : list[0];
    $(`#abrir-${k}`).focus({ preventScroll: true });
    this.pick(k);
  }
  row(k) {
    const act = this.acts[k] ?? {}, b = document.createElement('button'), s = document.createElement('span'), v = document.createElement('b');
    b.type = 'button'; b.className = 'linha'; b.id = `abrir-${k}`; b.dataset.item = k;
    s.textContent = this.name(k); b.append(s);
    if (act.turn) b.append(v);
    if (act.on) { b.setAttribute('role', 'switch'); b.setAttribute('aria-label', this.name(k)); }
    let was = false;                                       // com o dedo, tocar no nome mostra a legenda; no valor, ou de novo no nome, muda
    b.onpointerdown = e => { was = this.now === k || e.pointerType === 'mouse'; };
    b.onfocus = () => this.pick(k);
    b.onpointermove = e => {                                // só o mouse que andou: a tela trocada debaixo de um mouse parado não rouba o foco do teclado
      const at = `${e.screenX},${e.screenY}`;
      if (e.pointerType === 'mouse' && at !== this.mouse) { this.mouse = at; b.focus({ preventScroll: true }); }
    };
    b.onclick = e => {
      this.pick(k);
      if (this.screens[k]) { this.path.push(k); this.draw(); }
      else if (act.go) act.go();
      else if (e.detail === 0) { if (!act.arrows) this.turn(k, 1); }
      else if (v.contains(e.target)) { const r = v.getBoundingClientRect(); this.turn(k, e.clientX < r.left + r.width / 2 ? -1 : 1); }
      else if (was && !act.arrows) this.turn(k, 1);
    };
    return b;
  }
  /** Muda o ajuste para o lado d; falso se o item não é um ajuste. */
  turn(k, d) {
    if (!this.acts[k]?.turn) return false;
    this.acts[k].turn(d);
    this.store();
    this.refresh();
    return true;
  }
  value(k) { const a = this.acts[k]; return a?.on ? (a.on() ? 'Ligado' : 'Desligado') : a?.get?.(); }
  refresh() {
    document.querySelectorAll('#itens .linha').forEach(b => {
      const k = b.dataset.item, act = this.acts[k], v = this.value(k);
      if (v === undefined) return;
      b.lastChild.textContent = `‹ ${v} ›`;
      if (act.on) b.setAttribute('aria-checked', act.on()); else b.setAttribute('aria-label', `${this.name(k)}: ${v}`);
    });
    if (this.now) this.legend(this.now);
  }
  pick(k) {
    this.now = k;
    if (this.last[this.id] !== k) { this.last[this.id] = k; this.store(); }
    document.querySelectorAll('#itens .linha').forEach(b => b.setAttribute('aria-current', b.dataset.item === k));
    this.legend(k);
  }
  legend(k) { const v = this.value(k); this.say(this.acts[k]?.about?.() ?? this.text[k][1], v === undefined ? '' : `Agora: ${v}`); }
  say(text, now = '', sides = now && 'mudar') { $('#legenda').textContent = text; $('#agora').textContent = now; $('#dica-lados').hidden = !sides; $('#dica-lados').textContent = `Setas: ${sides}`; }

  /** Sobe um nível; falso se já está na primeira tela do caminho. */
  up() {
    if (this.path.length < 2) return false;
    this.path.pop();
    this.draw();
    return true;
  }
}
