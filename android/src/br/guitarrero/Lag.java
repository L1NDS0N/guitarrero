package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Quanto a voz demora a chegar (#76): o aparelho toca estalos, ouve a si mesmo e acha cada um. Igual a web/js/lag.js, conferido por roteiro. */
final class Lag {
    private static final int[] AT = {800, 1530, 2190, 2960, 3640, 4350, 4990, 5730};        // ms; desiguais, para um atraso longo não ser confundido com o estalo seguinte
    static final int LENGTH = 6800, END = 6700, LEAST = -100, MOST = 900;                                // ms; END: aqui já dá para parar de ouvir; LEAST e MOST: o atraso que se procura e que se pode ajustar
    private static final double LONG = 0.014, FROM = 900, TO = 3000, BASS = 700;             // s; Hz; ventilador, carro e conversa ficam quase todos abaixo do pio
    private static final double CLEAR = 0.25;
    private static final int TOGETHER = 6, ENOUGH = 5, BIN = 4, ECHO = 40;

    private static double[] chirp(int rate) {
        double[] out = new double[(int) Math.floor(LONG * rate)];
        for (int i = 0; i < out.length; i++) { double t = i / (double) rate; out[i] = Math.sin(2 * Math.PI * (FROM * t + (TO - FROM) * t * t / (2 * LONG))) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / out.length)); }
        return out;
    }
    /** O som que se toca. */
    static float[] clicks(int rate) {
        float[] out = new float[(int) (LENGTH * (long) rate / 1000)];
        double[] c = chirp(rate);
        for (int ms : AT) { int at = (int) Math.floor(ms * (double) rate / 1000 + 0.5); for (int i = 0; i < c.length; i++) out[at + i] = (float) (0.9 * c[i]); }
        return out;
    }
    private static double middle(List<Double> l) { List<Double> s = new ArrayList<>(l); Collections.sort(s); return s.get(s.size() >> 1); }

    private final int skip, full;
    private final double rate;
    private final double[] want, x;
    private final Pitch.Cut firm;
    private int n;
    private long count;
    private double sum, own, loud;
    private final List<Double> base = new ArrayList<>();

    Lag(int hz) {
        skip = Math.max(1, hz / 11000); full = hz; rate = hz / (double) skip;
        double[] c = chirp(hz);
        want = new double[c.length / skip];
        Pitch.Cut f = new Pitch.Cut(rate, BASS, 0.7071, true);
        for (int i = 0; i < want.length; i++) { double s = 0; for (int k = 0; k < skip; k++) s += c[i * skip + k]; want[i] = f.go(s / skip); }
        firm = new Pitch.Cut(rate, BASS, 0.7071, true);
        x = new double[(int) Math.ceil((LENGTH + MOST) * rate / 1000)];
    }
    /** k amostras de -1 a 1; at: o que o relógio dos estalos marcava, em ms, quando a última chegou. */
    void add(float[] buf, int k, double at) {
        for (int i = 0; i < k; i++) {
            sum += buf[i];
            if (++count % skip == 0) { if (n < x.length) x[n++] = firm.go(sum / skip); sum = 0; }
        }
        base.add(at - count * 1000 / (double) full);
    }
    /** Quanto o que se ouviu em i parece o pio, de 0 a 1, e em loud, com que força. */
    private double like(int i) {
        double c = 0, e = 0;
        for (int j = 0; j < want.length; j++) { double v = x[i + j]; c += v * want[j]; e += v * v; }
        loud = Math.abs(c);
        return e < 1e-9 ? 0 : loud / Math.sqrt(own * e);
    }
    private int start(double ms) { return (int) Math.floor(ms * (rate / 1000)); }
    /** O atraso em ms; null: não deu para ouvir estalos bastantes, ou eles não concordam. */
    Integer result() {
        if (base.isEmpty()) return null;
        double k = rate / 1000, b0 = middle(base);          // o microfone entrega aos punhados: vale a hora do meio
        int last = n - want.length;
        double[] vote = new double[(MOST - LEAST + BIN - 1) / BIN + 2];
        List<Double> found = new ArrayList<>(), good = new ArrayList<>();
        own = 0;
        for (double v : want) own += v * v;
        for (int ms : AT) {                                 // cada estalo vota nos atrasos em que se ouviu um pio; só no certo os votos se juntam
            double[] top = new double[vote.length];
            for (int i = Math.max(0, start(ms + LEAST - b0)), e = Math.min(last, start(ms + MOST - b0)); i < e; i++) {
                double v = like(i);
                int b = 1 + (int) Math.floor((i / k + b0 - ms - LEAST) / BIN);
                if (v >= CLEAR && b >= 0 && b < top.length && v > top[b]) top[b] = v;
            }
            for (int b = 0; b < top.length; b++) vote[b] += top[b];
        }
        int win = 1;
        for (int b = 2; b < vote.length - 1; b++) if (vote[b - 1] + vote[b] + vote[b + 1] > vote[win - 1] + vote[win] + vote[win + 1]) win = b;
        double near = LEAST + (win - 0.5) * BIN;
        for (int ms : AT) {
            int from = Math.max(0, start(ms + near - ECHO - b0)), to = Math.min(last, start(ms + near + 2 * BIN - b0)), i = 0;
            if (to <= from) continue;
            double[] got = new double[to - from + 1];
            double top = 0;
            for (int j = from; j < to; j++) { got[j - from] = like(j) >= CLEAR ? loud : 0; top = Math.max(top, got[j - from]); }
            if (top == 0) continue;
            while (got[i] < top * 0.7 || got[i + 1] > got[i]) i++;      // o que vem direto chega antes do que bateu na parede
            found.add((from + i) / k + b0 - ms);
        }
        if (found.size() < ENOUGH) return null;
        double c = middle(found);
        for (double v : found) if (Math.abs(v - c) <= TOGETHER) good.add(v);
        return good.size() < ENOUGH ? null : (Integer) (int) Math.floor(middle(good) + 0.5);
    }
}
