// Plateia: assistir a uma sala em jogo e, para quem joga, ver quantos assistem e fechar. Android: Stands.java.
// Quem assiste refaz a partida dos dois pelos eventos (tape.js), WAIT ms atrás; nada daqui encosta no relógio de quem joga.
import { Tape, Feed, WAIT, touchOf } from './tape.js';
import { Play } from './game.js';
import { drawYard, front, duet } from './yard.js';
import { Duo } from './duo.js';
import { drawBoard, drawHud, resetView, setMoons, say } from './view.js';
import { phrase } from './phrases.js';
import * as snd from './sound.js';
import * as perfil from './perfil.js';
import { PARTS } from './band.js';
import { partChart } from './parts.js';

const $ = s => document.querySelector(s), points = n => n.toLocaleString('pt-BR');
const BACK = 20000, FRESH = 400, DRIFT = 250, SURE = 2500;   // ms tentando voltar; evento mais velho que isso não faz som; som fora do lugar; segundo toque para fechar
const CHEERS = [['palma', 'Palmas'], ['assobio', 'Assobio'], ['fogo', 'Fogo']], CALM = 1500, SHOWN = 2200;      // reações, na ordem de server/crowd.js; ms entre duas da mesma pessoa; ms na tela
/** A reação que mais veio: "Palmas" ou "Palmas ×3". */
export const cheered = n => { const i = n.indexOf(Math.max(...n)); return CHEERS[i][1] + (n[i] > 1 ? ` ×${n[i]}` : ''); };
const OUT = { fechada: 'Quem está tocando fechou a plateia.', fim: 'A sala acabou.' };

export class Stands {
  /** o: { net, cat, opt, block, touch, still, load(música), chart(), beat(tempo), chords(), show(tela), screen(), playing() estou numa partida de sala?, out(texto) } */
  constructor(o) {
    Object.assign(this, o, { code: null, seat: null, round: null, run: null, eye: 0, want: false, has: null, over: null, lostAt: 0, n: 0, cheer: '', cheerAt: -1e9, sentAt: -1e9, open: true, mine: true, key: null, tape: null, near: false });
    $('#assistir').onclick = () => {
      const code = $('#codigo').value.trim().toUpperCase();
      if (!/^[A-Z]{4}$/.test(code)) return this.out('Escreva as quatro letras da sala para assistir.');
      snd.wake();
      this.enter({ room: code });
    };
    document.querySelectorAll('[data-torcida]').forEach(b => { b.onclick = () => this.#send(b.dataset.torcida); });
    $('#plateia-ver').onclick = () => { snd.wake(); this.want = true; this.#begin(); };
    $('#plateia-sair').onclick = $('#palco-sair').onclick = () => this.leave();
    [0, 1].forEach(i => { $(`#palco-${i}`).onclick = () => this.look(i); });
    $('#sala-plateia').onclick = () => this.net.send({ t: 'stands', on: !this.mine });
    $('#publico').onclick = () => {                         // no meio da música: dois toques, para o dedo solto não fechar
      $('#publico').blur();
      if (performance.now() - (this.sure ?? -1e9) < SURE) this.net.send({ t: 'stands', on: false });
      this.sure = performance.now(); this.#count();
      setTimeout(() => this.#count(), SURE + 50);
    };
  }

  /* ------------------------------------------------ quem joga */

  /** Começou a música: anota os eventos. Sem plateia, e sem a outra pessoa querendo ver (near), nada é mandado. */
  start(play, off, touch) { play.tape = this.tape = new Tape(off, touch); this.tape.back(this.n > 0, 0, this.near); }
  step(t, play) { const m = play.tape?.step(t, play); if (m) this.net.send(m); }
  end(play) { for (const m of play.tape?.end(play) ?? []) this.net.send(m); }
  #count() {
    const b = $('#sala-plateia'), g = $('#publico'), who = performance.now() - this.cheerAt < SHOWN && this.cheer || `${this.n} assistindo`;
    b.hidden = this.key === null || !this.told || this.big;             // servidor antigo não tem plateia
    b.textContent = this.n ? who : `Plateia ${this.open ? 'aberta' : 'fechada'}`;
    b.title = this.mine && !this.open ? 'A outra pessoa fechou, ou ainda não atualizou o jogo' : this.mine ? this.public ? 'Qualquer pessoa pode assistir, pela lista de salas. Toque para fechar' : 'Quem tem o código pode assistir. Toque para fechar' : 'Toque para abrir';
    g.hidden = this.screen() !== 'jogo' || !this.n || !this.playing();      // saí da sala: n fica com o que ela disse por último
    g.textContent = performance.now() - (this.sure ?? -1e9) < SURE ? 'Tocar de novo fecha a plateia' : who;
  }
  /** Mudou a tela. */
  shown() { this.#count(); }

  /* ------------------------------------------------ recados do servidor */

  /** true: era daqui. */
  hear(t, m) {
    if (t === 'room') { this.big = m.size > 2; this.public = m.open === true; }      // sala grande não tem plateia
    if (t === 'room' && m.room + m.key !== this.key) { this.key = m.room + m.key; this.told = this.near = false; this.n = 0; this.open = this.mine = true; this.net.send({ t: 'stands', on: true }); }      // é assim que a sala sabe que este jogo tem plateia
    if (t === 'room') this.#count();
    if (t === 'stands') { this.told = true; this.n = m.n; this.open = m.open; this.mine = m.on; this.near = !!m.view; this.tape?.back(m.n > 0, m.next, this.near); this.#count(); return true; }
    if (t === 'cheer') { this.#cheers(m.n); return true; }
    if (!this.code) { if (t === 'seat') this.net.send({ t: 'leave' }); return ['seat', 'tape', 'final', 'out'].includes(t); }      // desisti antes de a resposta chegar
    if (t === 'seat' && !this.seat && !$('#online').open) this.leave();      // a pessoa fechou a janela das salas, e o aviso disso ainda não chegou
    else if (t === 'seat') this.#seat(m);
    else if (t === 'tape') { const r = this.round; if (r?.at === m.at && r.feeds[m.who]) { r.k[m.who] = m.k; if (!r.feeds[m.who].push(m.n, m.e)) this.#again(); } }
    else if (t === 'final') { const r = this.round; setTimeout(() => this.round === r && this.code && this.#final(m), WAIT); }      // aqui a música ainda não acabou
    else if (t === 'out') this.leave(OUT[m.why] ?? OUT.fim);
    else if (t === 'err') { this.leave(m.text); }
    else if (t === 'lost') {
      this.lostAt ||= Date.now();
      if (Date.now() - this.lostAt > BACK) this.leave('Sem conexão com o servidor. Tente de novo.'); else setTimeout(() => this.#again(), 1200);
    } else return t !== 'open';
    return true;
  }
  #again() { if (this.code) this.net.ask({ t: 'watch', ...this.code }); }
  /** Reações que a sala juntou: no aviso de quem joga e nos botões de quem assiste. */
  #cheers(n) {
    if (this.code) return document.querySelectorAll('[data-torcida]').forEach(b => {
      const i = CHEERS.findIndex(c => c[0] === b.dataset.torcida);
      if (!n[i]) return;
      b.textContent = `${CHEERS[i][1]} ×${n[i]}`;
      clearTimeout(b.back); b.back = setTimeout(() => { b.textContent = CHEERS[i][1]; }, SHOWN);
    });
    this.cheer = cheered(n); this.cheerAt = performance.now(); this.#count();
    setTimeout(() => this.#count(), SHOWN + 50);
  }
  #send(k) {
    if (performance.now() - this.sentAt < CALM) return;
    this.sentAt = performance.now();
    this.net.send({ t: 'cheer', k });
  }

  /* ------------------------------------------------ quem assiste */

  /** code: { room: as quatro letras } ou, da lista de salas, { id }. */
  enter(code) {
    this.code = code; this.want = false; this.lostAt = 0;
    this.out('Procurando a sala... Se o servidor estava dormindo, leva até um minuto.', true);
    this.#again();
    clearInterval(this.beatId);
    this.beatId = setInterval(() => this.net.ping(), 4000);          // o relógio segue sendo conferido
  }
  leave(text = '') {
    clearInterval(this.beatId);
    const inside = !!this.seat;
    this.code = this.seat = this.round = this.over = this.has = null; this.want = false;
    this.#halt();
    this.net.send({ t: 'leave' });
    if (inside) this.quit();
    this.out(text);
    if (inside && text) this.ask();
  }
  #halt() { if (this.run) { this.run = null; snd.stop(); } }

  async #seat(m) {
    const first = !this.seat;
    this.seat = m; this.lostAt = 0;
    if (m.phase === 'tocando' && this.round?.at !== m.at) {
      this.round = { ...m, feeds: m.players.map(() => new Feed()), k: m.players.map(() => 0) };
      this.over = null;
      this.#halt();
    }
    $('#torcida').toggleAttribute('data-torce', !!m.cheer);      // sala ou servidor antigo não sabe das reações
    if (first) { this.out(''); $('#online').close(); this.show('plateia'); }
    if (this.has?.id !== m.song.id) {                       // tem a música aqui? A do Estúdio é conferida pela soma do arquivo e das notas
      const has = this.has = { id: m.song.id, song: this.cat.songs.find(s => !s.own && s.id === m.song.id) };
      if (!has.song && m.song.file) { has.wait = true; has.song = await this.block.find(m.song); has.wait = false; }
      if (this.has !== has) return;
      if (!has.song) this.want = false;
    }
    this.draw();
    if (this.want && this.screen() === 'plateia') this.#begin();
  }
  /** Já sei a hora da sala? Depois de uma queda, só quando ela responde. */
  get ready() { return this.net.clock.rtt < Infinity; }
  /** Tempo da música para quem assiste. */
  #clock(r = this.round) { return this.net.now() - r.at - WAIT; }

  async #begin() {
    const r = this.round, { song } = this.has ?? {};
    if (!r || !song || this.seat.phase !== 'tocando' || this.run || this.busy) return this.draw();
    if (!this.ready) return void setTimeout(() => this.want && this.#begin(), 300);
    this.busy = true;
    const ok = await this.load(song).finally(() => { this.busy = false; });
    if (!ok) this.want = false;
    if (!ok || !this.code) return;
    if (this.round !== r || this.over) return this.show('plateia');       // acabou enquanto carregava
    const chart = this.chart();
    this.run = { r, chart, len: song.length_ms, plays: [], used: [], at: -1e9 };
    chart.beatI = 0;
    setMoons(null); this.chords(); resetView();
    snd.ambience(false);
    this.#sound();
    this.look(this.eye);
    this.show('assistindo');
  }
  #sound() { const wait = -this.#clock() - snd.latency(); snd.start(Math.max(0, 80 - wait), wait); }
  /** A partida da pessoa i; refeita do começo se a tela dela muda as notas. */
  #play(i) {
    const { r, chart, plays, used } = this.run, k = r.k[i];
    if (plays[i] && used[i] === k) return plays[i];
    used[i] = k; r.feeds[i].i = 0;
    return plays[i] = new Play(this.has.song.own ? chart : partChart(chart, r.players[i].part), r.players[i].diff, r.lanes, { mode: r.mode, touch: touchOf(k), on: (ev, x) => {
      if (i !== this.eye || this.run.now - plays[i].now > FRESH) return;      // da outra pessoa, ou de antes de eu chegar
      if (ev === 'miss') snd.miss(); else if (ev === 'snap') snd.snap(); else if (ev === 'hit') snd.unduck(); else if (ev === 'star') snd.star();
      else if (ev === 'msg') say(x, performance.now()); else if (ev === 'phrase') say(phrase(x), performance.now());
    } });
  }
  look(i) {
    if (!this.round?.players[i]) i = 0;
    this.eye = i; resetView(); snd.unduck();
    const l = this.round?.players;
    this.duo = l?.length === 2 ? new Duo(l.map((p, k) => ({ name: perfil.shown(l, k), part: p.part })), i, this.round.mode) : null;
    [0, 1].forEach(k => {
      const b = $(`#palco-${k}`), p = this.round?.players[k];
      b.hidden = !p;
      if (!p) return;
      const name = perfil.shown(this.round.players, k);
      b.replaceChildren(perfil.wear(document.createElement('span'), p.pic), name);
      b.setAttribute('aria-pressed', k === i); b.setAttribute('aria-label', `Ver ${name}`);
    });
  }

  /** Um quadro da esteira de quem toca. */
  frame(c, t, speed) {
    const { run } = this, { r, chart } = run;
    let now = this.#clock(r);
    if (snd.running()) {                                    // o som manda, e o relógio da sala confere
      const at = snd.position();
      if (this.ready && Math.abs(at - now) > DRIFT && t - run.at > 2000) { run.at = t; this.#sound(); } else now = at;
    }
    now -= this.opt.offset;
    run.now = now;
    const plays = r.players.map((_, i) => this.#play(i));
    plays.forEach((p, i) => r.feeds[i].step(p, now));
    const p = plays[this.eye], k = 1 - this.eye, q = plays[k], who = r.players[k], beat = this.beat(now), calm = this.opt.calm;
    snd.wide(p.spOn && this.opt.wide);
    if (this.duo) { this.duo.play(0, p, t); this.duo.play(1, q, t); this.duo.step(t, duet, this.seat.players[k]?.online); } else front(this.has.song.own ? this.has.song.part : r.players[this.eye].part, calm);
    drawYard(c, t, { ...this.acts(now), mult: Math.min(4, p.level + 1), star: p.spOn, scared: p.rock < 333 });
    drawBoard(c, p, chart, now, speed);
    drawHud(c, p, now, run.len, null, q && { name: perfil.shown(r.players, k), pic: who.pic, online: this.seat.players[k]?.online ?? true, score: q.score, mult: q.mult, combo: q.combo, rock: q.rock }, { calm, fall: 1, open: 1, words: true, duo: this.duo });
  }

  #final(m) {
    this.over = m;
    if (this.run) { this.run.now = 1e9; this.run.plays.forEach((p, i) => this.round.feeds[i].step(p, 1e9)); }      // o que faltava, se o som daqui vinha uns milissegundos atrás
    this.#halt();
    this.draw();
    if (this.screen() === 'assistindo') { snd.ambience(true); this.show('plateia'); }
  }
  /** A folha: quem toca, a música, se dá para ver tudo ou só o placar, e o resultado. */
  draw() {
    const s = this.seat;
    if (!s) return;
    const o = this.over, r = this.round, players = o?.players ?? s.players, on = s.phase === 'tocando' && !o, { song, wait } = this.has ?? {}, name = song?.title ?? s.song.title ?? 'Música nova: atualize o jogo';
    $('#plateia-gente').replaceChildren(...players.map((p, i) => {
      const li = document.createElement('li'), what = document.createElement('span'), mark = document.createElement('b');
      what.textContent = perfil.shown(players, i) + (o ? (o.win === i ? ', venceu' : '') + (p.left ? ', saiu' : p.failed ? ', apagou' : p.pct === null ? '' : `, ${p.pct}%`) : p.online ? `, ${(p.part ?? 'guitarra') === 'guitarra' ? '' : `${PARTS[p.part]}, `}${this.cat.difficulties[p.diff]}` : ', caiu, esperando voltar');
      mark.textContent = o ? points(p.score) : '';
      li.append(perfil.wear(document.createElement('span'), p.pic), what, mark);
      return li;
    }));
    $('#plateia-musica').textContent = `${name}. ${s.mode === 'dupla' ? 'Dupla' : 'Duelo'}, ${s.lanes} cordas.`;
    $('#plateia-estado').textContent = o ? 'Acabou. Esperando a próxima música.' : on ? 'Tocando agora.' : 'Ainda não começou. Esperando os dois.';
    $('#plateia-aviso').textContent = wait ? 'Conferindo se você tem esta música...' : song ? 'Você tem esta música: vê as notas e ouve o som daqui, cerca de 2 segundos depois.' : 'Você não tem esta música neste aparelho: dá para ver só o placar, sem as notas e sem som.';
    $('#plateia-ver').hidden = !song; $('#plateia-ver').disabled = s.phase !== 'tocando' || !r;
    $('#plateia-torcida').hidden = !s.cheer;
    this.last = 0;
  }
  /** Com a folha aberta: o placar ao vivo. */
  tick(t) {
    const r = this.round;
    if (!r || !this.ready || this.over || this.seat?.phase !== 'tocando' || t - (this.last ?? 0) < 250) return;
    this.last = t;
    const now = this.#clock(r);
    document.querySelectorAll('#plateia-gente b').forEach((b, i) => { const f = r.feeds[i]?.sum(now); if (f) b.textContent = `${points(f.score)}${f.combo > 9 ? `, ${f.combo} seguidas` : ''}`; });
  }
}
