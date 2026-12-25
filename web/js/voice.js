// Menu "Voz" da sala e botão de falar. A ligação em si está em rtc.js, que o Android também usa.
import { Talk, able } from './rtc.js';
const $ = s => document.querySelector(s), MODES = [['off', 'Desligada'], ['ptt', 'Aperte para falar'], ['auto', 'Automática']];
const TAP = 300;                    // toque curto no botão trava a fala; segurar fala só enquanto segura

export class Voice {
  constructor({ opt, store, send, state, hear, seen, share }) {
    Object.assign(this, { opt, store });
    opt.vlevel ??= -45; opt.vvol ??= 100; opt.vmute ??= false; opt.vduck ??= false; opt.vclean ??= true;
    this.conf = { mode: 'off' };
    this.talk = able() ? new Talk({ send, share, on: (t, m) => ({
      state: () => state(m), hear: () => hear(m.on), conf: () => { this.conf = m; this.draw(); },
      link: () => { this.link = m; this.how = m.how; $('#voz-ligacao').textContent = m.text; seen(); },
      ask: () => { this.want = m.mode; $('#voz-pede').hidden = false; $('#voz-pede p').textContent = m.text; $('#voz-sim').focus(); },
      mic: () => { $('#voz-aviso').textContent = m.text; }, meter: () => { $('#voz-nivel i').style.transform = `scaleX(${Math.max(0, Math.min(1, (m.db + 70) / 55))})`; },
      talk: () => $('#falar').classList.toggle('fala', m.on), log: () => console.warn(m),
    })[t]?.() }) : null;
    $('#abrir-voz').hidden = !this.talk;
    if (!this.talk) return;
    this.apply();
    $('#abrir-voz').onclick = () => { this.draw(); $('#voz').showModal(); };
    $('#fechar-voz').onclick = () => $('#voz').close();
    $('#voz-modo').replaceChildren(...MODES.map(([v, name]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.dataset.modo = v; b.onclick = () => { $('#voz-aviso').textContent = ''; $('#voz-pede').hidden = true; this.talk.set({ mode: v, agreed: !!opt.vseen }); }; return b; }));
    document.querySelectorAll('[data-voz]').forEach(b => {
      b.onclick = () => { const k = b.dataset.voz; opt[k] = !opt[k]; this.apply(); };
    });
    $('#voz-sim').onclick = () => { opt.vseen = true; store(); $('#voz-pede').hidden = true; this.talk.set({ mode: this.want, agreed: true }); };
    $('#voz-nao').onclick = () => { $('#voz-pede').hidden = true; };
    $('#voz-limiar').oninput = e => { opt.vlevel = +e.target.value; this.apply(); };
    $('#voz-volume').oninput = e => { opt.vvol = +e.target.value; this.apply(); };
    const f = $('#falar');
    f.onpointerdown = e => { e.preventDefault(); f.setPointerCapture(e.pointerId); if (this.stuck) { this.stuck = false; this.ending = true; } else { this.ending = false; this.downAt = performance.now(); this.talk.press(true); } };
    f.onpointerup = f.onpointercancel = () => { if (!this.ending && performance.now() - this.downAt < TAP) this.stuck = true; else this.talk.press(false); };
    const key = down => e => { if (e.code !== 'KeyV' || e.repeat || /^(INPUT|SELECT)$/.test(e.target.tagName ?? '') && e.target.type !== 'range') return; this.stuck = false; this.talk.press(down); };
    addEventListener('keydown', key(true)); addEventListener('keyup', key(false));
    addEventListener('blur', () => { this.stuck = false; this.talk.press(false); });
  }

  apply() {
    const o = this.opt;
    this.store();
    this.talk.set({ level: o.vlevel, volume: o.vvol / 100, muted: o.vmute, clean: o.vclean });
    this.draw();
  }
  draw() {
    const o = this.opt;
    document.querySelectorAll('[data-voz]').forEach(b => { const on = o[b.dataset.voz]; b.setAttribute('aria-checked', on); b.lastChild.textContent = on ? 'Ligado' : 'Desligado'; });
    document.querySelectorAll('[data-modo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === this.conf.mode));
    $('#voz-limiar').value = o.vlevel; $('#voz-volume').value = o.vvol;
    $('#falar').hidden = this.conf.mode === 'off';
    $('#falar').textContent = this.conf.mode === 'auto' ? 'Voz' : matchMedia('(pointer: coarse)').matches ? 'Falar' : 'Falar (V)';
    if (this.conf.mode === 'off') { this.stuck = false; $('#voz-nivel i').style.transform = 'scaleX(0)'; }
  }

  /** Quem está na sala agora; null: saí dela. */
  room(r) { this.talk?.peer(r && r.players.length > 1 ? r.you : null); if (!r || r.players.length < 2) { $('#voz').close(); $('#voz-pede').hidden = true; } }
  pad(down) { if (!!down !== !!this.padDown) { this.padDown = down; this.stuck = false; this.talk?.press(!!down); } }
  signal(m) { this.talk?.signal(m); }
  state(s) { return !!this.talk?.state(s); }
}
