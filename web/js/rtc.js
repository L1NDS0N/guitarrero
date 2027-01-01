// Ligação direta entre as pessoas da sala, por WebRTC: voz, e na sala de duas também o placar e as músicas. O Android usa este mesmo arquivo dentro do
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

/** A ligação com uma pessoa. Numa sala de duas não há número (n), e por ela passam também o placar e as músicas; nas maiores, só a voz. */
class Line {
  constructor(talk, you, n) {
    Object.assign(this, { talk, you, n });      // you: 0, é daqui que sai a oferta; 1, de lá
    this.theirs = null; this.said = this.asking = false; this.early = [];
    this.link = ''; this.says = {};
  }
  get conf() { return this.talk.conf; }
  get ice() { return this.talk.ice; }
  leave() {                         // avisa e desfaz
    if (this.pc || this.said) this.#sig('bye');
    this.hang();
    this.said = false; this.theirs = null;
  }
  fresh() {                         // começa do zero: endereço novo, ligação nova
    this.leave();
    this.id = Math.random().toString(36).slice(2, 12);
    this.#ask();
  }
  #ask() { this.asking = true; this.talk.ask(); }
  #sig(k, o = {}) { this.talk.send({ t: 'rtc', k, id: this.id, ...o, ...this.n !== undefined && { to: this.n } }); }
  /** on: eu ouço. A 0.20 só abre a ligação com ele, e só com ele manda som. f: o filtro de agora; versão antiga ignora. */
  #hello() { if (this.ice && this.talk.wants) { this.said = true; this.told = this.talk.using; this.#sig('oi', { on: this.conf.rooms, f: this.talk.using }); } }
  tell() {                          // trocar de filtro várias vezes seguidas dá um aviso só
    clearTimeout(this.telling);
    if (this.said && this.told !== this.talk.using) this.telling = setTimeout(() => this.said && this.told !== this.talk.using && this.#hello(), 200);
  }

  async take(m) {
    if (m.t === 'ice') {
      if (this.pc) this.pc.setConfiguration(this.#rtc());
      if (!this.asking) return;     // era para outra pessoa da sala
      this.asking = false;
      if (this.pc) return;
      this.say('link', { how: 'espera' });
      return this.#hello();
    }
    if (!this.ice) return;          // o nosso oi, daqui a pouco, faz a outra pessoa repetir o dela
    if (m.k === 'bye') { if (this.theirs?.id === m.id) { this.theirs = null; this.hang(); this.say('link', { how: 'espera' }); } return; }
    if (m.k === 'oi') {
      const fresh = this.theirs?.id !== m.id;
      this.theirs = { id: m.id, on: m.on };
      if (fresh) { this.hang(); this.#hello(); }
      this.say('other', { on: m.on, f: FILTERS[m.f] ? m.f : 0 });
      if (fresh && this.you === 0) await this.#offer();
      this.talk.speak();
      return;
    }
    if (this.theirs?.id !== m.id) return;
    if (m.k === 'offer') {
      const pc = this.pc ?? this.#open();
      await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      for (const t of pc.getTransceivers()) if (t.receiver.track.kind === 'audio') { t.direction = 'sendrecv'; this.sender = t.sender; } else t.stop();
      await pc.setLocalDescription(await pc.createAnswer());
      this.#sig('answer', { sdp: speech(pc.localDescription.sdp) });
      await this.track();
    } else if (m.k === 'answer' && this.pc?.signalingState === 'have-local-offer') {
      await this.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
      await this.track();
    } else if (m.k === 'again' && this.you === 0) return this.#again();
    else if (m.k === 'ice') { this.early.push(...m.c); }
    if (this.pc?.remoteDescription) for (const c of this.early.splice(0)) await this.pc.addIceCandidate(c).catch(e => this.talk.on('log', `endereço: ${e.message}`));
  }

  #rtc() { return { iceServers: this.ice.servers, iceTransportPolicy: this.ice.turn ? 'relay' : 'all', bundlePolicy: 'max-bundle' }; }
  #open() {
    const pc = this.pc = new RTCPeerConnection(this.#rtc());
    if (this.n === undefined) {
      // Sem ordem nem retransmissão: um placar atrasado já não serve
      const ch = this.ch = pc.createDataChannel('placar', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
      ch.onmessage = e => { if (typeof e.data === 'string' && e.data.length < 200) this.talk.on('state', e.data); };
      const files = pc.createDataChannel('arquivos', { negotiated: true, id: 1 });
      files.onopen = () => { if (pc === this.pc) this.talk.share?.open(files); };
    }
    let box = [];
    pc.onicecandidate = ({ candidate: c }) => {
      if (!c?.candidate) return;
      if (!box.length) setTimeout(() => { if (pc === this.pc) for (; box.length; ) this.#sig('ice', { c: box.splice(0, 8) }); }, 60);
      box.push({ candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex });
    };
    pc.ontrack = e => {
      if (e.track.kind !== 'audio') return;
      const a = this.audio = new Audio();
      a.autoplay = true; this.volume();
      a.srcObject = new MediaStream([e.track]);
      a.play().catch(() => addEventListener('pointerdown', () => a.play().catch(() => {}), { once: true }));      // navegador que só toca depois de um toque
      this.receiver = e.receiver;
    };
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      const s = pc.connectionState;
      if (s === 'connected') { this.tries = 0; clearTimeout(this.late); this.#stats(); }
      else if (s === 'failed') this.#lost();
      else if (s === 'disconnected') this.say('link', { how: 'caiu' });
    };
    this.tries = 0;
    this.say('link', { how: 'ligando' });
    this.late = setTimeout(() => this.pc === pc && pc.connectionState !== 'connected' && this.#lost(), WAIT);
    this.timer = setInterval(() => this.#tick(), 50);
    return pc;
  }
  volume() { if (this.audio) { this.audio.volume = this.conf.volume; this.audio.muted = this.conf.muted || !this.conf.rooms; } }
  async #offer(restart = false) {
    const pc = this.pc ?? this.#open();
    if (!restart) this.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;       // o microfone entra depois, sem negociar de novo
    await pc.setLocalDescription(await pc.createOffer({ iceRestart: restart }));
    this.#sig('offer', { sdp: speech(pc.localDescription.sdp) });
  }
  #lost() {
    this.say('link', { how: 'falhou', turn: this.ice.turn });
    if (++this.tries > 3) return;
    clearTimeout(this.late);
    const pc = this.pc;
    this.late = setTimeout(() => { if (pc === this.pc && pc.connectionState !== 'connected') this.#lost(); }, WAIT);
    this.#ask();
    if (this.you === 0) this.#again(); else this.#sig('again');
  }
  #again() { if (this.pc?.signalingState === 'stable') return this.#offer(true).catch(e => this.talk.on('log', `religar: ${e.message}`)); }
  hang() {
    clearTimeout(this.late); clearInterval(this.timer);
    this.early = [];
    if (this.n === undefined) this.talk.share?.close();
    this.pc?.close();
    if (this.audio) this.audio.srcObject = null;
    this.pc = this.ch = this.audio = this.receiver = this.sender = null;
    this.say('hear', { on: false }); this.say('other', { on: false, f: 0 });
  }
  async track() {
    if (!this.sender) return;
    await this.sender.replaceTrack(this.talk.voice ?? null);
    const p = this.sender.getParameters();
    if (p.encodings?.length) { p.encodings[0].maxBitrate = this.talk.kbps * 1000; p.encodings[0].priority = p.encodings[0].networkPriority = 'high'; await this.sender.setParameters(p).catch(() => {}); }
  }

  #tick() {
    const s = this.receiver?.getSynchronizationSources?.()[0];
    const loud = !!s && (s.audioLevel ?? 0) > 0.003 && performance.timeOrigin + performance.now() - s.timestamp < 250;
    if (loud) this.heard = performance.now();
    this.say('hear', { on: loud || performance.now() - this.heard < 300 });
    if (!(performance.now() - this.asked < 2000)) this.#stats();
  }
  /** Quem canta na sala: spare é a folga, em ms, entre o microfone de lá e a hora certa da música daqui; o que a rede não gastar dela, a voz espera. null: conversa comum, o quanto antes. */
  hold(spare) { this.spare = spare; if (this.receiver) this.#aim(); }
  rest() { return typeof this.spare === 'number' ? Math.max(0, Math.round(this.spare - (this.trip ?? 0) / 2 - MAKE)) : null; }
  #aim() {
    const ms = this.rest(), r = this.receiver;
    if (ms === (this.held ?? null)) return;
    this.held = ms;
    if ('jitterBufferTarget' in r) r.jitterBufferTarget = ms; else r.playoutDelayHint = ms === null ? null : ms / 1000;
  }
  async #stats() {
    this.asked = performance.now();
    const pc = this.pc;
    if (pc?.connectionState !== 'connected') return;
    const all = await pc.getStats(), tr = [...all.values()].find(s => s.type === 'transport' && s.selectedCandidatePairId);
    const pair = tr ? all.get(tr.selectedCandidatePairId) : [...all.values()].find(s => s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded');
    if (!pair || pc !== this.pc) return;
    const relay = [pair.localCandidateId, pair.remoteCandidateId].some(i => all.get(i)?.candidateType === 'relay');
    this.trip = (pair.currentRoundTripTime ?? 0) * 1000;
    if (this.receiver && Math.abs((this.held ?? 0) - (this.rest() ?? 0)) > 15) this.#aim();       // só quando muda de verdade: cada acerto estica ou aperta a voz
    this.say('link', { how: relay ? 'retransmitida' : 'direta', ms: Math.round((pair.currentRoundTripTime ?? 0) * 1000) });
  }
  say(t, o) {                       // avisa só o que mudou
    const s = JSON.stringify(o);
    if (t === 'link') this.link = o.how;
    if (this.says[t] === s || !this.says[t] && o.on === false) return;
    this.says[t] = s;
    this.talk.heard(this, t, o);
  }
}

const MAKE = 45;                    // ms: empacotar, desempacotar e tocar a voz
const UP = l => l === 'direta' || l === 'retransmitida';

/** A voz deste aparelho: um microfone só, e uma ligação (Line) para cada pessoa da sala. */
export class Talk {
  /** share: envio de músicas (share.js), que usa o canal "arquivos". */
  constructor({ send, on, share }) {
    this.send = send; this.on = on; this.share = share;
    // rooms: ligar-se aos aparelhos das salas e ouvir; share: mandar ou receber música, que também abre a ligação; mode, o microfone: off, ptt, auto; filter: posição em FILTERS
    this.conf = { rooms: true, share: false, mode: 'off', level: -45, volume: 1, muted: false, clean: true, filter: 0 };
    this.using = 0;                 // filtro que está valendo de verdade; 0 com o microfone fechado
    this.lines = [];                // ninguém do outro lado: vazia
    this.gate = new Gate();
    this.says = {};
  }
  // Na sala de duas, a única ligação
  get pc() { return this.lines[0]?.pc ?? null; }
  get audio() { return this.lines[0]?.audio ?? null; }
  get receiver() { return this.lines[0]?.receiver ?? null; }
  get id() { return this.lines[0]?.id; }
  get link() { return this.pair?.link ?? ''; }
  get pair() { const l = this.lines[0]; return l?.n === undefined ? l : undefined; }
  get theirs() { return this.lines.some(l => l.theirs?.on); }
  /** Com muita gente, cada um manda a voz a todos os outros: um pouco menos para cada. */
  get kbps() { return this.lines.length > 3 ? 20 : KBPS; }
  /** O que sai do microfone, já com o filtro. */
  get voice() { return this.song ? this.song : this.using ? this.box?.track : this.track; }

  /**
   * Muda ajustes. A ligação abre sozinha com gente na sala; o microfone, só quando a pessoa pede (mode), nunca por conta própria.
   * Quem não abriu o microfone só ouve. Com rooms desligado, este aparelho só se liga para mandar ou receber música, e não ouve nem fala.
   */
  async set(o) {
    const old = this.conf, c = this.conf = { ...old, ...o }, lone = !this.lines.length;
    if (c.mode !== 'off' && (!c.rooms || lone)) { c.mode = 'off'; if (o.mode && o.mode !== 'off') this.#mic(c.rooms ? 'sozinho' : 'fechada'); }
    for (const l of this.lines) l.volume();
    if (c.mode !== 'ptt') this.pressed = false;
    this.trial?.node?.port.postMessage({ f: c.filter });
    const was = old.rooms || old.share;
    if (was !== this.wants && !lone) for (const l of this.lines) if (this.wants) l.fresh(); else { l.leave(); l.say('link', { how: 'fechada' }); }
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

  /** A outra pessoa chegou (0: criei a sala; 1: entrei) ou saiu (null). */
  peer(you) { this.peers(you === null ? [] : [{ you }]); }
  /** Quem está na sala agora: n, o número da pessoa nela, e you, 0 se é daqui que sai a oferta. Com gente nova, o microfone volta fechado. */
  peers(list) {
    const same = (l, p) => l.n === p.n && l.you === p.you, gone = this.lines.filter(l => !list.some(p => same(l, p))), come = list.filter(p => !this.lines.some(l => same(l, p)));
    if (!gone.length && !come.length) return;
    for (const l of gone) l.hang();
    const lines = this.lines.filter(l => !gone.includes(l)), more = come.map(p => new Line(this, p.you, p.n));
    if (!lines.length) this.ice = null;
    this.lines = [...lines, ...more];
    this.conf.share = false;
    if (come.length || !this.lines.length) this.set({ mode: 'off' });
    if (!this.lines.length) this.#say('link', { how: '' });
    for (const l of more) if (this.wants) l.fresh(); else l.say('link', { how: 'fechada' });
    if (!more.length) this.#all();
    for (const l of lines) l.track();                       // mais ou menos gente: outra banda para cada
  }
  /** Os endereços, uma vez só para quem perguntar junto. */
  ask() { if (!this.asking) { this.asking = true; queueMicrotask(() => { this.asking = false; if (this.lines.length) this.send({ t: 'ice' }); }); } }

  /** Mensagem ice ou rtc que veio do servidor. */
  async signal(m) {
    this.chain = (this.chain ?? Promise.resolve()).then(() => this.#take(m)).catch(e => this.on('log', `sinal ${m.k ?? m.t}: ${e.message}`));     // um de cada vez, na ordem
    return this.chain;
  }
  async #take(m) {
    if (!this.lines.length || !this.wants) return;
    if (m.t === 'ice') { this.ice = m; this.#show(); }
    for (const l of this.lines) if (m.t === 'ice' || l.n === m.from) await l.take(m);
  }
  /** Uma ligação mudou: na sala de duas, o aviso é o dela; nas maiores, quem fala vai em "who", e a ligação é a conta de todas. */
  heard(line, t, o) {
    if (line.n === undefined) return this.#say(t, o);
    if (t === 'link') return this.#all();
    if (!this.lines.includes(line) && o.on) return;
    const f = JSON.parse(line.says.other ?? '{}').f ?? 0;
    this.on('who', { n: line.n, on: /true/.test(line.says.hear ?? ''), f });
    this.#say('hear', { on: this.lines.some(l => /true/.test(l.says.hear ?? '')) });
  }
  #all() {
    if (!this.lines.length || this.pair) return;
    const up = this.lines.filter(l => UP(l.link)).length, off = this.lines.every(l => l.link === 'fechada');
    this.#say('link', { how: off ? 'fechada' : up ? 'roda' : this.lines.some(l => l.link === 'falhou') ? 'falhou' : 'espera', up, all: this.lines.length });
  }

  /** Placar pela ligação direta. false: ela não está de pé, use o servidor. */
  state(s) {
    const l = this.pair;
    if (l?.ch?.readyState !== 'open') return false;
    if (l.ch.bufferedAmount < 2000) l.ch.send(s);
    return UP(l.link);
  }

  /* ------------------------------------------ microfone */

  async #micOn() {
    this.#micOff();
    const turn = this.turn = {};
    let got;
    const had = this.lines.filter(l => l.pc && ['falhou', 'caiu'].includes(l.link)).map(l => [l, l.pc]);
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
    this.ear = setInterval(() => this.speak(), 25);
    got.getAudioTracks()[0].onended = () => { if (this.mic === got) this.#fail('falta') };
    this.ctx.onstatechange = () => this.ctx?.state !== 'closed' && this.conf.filter && this.#route();
    this.#mic();
    await this.#route();
    if (turn !== this.turn) return;
    // Sem microfone, o navegador esconde o endereço da rede local, e há rede em que assim os aparelhos não se acham: com ele, tenta de novo
    for (const [l, pc] of had) if (pc === l.pc && pc.connectionState !== 'connected') l.fresh();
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
    this.speak();
    for (const l of this.lines) l.tell();
    await Promise.all(this.lines.map(l => l.track()));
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
    this.using = 0; for (const l of this.lines) l.tell();
    this.gate = new Gate();
    for (const l of this.lines) l.sender?.replaceTrack(null).catch(() => {});
    this.#say('talk', { on: false });
  }
  /** Cantando para a sala: a trilha do microfone de canto.js vai para todos, no lugar da conversa; null: acabou. */
  async sing(track) {
    if ((track ?? null) === (this.song ?? null)) return;
    this.song = track ?? null;
    await Promise.all(this.lines.map(l => l.track()));
  }
  /** De quem se ouve o canto: a folga de cada pessoa, pelo número dela (undefined na sala de duas). null: ninguém. */
  hold(spares) { for (const l of this.lines) l.hold(spares?.get(l.n) ?? null); }
  press(down) { this.pressed = down && this.conf.mode === 'ptt'; this.speak(); }

  speak() {
    if (!this.track) return;
    this.meter.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (const v of this.buf) sum += v * v;
    const t = performance.now(), db = Math.max(-90, 10 * Math.log10(sum / this.buf.length + 1e-9));
    const open = this.gate.step(db, this.conf.level, t), on = !this.trial && (this.conf.mode === 'auto' ? open : !!this.pressed);
    const go = on && this.theirs && !this.wiring, box = this.box;  // para quem não ouve, nada é enviado
    this.track.enabled = go && !this.using;
    if (box) {                      // a porta fica antes do filtro, e a trilha espera o eco acabar
      if (box.open !== (box.open = go && !!this.using)) box.node.port.postMessage({ open: box.open });
      if (box.open) box.until = t + 1000 * FILTERS[this.using].tail + 60;
      box.track.enabled = this.theirs && !!this.using && t < box.until;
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
    this.speak();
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

  #say(t, o) {                      // avisa só o que mudou
    const s = JSON.stringify(o);
    if (this.says[t] === s || !this.says[t] && (o.on === false || o.how === '' && t === 'trial')) return;
    this.says[t] = s;
    if (t === 'link') this.on('link', { ...o, text: this.text(o) }); else this.on(t, o);
  }
  text({ how, ms, turn, up, all }) {
    if (how === 'falhou' && this.ice?.lan) return 'Esta Wi-Fi não deixou ligar a voz. A partida segue normal, sem ela.';
    const many = all !== undefined;
    return { '': 'Falta alguém na sala.', fechada: `Voz nas salas desligada: este aparelho não se liga ao ${many ? 'dos outros' : 'da outra pessoa'}.`, espera: many ? 'Procurando os outros aparelhos. A voz deles pode estar desligada.' : 'Procurando o aparelho da outra pessoa. A voz dela pode estar desligada.',
      roda: up === all ? 'Voz ligada com todo mundo.' : `Voz ligada com ${up} de ${all} pessoas.`,
      ligando: 'Ligando os dois aparelhos...', direta: `Ligação direta, ${ms} ms.`, retransmitida: `Ligação retransmitida, ${ms} ms.`, caiu: 'A ligação caiu. Tentando de novo...',
      falhou: `Não deu para ligar os ${many ? '' : 'dois '}aparelhos. O placar segue pelo servidor, sem voz.${turn ? '' : ' Algumas redes, como a de celular, pedem uma retransmissão que este servidor não tem.'}` }[how];
  }
  close() { this.hear(false); this.peers([]); }
}
