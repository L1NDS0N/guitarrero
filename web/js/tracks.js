// As outras faixas do editor: acordes, letra e batidas. Botões, perguntas e desenho; as contas são de track.js e desk.js. No Android, Tracks.java.
//   Na letra e no andamento, a pessoa marca com a música tocando: busy 1, cada toque é o começo de um verso; busy 2, cada toque é uma batida.
import { chordColor, guesses, KINDS, NOTES } from './chords.js';
import { apart } from './lyrics.js';
import { chordAt, chordNear, pace, verseNext } from './track.js';
import { RES, tickAt, timeAt } from './transcribe.js';

export const SUBJECTS = [['Notas', 'as cinco cordas'], ['Acordes', 'o nome e a hora de cada um'], ['Letra', 'os versos e a hora de cada um'], ['Batidas', 'o andamento e o compasso']];
const TIPS = ['', 'Toque onde o acorde entra e use Pôr aqui. O começo do escolhido você arrasta.', 'Trazer cola, abre ou procura a letra. Depois, Marcar põe cada verso na hora.', 'Toque numa batida. Compasso aqui diz onde ele começa.'];
const FIRST = ['C', 'G', 'D', 'A', 'E', 'Am', 'Em'], MOST = 200e3;
const el = (tag, text = '') => { const e = document.createElement(tag); e.textContent = text; return e; };
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export class Tracks {
  busy = 0; #taps = []; #over = false; #b = {}; #rows = [];
  /** ed: o editor (desk, at, w, h, x(), now()); on: ask, edit, halt, say, play, go(ms), song(), lead(), lrc(). */
  constructor(ed, on) { this.ed = ed; this.on = on; }

  /* ------------------------------------------------ botões */

  build(b, row) {
    const add = (mode, ...l) => { const r = row(...l.map(([key, text, label, go]) => (this.#b[key] = b(key, text, label, go)))); r.hidden = true; this.#rows[mode] = r; return r; }, edit = go => () => this.on.edit(go);
    return [
      add(1, ['chord', 'Trocar', 'Trocar o acorde escolhido (Enter)', () => this.#chord(false)], ['chordNew', 'Pôr aqui', 'Pôr um acorde no lugar escolhido (N)', () => this.#chord(true)], ['chordOff', 'Tirar', 'Tirar o acorde escolhido (Delete)', edit(d => d.remove())],
        ['chordLeft', '‹ Mover', 'O acorde entra antes (Shift e seta)', edit(d => d.push(-1))], ['chordRight', 'Mover ›', 'O acorde entra depois (Shift e seta)', edit(d => d.push(1))]),
      add(2, ['mark', 'Marcar', 'Marcar os versos com a música tocando (M)', () => this.mark()], ['verse', 'Texto', 'Mudar as palavras do verso escolhido (Enter)', () => this.#verse(false)], ['verseNew', 'Pôr verso', 'Pôr um verso no lugar escolhido (N)', () => this.#verse(true)],
        ['verseOff', 'Tirar', 'Tirar o verso escolhido (Delete)', edit(d => d.remove())], ['verseLeft', '‹ Mover', 'O verso começa antes (Shift e seta)', edit(d => d.push(-1))], ['verseRight', 'Mover ›', 'O verso começa depois (Shift e seta)', edit(d => d.push(1))], ['words', 'Trazer', 'Trazer a letra: colar, abrir um arquivo, procurar na internet (L)', () => this.#words()]),
      add(3, ['barHere', 'Compasso aqui', 'O compasso começa na batida escolhida (Enter)', edit(d => d.meter())], ['per', '', 'Quantas batidas tem o compasso (N)', () => this.#per()], ['beatLeft', '‹ Esta', 'Esta batida vem antes (Shift e seta)', edit(d => d.push(-1))], ['beatRight', 'Esta ›', 'Esta batida vem depois (Shift e seta)', edit(d => d.push(1))],
        ['allLeft', '‹ Todas', 'Todas as batidas vêm antes, e as notas junto (tecla menos)', edit(d => d.shift(-1))], ['allRight', 'Todas ›', 'Todas as batidas vêm depois, e as notas junto (tecla mais)', edit(d => d.shift(1))], ['pace', 'Andamento', 'Andamento: bater, dobrar ou cortar ao meio (M)', () => this.#pace()])];
  }
  /** Botões conforme o que está escolhido. */
  draw(desk) {
    const b = this.#b, mode = desk?.mode ?? 0, k = mode ? desk.item : -1;
    this.#rows.forEach((r, i) => { r.hidden = i !== mode; });
    if (!mode) return;
    for (const n of ['chord', 'chordOff', 'chordLeft', 'chordRight', 'verse', 'verseOff', 'verseLeft', 'verseRight']) b[n].disabled = k < 0;
    b.mark.textContent = this.busy === 1 ? 'Parar' : 'Marcar'; b.mark.disabled = !desk.doc.lyrics?.length;
    b.pace.textContent = this.busy === 2 ? 'Parar' : 'Andamento';
    b.per.textContent = mode === 3 ? `Por compasso: ${desk.per}` : '';
  }
  /** O que está escolhido, por escrito. */
  where(desk) {
    const { doc, item: k } = desk, bar = ms => Math.max(1, doc.bars.filter(b => b * RES <= tickAt(doc.beats, ms) + 1).length);
    if (this.busy === 2) return this.#taps.length < 4 ? 'Bata junto com a música. O primeiro toque é o 1 do compasso.' : `${this.#taps.length} batidas. Parar acaba.`;
    if (this.busy) return '';
    if (desk.mode === 1 && k >= 0) return `Compasso ${bar(doc.chords[k][0])}: ${doc.chords[k][1]}`;
    if (desk.mode === 2 && k >= 0) return `Verso ${k + 1} de ${doc.lyrics.length}, compasso ${bar(doc.lyrics[k][0])}`;
    if (desk.mode === 3) { const one = doc.bars.filter(b => b <= k).pop() ?? 0; return `Compasso ${bar(doc.beats[k])}, batida ${k - one + 1}`; }
    return TIPS[desk.mode];
  }

  /* ------------------------------------------------ marcar com a música tocando */

  mark() {
    const { desk } = this.ed, l = desk.doc.lyrics;
    if (this.busy) return this.on.play();
    if (!l?.length) return this.on.say('Ponha a letra antes, no botão Trazer.');
    const k = Math.min(verseNext(desk.doc, desk.ms), l.length - 1);
    this.on.halt(); this.on.go(k ? l[k - 1][0] : 0);                         // um verso antes, para a pessoa pegar o tempo
    [desk.ms] = l[k];
    this.#start(1);
  }
  #start(busy) { this.on.halt(); this.#taps = []; this.#over = false; this.on.play(); this.busy = busy; this.on.say(); }
  /** Um toque com a música tocando. */
  tap() {
    const ms = this.ed.now();
    if (this.busy === 2) { if (ms !== this.#taps.at(-1)) this.#taps.push(ms); return this.on.say(); }
    const left = this.ed.desk.mark(ms);
    if (!left) { this.on.halt(); this.on.say('Letra marcada até o fim. Toque para conferir.'); } else this.on.say();
  }
  /** O som parou, por qualquer motivo. */
  idle() { this.#over = this.busy === 2; this.busy = 0; }
  /** A pessoa parou, ou a música acabou: o que fazer com as batidas dadas. */
  over() {
    if (!this.#over) return;
    this.#over = false;
    const taps = this.#taps, p = pace(taps), set = all => () => this.on.edit(d => d.tempo(taps, all));
    if (!p) return this.on.say('Bata pelo menos quatro vezes, junto com a música.');
    this.on.ask('Andamento', `Você bateu ${Math.round(60000 / p.step)} por minuto. As notas continuam onde estão.`, [['A música toda', set(true), true], ['Só neste trecho', set(false)], ['Deixar como estava']]);
  }

  /* ------------------------------------------------ perguntas */

  /** Enter, ou A no controle. */
  enter() { const { desk } = this.ed; if (desk.mode === 3) this.on.edit(d => d.meter()); else if (desk.mode === 1) this.#chord(desk.item < 0 || desk.doc.chords[desk.item][0] !== desk.ms); else this.#verse(desk.item < 0); }
  extra(key) { const { mode } = this.ed.desk; if (key === 'n') (mode === 1 ? () => this.#chord(true) : mode === 2 ? () => this.#verse(true) : () => this.#per())(); else if (key === 'm') { if (mode === 2) this.mark(); else if (mode === 3) this.#pace(); } else if (mode === 2) this.#words(); }
  #chord(fresh) {
    this.on.halt();
    const { desk } = this.ed, l = desk.doc.chords, k = fresh ? chordNear(desk.doc, desk.ms) : desk.item, i = Math.max(0, k < 0 ? chordAt(l, desk.ms) : k), set = n => () => this.on.edit(d => d.chord(n, fresh));
    const names = l.length ? guesses(l, i) : FIRST, more = el('select');
    more.setAttribute('aria-label', 'Outro acorde');
    more.replaceChildren(new Option('Outro acorde...', ''), ...NOTES.flatMap(n => KINDS.map(t => new Option(n + t))));
    more.onchange = () => { more.closest('dialog').close(); set(more.value)(); };
    this.on.ask(k < 0 ? 'Que acorde entra aqui?' : `Trocar ${l[k][1]} por`, '', names.map(n => [n, set(n)]), more);
  }
  #verse(fresh) {
    this.on.halt();
    const { desk } = this.ed, k = desk.item, box = el('input');
    if (!fresh && k < 0) return;
    Object.assign(box, { maxLength: 200, value: fresh ? '' : desk.doc.lyrics[k][2] });
    box.setAttribute('aria-label', 'Palavras do verso');
    const set = () => { let did; this.on.edit(d => (did = d.verse(box.value, fresh))); if (!did && fresh && box.value.trim()) this.on.say('Já começa um verso aqui. Escolha outro lugar.'); };
    box.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); box.closest('dialog').close(); set(); } };
    this.on.ask(fresh ? 'Verso novo' : `Verso ${k + 1}`, '', [['Pronto', set, true], ['Voltar']], box);
  }
  #words() {
    this.on.halt();
    const { desk } = this.ed, k = desk.item, n = desk.doc.lyrics?.length;
    this.on.ask('Letra', n ? 'A que vier de fora entra no lugar desta. Desfazer volta.' : '', [
      ['Colar o texto', () => this.#paste(), !n, { note: 'um verso por linha' }],
      ['Abrir um arquivo', () => this.#file(), false, { note: '.lrc ou .txt' }],
      ['Procurar na internet', () => this.#find(), false, { note: 'pelo artista e pelo nome' }],
      ['A letra toda junto', () => this.on.edit(d => { if (!d.align(Math.round(timeAt(d.doc.beats, this.ed.at)))) this.on.say('A letra não cabe na música assim.'); }), false, { off: k < 0, note: k < 0 ? 'escolha um verso antes' : `verso ${k + 1} começa no risco` }],
      ['Tirar a letra', () => this.on.edit(d => d.mute()), false, { off: desk.doc.lyrics?.length === 0 }]]);
  }
  #paste() {
    const box = el('textarea');
    Object.assign(box, { rows: 7, maxLength: MOST }); box.setAttribute('aria-label', 'Letra, um verso por linha');
    this.on.ask('Colar a letra', '', [['Pronto', () => this.bring(box.value), true], ['Voltar']], box);
  }
  #file() {
    const f = el('input');
    Object.assign(f, { type: 'file', accept: '.lrc,.txt,text/plain' });
    f.onchange = async () => { const { desk } = this.ed, file = f.files[0]; if (!file) return; const text = file.size > MOST ? '' : decode(await file.arrayBuffer().catch(() => new ArrayBuffer(0))); if (desk && desk === this.ed.desk) this.bring(text); };
    f.click();
  }
  async #find() {
    const { desk } = this.ed, song = this.on.song();
    if (!song.artist || !song.title) return this.on.say('Escreva antes o artista e o nome, em Minhas Músicas.');
    this.on.say('Procurando a letra...');
    let l;
    try { l = await this.on.lrc(song); } catch { l = null; }
    if (desk !== this.ed.desk || document.querySelector('dialog[open]')) return;       // saiu do editor, ou foi fazer outra coisa, enquanto isso
    if (!l?.length) return this.on.say(l ? 'Não achei letra para esta música.' : 'Não consegui procurar. Confira a internet.');
    this.on.say('');
    this.on.ask('Letras achadas', 'A escolhida toca um trecho, para conferir.', l.map((x, i) => [`${x.synced ? 'Com os tempos' : 'Só o texto'}, ${apart(x.off)}`, () => this.#hear(x), !i, { note: x.first.slice(0, 60) }]));
  }
  // Põe a letra e toca a partir de pouco antes do primeiro verso, para se ver se ela cai no lugar
  #hear(x) {
    const { desk } = this.ed, { doc } = desk;
    this.bring(x.text);
    if (!x.synced || desk.doc === doc) return;
    this.on.go(Math.max(0, desk.doc.lyrics[0][0] - 1500)); this.on.play();
    this.on.say('Está no lugar? Se não, Desfazer e escolha outra.');
  }
  bring(text) {
    let n = 0;
    this.on.edit(d => { n = d.bring(text, this.on.lead()); return n; });
    this.on.say(!n ? 'Não achei versos novos aí.' : n > 0 ? `${count(n, 'verso', 'versos')}, com os tempos. Toque para conferir.` : `${count(-n, 'verso', 'versos')}. Use Marcar e toque quando cada um começar.`);
  }
  #per() { this.on.halt(); const { desk } = this.ed; this.on.ask('Batidas por compasso', 'Do compasso escolhido em diante.', [2, 3, 4, 5, 6, 7].map(n => [String(n), () => this.on.edit(d => d.meter(n)), false, { now: n === desk.per }])); }
  #pace() {
    if (this.busy) return this.on.play();
    this.on.halt();
    const { desk } = this.ed, b = desk.doc.beats, i = Math.min(Math.max(0, desk.item - 4), Math.max(0, b.length - 9)), j = Math.min(b.length - 1, i + 8), may = (go, no) => () => { let did; this.on.edit(d => (did = go(d))); if (!did) this.on.say(no); };
    this.on.ask('Andamento', `Aqui, ${Math.round(60000 * (j - i) / (b[j] - b[i]))} por minuto. As notas continuam onde estão.`, [
      ['Bater com a música', () => this.#start(2), true, { note: 'a partir do risco' }],
      ['O dobro', may(d => d.twice(), 'As batidas já são rápidas demais para dobrar.'), false, { note: 'uma batida a mais entre duas' }],
      ['A metade', may(d => d.half(), 'As batidas já são lentas demais para cortar.'), false, { note: 'uma sim, outra não' }]]);
  }

  /* ------------------------------------------------ desenho */

  paint(c, RULER, H, colors) {
    const { ed } = this, { desk, w } = ed, { doc } = desk.shown, at = ms => ed.x(tickAt(doc.beats, ms)), y = RULER + H * 0.06, h = H * 0.54, k = desk.item, end = at(doc.beats[doc.beats.length - 1]);
    this.#mini(c, doc.notes[desk.d], RULER + H * 0.8, H * 0.19, colors);
    c.textBaseline = 'middle';
    if (desk.mode === 3) this.#beats(c, doc, k, RULER, H); else {
      const list = desk.mode === 1 ? doc.chords.map(([a, n], i) => [a, at(a), i + 1 < doc.chords.length ? at(doc.chords[i + 1][0]) : end, n]) : (doc.lyrics ?? []).map(([a, b, s]) => [a, at(a), Math.min(end, at(b)), s]);
      list.forEach(([, a, b, s], i) => {
        if (b < 0 || a > w) return;
        c.save();
        c.beginPath(); c.rect(a + 1, y, Math.max(2, b - a - 2), h); c.clip();
        c.fillStyle = desk.mode === 1 ? `rgb(${chordColor(s)})` : i % 2 ? '#d9bf92' : '#f3deab'; c.fillRect(a, y, b - a, h);
        c.fillStyle = '#1c110d';
        const left = Math.max(a, 0) + 9, room = b - left - 6;
        if (desk.mode === 1) { c.font = `${Math.min(30, h * 0.42)}px "Germania One", Georgia, serif`; c.fillText(s, left, y + h / 2); } else {
          c.font = '15px Georgia, serif';
          const lines = wrap(c, s, room, Math.floor(h / 18));
          lines.forEach((t, n) => c.fillText(t, left, y + h / 2 + (n - (lines.length - 1) / 2) * 18));
        }
        if (i === k) { c.strokeStyle = '#ffe9c0'; c.lineWidth = 8; c.strokeRect(a + 1, y, Math.max(2, b - a - 2), h); c.strokeStyle = '#a32a16'; c.lineWidth = 4; c.strokeRect(a + 1, y, Math.max(2, b - a - 2), h); }
        c.restore();
      });
      if (k >= 0) handle(c, list[k][1], y + h, H * 0.11);
      const ms = desk.shown.ms ?? desk.ms;
      if (k < 0 || list[k][0] !== ms) { const x = at(ms); c.strokeStyle = '#ffe9c0'; c.lineWidth = 2; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(x, RULER); c.lineTo(x, RULER + H * 0.76); c.stroke(); c.setLineDash([]); }
    }
    if (this.busy) this.#big(c, RULER, H);
  }
  #beats(c, doc, k, RULER, H) {
    const { ed } = this, bars = new Set(doc.bars);
    let n = 0;
    c.textAlign = 'center';
    for (let i = 0; i < doc.beats.length; i++) {
      n = bars.has(i) ? 1 : n + 1;
      const x = ed.x(i * RES);
      if (x < -30) continue;
      if (x > ed.w + 30) break;
      if (i === k) { c.fillStyle = '#a32a16'; c.beginPath(); c.arc(x, RULER + H * 0.32, 21, 0, 7); c.fill(); }
      c.font = `${n === 1 ? 30 : 21}px "Germania One", Georgia, serif`;
      c.fillStyle = i === k || n === 1 ? '#ffe9c0' : 'rgba(255,233,192,.7)'; c.strokeStyle = '#1c110d'; c.lineWidth = 5;
      if (i !== k) c.strokeText(n, x, RULER + H * 0.32);
      c.fillText(n, x, RULER + H * 0.32);
    }
    c.textAlign = 'left';
    handle(c, ed.x(k * RES), RULER + H * 0.6, H * 0.11);
  }
  // As notas, miúdas, só para se achar
  #mini(c, l, y, h, colors) {
    const { ed } = this, s = h / 5;
    for (const n of l) {
      const x = ed.x(n[0]);
      if (x > ed.w) break;
      if (ed.x(n[0] + n[1]) < 0) continue;
      for (let i = 0; i < 5; i++) if (n[2] >> i & 1) { c.fillStyle = `rgb(${colors[i]})`; c.fillRect(x - 3, y + i * s, Math.max(6, ed.x(n[0] + n[1]) - x), s - 1); }
    }
  }
  // Marcando: o que tocar agora, grande, por cima das notas miúdas
  #big(c, RULER, H) {
    const { desk, w } = this.ed, l = desk.doc.lyrics ?? [], k = Math.min(l.length - 1, verseNext(desk.doc, desk.ms)), y = RULER + H * 0.62;
    c.fillStyle = 'rgba(20,10,7,.92)'; c.fillRect(0, y, w, H * 0.38);
    c.textAlign = 'center'; c.fillStyle = '#ff9a3c'; c.font = '14px Georgia, serif';
    if (this.busy === 2) { c.fillStyle = '#ffe9c0'; c.font = '24px "Germania One", Georgia, serif'; c.fillText(this.#taps.length ? String(this.#taps.length) : 'Toque aqui em cada batida', w / 2, y + H * 0.19); } else {
      c.fillText('Toque aqui quando começar:', w / 2, y + H * 0.08);
      c.fillStyle = '#ffe9c0'; c.font = '21px Georgia, serif'; c.fillText(wrap(c, l[k][2], w - 30, 1)[0], w / 2, y + H * 0.2);
      if (l[k + 1]) { c.fillStyle = 'rgba(255,233,192,.6)'; c.font = '14px Georgia, serif'; c.fillText(wrap(c, l[k + 1][2], w - 30, 1)[0], w / 2, y + H * 0.31); }
    }
    c.textAlign = 'left';
  }
}

/** Texto de um arquivo: UTF-8 ou, dos programas antigos, Windows-1252. */
export function decode(buf) { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); } }
function wrap(c, text, room, most) {
  const out = [''];
  for (const word of text.split(' ')) { const last = out.at(-1), next = last ? `${last} ${word}` : word; if (last && c.measureText(next).width > room) out.push(word); else out[out.length - 1] = next; }
  if (out.length > most) { out.length = Math.max(1, most); out[out.length - 1] += '...'; }
  return out;
}
// Onde o dedo pega para arrastar
function handle(c, x, y, len) {
  c.fillStyle = '#ffe9c0'; c.fillRect(x - 1, y, 2, len);
  c.beginPath(); c.arc(x, y + len, 11, 0, 7); c.fill();
  c.fillStyle = '#2a1510'; c.beginPath();
  for (const s of [-1, 1]) { c.moveTo(x + s * 8, y + len); c.lineTo(x + s * 2, y + len - 5); c.lineTo(x + s * 2, y + len + 5); }
  c.fill();
}
