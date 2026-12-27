// Gravar tocando, no editor: a contagem, os botões da partida e o que fazer com o que se tocou. As contas são de rec.js; no Android, Recorder.java.
//   Enquanto grava, a mesa só mostra (desk.lay); ao parar, tudo entra de uma vez, e um Desfazer tira.
import { spr } from './art.js';
import { KEYS, PAD } from './input.js';
import { STRINGS, written } from './rec.js';
import { RES, tickAt, timeAt } from './transcribe.js';

const COUNT = 4;                                             // batidas de contagem, com a música já tocando
const count = n => `${n} ${n === 1 ? 'nota' : 'notas'}`;

export class Recorder {
  on = false; #from = 0; #beat = 500; #start = 0; #strings = []; #keys = []; #pads = []; #hits = []; #held = []; #fingers = new Map(); #notes = null; #had = 0; #did = false; #c;
  /** ed: o editor (desk, at, box, now()); on: ask, edit, halt, say, play, roll(ms), lanes(). */
  constructor(ed, on) { this.ed = ed; this.act = on; }

  /** Os botões, no lugar das duas fileiras de baixo. */
  build() {
    const c = this.#c = document.createElement('canvas');
    c.className = 'bater'; c.setAttribute('aria-hidden', 'true');       // quem não usa o dedo tem as teclas
    const lane = e => { const r = c.getBoundingClientRect(); return Math.max(0, Math.min(this.#strings.length - 1, Math.floor((e.clientX - r.left) / r.width * this.#strings.length))); };
    c.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch { /* evento sintético */ } this.#finger(e.pointerId, lane(e)); });
    c.addEventListener('pointermove', e => { if (this.#fingers.has(e.pointerId)) this.#finger(e.pointerId, lane(e)); });      // escorregar para outro botão também conta
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => this.#finger(e.pointerId, null));
    addEventListener('keyup', e => this.#press(this.#keys.indexOf(e.code), false));
    addEventListener('blur', () => { this.#fingers.clear(); this.#strings.forEach((_, l) => this.#press(l, false)); });
    return c;
  }
  /** Quatro batidas antes do risco, para a pessoa pegar o tempo. */
  begin() {
    this.act.halt();
    const { ed } = this, { desk } = ed, { beats } = desk.doc, lanes = this.act.lanes();
    if (ed.at >= desk.end) ed.at = 0;
    this.#start = ed.at; this.#from = Math.round(timeAt(beats, ed.at)); this.#beat = timeAt(beats, ed.at + RES) - timeAt(beats, ed.at);
    this.#strings = STRINGS[lanes]; this.#keys = KEYS[lanes].slice(0, 5); this.#pads = PAD[lanes].slice(0, 5);
    this.#hits = []; this.#held = this.#strings.map(() => null); this.#fingers.clear(); this.#notes = null;
    const ms = Math.max(0, this.#from - COUNT * this.#beat);
    ed.at = tickAt(beats, ms);
    this.on = true;
    this.act.roll(ms);
    this.act.say('Toque nos botões junto com a música. Segurar faz nota longa.');
  }

  /* ------------------------------------------------ apertos */

  #press(l, down) {
    if (!this.on || l < 0 || l >= this.#strings.length || down === (this.#held[l] !== null)) return;
    if (down) this.#held[l] = this.ed.now(); else { this.#hits.push([this.#held[l], this.ed.now(), this.#strings[l]]); this.#held[l] = null; }
  }
  #finger(id, l) {
    const was = this.#fingers.get(id);
    if (was === l || !this.on) return;
    if (l === null) this.#fingers.delete(id); else this.#fingers.set(id, l);
    if (was !== undefined && ![...this.#fingers.values()].includes(was)) this.#press(was, false);
    if (l !== null) this.#press(l, true);
  }
  /** Tecla que desceu. Espaço, Enter e Esc param. */
  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const l = this.#keys.indexOf(e.code);
    if (l < 0 && !['Space', 'Enter', 'Escape'].includes(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (l >= 0) this.#press(l, true); else this.act.play();
  }
  /** Botões do controle seguros e os que desceram agora; Start para. */
  pad(down, held) {
    if (down >> 9 & 1) return this.act.play();
    this.#pads.forEach((b, l) => { if (down >> b & 1) this.#press(l, true); else if (!(held >> b & 1) && this.#padded >> l & 1) this.#press(l, false); });
    this.#padded = this.#pads.reduce((m, b, l) => m | (held >> b & 1) << l, 0);
  }
  #padded = 0;                                               // botões que o controle segura: soltar é só dele

  /* ------------------------------------------------ parar */

  #now() { const ms = this.ed.now(), { doc, div } = this.ed.desk; return written([...this.#hits, ...this.#held.flatMap((a, l) => (a === null ? [] : [[a, ms, this.#strings[l]]]))], doc.beats, div, this.#from); }
  /** O som vai parar, por qualquer motivo: o que se tocou entra. */
  idle() {
    if (!this.on) return;
    const { ed } = this;
    this.#notes = this.#now();
    this.on = false;
    this.#had = ed.desk.lay(this.#notes);
    this.#did = ed.desk.drop();
    ed.at = this.#start;                                     // Tocar mostra o que se gravou
  }
  /** Parou: se havia notas no trecho, elas já deram lugar às novas; a pessoa pode somar ou voltar atrás. */
  over() {
    const l = this.#notes, { ed } = this;
    if (!l) return;
    this.#notes = null;
    const told = !l.length ? 'Nada foi gravado.' : !this.#did ? 'Ficou igual ao que já estava.' : `${l.length === 1 ? 'Gravada' : 'Gravadas'} ${count(l.length)}. Use Tocar para conferir, ou Desfazer.`, back = t => { ed.at = this.#start; this.act.say(t); };
    this.act.say(told);
    if (!this.#did || !this.#had) return;
    this.act.ask('Já havia notas aqui', `Você tocou ${count(l.length)} num trecho que já tinha ${this.#had}.`, [['Ficam só as que toquei', null, true],
      ['Somar às que já estavam', () => { this.act.edit(d => { d.undo(); d.lay(l, true); return d.drop(); }); back(told); }],
      ['Jogar fora o que toquei', () => { this.act.edit(d => d.undo()); back('Ficou como estava.'); }]]);
  }

  /* ------------------------------------------------ desenho */

  /** Põe na linha do tempo o que se tocou até aqui, e pinta os botões. */
  frame(colors) {
    this.ed.desk.lay(this.#now());
    const c = this.#c, w = c.clientWidth, h = c.clientHeight, k = Math.min(2, devicePixelRatio || 1), n = this.#strings.length, cw = (w + 5) / n, g = c.getContext('2d');
    if (!w || !h) return;
    if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    this.#strings.forEach((s, l) => {
      const down = this.#held[l] !== null, x = l * cw, size = Math.min(cw - 5, h) - (down ? 4 : 0);
      g.fillStyle = '#1c110d'; g.fillRect(x, 0, cw - 5, h);
      g.fillStyle = `rgba(${colors[s]},${down ? 0.56 : 0.22})`; g.fillRect(x, 0, cw - 5, h);
      spr(g, `PAD${down ? '_ON' : ''}${s}`, x + (cw - 5 - size) / 2, (h - size) / 2, size, size);
    });
  }
  /** A contagem, grande, por cima da linha do tempo. */
  count(c, x, y) {
    const left = this.#from - this.ed.now(), n = Math.ceil(left / this.#beat);
    if (left <= 0) return;
    c.font = '90px Sancreek, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = '#1c110d'; c.lineWidth = 12; c.lineJoin = 'round'; c.strokeText(n, x, y);
    c.fillStyle = '#ffe9c0'; c.fillText(n, x, y); c.textAlign = 'left';
  }
}
