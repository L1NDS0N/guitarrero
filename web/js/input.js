// Teclado, controle (Gamepad API, layout padrão) e toque viram máscaras de pistas.
import { sideOf, swipe } from './thumbs.js';
export const KEYS = { 2: ['KeyF', 'KeyJ'], 4: ['KeyD', 'KeyF', 'KeyJ', 'KeyK'], 5: ['KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK'],
  6: ['KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyL'] };
// L2 6, L1 4, R1 5, R2 7, X 0, Quadrado 2: a mesma ordem do PS1
const PAD = { 2: [4, 5], 4: [6, 4, 5, 7], 5: [6, 4, 5, 7, 0], 6: [6, 4, 5, 7, 0, 2] };

export class Input {
  constructor() {
    this.lanes = 5;
    this.codes = new Set();
    this.touch = new Map();       // dedo -> pista
    this.from = new Map();        // dedo -> onde encostou
    this.swipes = 0;
    this.prev = 0;
    this.prevPad = 0;
    this.edge = 0;                // apertos que começaram e terminaram entre dois quadros
    this.active = false;
    this.cmds = [];
    addEventListener('keydown', e => {
      if (!this.active || e.repeat || e.ctrlKey || e.metaKey) return;
      const l = KEYS[this.lanes].indexOf(e.code);
      if (l >= 0) { this.codes.add(e.code); this.edge |= 1 << l; e.preventDefault(); }
      else if (e.code === 'Space') { this.cmds.push('star'); e.preventDefault(); }
      else if (e.code === 'Escape' || e.code === 'Enter') { this.cmds.push('pause'); e.preventDefault(); }
    });
    addEventListener('keyup', e => this.codes.delete(e.code));
    addEventListener('blur', () => { this.codes.clear(); this.touch.clear(); if (this.active) this.cmds.push('blur'); });
  }

  finger(id, lane, x, y) {
    if (lane === null) { this.touch.delete(id); this.from.delete(id); }
    else { this.from.set(id, [x, y]); this.touch.set(id, lane); this.edge |= 1 << lane; }
  }

  drag(id, x, y) {
    const o = this.from.get(id), bit = o ? swipe(sideOf(this.touch.get(id), this.lanes), x - o[0], y - o[1]) : 0;
    if (bit) { this.swipes |= bit; this.from.set(id, [x, y]); }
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
    for (const p of navigator.getGamepads?.() ?? []) if (p) {
      p.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.4) m |= 1 << i; });
      const [x = 0, y = 0] = p.axes;
      if (y < -0.6) m |= 1 << 12; if (y > 0.6) m |= 1 << 13;
      if (x < -0.6) m |= 1 << 14; if (x > 0.6) m |= 1 << 15;
    }
    const down = m & ~this.prevPad;
    this.prevPad = m;
    return { held: m, down };
  }

  reset(lanes) {
    this.lanes = lanes;
    this.codes.clear(); this.touch.clear();
    this.cmds = []; this.edge = this.swipes = 0; this.from.clear();
    this.pads();
    this.prev = this.mask();
  }

  mask() {
    let m = 0;
    KEYS[this.lanes].forEach((k, l) => { if (this.codes.has(k)) m |= 1 << l; });
    for (const l of this.touch.values()) m |= 1 << l;
    PAD[this.lanes].forEach((b, l) => { if (this.prevPad >> b & 1) m |= 1 << l; });
    return m;
  }

  read() {
    const pad = this.pads();
    if (pad.down & (1 << 8 | 1 << 12)) this.cmds.push('star');
    if (pad.down & 1 << 9) this.cmds.push('pause');
    const held = this.mask(), down = (held & ~this.prev) | this.edge, cmds = this.cmds, swipes = this.swipes;
    this.swipes = 0;
    this.prev = held; this.edge = 0; this.cmds = [];
    return { held: held | down, down, cmds, swipes };
  }
}
