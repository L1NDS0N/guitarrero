// Câmera dos gestos (#242): os perfis de fps, resolução e tamanho que a pessoa escolhe em Opções, e as contas do ritmo da leitura. Eye.java é igual, conferido por tests/eye_test.mjs.
export const FPS = [0, 10, 15, 20, 30, 45, 60], SIZES = [[640, 480], [480, 360], [320, 240]], ROOMS = [1, 0.74, 0.5, 0];       // 0: automático; sem imagem
export const NAMES = [['Auto', '10', '15', '20', '30', '45', '60'], ['Alta', 'Média', 'Baixa'], ['Grande', 'Média', 'Pequena', 'Sem']], TITLES = ['Fps da câmera', 'Resolução', 'Tamanho na tela'];
export const HELP = [
  ['Lê o quanto o aparelho aguenta, sem pesar na música.', 'No máximo isso por segundo. Menos pesa menos no aparelho.'],
  ['A mais nítida. Boa para quem fica longe.', 'Menos pontos por imagem, um pouco mais leve.', 'A mais leve. Fique perto da câmera.'],
  ['Cobre mais do quintal.', 'Entre o medalhão e a botija.', 'Só para saber se a mão está na imagem.', 'A câmera lê do mesmo jeito, mas a imagem não aparece.'],
];
const FIRST = [0, 0, 1], KINDS = [FPS, SIZES, ROOMS];
/** O guardado, "0 0 1", nos limites. */
export const parse = s => { const l = String(s ?? '').split(' '); return FIRST.map((d, i) => (/^\d$/.test(l[i] ?? '') && +l[i] < KINDS[i].length ? +l[i] : d)); };
/** O lugar da imagem na partida: x, y, largura e altura, fora da esteira; null: sem imagem. Deitado, entre o medalhão e a botija; em pé, embaixo da letra e dos recados. O prendedor fica sempre na mesma altura. */
export function spot(up, room) {
  const k = ROOMS[room], [x, y, w, h] = up ? [8, 268, 114, 64] : [9, 134, 146, 82];
  return k ? [x, y, Math.round(w * k), Math.round(h * k)] : null;
}

const EARLY = 8, SPARE = 1.4;                                // ms que a câmera pode adiantar; no automático, uma leitura e o descanso dela, para o jogo também andar
/** Deixa passar até fps imagens por segundo, no passo mais certo que a câmera permitir. */
export class Gate {
  constructor(fps) { this.per = fps ? 1000 / fps : 0; this.due = -1e9; }
  take(t) {
    if (!this.per) return true;
    if (t < this.due - EARLY) return false;
    this.due = (t - this.due > this.per ? t : this.due) + this.per;
    return true;
  }
}
/** No automático, quando a próxima leitura pode começar, se esta começou em t e levou ms. */
export const rest = (fps, t, ms) => (fps ? t : t + ms * SPARE);
