package br.guitarrero;

import java.util.Arrays;

/**
 * Posição da música em ms. getCurrentPosition anda aos pulos e às vezes erra: o relógio do sistema interpola e cada
 * leitura nova corrige um pouco. Se duas seguidas concordam, ou três das cinco últimas dizem que a música mudou de lugar,
 * o relógio vai de uma vez, e também na primeira leitura depois de a tela ficar parada. Se o som para de andar (aparelho engasgado), o relógio espera por ele.
 * Na largada o som demora a sair: o relógio o alcança devagar, porque um salto ali se vê nas primeiras notas. Só vai de uma vez se
 * a distância for grande demais e se repetir: o Android 5 às vezes já começa quase um segundo adiante.
 */
final class Clock {
    private static final int BLIND = 250;                   // ms sem ninguém ler: a tela parou (troca de qualidade, aparelho ocupado)
    private static final int STUCK = 200, GIVE_UP = 1500, ALIKE = 45;       // ms parado para ser engasgo; daí em diante, desiste; quanto duas leituras podem diferir
    private static final int LAUNCH = 3000, CALM = 1200;    // ms em que a largada vai devagar: o máximo, e o bastante quando já está no lugar
    private static final int WAY_OFF = 400, SURE = 120;     // ms: longe demais para alcançar devagar; por quanto tempo tem de se repetir
    private static final double SLOW = 0.15;                // quanto o relógio pode andar a mais ou a menos na largada
    static final int FAR = 25;                              // ms; abaixo disso, a correção aos poucos basta e não se percebe
    private double base;                                    // posição = base + relógio do sistema
    private final double[] near = new double[5];            // desvios das últimas leituras
    private int n, last;
    private boolean launch;
    final StringBuilder first = new StringBuilder();        // as primeiras leituras da largada, para o registro
    double slid;                                            // quanto a largada corrigiu: negativo, o som saiu tarde
    private long startAt, offAt, movedAt, readAt;
    private final StringBuilder seen = new StringBuilder(); // leituras fora do lugar em sequência, para o teste
    String trace = "";                                      // as da pior sequência
    long longest;                                           // maior tempo seguido a mais de 40 ms da música, para o teste
    double worst;                                           // maior desvio numa leitura

    void start(int ms, long t) {
        base = ms - t;
        settle(t);
        trace = "";
        longest = 0;
        worst = 0;
    }

    /** O tocador começou agora: ele ainda vai achar o passo. */
    void settle(long t) { startAt = movedAt = readAt = t; last = -1; n = 0; offAt = -1; slid = 0; launch = true; first.setLength(0); }
    boolean launching() { return launch; }

    double at(long t) { return base + t; }

    private void slide(double d, double room) { d = Math.max(-room, Math.min(room, d * 0.3)); base += d; slid += d; }

    /** pos: o que o tocador diz agora. */
    void read(int pos, long t) {
        double d = pos - (base + t), room = (t - readAt) * SLOW;
        boolean back = t - readAt > BLIND;
        readAt = t;
        if (launch && first.length() < 160) first.append(t - startAt).append(':').append(Math.round(d)).append(' ');
        if (last < 0) { last = pos; movedAt = t; return; }  // ainda não se sabe se o som já anda
        if (back) {                                         // nada foi desenhado nesse tempo: o que valia antes não vale mais
            if (launch && pos == last) return;              // o som ainda nem andou
            if (Math.abs(d) > FAR) { base += d; slid += d; }
            worst = Math.max(worst, Math.abs(d));
            last = pos; movedAt = t; n = 0; offAt = -1;
            return;
        }
        if (pos == last) {                                  // ainda não andou: não diz nada, a não ser que demore
            long still = t - movedAt;
            if (launch) { if (d < -FAR) slide(d, room); return; }
            if (still < STUCK || still > GIVE_UP || d > -FAR) return;
            worst = Math.max(worst, -d);
            longest = Math.max(longest, Math.min(still, offAt < 0 ? STUCK : t - offAt));
            base += d;
            n = 0;
            offAt = -1;
            return;
        }
        last = pos;
        movedAt = t;
        if (launch) {
            if (Math.abs(d) <= WAY_OFF) { offAt = -1; slide(d, room); }
            else if (offAt < 0) offAt = t;
            else if (t - offAt >= SURE) { base += d; slid += d; offAt = -1; }
            long gone = t - startAt;
            launch = gone < CALM || gone < LAUNCH && Math.abs(d) > FAR;
            return;
        }
        worst = Math.max(worst, Math.abs(d));
        if (Math.abs(d) <= 40) offAt = -1;
        else {
            if (offAt < 0) { offAt = t; seen.setLength(0); }
            if (seen.length() < 200) seen.append(t - offAt).append(':').append(Math.round(d)).append(' ');
            if (t - offAt > longest) { longest = t - offAt; trace = seen.toString(); }
        }

        System.arraycopy(near, 1, near, 0, 4);
        near[4] = d;
        n = Math.min(5, n + 1);
        double by = Math.abs(d) > 80 ? 0 : d * 0.06;        // um salto isolado é leitura ruim
        if (n >= 2) {
            double a = near[3], b = near[4];
            if ((Math.min(a, b) > FAR || Math.max(a, b) < -FAR) && Math.abs(a - b) <= ALIKE && Math.max(Math.abs(a), Math.abs(b)) > 40) { base += (a + b) / 2; n = 0; return; }
        }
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
