package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Gravar tocando, no editor: dos apertos com hora às notas. Contas puras, iguais às de web/js/rec.js (tests/edit_test.mjs faz o roteiro). */
final class Rec {
    private static final int RES = Transcriber.RES, TOGETHER = 50, LONG = 400, SHORT = 120, EARLY = 110;      // ms: dedos que descem juntos; segurar mais que isto é nota longa; mais curta o arquivo não guarda; quem se adianta à contagem
    /** A corda do editor (0 a 4) de cada botão, para 2, 3, 4, 5 e 6 cordas: as que a partida, ao reduzir, devolve ao mesmo botão. Com seis, grava-se em cinco. */
    static final int[][] STRINGS = {{0, 3}, {0, 1, 3}, {0, 1, 2, 4}, {0, 1, 2, 3, 4}, {0, 1, 2, 3, 4}};

    private static final class Hit {
        final int a, raw; int b, m, div;
        Hit(int[] h, int raw, int div) { a = h[0]; b = h[1]; m = 1 << h[2]; this.raw = raw; this.div = div; }
        int at() { return Edit.snap(raw, div); }
    }
    /**
     * hits: {ms em que apertou, ms em que soltou, corda}; from: ms em que a contagem acaba. Devolve {tick, duração, máscara de 5 trilhas}, em ordem.
     * Prende na grade div; o que se tocou mais miúdo que ela prende na metade, na metade da metade... até 1/32, para nota nenhuma cair em cima da vizinha. 0: livre.
     */
    static int[][] written(List<int[]> hits, Edit e, int div, int from) {
        List<int[]> in = new ArrayList<>(hits);
        Collections.sort(in, (x, y) -> Integer.compare(x[0], y[0]));
        List<Hit> all = new ArrayList<>();
        for (int[] h : in) {
            Hit was = all.isEmpty() ? null : all.get(all.size() - 1);
            if (h[0] < from - EARLY || h[0] > e.beats[e.beats.length - 1]) continue;
            if (was != null && h[0] - was.a < TOGETHER) { was.b = Math.max(was.b, h[1]); was.m |= 1 << h[2]; } else all.add(new Hit(h, e.tickOf(h[0]), div));
        }
        int n = all.size();
        if (div != 0) {
            for (int i = 0; i < n; i++) {
                Hit h = all.get(i);
                int gap = Math.min(i > 0 ? h.raw - all.get(i - 1).raw : Integer.MAX_VALUE, i + 1 < n ? all.get(i + 1).raw - h.raw : Integer.MAX_VALUE);
                while (gap < RES * 4 / h.div * 0.75 && h.div < 32) h.div *= 2;
            }
            for (boolean on = true; on;) {                  // duas na mesma linha: as duas vão para uma grade mais fina
                on = false;
                for (int i = 1; i < n; i++) {
                    Hit a = all.get(i - 1), b = all.get(i);
                    if (b.at() <= a.at() && (a.div < 32 || b.div < 32)) { a.div = Math.min(32, a.div * 2); b.div = Math.min(32, b.div * 2); on = true; }
                }
            }
        }
        List<int[]> out = new ArrayList<>();
        for (Hit h : all) {
            int t = h.at(), end = h.b - h.a < LONG ? 0 : e.tickOf(h.b), at = Edit.snap(end, h.div);
            if (t <= e.end()) out.add(new int[] {t, Math.max(0, (at > t ? at : end) - t), h.m});
        }
        int[][] l = Edit.tidy(out, e.end());
        for (int[] x : l) if (e.ms(x[0] + x[1]) - e.ms(x[0]) < SHORT) x[1] = 0;
        return l;
    }
    /** Onde as gravadas ficam: {primeiro tick, tick depois da última}. As de antes que estão ali saem, na troca. */
    static int[] span(int[][] l) { int[] z = l[l.length - 1]; return new int[] {Math.max(0, l[0][0] - Edit.LEAST + 1), z[0] + Math.max(z[1], Edit.LEAST)}; }
}
