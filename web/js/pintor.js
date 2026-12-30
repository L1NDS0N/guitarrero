// Quem pinta os botões da Oficina (#208, #210), com o motor de shared/oficina. Corre num trabalhador (oficina-worker.js), para a tela não engasgar; Pintor.java é igual.
// Um botão pronto: o miolo inclinado (pino), o de cima e a onda do acerto, em WAVES quadros um embaixo do outro.
export const LANES = [0x12b03a, 0xde201e, 0xf6be0e, 0x1e5cec, 0xf4700c, 0x922cdc, 0x46cdff];      // as seis pistas e o Fogo Assombrado
export const NEON = 1, VITRAL = 2, WAVES = 10, WAVE = 128;
const SIDE = 220, RAY = 110, TILT = [157, 78], TOP = [157, 147], ORDER = [0, 1, 2, 3, 4, 7, 5, 6, 8, 9];      // pontos pintados; pontos por raio nos relevos; miolos de tools/oficina_art.py; lugar de cada folha no relevo

/** A imagem do relevo (dez folhas cinza, em duas colunas) -> as folhas na ordem do motor. px: RGBA; wide: largura da imagem. */
export function relief(px, wide, w, h) {
  const out = new Uint8Array(10 * w * h), col = w + w % 2;
  ORDER.forEach((k, q) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[(k * h + y) * w + x] = px[(((q >> 1) * h + y) * wide + q % 2 * col + x) * 4]; });
  return out;
}
export class Pintor {
  #e; #big = 1;
  constructor(exports) { this.#e = exports; }
  /** Põe o bicho no motor; as contas seguintes são dele. */
  use({ w, h }, planes) { new Uint8Array(this.#e.memory.buffer).set(planes, this.#e.fig_at(0, w, h)); this.#big = 0.43 * Math.hypot(w, h) / RAY; }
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
  /** A amostra de um estilo ou de um selo na coleção: quadrada, sem miolo. lane 0: as cores do próprio estilo. */
  chip(side, style, lane, rgb) { this.#scene(side, side * 0.47, 0.7); this.#e.paint(style, lane, rgb); return { w: side, h: side, px: this.#cut(this.#e.out_at(), side * side * 4) }; }
}
