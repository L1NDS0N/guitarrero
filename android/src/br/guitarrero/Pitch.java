package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** O tom da voz (#76): microfone -> nota, no próprio aparelho, sem guardar som nenhum. Igual a web/js/pitch.js, conferido por roteiro. */
final class Pitch {
    private static final double LOW = 65, HIGH = 1100, WIN = 0.025, QUIET = -50, ALIKE = 0.3, NEAR = 0.12, JUMP = 1;
    private static final int HOPS = 100, RUN = 3;
    private static final String[] NAMES = {"Dó", "Dó#", "Ré", "Ré#", "Mi", "Fá", "Fá#", "Sol", "Sol#", "Lá", "Lá#", "Si"};
    interface To { void got(double ms, double note, double db); }

    static double noteOf(double hz) { return 69 + 12 * Math.log(hz / 440) / Math.log(2); }
    static double hzOf(double note) { return 440 * Math.pow(2, (note - 69) / 12); }
    static String name(double note) { return NAMES[((int) Math.floor(note + 0.5) % 12 + 12) % 12]; }
    /** Quantos semitons a voz está acima (ou abaixo) do alvo, em qualquer oitava: de -6 a 6. */
    static double off(double note, double target) { double d = (note - target + 6) % 12; return (d < 0 ? d + 12 : d) - 6; }
    static String advice(double d) {
        int n = (int) Math.floor(Math.abs(d) + 0.5);
        return Math.abs(d) <= 0.5 ? "Na nota!" : (d < 0 ? "Suba " : "Desça ") + (n <= 1 ? "um pouco" : n + " semitons");
    }

    /** Filtro de segunda ordem; high: corta os graves, senão os agudos. */
    static final class Cut {
        private final double b, m, a1, a2;
        private double x1, x2, y1, y2;
        Cut(double rate, double hz, double q, boolean high) {
            double w = 2 * Math.PI * hz / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
            b = (high ? 1 + c : 1 - c) / 2 / a0; m = high ? -2 : 2;
            a1 = -2 * c / a0; a2 = (1 - al) / a0;
        }
        double go(double x) {
            double y = b * (x + m * x1 + x2) - a1 * y1 - a2 * y2;
            x2 = x1; x1 = x; y2 = y1; y1 = y;
            return y;
        }
    }

    private final int skip, win, hop, low, high, size;
    private final double rate;
    private final Cut s1, s2, firm;
    private final double[] x, d;
    private int n, at, run;
    private long from;                                      // quantas já saíram do começo de x
    private double last = Double.NaN;

    /** hz: amostras por segundo do microfone. */
    Pitch(int hz) {
        skip = Math.max(1, hz / 11000); rate = hz / (double) skip;      // a nota da voz cabe em 11 mil amostras por segundo: o resto só gastaria bateria
        s1 = new Cut(hz, 2200, 0.5412, false); s2 = new Cut(hz, 2200, 1.3066, false); firm = new Cut(rate, 60, 0.7071, true);
        win = (int) Math.floor(rate * WIN + 0.5); hop = (int) Math.floor(rate / HOPS + 0.5);
        low = (int) Math.floor(rate / HIGH); high = (int) Math.ceil(rate / LOW);
        size = win + high + 2;
        x = new double[size * 8]; d = new double[high + 2];
    }
    /** buf: k amostras de -1 a 1. to recebe a nota a cada centésimo de segundo; ms conta do começo da escuta e é o meio do trecho medido. */
    void feed(float[] buf, int k, To to) {
        for (int i = 0; i < k; i++) {
            double v = s2.go(s1.go(buf[i]));
            if (++at < skip) continue;
            at = 0;
            if (n == x.length) { System.arraycopy(x, n - size, x, 0, size); from += n - size; n = size; }
            x[n++] = firm.go(v);
            long all = from + n;
            if (all >= size && all % hop == 0) look(all, to);
        }
    }
    private void look(long all, To to) {
        int w = win, mid = n - (size >> 1);
        double ms = (all - (size >> 1)) * 1000 / rate, sum = 0, note = Double.NaN;
        for (int i = mid - (w >> 1), e = i + w; i < e; i++) sum += x[i] * x[i];
        double db = 10 * Math.log10(sum / w + 1e-12);
        if (db >= QUIET) {
            double sums = 0, best = Double.POSITIVE_INFINITY;
            int t = 0;
            d[0] = 1;
            for (int lag = 1; lag <= high + 1; lag++) {
                double s = 0;
                for (int i = mid - (lag + w >> 1), e = i + w; i < e; i++) { double v = x[i] - x[i + lag]; s += v * v; }
                sums += s;
                d[lag] = sums > 0 ? s * lag / sums : 1;     // 0: igual a si mesmo um ciclo depois; perto de 1: chiado
                if (lag >= low && lag <= high && d[lag] < best) best = d[lag];
            }
            if (best < ALIKE) for (int k = low; k <= high && t == 0; k++) if (d[k] <= best + NEAR && d[k] <= d[k - 1] && d[k] < d[k + 1]) t = k;
            if (t > 0) {
                double a = d[t - 1], b = d[t], c = d[t + 1];
                note = noteOf(rate / (t + (a - c) / (2 * (a - 2 * b + c))));
            }
        }
        run = Double.isNaN(note) ? 0 : Math.abs(note - last) < JUMP ? run + 1 : 1;
        last = note;
        to.got(ms, run >= RUN ? note : Double.NaN, db);
    }

    /** O risco: os últimos SPAN ms cantados. O microfone escreve numa linha, a tela lê noutra. */
    static final class Trail {
        static final int SPAN = 6000;
        private final List<double[]> dots = new ArrayList<>();      // {ms, nota}
        synchronized void push(double ms, double note) {
            dots.add(new double[] {ms, note});
            int k = 0;
            while (dots.get(k)[0] < ms - SPAN) k++;
            dots.subList(0, k).clear();
        }
        synchronized void clear() { dots.clear(); }
        synchronized List<double[]> all() { return new ArrayList<>(dots); }
        /** A nota de agora: a do meio entre as do último décimo de segundo, para o nome não piscar. NaN: ninguém cantando. */
        synchronized double now() {
            List<Double> l = new ArrayList<>();
            for (int i = dots.size() - 1; i >= 0 && dots.get(i)[0] > dots.get(dots.size() - 1)[0] - 105; i--) if (!Double.isNaN(dots.get(i)[1])) l.add(dots.get(i)[1]);
            Collections.sort(l);
            return l.size() < 4 ? Double.NaN : l.get(l.size() >> 1);
        }
    }

    /** Um segundo da nota, para a pessoa ouvir o alvo. */
    static float[] tone(int rate, double note) {
        float[] out = new float[rate];
        double w = 2 * Math.PI * hzOf(note) / rate;
        for (int i = 0; i < rate; i++) out[i] = (float) (0.35 * Math.min(Math.min(1, i / (double) rate / 0.02), (rate - i) / (double) rate / 0.25) * (Math.sin(w * i) + 0.35 * Math.sin(2 * w * i) + 0.15 * Math.sin(3 * w * i)));
        return out;
    }
}
