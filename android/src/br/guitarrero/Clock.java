package br.guitarrero;

import java.util.Arrays;

/**
 * Posição da música em ms. getCurrentPosition anda aos pulos e às vezes erra: o relógio do sistema interpola e cada
 * leitura nova corrige um pouco. Se três das cinco últimas dizem que a música mudou de lugar, o relógio vai de uma vez.
 */
final class Clock {
    static final int FAR = 25;                              // ms; abaixo disso, a correção aos poucos basta e não se percebe
    private double base;                                    // posição = base + relógio do sistema
    private final double[] near = new double[5];            // desvios das últimas leituras
    private int n, last;
    private long startAt, offAt;
    long longest;                                           // maior tempo seguido a mais de 40 ms da música, para o teste
    double worst;                                           // maior desvio numa leitura

    void start(int ms, long t) {
        base = ms - t;
        startAt = t;
        last = -1;
        n = 0;
        offAt = -1;
        longest = 0;
        worst = 0;
    }

    /** O tocador começou agora: ele ainda vai achar o passo. */
    void settle(long t) { startAt = t; last = -1; n = 0; }

    double at(long t) { return base + t; }

    /** pos: o que o tocador diz agora. */
    void read(int pos, long t) {
        if (pos == last) return;                            // ainda não andou: não diz nada
        last = pos;
        double d = pos - (base + t);
        if (t - startAt < 1200) {                           // o som demora a sair na largada
            base += Math.abs(d) > 80 ? d : d * 0.3;
            return;
        }
        worst = Math.max(worst, Math.abs(d));
        if (Math.abs(d) <= 40) offAt = -1;
        else { if (offAt < 0) offAt = t; longest = Math.max(longest, t - offAt); }

        System.arraycopy(near, 1, near, 0, 4);
        near[4] = d;
        n = Math.min(5, n + 1);
        double by = Math.abs(d) > 80 ? 0 : d * 0.06;        // um salto isolado é leitura ruim
        if (n >= 3) {
            double[] s = Arrays.copyOfRange(near, 5 - n, 5);
            Arrays.sort(s);
            double lo = s[n - 3], hi = s[2];                // três leituras de lo para cima, três de hi para baixo
            if (lo > FAR || hi < -FAR) { base += lo > FAR ? s[n - 2] : s[1]; n = 0; return; }     // a do meio das três
        }
        base += by;
        for (int i = 0; i < 5; i++) near[i] -= by;
    }
}
