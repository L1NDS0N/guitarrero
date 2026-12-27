// Gravar tocando, no editor: dos apertos com hora às notas. Contas puras; Rec.java dá o mesmo resultado (tests/edit_test.mjs faz o roteiro).
import { LEAST, snap, tickOf, tidy } from './edit.js';
import { RES, timeAt } from './transcribe.js';

const TOGETHER = 50, LONG = 400, SHORT = 120, EARLY = 110;    // ms: dedos que descem juntos; segurar mais que isto é nota longa; mais curta o arquivo não guarda; quem se adianta à contagem
/**
 * A corda do editor (0 a 4) de cada botão, conforme as cordas com que a pessoa joga. O arquivo guarda cinco, e a partida reduz: estas são as
 * que voltam no mesmo botão em que se gravou. Com seis, grava-se em cinco.
 */
export const STRINGS = { 2: [0, 3], 3: [0, 1, 3], 4: [0, 1, 2, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4] };

/**
 * hits: [ms em que apertou, ms em que soltou, corda]; from: ms em que a contagem acaba. Devolve [tick, duração, máscara de 5 trilhas], em ordem.
 * Prende na grade div; o que se tocou mais miúdo que ela prende na metade, na metade da metade... até 1/32, para nota nenhuma cair em cima da vizinha. 0: livre.
 */
export function written(hits, beats, div, from = 0) {
  const all = [], end = (beats.length - 1) * RES;
  for (const [a, b, s] of [...hits].sort((x, y) => x[0] - y[0])) {
    const was = all[all.length - 1];
    if (a < from - EARLY || a > beats[beats.length - 1]) continue;
    if (was && a - was.a < TOGETHER) { was.b = Math.max(was.b, b); was.m |= 1 << s; } else all.push({ a, b, m: 1 << s, raw: tickOf(beats, a), div });
  }
  const step = n => RES * 4 / n.div, finer = n => { if (n.div < 32) n.div *= 2; };
  if (div) {
    all.forEach((n, i) => {
      const gap = Math.min(i ? n.raw - all[i - 1].raw : Infinity, i + 1 < all.length ? all[i + 1].raw - n.raw : Infinity);
      while (gap < step(n) * 0.75 && n.div < 32) n.div *= 2;
    });
    for (let on = true; on;) {                              // duas na mesma linha: as duas vão para uma grade mais fina
      on = false;
      for (let i = 1; i < all.length; i++) {
        const a = all[i - 1], b = all[i];
        if (snap(b.raw, b.div) <= snap(a.raw, a.div) && (a.div < 32 || b.div < 32)) { finer(a); finer(b); on = true; }
      }
    }
  }
  return tidy(all.map(n => {
    const t = snap(n.raw, n.div), e = n.b - n.a < LONG ? 0 : tickOf(beats, n.b), at = snap(e, n.div);
    return [t, Math.max(0, (at > t ? at : e) - t), n.m];
  }).filter(n => n[0] <= end), end).map(([t, len, m]) => [t, timeAt(beats, t + len) - timeAt(beats, t) < SHORT ? 0 : len, m]);
}
/** Onde as gravadas ficam: [primeiro tick, tick depois da última]. As de antes que estão ali saem, na troca. */
export const span = notes => { const [t, len] = notes[notes.length - 1]; return [Math.max(0, notes[0][0] - LEAST + 1), t + Math.max(len, LEAST)]; };
