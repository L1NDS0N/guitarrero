// Envio de músicas entre as duas pessoas da sala, pelo canal "arquivos" da ligação direta (rtc.js). O Android usa este mesmo arquivo
// na página da voz. Quem recebe é quem pede, pedaço por pedaço, e cada pedaço tem a sua soma: dá para parar, cair e continuar.
// Um arquivo é "a" + SHA-256 do áudio, ou "n" + SHA-256 das notas (stamp). Nada do que chega é usado antes de conferido.
export const PIECE = 1 << 18, MAX_SIZE = 40e6;
const FRAME = 16000, HEAD = 12, NOTES = 4e6, TRIES = 4, SLOW = 100, WAIT = 15000;
const hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('');
export const sha = async b => hex(await crypto.subtle.digest('SHA-256', b));
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

/** Impressão das notas: só o que muda o jogo, na mesma escrita no Android (Block.java). */
export const stamp = c => sha(new TextEncoder().encode(JSON.stringify([c.beats, c.bars, c.notes])));

/** Notas de outra pessoa: cópia só com os campos que o jogo usa, ou null se algo não fecha com a ficha. */
export function cleanChart(o, card) {
  if (!o || typeof o !== 'object') return null;
  const up = (l, max, at = x => x) => Array.isArray(l) && l.length <= max && l.every((x, i) => int(at(x), 0, card.ms + 5000) && (!i || at(x) >= at(l[i - 1])));
  if (!up(o.beats, 9999) || !Array.isArray(o.bars) || o.bars.length > o.beats.length || !o.bars.every(b => int(b, 0, o.beats.length - 1))) return null;
  if (!Array.isArray(o.notes) || o.notes.length !== 4) return null;
  const note = n => Array.isArray(n) && n.length === 7 && int(n[1], 0, 60000) && int(n[2], 0, 9999) && [2, 4, 5, 6].every((l, i) => int(n[3 + i], 1, (1 << l) - 1));
  for (let d = 0; d < 4; d++) if (!Array.isArray(o.notes[d]) || o.notes[d].length !== card.notes[d] || !o.notes[d].every(note) || !up(o.notes[d], 9999, n => n[0])) return null;
  const chords = up(o.chords, 3000, c => c?.[0]) && o.chords.every(c => c.length === 2 && typeof c[1] === 'string' && /^(N\.C\.|[A-G][\w#+()/.-]{0,11})$/.test(c[1])) ? o.chords : [];
  const spans = (l, max = 200) => Array.isArray(l) && l.length <= max && l.every(s => Array.isArray(s) && s.length === 2 && s.every(v => int(v, 0, card.ms + 5000)));
  const moves = Array.isArray(o.moves) && o.moves.length <= 4000 && o.moves.every(m => Array.isArray(m) && m.length === 4 && int(m[0], 0, card.ms + 5000) && int(m[1], m[0], card.ms + 5000) && int(m[2], 1, 3) && int(m[3], -24, 24)) ? { moves: o.moves } : {};
  const melody = card.voz && Array.isArray(o.melody) && o.melody.length === card.voz && up(o.melody, 9999, m => m?.[0]) && o.melody.every(m => m.length === 3 && int(m[1], 1, 60000) && Number.isFinite(m[2]) && m[2] >= 0 && m[2] < 128) ? { melody: o.melody } : {};
  return { v: 1, id: card.id, beats: o.beats, bars: o.bars, solos: spans(o.solos) ? o.solos : [], ...spans(o.vocals) && { vocals: o.vocals }, ...spans(o.climax) && { climax: o.climax }, ...spans(o.voice, 3000) && { voice: o.voice }, ...Array.isArray(o.mouth) && o.mouth.length === 2 && int(o.mouth[0], -5000, 5000) && typeof o.mouth[1] === 'string' && /^\d{1,30000}$/.test(o.mouth[1]) && { mouth: o.mouth }, notes: o.notes, chords, ...moves, ...melody };
}

/**
 * Mesma música em outra gravação: quanto a daqui (b) está adiantada ou atrasada, em ms, comparando as notas do Expert; null: não casam.
 * Procura só até 3 s, que cabem na contagem da largada, e cada terço tem de casar: assim uma versão mais rápida não passa.
 */
export function align(a, b) {
  const x = a.notes[3].map(n => n[0]), y = b.notes[3].map(n => n[0]), R = 300, bins = new Float64Array(2 * R + 1);
  for (let i = 0, k = 0; i < x.length; i++) {
    while (k < y.length && y[k] < x[i] - 3000) k++;
    for (let j = k; j < y.length && y[j] <= x[i] + 3000; j++) bins[Math.round((y[j] - x[i]) / 10) + R]++;
  }
  const soft = (i, w = 3) => { let s = 0; for (let j = Math.max(0, i - w); j <= Math.min(2 * R, i + w); j++) s += bins[j]; return s; };
  let top = 0, next = 0;
  for (let i = 1; i <= 2 * R; i++) if (soft(i) > soft(top)) top = i;
  for (let i = 0; i <= 2 * R; i++) if (Math.abs(i - top) > 8) next = Math.max(next, soft(i));
  if (soft(top) < next * 1.1) return null;                    // batida repetida sem nada que diga qual é qual
  const guess = (top - R) * 10, near = t => { let lo = 0, hi = y.length; while (lo < hi) { const m = lo + hi >> 1; if (y[m] < t) lo = m + 1; else hi = m; } return [y[lo - 1], y[lo]].reduce((p, v) => v !== undefined && Math.abs(v - t) < Math.abs(p) ? v - t : p, Infinity); };
  const gaps = x.map(t => near(t + guess)), hit = gaps.filter(g => Math.abs(g) <= 45).sort((p, q) => p - q);
  for (let i = 0; i < 3; i++) { const part = gaps.slice(Math.floor(i * x.length / 3), Math.floor((i + 1) * x.length / 3)); if (part.filter(g => Math.abs(g) <= 45).length < part.length * 0.55) return null; }
  return guess + (hit.length ? hit[hit.length >> 1] : 0);
}
/** Notas deslocadas para a gravação daqui, ou null se alguma cairia antes do começo ou depois do fim dela. */
export function shift(c, off, ms) {
  const t = v => v + off;
  if (c.notes.some(d => d.length && (t(d[0][0]) < 0 || t(d.at(-1)[0]) > ms))) return null;
  const beats = c.beats.map(t), skip = beats.filter(b => b < 0).length;
  return { ...c, beats: beats.slice(skip), bars: c.bars.map(b => b - skip).filter(b => b >= 0), notes: c.notes.map(d => d.map(n => [t(n[0]), ...n.slice(1)])), solos: c.solos.map(s => s.map(v => Math.max(0, t(v)))), ...c.vocals && { vocals: c.vocals.map(s => s.map(v => Math.max(0, t(v)))) }, ...c.climax && { climax: c.climax.map(s => s.map(v => Math.max(0, t(v)))) }, ...c.voice && { voice: c.voice.map(s => s.map(v => Math.max(0, t(v)))) }, ...c.mouth && { mouth: [t(c.mouth[0]), c.mouth[1]] }, ...c.moves && { moves: c.moves.map(([a, b, how, by]) => [Math.max(0, t(a)), Math.max(0, t(b)), how, by]) }, ...c.melody && { melody: c.melody.map(([m, ...x]) => [Math.max(0, t(m)), ...x]) }, chords: c.chords.map(([m, n]) => [Math.max(0, t(m)), n]) };
}

export class Share {
  /**
   * store: size(f) e read(f, i) do que é meu; write(f, i, pedaço) e finish(f) do que chega (finish confere o arquivo inteiro e devolve
   * true ou false). on(tipo, dados): part { f, done, size }, got { f }, bad { f, text }; de quem envia, give { f, part }, em %; open {}: o canal abriu; turma { l }: marcas da outra pessoa (tell); meme { f, title }: só o nome de um arquivo do MyInstants, ainda por conferir.
   */
  constructor({ store, on }) {
    Object.assign(this, { store, on, slow: false, paused: false, ch: null, mine: new Set(), queue: [], jobs: new Map(), out: [], sums: new Map() });
    setInterval(() => this.#watch(), 1000);
  }
  /** O que a outra pessoa pode pedir daqui: só as músicas que ofereci neste bloco. */
  offer(files) { this.mine = new Set(files); this.out = this.out.filter(o => this.mine.has(o.f)); }
  /** O que falta aqui, com o tamanho da ficha, na ordem de tocar. O que já veio de cada um fica guardado. */
  want(files) {
    this.queue = files;
    for (const f of [...this.jobs.keys()]) if (!files.some(q => q.f === f)) this.jobs.delete(f);
    this.#next();
  }
  pause(on) { this.paused = on; if (on) this.#say({ k: 'stop' }); for (const j of this.jobs.values()) j.asked.clear(); this.#next(); }
  open(ch) {
    this.close();
    this.ch = ch;
    ch.binaryType = 'arraybuffer';
    ch.onmessage = e => { this.chain = (this.chain ?? Promise.resolve()).then(() => ch === this.ch && (typeof e.data === 'string' ? this.#hear(JSON.parse(e.data)) : this.#piece(e.data))).catch(x => console.warn('envio:', x.message)); };
    this.on('open', {});
    this.#next();
  }
  /** Marcas da turma (scores.js), em folhas pequenas. Versão antiga não conhece o recado e o ignora. */
  tell(sheets) { for (const l of sheets) this.#say({ k: 'turma', l }); }
  /** Meme (memes.js): só título e nome do arquivo. false: o canal não está aberto. */
  meme({ f, title }) { if (this.ch?.readyState !== 'open') return false; this.#say({ k: 'meme', f, title }); return true; }
  close() { this.ch = null; this.out = []; for (const j of this.jobs.values()) { j.asked.clear(); j.wait = 0; } }
  drop() { this.close(); this.queue = []; this.jobs.clear(); this.mine.clear(); this.sums.clear(); this.paused = this.slow = false; }
  #say(m) { if (this.ch?.readyState === 'open') this.ch.send(JSON.stringify(m)); }

  /* ------------------------------------------ quem recebe */

  #next() {
    if (this.paused || this.ch?.readyState !== 'open') return;
    const q = this.queue.find(q => !this.jobs.get(q.f)?.over);
    if (!q) return;
    let j = this.jobs.get(q.f);
    if (!j) this.jobs.set(q.f, j = { ...q, got: new Set(), asked: new Map(), parts: new Map(), bad: 0, wait: 0 });
    if (!j.sums) { if (!j.wait) { j.wait = performance.now(); this.#say({ k: 'want', f: q.f }); } return; }
    for (let i = 0; i < j.sums.length && j.asked.size < (this.slow ? 1 : 3); i++) if (!j.got.has(i) && !j.asked.has(i)) { j.asked.set(i, performance.now()); j.parts.delete(i); this.#say({ k: 'get', f: q.f, i }); }
  }
  #fail(j, text) { j.over = true; this.on('bad', { f: j.f, text }); this.#next(); }
  #watch() {                        // pedido que se perdeu numa queda, ou outra pessoa que sumiu
    const t = performance.now();
    for (const j of this.jobs.values()) {
      if (j.wait && !j.sums && t - j.wait > WAIT) j.wait = 0;
      for (const [i, at] of j.asked) if (t - at > WAIT * (this.slow ? 4 : 1)) j.asked.delete(i);
    }
    this.#next();
  }
  async #piece(b) {
    if (b.byteLength <= HEAD) return;
    const d = new DataView(b), f = [...this.jobs.values()].find(j => parseInt(j.f.slice(1, 9), 16) === d.getUint32(0)), i = d.getUint32(4), at = d.getUint32(8), data = new Uint8Array(b, HEAD);
    if (!f?.asked.has(i) || f.over) return;
    const len = Math.min(PIECE, f.size - i * PIECE);
    let p = f.parts.get(i);
    if (!p) f.parts.set(i, p = { buf: new Uint8Array(len), n: 0 });
    if (at !== p.n || at + data.length > len) { f.parts.delete(i); return; }      // fora de ordem: o prazo pede de novo
    p.buf.set(data, at); p.n += data.length;
    f.asked.set(i, performance.now());
    if (p.n < len) return;
    f.parts.delete(i); f.asked.delete(i);
    if (await sha(p.buf) !== f.sums[i]) { if (++f.bad >= TRIES) return this.#fail(f, 'O arquivo chegou com defeito.'); return this.#next(); }
    if (await this.store.write(f.f, i, p.buf.buffer) === false) return this.#fail(f, 'Não coube no aparelho.');
    f.got.add(i);
    this.on('part', { f: f.f, done: Math.min(f.size, f.got.size * PIECE), size: f.size });
    if (f.got.size < f.sums.length) return this.#next();
    if (!await this.store.finish(f.f)) return this.#fail(f, 'O arquivo não é o que foi combinado.');
    f.over = true;
    this.on('got', { f: f.f });
    this.#next();
  }

  /* ------------------------------------------ quem envia */

  async #hear(m) {
    if (!m || typeof m !== 'object') return;
    if (m.k === 'turma') return this.on('turma', { l: m.l });
    if (m.k === 'meme') return this.on('meme', { f: m.f, title: m.title });
    const f = typeof m.f === 'string' ? m.f : '';
    if (m.k === 'want') {
      if (!this.mine.has(f)) return this.#say({ k: 'no', f });
      if (!this.sums.has(f)) {
        const size = await this.store.size(f), sums = [];
        for (let i = 0; i * PIECE < size; i++) sums.push(await sha(await this.store.read(f, i)));
        this.sums.set(f, { size, sums });
      }
      return this.#say({ k: 'has', f, ...this.sums.get(f) });
    }
    if (m.k === 'get') {
      const s = this.sums.get(f);
      if (!this.mine.has(f) || !s || !int(m.i, 0, s.sums.length - 1) || this.out.length > 8) return;
      this.out.push({ f, i: m.i });
      this.on('give', { f, part: Math.floor(m.i * 100 / s.sums.length) });
      return void this.#pump();
    }
    if (m.k === 'stop') { this.out = []; return; }
    const j = this.jobs.get(f);
    if (!j || j.over || j.sums) return;
    if (m.k === 'no') return this.#fail(j, 'A outra pessoa não tem mais esta música.');
    if (m.k !== 'has') return;
    const audio = f[0] === 'a', n = Math.ceil(m.size / PIECE);
    if (!int(m.size, 1, audio ? MAX_SIZE : NOTES) || audio && m.size !== j.size || !Array.isArray(m.sums) || m.sums.length !== n || !m.sums.every(s => /^[0-9a-f]{64}$/.test(s))) return this.#fail(j, 'O arquivo não é o que foi combinado.');
    j.size = m.size; j.sums = m.sums;
    this.#next();
  }
  async #pump() {                   // durante a partida, um quadro pequeno por vez e só com a fila vazia: o placar e a voz passam na frente
    if (this.busy) return;
    this.busy = true;
    try {
      for (let ch = this.ch, o; ch && ch === this.ch && (o = this.out[0]);) {
        const data = new Uint8Array(await this.store.read(o.f, o.i)), tag = parseInt(o.f.slice(1, 9), 16);
        for (let at = 0; at < data.length && ch === this.ch && this.out[0] === o; at += FRAME) {
          while (ch.readyState === 'open' && ch.bufferedAmount > (this.slow ? 0 : 1 << 18)) await new Promise(ok => setTimeout(ok, 10));
          if (ch.readyState !== 'open') return;
          const part = data.subarray(at, at + FRAME), b = new Uint8Array(HEAD + part.length), d = new DataView(b.buffer);
          d.setUint32(0, tag); d.setUint32(4, o.i); d.setUint32(8, at); b.set(part, HEAD);
          ch.send(b);
          if (this.slow) await new Promise(ok => setTimeout(ok, SLOW));
        }
        if (this.out[0] === o) this.out.shift();
      }
    } finally { this.busy = false; }
    if (this.ch && this.out.length) this.#pump();
  }
}
