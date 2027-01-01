package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Acertar os dedos (#169), para quem quer o toque no braço mais certeiro: os dois jeitos que a pessoa mostra, os dedos pousados e, depois, no ar. Igual a Lesson, em web/js/arm.js, conferido por roteiro (ArmCheck).
 *  Nada aqui pode exigir leitura rápida: o celular faz de 4 a 15 por segundo. */
final class Lesson {
    private static final double FIRST = 900, POSE = 2000, ALONE = 7000;      // ms até começar a olhar (no primeiro passo é preciso se ajeitar), e até aceitar uma mão só
    private final List<List<Arm.Read>> runs = Arrays.asList(new ArrayList<Arm.Read>(), new ArrayList<Arm.Read>());
    private final double[][][][] on = new double[2][][][];
    volatile int step, weak = -1;                           // 0 pousar, 1 levantar; o dedo que ainda não saiu do lugar
    volatile double from;                                   // quando este passo começou
    volatile Arm.Known known;                               // no fim, o que Arm precisa
    Lesson(double t) { from = t; }

    /** Notícia da mão k, como em Arm.see. Devolve true quando um passo acabou agora. */
    boolean put(double t, int k, double[][] p, double wide) {
        if (known != null || t - from < (step != 0 ? FIRST : POSE)) return false;
        if (p != null) runs.get(k).add(new Arm.Read(t, p)); else runs.get(k).clear();
        double[][][][] now = {Arm.calm(runs.get(0), t, wide, null), Arm.calm(runs.get(1), t, wide, null)};
        if (step == 0) {
            if (now[0] == null && now[1] == null || (now[0] == null || now[1] == null) && t - from < ALONE) return false;
            on[0] = now[0]; on[1] = now[1]; step = 1; from = t; runs.get(0).clear(); runs.get(1).clear();
            return true;
        }
        int slow = -1;
        for (int h = 0; h < 2; h++) {
            double[][][] a = on[h], b = now[h], other = on[1 - h];
            if (a == null || b == null) continue;
            int moved = 0, first = -1;
            for (int f = 0; f < 4; f++) if (Math.hypot(a[0][f][0] - b[0][f][0], a[0][f][1] - b[0][f][1]) >= Arm.MOVE) moved++; else if (first < 0) first = f;
            if (moved < 2) continue;                        // a mão que é o braço, ou a que ainda não saiu dele
            if (first >= 0) { slow = first; continue; }
            Arm.Known w = new Arm.Known();
            w.on = a[0]; w.off = b[0]; w.tips = new double[4][];
            for (int f = 0; f < 4; f++) w.tips[f] = a[1][Arm.TIP[f]];
            w.size = Arm.away(a[1][0], a[1][9], wide); w.hand = Arm.mid(a[1]);
            if (other != null) { w.arm = Arm.mid(other[1]); w.wrist = other[1][0]; }
            weak = slow; known = w;
            return true;
        }
        weak = slow;
        return false;
    }
}
