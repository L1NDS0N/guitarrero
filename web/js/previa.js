// A prévia da música, no menu (#184): o que o tocador faz e quando, sem tela nem som. Igual a Preview.java; tests/previa_test.mjs confere os dois.
// O tempo daqui é o da gravação, em ms, sem o silêncio da largada. Quem abre o arquivo e toca é out: open(id, vez), que responde com opened;
// start(ms), pause(), close(), pos() e night(sim), que devolve ou cala os sons do menu.
export const REST = 900;                                     // parada numa música, a prévia espera isto: rolar a lista não dispara nada
export const IDLE = 0, WAIT = 1, OPEN = 2, ON = 3, PAUSED = 4, BAD = 5;

export class Previa {
  id = null; state = IDLE; length = 0; turnOf = 0;           // turnOf: a vez; quem abre um arquivo e chega atrasado traz outra
  #out; #at = 0; #since = 0;
  constructor(out) { this.#out = out; }
  /** A música escolhida agora, ou null fora da lista. auto: começa sozinha. A cada quadro. */
  turn(id, length, t, auto) {
    if (id === this.id) return;
    const on = this.state === ON;
    this.away();
    this.id = id; this.length = length; this.#at = 0;
    if (id !== null && (auto || on)) { this.state = WAIT; this.#since = on ? t - REST / 2 : t; }       // quem já ouvia segue ouvindo, e espera menos
  }
  step(t) {
    if (this.state === WAIT && t - this.#since >= REST) this.#open();
    if (this.state === ON && this.#out.pos() >= this.length) { this.#at = 0; this.#set(PAUSED); this.#out.pause(); }
  }
  #set(state) { const was = this.state === ON; this.state = state; if (was !== (state === ON)) this.#out.night(was); }
  #open() { this.state = OPEN; this.#out.open(this.id, ++this.turnOf); }
  /** O arquivo da vez n abriu, ou não. Falso: já é a vez de outro, e este se joga fora. */
  opened(n, good) {
    if (n !== this.turnOf || this.state !== OPEN) return false;
    if (!good) { this.state = BAD; return true; }
    this.#set(ON); this.#out.start(this.#at);
    return true;
  }
  toggle() {
    if (this.id === null) return;
    if (this.state === ON) { this.#at = this.pos(); this.#set(PAUSED); this.#out.pause(); }
    else if (this.state === PAUSED) { this.#set(ON); this.#out.start(this.#at); }
    else if (this.state === OPEN) { this.turnOf++; this.state = IDLE; this.#out.close(); }
    else this.#open();
  }
  seek(ms) {
    this.#at = Math.max(0, Math.min(ms, this.length - 1));
    if (this.state === ON) this.#out.start(this.#at);
  }
  /** Para na hora: a partida vai começar, a lista saiu da frente ou o jogo saiu da tela. Não volta sozinha para a mesma música. */
  away() {
    this.turnOf++;
    if (this.state === ON || this.state === PAUSED) { this.#at = this.pos(); this.#set(IDLE); }
    if (this.state !== IDLE || this.id !== null) this.#out.close();
    this.state = IDLE;
  }
  pos() { return this.state === ON ? Math.max(0, Math.min(this.#out.pos(), this.length)) : this.#at; }
  /** Tocando, ou abrindo: o botão do meio mostra a pausa. */
  get live() { return this.state === ON || this.state === OPEN; }
}

/** O verso de agora e o seguinte: [verso, 0 se o primeiro está sendo cantado, ou -1]. lines: [início, fim, texto], em ordem. */
export function verses(lines, now) {
  let i = lines.findIndex(l => now < l[1]);
  if (i < 0) i = lines.length;
  const on = i < lines.length && now >= lines[i][0], from = on || i === 0 ? i : i - 1;       // entre dois versos: o que passou e o que vem
  return [[lines[from]?.[2] ?? '', lines[from + 1]?.[2] ?? ''], on ? 0 : -1];
}
/** A letra inteira com a cifra: linhas [ms, [[acorde ou '', palavra ou ''], ...]], em ordem. Cada acorde vai na palavra que se canta na hora dele; os tocados
 *  fora dos versos ficam em linhas próprias, de quatro em quatro. chords: [ms, nome], sem repetidos. */
export function sheet(lines, chords) {
  const out = [];
  let c = 0;
  const loose = until => { for (let n = 0; c < chords.length && chords[c][0] < until; c++, n++) { if (n % 4 === 0) out.push([chords[c][0], []]); out.at(-1)[1].push([chords[c][1], '']); } };
  for (const [start, end, text] of lines) {
    loose(start - EARLY);
    const words = text.split(' '), held = words.map(() => []);
    for (; c < chords.length && chords[c][0] < end; c++) {
      const at = (chords[c][0] - start) / Math.max(1, end - start) * text.length;
      let best = 0, off = 0, gap = Infinity;
      words.forEach((w, i) => { if (Math.abs(off - at) < gap) { gap = Math.abs(off - at); best = i; } off += w.length + 1; });
      held[best].push(chords[c][1]);
    }
    out.push([start, words.flatMap((w, i) => [[held[i][0] ?? '', w], ...held[i].slice(1).map(n => [n, ''])])]);       // dois na mesma palavra: o segundo vem logo depois dela
  }
  loose(Infinity);
  return out;
}
const EARLY = 250;                                          // o acorde que chega um pouco antes do verso já é dele
export const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
