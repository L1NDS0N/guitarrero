// Menu "Voz" da sala e botão de falar. A ligação em si está em rtc.js, que o Android também usa.
import { Talk, able } from './rtc.js';
import { FILTERS, TRIAL } from './filters.js';
import { wear } from './perfil.js';
const $ = s => document.querySelector(s), MODES = [['off', 'Desligado'], ['ptt', 'Aperte para falar'], ['auto', 'Automático']];
const TAP = 300;                    // toque curto no botão trava a fala; segurar fala só enquanto segura

const masks = !!(globalThis.AudioWorkletNode && globalThis.AudioContext && AudioContext.prototype.createMediaStreamDestination);      // sem isto, só a voz normal

export class Voice {
  constructor({ opt, store, send, state, hear, share }) {
    Object.assign(this, { opt, store, send });
    opt.vroom ??= true; opt.vfx ??= 'normal'; opt.vlevel ??= -45; opt.vvol ??= 100; opt.vmute ??= false; opt.vduck ??= false; opt.vclean ??= true;
    this.conf = { mode: 'off' }; this.shown = true; this.other = 0;
    this.talk = able() ? new Talk({ send, share, on: (t, m) => ({
      state: () => state(m), hear: () => { this.hearing = m.on; hear(m.on); }, conf: () => { this.conf = m; this.draw(); },
      link: () => { this.how = m.how; $('#voz-ligacao').textContent = m.text; },
      addr: () => { this.shown = m.shown; this.line(); }, other: () => { this.other = m.f; this.line(); hear(!!this.hearing); }, trial: () => this.trying(m.how),
      mic: () => { $('#voz-aviso').textContent = m.text; }, meter: () => { $('#voz-nivel i').style.transform = `scaleX(${Math.max(0, Math.min(1, (m.db + 70) / 55))})`; },
      talk: () => $('#falar').classList.toggle('fala', m.on), log: () => console.warn(m),
    })[t]?.() }) : null;
    $('#abrir-voz').hidden = !this.talk;
    if (!this.talk) return;
    this.apply();
    $('#abrir-voz').onclick = () => { if (this.far && opt.vroom) send({ t: 'near', on: true }); this.draw(); $('#voz').showModal(); };
    $('#fechar-voz').onclick = () => $('#voz').close();
    $('#voz-modo').replaceChildren(...MODES.map(([v, name]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.dataset.modo = v; b.onclick = () => { $('#voz-aviso').textContent = ''; this.talk.set({ mode: v }); }; return b; }));
    document.querySelectorAll('[data-voz]').forEach(b => {
      b.onclick = () => { const k = b.dataset.voz; opt[k] = !opt[k]; this.apply(); };
    });
    $('#voz').addEventListener('close', () => this.talk.hear(false));
    $('#voz-ouvir').onclick = () => { $('#voz-aviso').textContent = ''; this.talk.hear(!this.busy); };
    $('#voz-filtros').replaceChildren(...FILTERS.map(({ id, name, about }) => {
      const b = document.createElement('button'), i = document.createElement('i'), s = document.createElement('span');
      b.type = 'button'; b.dataset.filtro = id; b.title = about; i.setAttribute('aria-hidden', 'true'); s.textContent = name; b.append(i, s);
      b.onclick = () => this.pick(id);
      return b;
    }));
    document.querySelectorAll('.so-filtro').forEach(e => { e.hidden = !masks; });
    $('#filtro').onclick = () => this.pick(FILTERS[(FILTERS.findIndex(f => f.id === opt.vfx) + 1) % FILTERS.length].id);
    $('#voz-limiar').oninput = e => { opt.vlevel = +e.target.value; this.apply(); };
    $('#voz-volume').oninput = e => { opt.vvol = +e.target.value; this.apply(); };
    const f = $('#falar');
    f.onpointerdown = e => { e.preventDefault(); f.setPointerCapture(e.pointerId); if (this.stuck) { this.stuck = false; this.ending = true; } else { this.ending = false; this.downAt = performance.now(); this.talk.press(true); } };
    f.onpointerup = f.onpointercancel = () => { if (!this.ending && performance.now() - this.downAt < TAP) this.stuck = true; else this.talk.press(false); };
    const key = down => e => { if (e.code !== 'KeyV' || e.repeat || /^(INPUT|SELECT)$/.test(e.target.tagName ?? '') && e.target.type !== 'range') return; this.stuck = false; this.talk.press(down); };
    addEventListener('keydown', key(true)); addEventListener('keyup', key(false));
    addEventListener('blur', () => { this.stuck = false; this.talk.press(false); });
  }

  /** Único lugar que escolhe o rosto de cada filtro: na voz normal, é o da própria pessoa. */
  face(el, id) { wear(el, id === 'normal' ? this.opt.pic : id); }
  /** Filtro da outra pessoa, para o placar da partida; vazio na voz normal. */
  get mask() { return this.other ? FILTERS[this.other].name : ''; }
  pick(id) { this.opt.vfx = id; this.apply(); }
  /** Linha curta na sala: o filtro da outra pessoa e o que ela pode ver. */
  line() {
    if (this.many) { $('#sala-voz').textContent = 'Sala grande: sem voz e sem envio de músicas.'; return; }
    if (this.far) {
      const [me, other] = this.far;
      $('#sala-voz').textContent = me ? 'Você aceitou a voz. Falta a outra pessoa tocar em Voz.' : `${other ? 'A outra pessoa quer ligar a voz. ' : ''}Toque em Voz para ligar a conversa e o envio de músicas: a outra pessoa pode ver o endereço da sua internet.`;
      return;
    }
    $('#sala-voz').textContent = [this.other && `Do outro lado: voz de ${FILTERS[this.other].name}.`, this.shown && 'Ligação direta: a outra pessoa pode ver o endereço da sua internet.'].filter(Boolean).join(' ');
  }
  trying(how) {
    this.busy = !!how;
    $('#voz-ouvir').textContent = how === 'grava' ? 'Fale agora...' : how === 'toca' ? 'Você fica assim' : `Ouvir como fico (${TRIAL} s)`;
    $('#voz-ouvir').setAttribute('aria-pressed', this.busy);
  }

  apply() {
    const o = this.opt;
    this.store();
    document.querySelectorAll('[data-opt=vroom]').forEach(b => { b.hidden = false; b.setAttribute('aria-checked', o.vroom); b.lastChild.textContent = o.vroom ? 'Ligado' : 'Desligado'; });       // o mesmo ajuste, em Opções
    document.querySelectorAll('[data-opt=take]').forEach(b => { b.hidden = false; });
    this.talk.set({ level: o.vlevel, volume: o.vvol / 100, muted: o.vmute, clean: o.vclean, rooms: o.vroom, filter: masks ? Math.max(0, FILTERS.findIndex(f => f.id === o.vfx)) : 0 });
    this.draw();
  }
  draw() {
    const o = this.opt;
    document.querySelectorAll('[data-voz]').forEach(b => { const on = o[b.dataset.voz]; b.setAttribute('aria-checked', on); b.lastChild.textContent = on ? 'Ligado' : 'Desligado'; });
    document.querySelectorAll('[data-modo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === this.conf.mode));
    document.querySelectorAll('[data-modo]').forEach(b => { b.disabled = !o.vroom; });
    document.querySelectorAll('[data-filtro]').forEach(b => { this.face(b.firstChild, b.dataset.filtro); b.setAttribute('aria-pressed', b.dataset.filtro === o.vfx); });
    const now = FILTERS.find(f => f.id === o.vfx) ?? FILTERS[0];
    this.face($('#filtro i'), now.id); $('#filtro').title = $('#filtro span').textContent = now.name;
    $('#filtro').hidden = this.conf.mode === 'off' || !masks;
    $('#voz-limiar').value = o.vlevel; $('#voz-volume').value = o.vvol;
    $('#falar').hidden = this.conf.mode === 'off';
    $('#falar').textContent = this.conf.mode === 'auto' ? 'Voz' : matchMedia('(pointer: coarse)').matches ? 'Falar' : 'Falar (V)';
    if (this.conf.mode === 'off') { this.stuck = false; $('#voz-nivel i').style.transform = 'scaleX(0)'; }
  }

  /** Quem está na sala agora; null: saí dela. */
  /** Quem se achou pela lista de salas pode não se conhecer: a ligação direta espera o sim dos dois. */
  linked(r) { return !(r.size > 2) && (!r.met || r.players.every(p => p.near)); }
  room(r) {
    this.many = r?.size > 2;                               // a ligação direta é de um para um
    $('#abrir-voz').hidden = !this.talk || this.many;
    this.far = r && !this.many && r.players.length > 1 && !this.linked(r) ? [r.players[r.you].near, r.players[1 - r.you].near] : null;
    this.line(); this.talk?.peer(r && r.players.length > 1 && this.linked(r) ? r.you : null);
    if (!r) $('#voz').close();
  }
  pad(down) { if (!!down !== !!this.padDown) { this.padDown = down; this.stuck = false; this.talk?.press(!!down); } }
  signal(m) { this.talk?.signal(m); }
  state(s) { return !!this.talk?.state(s); }
}
