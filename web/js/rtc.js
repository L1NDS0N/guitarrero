// Ligação direta entre as duas pessoas da sala: placar e voz por WebRTC. O Android usa este mesmo arquivo dentro do
// WebView do sistema (voz.html). Quem está fora daqui só vê comandos e avisos: send(mensagem para o servidor) e on(tipo, dados).
const KBPS = 28, HANG = 350, GAP = 6, WAIT = 15000;
const WHY = {
  negado: 'O microfone foi negado. Libere nas permissões e ligue a voz de novo.', falta: 'Não achei um microfone livre neste aparelho.',
  sozinho: 'Espere a outra pessoa entrar na sala.',
};
const ASK = 'Para falar direto, a outra pessoa pode ver o endereço da sua internet.';
const MIC = clean => ({ channelCount: 1, echoCancellation: clean, noiseSuppression: clean, autoGainControl: clean });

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
    this.conf = { agreed: false, share: false, direct: false, mode: 'off', level: -45, volume: 1, muted: false, clean: true };   // mode: off, ptt, auto
    this.you = null;                // 0 ou 1; null: ninguém do outro lado
    this.gate = new Gate();
    this.link = ''; this.says = {};
  }

  /**
   * Muda ajustes. Ligar a voz (mode) é o que pede o microfone e o que aceita a ligação entre os aparelhos. Sem retransmissão, ela mostra
   * o endereço de um ao outro: na primeira vez, sem agreed, só avisa 'ask', e quem chama repete com agreed depois do sim. Na sala da Wi-Fi
   * (lan) não há o que avisar: nada sai de casa. O microfone vem antes da ligação: sem ele, o navegador esconde o endereço da rede local.
   */
  async set(o) {
    const old = this.conf, c = this.conf = { ...old, ...o };
    if (o.mode && o.mode !== 'off' && !this.ice) { c.mode = 'off'; this.#mic('sozinho'); }
    if (c.mode !== 'off' && !this.ice.turn && !this.ice.lan && !c.agreed) { c.mode = 'off'; this.on('ask', { mode: o.mode, text: ASK }); }
    c.direct = (c.mode !== 'off' || c.share) && !this.ice?.turn;            // receber ou oferecer música também aceita a ligação
    if (this.audio) { this.audio.volume = c.volume; this.audio.muted = c.muted || c.mode === 'off'; }
    if (c.mode !== 'ptt') this.pressed = false;
    this.on('conf', { mode: c.mode });
    if (c.mode === 'off') this.#micOff();
    else if (!this.mic && !this.turn || old.clean !== c.clean) await this.#micOn();
    if (this.you !== null && this.direct !== this.conf.direct && (this.mic || this.conf.mode === 'off')) { this.direct = this.conf.direct; this.#fresh(); }
    if (old.mode !== this.conf.mode && this.said) this.#hello();
  }
  #mic(why) { this.on('mic', { ok: !why, text: WHY[why] ?? '' }); }

  /** A outra pessoa chegou (0: criei a sala; 1: entrei) ou saiu (null). Com gente nova, a voz volta desligada. */
  peer(you) {
    if (you === this.you) return;
    if (this.you !== null) this.#hang();
    this.you = you;
    this.theirs = this.ice = null; this.said = false;
    this.conf.direct = this.direct = this.conf.share = false;
    this.set({ mode: 'off' });
    if (you !== null) this.#fresh(); else this.#say('link', { how: '' });
  }

  #fresh() {                        // começa do zero: endereço novo, ligação nova
    if (this.pc || this.said) this.#sig('bye');
    this.#hang();
    this.id = Math.random().toString(36).slice(2, 12);
    this.said = false; this.theirs = null;
    this.send({ t: 'ice' });
  }
  /** Com retransmissão, sempre por ela, que não mostra o endereço de ninguém; sem ela, só depois do sim. */
  get can() { return !!this.ice && (this.direct || this.ice.turn); }
  #sig(k, o = {}) { this.send({ t: 'rtc', k, id: this.id, ...o }); }
  #hello() { if (this.can) { this.said = true; this.#sig('oi', { on: this.conf.mode !== 'off' }); } }

  /** Mensagem ice ou rtc que veio do servidor. */
  async signal(m) {
    this.chain = (this.chain ?? Promise.resolve()).then(() => this.#take(m)).catch(e => this.on('log', `sinal ${m.k ?? m.t}: ${e.message}`));     // um de cada vez, na ordem
    return this.chain;
  }
  async #take(m) {
    if (this.you === null) return;
    if (m.t === 'ice') {
      this.ice = m;
      if (this.pc) return this.pc.setConfiguration(this.#rtc());
      this.#say('link', { how: this.can ? 'espera' : 'fechada' });
      return this.#hello();
    }
    if (!this.can) { if (m.k === 'oi' || m.k === 'bye') this.#say('link', { how: m.k === 'oi' && m.on ? 'convite' : 'fechada' }); return; }
    if (m.k === 'bye') { if (this.theirs?.id === m.id) { this.theirs = null; this.#hang(); this.#say('link', { how: 'espera' }); } return; }
    if (m.k === 'oi') {
      const fresh = this.theirs?.id !== m.id;
      this.theirs = { id: m.id, on: m.on };
      this.#say('other', { on: m.on });
      if (fresh) { this.#hang(); this.#hello(); if (this.you === 0) await this.#offer(); }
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
      a.autoplay = true; a.volume = this.conf.volume; a.muted = this.conf.muted || this.conf.mode === 'off';
      a.srcObject = new MediaStream([e.track]);
      a.play().catch(() => {});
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
    this.#say('hear', { on: false });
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
    await this.#track();
    this.#mic();
  }
  #fail(why) { this.set({ mode: 'off' }); this.#mic(why); }
  #micOff() {
    this.turn = null;
    clearInterval(this.ear);
    this.mic?.getTracks().forEach(t => t.stop());
    this.track?.stop();
    this.ctx?.close();
    this.mic = this.track = this.ctx = this.meter = null;
    this.gate = new Gate();
    this.sender?.replaceTrack(null).catch(() => {});
    this.#say('talk', { on: false });
  }
  async #track() {
    if (!this.sender) return;
    await this.sender.replaceTrack(this.track ?? null);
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
    const open = this.gate.step(db, this.conf.level, t), on = this.conf.mode === 'auto' ? open : !!this.pressed;
    this.track.enabled = on && !!this.theirs?.on;        // com a voz desligada do outro lado, nada é enviado
    this.#say('talk', { on });
    if (!(t - this.metered < 100)) { this.metered = t; this.on('meter', { db: Math.round(db) }); }
  }

  /* ------------------------------------------ do outro lado */

  #tick() {
    const s = this.receiver?.getSynchronizationSources?.()[0];
    const loud = !!s && !this.conf.muted && this.conf.mode !== 'off' && (s.audioLevel ?? 0) > 0.003 && performance.timeOrigin + performance.now() - s.timestamp < 250;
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
    if (this.says[t] === s || !this.says[t] && o.on === false) return;
    this.says[t] = s;
    if (t === 'link') this.on('link', { ...o, text: this.text(o) }); else this.on(t, o);
  }
  text({ how, ms, turn }) {
    if (how === 'falhou' && this.ice?.lan) return 'Esta Wi-Fi não deixou ligar a voz. A partida segue normal, sem ela.';
    return { '': 'Falta alguém na sala.', fechada: 'Voz desligada.', convite: 'A outra pessoa ligou a voz. Ligue a sua para conversar.', espera: this.conf.mode === 'off' ? 'Esperando a outra pessoa.' : 'Esperando a outra pessoa ligar a voz dela.',
      ligando: 'Ligando os dois aparelhos...', direta: `Ligação direta, ${ms} ms.`, retransmitida: `Ligação retransmitida, ${ms} ms.`, caiu: 'A ligação caiu. Tentando de novo...',
      falhou: `Não deu para ligar os dois aparelhos. O placar segue pelo servidor, sem voz.${turn ? '' : ' Algumas redes, como a de celular, pedem uma retransmissão que este servidor não tem.'}` }[how];
  }
  close() { this.peer(null); }
}
