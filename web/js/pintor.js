// Quem pinta os botões da Oficina (#208, #210), com o motor de shared/oficina. Corre num trabalhador (oficina-worker.js), para a tela não engasgar; Pintor.java é igual.
// Um botão pronto: o miolo inclinado (pino), o de cima e a onda do acerto, em WAVES quadros um embaixo do outro.
export const LANES = [0x12b03a, 0xde201e, 0xf6be0e, 0x1e5cec, 0xf4700c, 0x922cdc, 0x46cdff];      // as seis pistas e o Fogo Assombrado
export const NEON = 1, VITRAL = 2, WAVES = 10, WAVE = 128;
const SIDE = 220, RAY = 110, TILT = [157, 78], TOP = [157, 147], ORDER = [0, 1, 2, 3, 4, 7, 5, 6, 8, 9];      // pontos pintados; pontos por raio nos relevos; miolos de tools/oficina_art.py; lugar de cada folha no relevo

/** A caixa que se pinta, em pontos da folha (tools/pedais_art.py): w e h da folha inteira; x, y, W e H da parte pintada; r, o raio dos adesivos; cx e cy, o meio deles; round, o canto. */
export const PIECES = { p: { w: 252, h: 432, x: 7, y: 11, W: 238, H: 410, r: 86.4, cx: 119, cy: 228, round: 11 }, c: { w: 420, h: 420, x: 17, y: 46, W: 386, H: 361, r: 118, cx: 193, cy: 214, round: 16 } };
const LAMBE = 9, PRANCHA = 18, VHS = 19, LETTERS = [LAMBE, PRANCHA, VHS];      // os estilos com letras, pela ordem de oficina.json
const CLOTH = [29.4, 92.4, 356.6, 335.6, 193, 214, 115.5];   // a tela do alto-falante: dois cantos, o meio e o raio do cone
/** Quantos adesivos do motor: os lugares das figuras. */
const SLOTS = 4;

/** A imagem do relevo (dez folhas cinza, em duas colunas) -> as folhas na ordem do motor. px: RGBA; wide: largura da imagem. */
export function relief(px, wide, w, h) {
  const out = new Uint8Array(10 * w * h), col = w + w % 2;
  ORDER.forEach((k, q) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[(k * h + y) * w + x] = px[(((q >> 1) * h + y) * wide + q % 2 * col + x) * 4]; });
  return out;
}
export class Pintor {
  #e; #big = 1; #in = [];
  constructor(exports) { this.#e = exports; }
  /** Põe o bicho no motor; as contas seguintes são dele. */
  use({ w, h }, planes) { this.#in = []; new Uint8Array(this.#e.memory.buffer).set(planes, this.#e.fig_at(0, w, h)); this.#big = 0.43 * Math.hypot(w, h) / RAY; }
  #cut(at, n) { return new Uint8ClampedArray(this.#e.memory.buffer.slice(at, at + n)); }
  #scene(side, r, coarse) { this.#e.scene(side, side, r / this.#big, side / 2, side / 2, coarse); this.#e.stick(0, 0, 0, 1, 0); }
  /** [miolo inclinado, miolo de cima], cada um { w, h, px }. */
  faces(style, rgb) {
    const e = this.#e;
    this.#scene(SIDE, SIDE * 0.46, 0.62); e.paint(style, 1, rgb);
    return [TILT, TOP].map(([w, h]) => ({ w, h, px: this.#cut(e.face(w, h, style === NEON ? 2 : 1, rgb), w * h * 4) }));
  }
  wave(kind, rgb) {
    const e = this.#e, one = WAVE * WAVE * 4, px = new Uint8ClampedArray(one * WAVES);
    this.#scene(WAVE, WAVE * 0.19, 1); e.field();
    for (let i = 0; i < WAVES; i++) { e.wave(kind, (i + 0.5) / WAVES, rgb); px.set(this.#cut(e.out_at(), one), i * one); }
    return { w: WAVE, h: WAVE * WAVES, px };
  }
  /** Um pedal ('p') ou amplificador ('c') inteiro, sem a ferragem. list: [bicho { id, w, h }, relevo, x, y, tamanho, giro], do de baixo para o de cima, nas medidas de oficina.js; k: pontos pintados por ponto da folha. */
  piece(kind, style, list, k) {
    const e = this.#e, p = PIECES[kind], w = Math.round(p.W * k), h = Math.round(p.H * k), busy = list.map(a => a[0].id);
    const at = list.map(([b, planes]) => {
      let s = this.#in.indexOf(b.id);
      if (s < 0) { for (s = 0; s < SLOTS - 1 && this.#in[s] !== undefined && busy.includes(this.#in[s]); ) s++; new Uint8Array(e.memory.buffer).set(planes, e.fig_at(s, b.w, b.h)); this.#in[s] = b.id; }
      return s;
    });
    e.scene(w, h, p.r * k, p.cx * k, p.cy * k, 1);
    list.forEach(([, , x, y, size, turn], i) => e.stick(at[i], x / 100, y / 100, size / 100, turn * Math.PI / 180));
    // Cartaz, prancha e VHS têm letras: as do maior adesivo
    const top = list.reduce((a, b) => (a && a[4] >= b[4] ? a : b), null), text = top ? top[0][style === PRANCHA ? 'latim' : 'grita'] : '';
    if (LETTERS.includes(style) && text) new Uint8Array(e.memory.buffer).set([...text].map(ch => ch.charCodeAt(0)), e.words(text.length));
    e.paint(style, 0, 0);
    if (kind === 'c') e.grille(...CLOTH.map(v => v * k), style === NEON ? 1 : 0);
    return { w, h, px: this.#cut(e.out_at(), w * h * 4) };
  }
  /** A amostra de um estilo ou de um selo na coleção: quadrada, sem miolo. lane 0: as cores do próprio estilo. */
  chip(side, style, lane, rgb) { this.#scene(side, side * 0.47, 0.7); this.#e.paint(style, lane, rgb); return { w: side, h: side, px: this.#cut(this.#e.out_at(), side * side * 4) }; }
}
