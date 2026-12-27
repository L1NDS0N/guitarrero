// Liga o sensor de movimento, o manche e as setas às contas de tilt.js, e guarda o ajuste de Opções.
import { Tilt, upright, OFF, NORMAL } from './tilt.js';

const LEVEL = ['Desligado', 'De leve', 'Normal', 'Com força'];
const DME = globalThis.DeviceMotionEvent, webkit = 'GestureEvent' in globalThis, flip = webkit ? -1 : 1;      // o WebKit dá a aceleração com o sinal trocado
const asks = webkit && typeof DME?.requestPermission === 'function';      // iPhone: só lê o movimento com um sim, pedido num toque. O Chrome novo também tem a função, mas lê sem perguntar

export class Motion {
  tilt = new Tilt();
  by; held = false;                                          // by: o comando que o aviso da garrafa mostra (cue.js); held: há nota longa na mão
  #at = -1e9; #on = false; #lent = false; #allowed = !asks; #draw = () => {};

  /** opt.shake: 0 desligado a 3 com força. No iPhone começa desligado: ligar em Opções é o toque que pede a permissão. */
  constructor(input, opt, store, touch) {
    Object.assign(this, { input, opt, store, able: touch && !!DME });
    this.hand = touch ? 'toque' : 'tecla';
    opt.shake ??= asks ? OFF : NORMAL;
    if (!LEVEL[opt.shake]) opt.shake = NORMAL;
    if (!this.able) this.tilt.sense = OFF; else this.#set(opt.shake);
    if (this.able && asks && opt.shake) addEventListener('click', () => this.#ask(), { once: true });      // já disse sim noutra visita; o iPhone quer um toque por visita
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.hand = 'toque'; }, true);
    addEventListener('keydown', e => { if (!playing()) return; this.hand = 'tecla'; if (this.#arrow(e, true)) e.preventDefault(); });
    addEventListener('keyup', e => this.#arrow(e, false));
    addEventListener('blur', () => { this.tilt.arrow(-1, false); this.tilt.arrow(1, false); });
  }
  #arrow(e, down) { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.code]; if (d) this.tilt.arrow(d, down); return !!d; }
  /** Opções ao padrão. No iPhone, sem o sim da pessoa, o padrão é desligado. */
  reset() { if (!this.#allowed) this.opt.shake = OFF; if (this.able) this.#set(this.opt.shake); this.#draw(); }
  #set(v) { this.tilt.sense = this.#allowed ? this.#lent && !v ? NORMAL : v : OFF; }
  get on() { return this.able && this.#allowed && !!this.opt.shake; }
  /** Numa lição do treino (#148) o gesto vale mesmo desligado nas partidas. Entra num toque, que é quando o iPhone deixa pedir. */
  async lend(on) {
    if (!this.able) return;
    this.#lent = on;
    if (on && !this.#allowed) await this.#ask();
    this.#set(this.opt.shake);
  }
  async turn(on) { if (on && !this.#allowed && !await this.#ask()) return; this.opt.shake = on ? NORMAL : OFF; this.#set(this.opt.shake); this.store(); this.#draw(); }
  async #ask() {
    try { this.#allowed = await DME.requestPermission() === 'granted'; } catch { this.#allowed = false; }       // recusou, ou não foi num toque: segue sem o sensor
    this.#set(this.opt.shake); this.#draw();
    return this.#allowed;
  }

  // Ligado só com a música tocando: ouvir o sensor gasta bateria
  #hear = e => {
    if (performance.now() - this.#at > 1000) { removeEventListener('devicemotion', this.#hear); this.#on = false; this.tilt.reset(); return; }
    const a = e.accelerationIncludingGravity;
    if (a?.x == null || a.y == null || a.z == null) return;     // computador com tela de toque: há o evento, mas não há sensor
    const rot = (screen.orientation?.angle ?? window.orientation ?? 0) + 360;
    this.tilt.move(...upright(a.x * flip, a.y * flip, rot % 360), a.z * flip, e.timeStamp);
  };

  /** A cada quadro da partida. taken: a lua (#22) está pedindo o manche. -> quanto a nota longa ondula, de -1 a 1. */
  step(t, play, taken = false) {
    this.#at = performance.now();
    if (!this.#on && this.tilt.sense) { this.#on = true; addEventListener('devicemotion', this.#hear); }
    if (this.input.prevPad) this.hand = 'botao';
    this.by = this.hand !== 'toque' ? this.hand : this.tilt.sense && this.tilt.seen ? 'sacode' : 'toque';
    this.input.tilt.forEach((v, k) => this.tilt.stick(k, ...v));
    this.held = play.hold.some(Boolean);
    this.input.quiet = this.held;                            // ondulando com o manche, para cima não solta o Star Power
    return this.tilt.step(t, this.held, taken);
  }

  /** A linha de Opções: cada toque passa para o próximo. */
  row() {
    const b = document.createElement('button'), t = document.createElement('span'), h = document.createElement('small'), v = document.createElement('b'), help = 'E inclinar ondula a nota longa';
    b.type = 'button'; b.id = 'op-sacudir'; t.textContent = 'Sacudir quebra a garrafa'; t.append(h); b.append(t, v);
    const draw = this.#draw = () => { v.textContent = LEVEL[this.#allowed ? this.opt.shake : OFF]; b.setAttribute('aria-label', `Sacudir quebra a garrafa: ${v.textContent}`); };
    b.onclick = async () => {
      h.textContent = help;
      if (!this.#allowed) { if (await this.#ask()) this.opt.shake ||= NORMAL; else { this.opt.shake = OFF; h.textContent = 'O iPhone não deixou. Feche o navegador, abra de novo e tente outra vez.'; } }
      else this.opt.shake = (this.opt.shake + 1) % LEVEL.length;
      this.#set(this.opt.shake); this.store(); draw();
    };
    h.textContent = help; draw();
    return b;
  }
}
const playing = () => ['jogo', 'aula'].includes(document.body.dataset.tela);
