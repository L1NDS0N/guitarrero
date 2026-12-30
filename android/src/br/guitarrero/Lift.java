package br.guitarrero;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** O instrumento escolhido toca mais alto: a faixa separada dele, guardada em Opus, é somada por cima da gravação inteira. As contas são as de web/js/lift.js; quem soma é Blend. */
final class Lift {
    /** Quanto o instrumento sobe na partida, e com o fogo azul aceso. Mudou aqui, mude em lift.js. */
    static final float PLAY = 0.25f, BLUE = 0.60f;
    /** No erro (#185): a faixa é subtraída, e o instrumento some da gravação; o resto da música fica em REST. Sem a faixa, baixa tudo junto, até ALONE. */
    static final float GONE = -1, REST = 0.70f, ALONE = 0.45f;

    final File file;
    final double lag;                                       // segundos que a faixa está depois da gravação
    final float room;                                       // quanto baixar a soma para ela caber
    final boolean sung;                                     // a faixa é a da voz, e dela só se ouve a segunda voz (Coro)
    Lift(File file, double lag, double room) { this(file, lag, room, false); }
    Lift(File file, double lag, double room, boolean sung) { this.file = file; this.lag = lag; this.room = (float) room; this.sung = sung; }

    /* ---------------------------------------------- soma */

    private static final float KNEE = 0.9f;                 // acima do joelho, o som dobra em vez de ser cortado
    /** Picos da gravação e da faixa. A música desce no máximo 1 dB. */
    static double room(double mix, double stem) { return Math.max(0.89, Math.min(1, 1 / Math.max(1e-9, mix + BLUE * stem))); }
    static float soft(float x) { float a = Math.abs(x); return a <= KNEE ? x : Math.signum(x) * (KNEE + (1 - KNEE) * (float) Math.tanh((a - KNEE) / (1 - KNEE))); }

    /* ---------------------------------------------- encaixe */

    private static final int STEP = 4, SPAN = 2 * Transcriber.RATE, REACH = (int) Math.ceil(0.15 * Transcriber.RATE / STEP), FAR = 8;

    private static double dot(float[] a, float[] b, int at, int n, int d) { double s = 0; for (int i = Math.max(0, d - at), e = Math.min(n, a.length - at + d); i < e; i++) s += a[at + i - d] * (double) b[at + i]; return s; }
    /** Onde b, a partir de at, melhor se encaixa em a: desvio e quanto de b há em a. */
    private static double[] best(float[] a, float[] b, int at, int n, int from, int to) {
        double top = Double.NEGATIVE_INFINITY, size = 0;
        int k = 0;
        for (int d = from; d <= to; d++) { double s = dot(a, b, at, n, d); if (s > top) { top = s; k = d; } }
        for (int i = 0; i < n; i++) size += b[at + i] * (double) b[at + i];
        double l = dot(a, b, at, n, k - 1), r = dot(a, b, at, n, k + 1), bend = l - 2 * top + r;
        return new double[] {k + (bend < 0 ? (l - r) / bend / 2 : 0), top / size};
    }
    /** Tira o grave, que se parece com ele mesmo em qualquer lugar; by junta amostras, para a primeira procura. */
    private static float[] sharp(short[] x, int n, int by) {
        float[] o = new float[n / by];
        for (int i = 0, was = 0; i < o.length; i++) { int s = 0; for (int k = 0; k < by; k++) s += x[i * by + k]; o[i] = s - was; was = s; }
        return o;
    }
    /** Quantas amostras a faixa está depois da gravação (as duas em mono, a 22050 Hz), medido no trecho mais forte de cada terço. NaN: não é desta gravação, ou os terços não concordam, e somar daria eco. */
    static double fit(short[] mix, int mixN, short[] stem, int stemN) {
        int n = Math.min(mixN, stemN), third = n / 3;
        float[] a4 = sharp(mix, mixN, STEP), b4 = sharp(stem, stemN, STEP), a = sharp(mix, mixN, 1), b = sharp(stem, stemN, 1);
        int[] spot = {-1, -1, -1};
        double[] power = new double[3];
        double most = 0;
        for (int k = 0; k < 3; k++) {
            for (int i = k * third; i + SPAN <= Math.min(n, (k + 1) * third); i += Transcriber.RATE >> 1) {
                double s = 0;
                for (int j = i; j < i + SPAN; j += 3) s += stem[j] * (double) stem[j];
                if (s > power[k]) { power[k] = s; spot[k] = i; }
            }
            most = Math.max(most, power[k]);
        }
        List<Double> good = new ArrayList<>();
        for (int k = 0; k < 3; k++) if (spot[k] >= 0 && power[k] > most / 100) {
            int near = (int) Math.round(best(a4, b4, spot[k] / STEP, SPAN / STEP, -REACH, REACH)[0] * STEP);
            double[] got = best(a, b, spot[k], SPAN, near - 8, near + 8);
            if (got[1] <= 0.5) return Double.NaN;
            good.add(got[0]);
        }
        Collections.sort(good);
        if (good.isEmpty() || good.get(good.size() - 1) - good.get(0) > FAR) return Double.NaN;
        return good.get(good.size() >> 1);
    }
}
