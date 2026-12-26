// Ligação direta entre as duas pessoas da sala: placar e voz por WebRTC. O Android usa este mesmo arquivo dentro do
// WebView do sistema (voz.html). Quem está fora daqui só vê comandos e avisos: send(mensagem para o servidor) e on(tipo, dados).
import { FILTERS, TRIAL } from './filters.js';
const KBPS = 28, HANG = 350, GAP = 6, WAIT = 15000;
const WHY = {
  negado: 'O microfone foi negado. Libere nas permissões e ligue a voz de novo.', falta: 'Não achei um microfone livre neste aparelho.',
  plano: 'Este aparelho não faz os filtros. A sua voz vai normal.', sozinho: 'Espere a outra pessoa entrar na sala.', fechada: 'Ligue antes a voz nas salas.',
};
const MIC = clean => ({ channelCount: 1, echoCancellation: clean, noiseSuppression: clean, autoGainControl: clean });

/** De onde vem o código dos filtros; a página do Android troca por uma cópia já lida. */
export const from = { filters: new URL('filters.js', import.meta.url) };
const wait = ms => new Promise(ok => setTimeout(ok, ms));
/** Contexto de som já andando, com os filtros carregados, ou erro: parado, ele calaria a voz em vez de mudá-la. */
async function ready(ctx) {
  await Promise.race([ctx.resume(), wait(1500)]);
  if (ctx.state !== 'running') throw new Error(`som ${ctx.state}`);
  await ctx.audioWorklet.addModule(await from.filters);
}
const mask = ctx => new AudioWorkletNode(ctx, 'voz', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] });

/** O navegador serve para isto? */
export const able = () => !!(globalThis.isSecureContext && globalThis.RTCPeerConnection && RTCPeerConnection.prototype.addTransceiver && navigator.mediaDevices?.getUserMedia);

/** Opus de fala: cala no silêncio (DTX), recupera pacote perdido (FEC), um canal e teto de banda. Vale para quem envia para cá. */
export function speech(sdp) {
  const n = /a=rtpmap:(\d+) opus\/48000/i.exec(sdp)?.[1];
  if (!n) return sdp;
  const want = { minptime: 10, useinbandfec: 1, usedtx: 1, stereo: 0, 'sprop-stereo': 0, maxaveragebitrate: KBPS * 1000 };
  const line = `a=fmtp:${n} ${Object.entries(want).map(x => x.join('=')).join(';')}`, old = new RegExp(`a=fmtp:${n} [^\\r\\n]*`);
  return old.test(sdp) ? sdp.replace(old, line) : sdp.replace(new RegExp(`(a=rtpmap:${n} [^\\r\\n]*)`), `$1\r\n${line}`);
}

/** Porta da voz automática: abre no limiar, só fecha 6 dB abaixo dele e depois de uma pausa, para não picotar a fala. */
export class Gate {
  constructor() { this.open = false; this.t = 0; }
  step(db, level, t) {
    if (db >= level || this.open && db >= level - GAP) { this.t = t; this.open = true; }
    else if (t - this.t > HANG) this.open = false;
    return this.open;
  }
}

export class Talk {
  /** share: envio de músicas (share.js), que usa o canal "arquivos". */
  constructor({ send, on, share }) {
    this.send = send; this.on = on; this.share = share;
    // rooms: ligar-se aos aparelhos das salas e ouvir; share: mandar ou receber música, que também abre a ligação; mode, o microfone: off, ptt, auto; filter: posição em FILTERS
    this.conf = { rooms: true, share: false, mode: 'off', level: -45, volume: 1, muted: false, clean: true, filter: 0 };
    this.using = 0;                 // filtro que está valendo de verdade; 0 com o microfone fechado
    this.you = null;                // 0 ou 1; null: ninguém do outro lado
    this.gate = new Gate();
    this.link = ''; this.says = {};
  }

  /**
   * Muda ajustes. A ligação abre sozinha com gente na sala; o microfone, só quando a pessoa pede (mode), nunca por conta própria.
   * Quem não abriu o microfone só ouve. Com rooms desligado, este aparelho só se liga para mandar ou receber música, e não ouve nem fala.
   */
  async set(o) {
    const old = this.conf, c = this.conf = { ...old, ...o };
    if (c.mode !== 'off' && (!c.rooms || this.you === null)) { c.mode = 'off'; if (o.mode && o.mode !== 'off') this.#mic(c.rooms ? 'sozinho' : 'fechada'); }
    if (this.audio) { this.audio.volume = c.volume; this.audio.muted = c.muted || !c.rooms; }
    if (c.mode !== 'ptt') this.pressed = false;
    this.trial?.node?.port.postMessage({ f: c.filter });
    const was = old.rooms || old.share;
    if (was !== this.wants && this.you !== null) { if (this.wants) this.#fresh(); else { this.#leave(); this.#say('link', { how: 'fechada' }); } }
    this.#show();
    this.on('conf', { mode: c.mode });
    if (c.mode === 'off') this.#micOff();
    else if (!this.mic && !this.turn || old.clean !== c.clean) await this.#micOn();
    else if (old.filter !== c.filter) await this.#route();
  }
  get wants() { return this.conf.rooms || this.conf.share; }
  #mic(why) { this.on('mic', { ok: !why, text: WHY[why] ?? '' }); }

  /** O endereço de internet deste aparelho pode aparecer para a outra pessoa? Com retransmissão, não; na Wi-Fi, nada sai de casa. */
  get exposed() { return this.wants && !this.ice?.turn && !this.ice?.lan; }
  #show() { this.#say('addr', { shown: this.exposed }); }

  /** A outra pessoa chegou (0: criei a sala; 1: entrei) ou saiu (null). Com gente nova, o microfone volta fechado. */
  peer(you) {
    if (you === this.you) return;
    if (this.you !== null) this.#hang();
    this.you = you;
    this.theirs = this.ice = null; this.said = false;
    this.conf.share = false;
    this.set({ mode: 'off' });
    if (you === null) this.#say('link', { how: '' }); else if (this.wants) this.#fresh(); else this.#say('link', { how: 'fechada' });
  }

  #leave() {                        // avisa e desfaz
    if (this.pc || this.said) this.#sig('bye');
    this.#hang();
    this.said = false; this.theirs = null;
  }
  #fresh() {                        // começa do zero: endereço novo, ligação nova
    this.#leave();
    this.id = Math.random().toString(36).slice(2, 12);
    this.send({ t: 'ice' });
  }
  #sig(k, o = {}) { this.send({ t: 'rtc', k, id: this.id, ...o }); }
  /** on: eu ouço. A 0.20 só abre a ligação com ele, e só com ele manda som. f: o filtro de agora; versão antiga ignora. */
  #hello() { if (this.ice && this.wants) { this.said = true; this.told = this.using; this.#sig('oi', { on: this.conf.rooms, f: this.using }); } }
  #tell() {                         // trocar de filtro várias vezes seguidas dá um aviso só
    clearTimeout(this.telling);
    if (this.said && this.told !== this.using) this.telling = setTimeout(() => this.said && this.told !== this.using && this.#hello(), 200);
  }

  /** Mensagem ice ou rtc que veio do servidor. */
  async signal(m) {
    this.chain = (this.chain ?? Promise.resolve()).then(() => this.#take(m)).catch(e => this.on('log', `sinal ${m.k ?? m.t}: ${e.message}`));     // um de cada vez, na ordem
    return this.chain;
  }
  async #take(m) {
    if (this.you === null || !this.wants) return;
    if (m.t === 'ice') {
      this.ice = m;
      this.#show();
      if (this.pc) return this.pc.setConfiguration(this.#rtc());
      this.#say('link', { how: 'espera' });
      return this.#hello();
    }
    if (!this.ice) return;          // o nosso oi, daqui a pouco, faz a outra pessoa repetir o dela
    if (m.k === 'bye') { if (this.theirs?.id === m.id) { this.theirs = null; this.#hang(); this.#say('link', { how: 'espera' }); } return; }
    if (m.k === 'oi') {
      const fresh = this.theirs?.id !== m.id;
      this.theirs = { id: m.id, on: m.on };
      if (fresh) { this.#hang(); this.#hello(); }
      this.#say('other', { on: m.on, f: FILTERS[m.f] ? m.f : 0 });
      if (fresh && this.you === 0) await this.#offer();
      this.#speak();
      return;
    }
    if (this.theirs?.id !== m.id) return;
    if (m.k === 'offer') {
      const pc = this.pc ?? this.#open();
      await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      for (const t of pc.getTransceivers()) if (t.receiver.track.kind === 'audio') { t.direction = 'sendrecv'; this.sender = t.sender; } else t.stop();
      await pc.setLocalDescription(await pc.createAnswer());
      this.#sig('answer', { sdp: speech(pc.localDescription.sdp) });
      await this.#track();
    } else if (m.k === 'answer' && this.pc?.signalingState === 'have-local-offer') {
      await this.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
      await this.#track();
    } else if (m.k === 'again' && this.you === 0) return this.#again();
    else if (m.k === 'ice') { this.early.push(...m.c); }
    if (this.pc?.remoteDescription) for (const c of this.early.splice(0)) await this.pc.addIceCandidate(c).catch(e => this.on('log', `endereço: ${e.message}`));
  }

  #rtc() { return { iceServers: this.ice.servers, iceTransportPolicy: this.ice.turn ? 'relay' : 'all', bundlePolicy: 'max-bundle' }; }
  #open() {
    const pc = this.pc = new RTCPeerConnection(this.#rtc());
    // Sem ordem nem retransmissão: um placar atrasado já não serve
    const ch = this.ch = pc.createDataChannel('placar', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    ch.onmessage = e => { if (typeof e.data === 'string' && e.data.length < 200) this.on('state', e.data); };
    const files = pc.createDataChannel('arquivos', { negotiated: true, id: 1 });
    files.onopen = () => { if (pc === this.pc) this.share?.open(files); };
    let box = [];
    pc.onicecandidate = ({ candidate: c }) => {
      if (!c?.candidate) return;
      if (!box.length) setTimeout(() => { if (pc === this.pc) for (; box.length; ) this.#sig('ice', { c: box.splice(0, 8) }); }, 60);
      box.push({ candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex });
    };
    pc.ontrack = e => {
      if (e.track.kind !== 'audio') return;
      const a = this.audio = new Audio();
      a.autoplay = true; a.volume = this.conf.volume; a.muted = this.conf.muted || !this.conf.rooms;
      a.srcObject = new MediaStream([e.track]);
      a.play().catch(() => addEventListener('pointerdown', () => a.play().catch(() => {}), { once: true }));      // navegador que só toca depois de um toque
      this.receiver = e.receiver;
    };
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      const s = pc.connectionState;
      if (s === 'connected') { this.tries = 0; clearTimeout(this.late); this.#stats(); }
      else if (s === 'failed') this.#lost();
      else if (s === 'disconnected') this.#say('link', { how: 'caiu' });
    };
    this.tries = 0;
    this.#say('link', { how: 'ligando' });
    this.late = setTimeout(() => this.pc === pc && pc.connectionState !== 'connected' && this.#lost(), WAIT);
    this.timer = setInterval(() => this.#tick(), 50);
    return pc;
  }
  async #offer(restart = false) {
    const pc = this.pc ?? this.#open();
    if (!restart) this.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;       // o microfone entra depois, sem negociar de novo
    await pc.setLocalDescription(await pc.createOffer({ iceRestart: restart }));
    this.#sig('offer', { sdp: speech(pc.localDescription.sdp) });
  }
  #lost() {
    this.#say('link', { how: 'falhou', turn: this.ice.turn });
    if (++this.tries > 3) return;
    clearTimeout(this.late);
    const pc = this.pc;
    this.late = setTimeout(() => { if (pc === this.pc && pc.connectionState !== 'connected') this.#lost(); }, WAIT);
    this.send({ t: 'ice' });
    if (this.you === 0) this.#again(); else this.#sig('again');
  }
  #again() { if (this.pc?.signalingState === 'stable') return this.#offer(true).catch(e => this.on('log', `religar: ${e.message}`)); }
  #hang() {
    clearTimeout(this.late); clearInterval(this.timer);
    this.early = [];
    this.share?.close();
    this.pc?.close();
    if (this.audio) this.audio.srcObject = null;
    this.pc = this.ch = this.audio = this.receiver = this.sender = null;
    this.#say('hear', { on: false }); this.#say('other', { on: false, f: 0 });
  }

  /** Placar pela ligação direta. false: ela não está de pé, use o servidor. */
  state(s) {
    if (this.ch?.readyState !== 'open') return false;
    if (this.ch.bufferedAmount < 2000) this.ch.send(s);
    return this.link === 'direta' || this.link === 'retransmitida';
  }

  /* ------------------------------------------ microfone */

  async #micOn() {
    this.#micOff();
    const turn = this.turn = {};
    let got;
    const had = this.pc, how = this.link;
    try { got = await navigator.mediaDevices.getUserMedia({ audio: MIC(this.conf.clean) }); }
    catch (e) { if (turn === this.turn) this.#fail(e.name === 'NotAllowedError' ? 'negado' : 'falta'); return; }
    if (turn !== this.turn || this.conf.mode === 'off') { got.getTracks().forEach(t => t.stop()); return; }        // desistiu enquanto o aparelho perguntava
    this.mic = got;
    // Duas cópias: uma mede sempre, a outra só passa som quando a porta abre
    this.track = got.getAudioTracks()[0].clone();
    this.track.enabled = false;
    this.ctx = new AudioContext();
    this.meter = this.ctx.createAnalyser();
    this.meter.fftSize = 1024;
    this.ctx.createMediaStreamSource(got).connect(this.meter);
    this.buf = new Float32Array(this.meter.fftSize);
    this.ear = setInterval(() => this.#speak(), 25);
    got.getAudioTracks()[0].onended = () => { if (this.mic === got) this.#fail('falta') };
    this.ctx.onstatechange = () => this.ctx?.state !== 'closed' && this.conf.filter && this.#route();
    this.#mic();
    await this.#route();
    if (turn !== this.turn) return;
    // Sem microfone, o navegador esconde o endereço da rede local, e há rede em que assim os aparelhos não se acham: com ele, tenta de novo
    if (['falhou', 'caiu'].includes(how) && had && had === this.pc && had.connectionState !== 'connected') this.#fresh();
  }
  /** Qual trilha vai: a do microfone, direta, ou a que passou pelo filtro. Trocar não negocia nada de novo. */
  async #route() {
    const ctx = this.ctx, f = this.conf.filter;
    let ok = !!f, box = this.box;
    if (ctx && f && !box) {
      try {
        this.wiring = true;         // até o filtro entrar, nada vai: a voz normal não escapa
        await (this.loading ??= ready(ctx));
        if (ctx !== this.ctx) return;
        if (!(box = this.box)) {
          const node = mask(ctx), out = ctx.createMediaStreamDestination(), src = ctx.createMediaStreamSource(this.mic);
          out.channelCount = 1;
          src.connect(node).connect(out);
          node.onprocessorerror = () => { this.broken = true; if (ctx === this.ctx) this.#route(); };
          box = this.box = { node, src, track: out.stream.getAudioTracks()[0], open: false, until: 0 };
          box.track.enabled = false;
        }
      } catch (e) { this.loading = null; ok = false; this.on('log', `filtro: ${e.message}`); }
    }
    if (ctx !== this.ctx || f !== this.conf.filter) return;             // trocaram no meio: a chamada mais nova resolve
    this.wiring = false;
    if (f && (this.broken || ctx && ctx.state !== 'running')) ok = false;
    if (ctx && f && !ok) this.#mic('plano'); else if (this.flat) this.#mic();
    this.flat = !!ctx && !!f && !ok;
    this.using = ctx && ok ? f : 0;
    this.box?.node.port.postMessage({ f: this.using });
    this.on('filter', { f: this.using, ok: ok || !f || !ctx });
    this.#speak();
    this.#tell();
    await this.#track();
  }
  #fail(why) { this.set({ mode: 'off' }); this.#mic(why); }
  #micOff() {
    this.turn = null;
    clearInterval(this.ear);
    this.mic?.getTracks().forEach(t => t.stop());
    this.track?.stop();
    this.box?.node.port.postMessage({ done: true });
    this.ctx?.close();
    this.mic = this.track = this.ctx = this.meter = this.box = this.loading = null;
    this.broken = this.wiring = this.flat = false;
    this.using = 0; this.#tell();
    this.gate = new Gate();
    this.sender?.replaceTrack(null).catch(() => {});
    this.#say('talk', { on: false });
  }
  async #track() {
    if (!this.sender) return;
    await this.sender.replaceTrack((this.using ? this.box.track : this.track) ?? null);
    const p = this.sender.getParameters();
    if (p.encodings?.length) { p.encodings[0].maxBitrate = KBPS * 1000; p.encodings[0].priority = p.encodings[0].networkPriority = 'high'; await this.sender.setParameters(p).catch(() => {}); }
  }
  press(down) { this.pressed = down && this.conf.mode === 'ptt'; this.#speak(); }

  #speak() {
    if (!this.track) return;
    this.meter.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (const v of this.buf) sum += v * v;
    const t = performance.now(), db = Math.max(-90, 10 * Math.log10(sum / this.buf.length + 1e-9));
    const open = this.gate.step(db, this.conf.level, t), on = !this.trial && (this.conf.mode === 'auto' ? open : !!this.pressed);
    const go = on && !!this.theirs?.on && !this.wiring, box = this.box;  // para quem não ouve, nada é enviado
    this.track.enabled = go && !this.using;
    if (box) {                      // a porta fica antes do filtro, e a trilha espera o eco acabar
      if (box.open !== (box.open = go && !!this.using)) box.node.port.postMessage({ open: box.open });
      if (box.open) box.until = t + 1000 * FILTERS[this.using].tail + 60;
      box.track.enabled = !!this.theirs?.on && !!this.using && t < box.until;
    }
    this.#say('talk', { on });
    if (!(t - this.metered < 100)) { this.metered = t; this.on('meter', { db: Math.round(db) }); }
  }

  /**
   * "Ouvir como fico": grava TRIAL segundos e toca só aqui, com o filtro de agora. O som não sai deste aparelho nem da thread do filtro;
   * enquanto isso, nada vai para a outra pessoa, e o microfone já está solto quando a voz toca, para não realimentar.
   */
  async hear(on = true) {
    if (this.trial) { const { ctx, got } = this.trial; got?.getTracks().forEach(t => t.stop()); ctx?.close(); this.trial = null; this.#say('trial', { how: '' }); return; }
    if (!on) return;
    const me = this.trial = {}, mine = () => me === this.trial;
    this.#speak();
    const stop = why => { if (mine()) { this.hear(false); if (why) this.#mic(why); } };
    this.on('mic', { ok: true, text: '' });
    try {
      const got = me.got = this.mic ? this.mic.clone() : await navigator.mediaDevices.getUserMedia({ audio: MIC(this.conf.clean) });
      if (!mine()) return got.getTracks().forEach(t => t.stop());
      const ctx = me.ctx = new AudioContext();
      try { await ready(ctx); } catch (e) { this.on('log', `ouvir: ${e.message}`); return stop('plano'); }
      if (!mine()) return;
      const node = me.node = mask(ctx), src = ctx.createMediaStreamSource(got);
      node.port.onmessage = ({ data }) => {
        if (!mine()) return;
        if (data === 'fim') return stop();
        src.disconnect(); got.getTracks().forEach(t => t.stop());
        this.#say('trial', { how: 'toca' });
        node.port.postMessage({ play: true });
      };
      node.onprocessorerror = () => stop('plano');
      node.port.postMessage({ f: this.conf.filter, rec: TRIAL });
      src.connect(node).connect(ctx.destination);
      this.#say('trial', { how: 'grava' });
    } catch (e) { stop(e.name === 'NotAllowedError' ? 'negado' : 'falta'); }
  }

  /* ------------------------------------------ do outro lado */

  #tick() {
    const s = this.receiver?.getSynchronizationSources?.()[0];
    const loud = !!s && (s.audioLevel ?? 0) > 0.003 && performance.timeOrigin + performance.now() - s.timestamp < 250;
    if (loud) this.heard = performance.now();
    this.#say('hear', { on: loud || performance.now() - this.heard < 300 });
    if (!(performance.now() - this.asked < 2000)) this.#stats();
  }
  async #stats() {
    this.asked = performance.now();
    const pc = this.pc;
    if (pc?.connectionState !== 'connected') return;
    const all = await pc.getStats(), tr = [...all.values()].find(s => s.type === 'transport' && s.selectedCandidatePairId);
    const pair = tr ? all.get(tr.selectedCandidatePairId) : [...all.values()].find(s => s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded');
    if (!pair || pc !== this.pc) return;
    const relay = [pair.localCandidateId, pair.remoteCandidateId].some(i => all.get(i)?.candidateType === 'relay');
    this.#say('link', { how: relay ? 'retransmitida' : 'direta', ms: Math.round((pair.currentRoundTripTime ?? 0) * 1000) });
  }
  #say(t, o) {                      // avisa só o que mudou
    const s = JSON.stringify(o);
    if (t === 'link') this.link = o.how;
    if (this.says[t] === s || !this.says[t] && (o.on === false || o.how === '' && t === 'trial')) return;
    this.says[t] = s;
    if (t === 'link') this.on('link', { ...o, text: this.text(o) }); else this.on(t, o);
  }
  text({ how, ms, turn }) {
    if (how === 'falhou' && this.ice?.lan) return 'Esta Wi-Fi não deixou ligar a voz. A partida segue normal, sem ela.';
    return { '': 'Falta alguém na sala.', fechada: 'Voz nas salas desligada: este aparelho não se liga ao da outra pessoa.', espera: 'Procurando o aparelho da outra pessoa. A voz dela pode estar desligada.',
      ligando: 'Ligando os dois aparelhos...', direta: `Ligação direta, ${ms} ms.`, retransmitida: `Ligação retransmitida, ${ms} ms.`, caiu: 'A ligação caiu. Tentando de novo...',
      falhou: `Não deu para ligar os dois aparelhos. O placar segue pelo servidor, sem voz.${turn ? '' : ' Algumas redes, como a de celular, pedem uma retransmissão que este servidor não tem.'}` }[how];
  }
  close() { this.hear(false); this.peer(null); }
}
