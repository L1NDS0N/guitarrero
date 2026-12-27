// Desenho da esteira da outra pessoa (rival.js): simples, sem fogo, cordas nem vibração, numa imagem guardada que só é pintada de novo quando dá tempo.
import { spr, strip, side, W } from './art.js';
import { painted, INK as COLOR, PICK } from './hud.js';
import { APPROACH, SP, HOPO } from './game.js';
import { Rival, NAMES, HY, FAR, DEPTH, TOP, TALL, WIDTH, RIM, rim, small } from './rival.js';

const NEAR = FAR / (360 - HY), END = 1 + DEPTH, PIN = 1.14, HEAD = 12;      // HEAD: a linha com o instrumento e a dificuldade, na compacta

export class RivalView extends Rival {
  /** who: { part, diff }, os nomes para mostrar; chart e speed: a música e a velocidade da esteira. */
  constructor(make, lanes, off, who, chart, speed) { super(make, lanes, off); Object.assign(this, { who, chart, speed, bars: new Set(chart.bars), beat: 0, img: null }); }

  /** Onde fica a placa dela; x e y: o lugar de sempre. */
  plate(x, y) { return this.spot ? [Math.min(this.spot.x - 50, W + 2 * side() - 290) - side(), 113] : [x, y]; }

  /** Embaixo da placa em (x, y), ou ao lado. low: quanto a de lado ainda tem de subir, na entrada; px: pontos do aparelho por ponto da tela; t: hora da tela. */
  draw(c, x, y, low, px, t) {
    if (!this.on) return;
    const s = this.spot?.s ?? small(this.lanes, 64), w = 2 * rim(this.lanes) / NEAR * s + 2, h = TALL * s + 1, k = Math.min(2, px), fresh = this.img?.width !== Math.ceil(w * k) || this.img.height !== Math.ceil(h * k);
    if (fresh) this.img = new OffscreenCanvas(Math.ceil(w * k), Math.ceil(h * k));
    if (this.due(t) || fresh) {
      const g = this.img.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.img.width, this.img.height); g.setTransform(k, 0, 0, k, 0, 0);
      this.#paint(g, w / 2, s);
    }
    if (this.spot) {
      const cx = this.spot.x - side();
      c.drawImage(this.img, cx - w / 2, this.spot.top + low, w, h);
      return painted(c, `${this.who.part}, ${this.who.diff}`, cx, this.spot.top - 8 + low, 10.5, '#ffe6b0');
    }
    const top = y + 45, high = HEAD + h + 2;
    c.fillStyle = 'rgba(10,6,14,.88)'; c.fillRect(x + 1, top, 98, high);
    c.drawImage(this.img, x + 50 - w / 2, top + HEAD, w, h);
    c.fillStyle = '#8a5a34'; c.fillRect(x, top, 2, high + 2); c.fillRect(x + 98, top, 2, high + 2); c.fillRect(x, top + high, 100, 2);
    painted(c, this.who.part, x + 5, top + 6.5, 9.5, '#ffe6b0', 'left'); painted(c, this.who.diff, x + 95, top + 6.5, 9.5, '#ffd8a0', 'right');
  }

  #paint(g, cx, s) {
    const p = this.play, now = this.at, n = this.lanes, lw = WIDTH[n], half = lw * n / 2, pick = PICK[n], appr = APPROACH[p.diff] / this.speed;
    const zAt = ms => 1 + (ms - now) / appr * DEPTH, Y = z => (HY + FAR / z - TOP) * s, mid = l => (l - (n - 1) / 2) * lw;
    const trap = (x0, x1, za, zb, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(cx + x0 / za * s, Y(za)); g.lineTo(cx + x1 / za * s, Y(za)); g.lineTo(cx + x1 / zb * s, Y(zb)); g.lineTo(cx + x0 / zb * s, Y(zb)); g.fill(); };
    const pin = (id, x, z, a = 1) => { const w = lw * PIN / z * s; g.globalAlpha = a; spr(g, id, cx + x / z * s - w / 2, Y(z) - w * 0.492, w, w * 0.75); g.globalAlpha = 1; };
    for (let y = 0; y < TALL * s; y++) {                    // uma linha de madeira por linha da tela, correndo com a música
      const z = FAR / (y / s + 0.5 + TOP - HY), v = 1 - ((z - 1) / DEPTH + now / appr) * 443 / 128;
      strip(g, 'WOOD', ((v % 1 + 1) % 1) * 128 | 0, cx - half / z * s, y, half * 2 / z * s);
    }
    const dark = g.createLinearGradient(0, 0, 0, TALL * s);
    dark.addColorStop(0, 'rgba(10,5,8,.9)'); dark.addColorStop(0.4, 'rgba(10,5,8,.25)'); dark.addColorStop(1, 'rgba(10,5,8,.12)');
    trap(-half, half, NEAR, END, dark);
    if (p.spOn) trap(-half, half, NEAR, END, 'rgba(40,120,255,.22)');
    if (p.missFlash) trap(-half, half, NEAR, END, `rgba(255,30,10,${p.missFlash / 900})`);
    for (const k of [-1, 1]) trap(k * half, k * (half + RIM), NEAR, END, p.spOn ? '#50c8ff' : '#b8703a');
    for (let l = 1; l < n; l++) trap(mid(l) - lw / 2 - 1, mid(l) - lw / 2 + 1, NEAR, END, 'rgba(214,170,120,.35)');
    const beats = this.chart.beats;
    if (beats[this.beat] > now) this.beat = 0;
    for (let i = this.beat; i < beats.length; i++) {
      const z = zAt(beats[i]);
      if (z > END) break;
      if (z < NEAR) { this.beat = i; continue; }
      if (this.bars.has(i)) trap(-half, half, z * 0.97, z * 1.03, 'rgba(255,222,160,.5)');
    }
    for (let l = 0; l < n; l++) {
      const h = p.hold[l];
      pin(`${p.held >> l & 1 ? 'TARGET_ON' : 'TARGET'}${pick[l]}`, mid(l), 1);
      if (h) trap(mid(l) - 6, mid(l) + 6, 1, Math.min(END, Math.max(1, zAt(h.ms + h.sus))), p.spOn ? 'rgb(110,220,255)' : `rgb(${COLOR[pick[l]]})`);
    }
    let end = p.first;
    while (end < p.notes.length && zAt(p.notes[end].ms) <= END) end++;
    for (let i = end - 1; i >= p.first; i--) {              // de trás para a frente
      const o = p.notes[i], z = zAt(o.ms), lost = o.st === 2;
      if (o.st === 1 || o.st === 3) continue;
      for (let l = 0; l < n; l++) if (o.mask >> l & 1) {
        const za = Math.max(NEAR, z), ze = Math.min(END, zAt(o.ms + o.sus));
        if (o.sus && ze > za) trap(mid(l) - 5, mid(l) + 5, za, ze, lost ? 'rgba(90,84,88,.8)' : p.spOn ? 'rgba(90,210,255,.85)' : `rgba(${COLOR[pick[l]]},.85)`);
        if (z >= NEAR) pin(p.spOn ? o.flags & HOPO ? 'HOPO_SP' : `GEM_SP${pick[l]}` : `${o.flags & SP ? 'STARGEM' : o.flags & HOPO ? 'HOPO' : 'GEM'}${pick[l]}`, mid(l), z, lost ? 0.35 : Math.min(1, (END - z) * 1.6));
      }
    }
    if (p.breu) trap(-half, half, 1.3, END, `rgba(2,2,8,${0.92 * Math.min(1, p.breu / 500)})`);
    if (p.dead >= 0) trap(mid(p.dead) - lw * 0.46, mid(p.dead) + lw * 0.46, NEAR, END, 'rgba(8,4,6,.8)');
  }
}

/** O ajuste, guardado em opt.rival só neste aparelho: a linha de Opções, o botão da sala e o toque na placa, sempre iguais. Cada toque passa para a próxima forma. */
export function rivalChoice(opt, changed) {
  const all = [], draw = () => all.forEach(f => f()), next = () => { opt.rival = (opt.rival + 1) % NAMES.length; draw(); changed(); return NAMES[opt.rival]; };
  if (!NAMES[opt.rival]) opt.rival = 0;
  const make = (id, f) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.onclick = next; all.push(() => { f(b); b.setAttribute('aria-label', `Tela da outra pessoa: ${NAMES[opt.rival]}`); }); return b; };
  return {
    draw, next,
    row() {
      const t = document.createElement('span'), h = document.createElement('small'), v = document.createElement('b'), b = make('op-tela', () => { v.textContent = NAMES[opt.rival]; });
      t.textContent = 'Tela da outra pessoa'; h.textContent = 'A esteira de quem toca com você'; t.append(h); b.append(t, v);
      draw();
      return b;
    },
    button() { const b = make('sala-tela', b => { b.textContent = `Outra tela: ${NAMES[opt.rival].toLowerCase()}`; }); draw(); return b; },
  };
}
