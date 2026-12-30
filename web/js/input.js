// Teclado, controle (Gamepad API, layout padrão) e toque viram máscaras de pistas.
import { legs, sideOf, spin, swipe, Curl, HOLD } from './thumbs.js';
export const KEYS = { 2: ['KeyF', 'KeyJ'], 3: ['KeyD', 'KeyF', 'KeyJ'], 4: ['KeyD', 'KeyF', 'KeyJ', 'KeyK'], 5: ['KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK'],
  6: ['KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyL'] };
// L2 6, L1 4, R1 5, R2 7, X 0, Quadrado 2: a mesma ordem do PS1
export const PAD = { 2: [4, 5], 3: [6, 4, 5], 4: [6, 4, 5, 7], 5: [6, 4, 5, 7, 0], 6: [6, 4, 5, 7, 0, 2] };

// Esteira de bateria (kit.js), na ordem das peças: o bumbo no polegar
const KIT = { keys: ['KeyB', 'KeyD', 'KeyF', 'KeyJ', 'KeyK'], pad: [0, 6, 4, 5, 7] };

export class Input {
  constructor() {
    this.lanes = 4; this.kit = false;
    this.codes = new Set();
    this.touch = new Map();       // dedo -> pista
    this.from = new Map();        // dedo -> por onde passou, com a hora
    this.went = new Map();        // nos botões redondos: 1, o dedo já arrastou uma seta; 2, não troca de botão até soltar
    this.last = [];
    this.curls = new Map(); this.curl = [0, 0];              // a volta de cada dedo (luas); quanto o de cada lado já virou
    this.swipes = 0;
    this.prev = 0;
    this.prevPad = 0;
    this.edge = 0;                // apertos que começaram e terminaram entre dois quadros
    this.active = false;
    this.cmds = [];
    this.stick = this.typed = false; this.tilt = [[0, 0], [0, 0]]; this.quiet = false;      // controle de manche em uso; onde estão os manches; quiet: para cima é da lua, não do Star Power
    addEventListener('keydown', e => {
      if (!this.active || e.repeat || e.ctrlKey || e.metaKey) return;
      const l = this.keys.indexOf(e.code);
      if (l >= 0) { this.stick = false; this.typed = true; this.codes.add(e.code); this.edge |= 1 << l; e.preventDefault(); }
      else if (e.code === 'Space') { this.cmds.push('star'); e.preventDefault(); }
      else if (e.code === 'Escape' || e.code === 'Enter') { this.cmds.push('pause'); e.preventDefault(); }
    });
    addEventListener('keyup', e => this.codes.delete(e.code));
    addEventListener('blur', () => { this.codes.clear(); this.touch.clear(); if (this.active) this.cmds.push('blur'); });
  }

  finger(id, lane, x, y) {
    this.went.delete(id);
    if (lane === null) { this.touch.delete(id); this.from.delete(id); this.curls.delete(id); return; }
    this.stick = this.typed = false;
    const s = sideOf(lane, this.lanes);
    this.from.set(id, [[x, y, performance.now()]]);
    this.touch.set(id, lane);
    this.last[s] = id;                                       // só o último dedo de cada lado arrasta
    this.swipes &= ~(15 << s * 4 | spin(s, 15));
    this.curls.set(id, new Curl(x, y)); this.curl[s] = 0;
    this.edge |= 1 << lane;
  }

  /** brink: o dedo chegou à beira da tela, do lado e embaixo (thumbs.js). over: a pista embaixo dele; glide: a chegada do slide que está na mão. */
  drag(id, x, y, brink, over = null, glide = null, t = performance.now()) {
    const path = this.from.get(id);
    if (!path) return;
    if (glide && !glide.tie && over !== null && legs(glide).some(([l, to]) => l === this.touch.get(id) && to === over)) {      // slide: o dedo muda de botão sem apertar de novo
      this.touch.set(id, over); this.prev |= 1 << over; this.swipes |= 1 << 12 + over; this.went.set(id, 2);
    }
    const s = sideOf(this.touch.get(id), this.lanes);
    path.push([x, y, t]);
    while (path[1][2] < t - HOLD) path.shift();              // descansar o dedo e escorregar devagar não é arrastar
    const bits = this.last[s] === id ? swipe(s, x - path[0][0], y - path[0][1], brink) : 0;
    if (bits) { this.swipes |= bits; path.splice(0, path.length - 1); this.went.set(id, Math.max(1, this.went.get(id) ?? 0)); }
    if (this.last[s] === id) { const c = this.curls.get(id); this.curl[s] = c.add(x, y); this.swipes |= spin(s, c.did); }
  }

  /** Botões redondos: escorregar para outro também conta, menos no meio de um gesto. lane: o que está embaixo do dedo, ou null; p: a partida. */
  roll(id, lane, x, y, p) {
    const was = this.touch.get(id), went = this.went.get(id) ?? 0;
    if (was === undefined || lane === null || lane === was) return;
    if (p.armed?.moon && p.armed.mask >> was & 1) this.went.set(id, 2);      // na volta da lua o dedo não troca de botão até soltar
    else if (!(p.glide?.from.mask >> was & 1) && !p.dragging && went < 2 && !(went && p.hold[was])) this.finger(id, lane, x, y);
  }

  /** Vibra os controles ligados; sem controle, o celular. ms 0 para. */
  buzz(ms, force) {
    let pad = false;
    for (const p of navigator.getGamepads?.() ?? []) if (p?.vibrationActuator?.playEffect) {
      pad = true;
      if (!ms) { p.vibrationActuator.reset?.(); continue; }
      p.vibrationActuator.playEffect('dual-rumble', { duration: Math.max(60, ms), strongMagnitude: force, weakMagnitude: force }).catch(() => {});     // motor de controle demora a girar
    }
    if (!pad) navigator.vibrate?.(force > 0 && force < 0.3 ? Array(Math.floor(ms / 24) * 2 - 1).fill(12) : ms);     // o navegador só liga e desliga: fraco é picotado
  }

  pads() {
    let m = 0;
    let any = false;                                        // o controle saiu: as luas também
    this.tilt = [[0, 0], [0, 0]]; this.up = false;
    for (const p of navigator.getGamepads?.() ?? []) if (p) {
      let own = 0;
      p.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.4) own |= 1 << i; });
      const [x = 0, y = 0, rx = 0, ry = 0] = p.axes;
      if (p.mapping === 'standard' && p.axes.length > 1) {     // guitarra não diz que é padrão
        any = true;
        if (own || Math.hypot(x, y) > 0.6 || Math.hypot(rx, ry) > 0.6) this.stick = true;
        [[x, y], [rx, ry]].forEach((v, k) => { if (Math.hypot(...v) > Math.hypot(...this.tilt[k])) this.tilt[k] = v; });
      }
      if (y < -0.6 && !(own >> 12 & 1)) this.up = true;
      m |= own;
      if (y < -0.6) m |= 1 << 12; if (y > 0.6) m |= 1 << 13;
      if (x < -0.6) m |= 1 << 14; if (x > 0.6) m |= 1 << 15;
    }
    this.stick &&= any;
    const down = m & ~this.prevPad;
    this.prevPad = m;
    return { held: m, down };
  }

  get keys() { return this.kit ? KIT.keys : KEYS[this.lanes]; }
  /** kit: bateria, com uma tecla por peça. */
  reset(lanes, kit = false) {
    this.lanes = lanes; this.kit = kit;
    this.codes.clear(); this.touch.clear();
    this.cmds = []; this.edge = this.swipes = 0; this.from.clear(); this.went.clear(); this.curls.clear(); this.curl = [0, 0];
    this.pads();
    this.prev = this.mask();
  }

  mask() {
    let m = 0;
    this.keys.forEach((k, l) => { if (this.codes.has(k)) m |= 1 << l; });
    for (const l of this.touch.values()) m |= 1 << l;
    (this.kit ? KIT.pad : PAD[this.lanes]).forEach((b, l) => { if (this.prevPad >> b & 1) m |= 1 << l; });
    return m;
  }

  /** Com o que a pessoa toca agora: 'toque', 'manche' ou 'outro' (teclado, guitarra e MIDI, em que não há seta). screen: o aparelho tem tela de toque. */
  way(screen) { return this.stick ? 'manche' : screen && !this.typed ? 'toque' : 'outro'; }

  read() {
    const pad = this.pads();
    if (pad.down & 1 << 8 || pad.down & 1 << 12 && !(this.quiet && this.up)) this.cmds.push('star');
    if (pad.down & 1 << 9) this.cmds.push('pause');
    const held = this.mask(), down = (held & ~this.prev) | this.edge, cmds = this.cmds, swipes = this.swipes;
    this.swipes = 0;
    this.prev = held; this.edge = 0; this.cmds = [];
    return { held: held | down, down, cmds, swipes };
  }
}
