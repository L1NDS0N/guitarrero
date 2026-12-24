package br.guitarrero;

import java.util.Arrays;

/** Acha os acordes de uma gravação, um por batida, sempre o mais simples que explica o som. Mesmas contas de web/js/harmony.js. */
final class Harmony {
    private static final int RATE = 11025, WIN = 4096, HOP = 1024, LO = 20, HI = 600;       // 54 a 1615 Hz, com 2,7 Hz por faixa
    private static final String[] NAME = {"C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"}, KIND = {"", "m", "7", "m7", "7M", "dim"};
    // Notas acima da raiz, o peso de cada uma, e quanto o tipo precisa ganhar dos mais simples
    private static final int[][] TONE = {{0, 4, 7}, {0, 3, 7}, {0, 4, 7, 10}, {0, 3, 7, 10}, {0, 4, 7, 11}, {0, 3, 6}};
    private static final double[][] WEIGHT = {{1, 1, 0.9}, {1, 1, 0.9}, {1, 0.9, 0.7, 0.8}, {1, 0.9, 0.7, 0.8}, {1, 0.9, 0.7, 0.8}, {1, 1, 1}};
    private static final double[] PRICE = {0, 0, 0.04, 0.04, 0.07, 0.01};

    private final short[] pcm;
    private final int half, n;
    private int count;                                      // picos do espectro de cada quadro: quadro, faixa com fração, força
    private int[] frame = new int[4096];
    private double[] bin = new double[4096], force = new double[4096];

    private Harmony(short[] pcm, int len) { this.pcm = pcm; half = len >> 1; n = Math.max(1, half / HOP); }
    private double x(int i) { return i >= 0 && i < half ? (pcm[i * 2] + pcm[i * 2 + 1]) / 2.0 : 0; }

    private void frames() {
        double[] win = new double[WIN], co = new double[WIN / 2], si = new double[WIN / 2], re = new double[WIN], im = new double[WIN], mag = new double[HI + 2];
        int[] rev = new int[WIN];
        for (int i = 0; i < WIN; i++) { win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1)); rev[i] = rev[i >> 1] >> 1 | ((i & 1) != 0 ? WIN / 2 : 0); }
        for (int i = 0; i < WIN / 2; i++) { co[i] = Math.cos(2 * Math.PI * i / WIN); si[i] = -Math.sin(2 * Math.PI * i / WIN); }
        for (int t = 0; t < n; t += 2) {
            for (int i = 0; i < WIN; i++) { int a = t * HOP - WIN / 2 + i, r = rev[i]; re[r] = x(a) * win[i]; im[r] = x(a + HOP) * win[i]; }
            for (int size = 2; size <= WIN; size *= 2) {
                int h = size / 2, by = WIN / size;
                for (int s = 0; s < WIN; s += size) for (int k = 0; k < h; k++) {
                    int p = s + k, q = p + h;
                    double wr = co[k * by], wi = si[k * by], xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr;
                    re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
                }
            }
            for (int f = 0; f < 2 && t + f < n; f++) {
                double top = 0;
                for (int k = LO - 1; k <= HI + 1; k++) {
                    int j = WIN - k;
                    double a = f == 1 ? im[k] + im[j] : re[k] + re[j], b = f == 1 ? re[j] - re[k] : im[k] - im[j];
                    mag[k] = Math.sqrt(a * a + b * b);
                    top = Math.max(top, mag[k]);
                }
                for (int k = LO; k <= HI; k++) {
                    double m = mag[k];
                    if (m <= mag[k - 1] || m < mag[k + 1] || m < top * 0.04) continue;
                    double d = (mag[k + 1] - mag[k - 1]) / (2 * (2 * m - mag[k - 1] - mag[k + 1]) + 1e-9);      // topo entre uma faixa e outra
                    if (count == frame.length) { frame = Arrays.copyOf(frame, count * 2); bin = Arrays.copyOf(bin, count * 2); force = Arrays.copyOf(force, count * 2); }
                    frame[count] = t + f; bin[count] = k + d; force[count++] = Math.sqrt(m);
                }
            }
        }
    }
    private int at(double ms) { return Math.min(n, (int) Math.max(0, Math.round(ms * RATE / 1000 / HOP))); }

    /** pcm mono a 22050 Hz; ms: instante de cada batida no arquivo. Um nome por batida, "" onde não há som. */
    static String[] run(short[] pcm, int len, double[] ms) {
        Harmony h = new Harmony(pcm, len);
        h.frames();
        return h.names(ms);
    }
    private String[] names(double[] ms) {
        int beats = ms.length;
        double up = 0, side = 0;                            // afinação da gravação, na volta de um semitom
        double[] semis = new double[count];
        for (int i = 0; i < count; i++) {
            semis[i] = 12 * (Math.log(bin[i] * RATE / WIN / 440) / Math.log(2)) + 69;
            double a = 2 * Math.PI * semis[i];
            up += force[i] * Math.cos(a); side += force[i] * Math.sin(a);
        }
        double tune = Math.atan2(side, up) / (2 * Math.PI);
        double[] all = new double[n * 12], bass = new double[n * 12];
        for (int i = 0; i < count; i++) {
            double s = semis[i] - tune, off;
            int note = (int) Math.round(s), c = note % 12;
            off = Math.abs(s - note);
            if (off > 0.35) continue;                       // entre duas notas: batuque ou voz escorregando
            double w = force[i] * (1 - off);
            all[frame[i] * 12 + c] += w;
            if (note < 55) bass[frame[i] * 12 + c] += w * (55 - note) / 12;
        }
        double[] score = new double[beats * 72], loud = new double[beats];
        for (int b = 0; b < beats; b++) {
            double[] c = new double[12], g = new double[12];
            int from = at(ms[b]), to = Math.max(from + 1, at(b + 1 < beats ? ms[b + 1] : ms[b] + 500));
            for (int t = from; t < Math.min(n, to); t++) for (int i = 0; i < 12; i++) { c[i] += all[t * 12 + i]; g[i] += bass[t * 12 + i]; }
            double len = 0, deep = 0;
            for (int i = 0; i < 12; i++) { len += c[i] * c[i]; deep = Math.max(deep, g[i]); }
            loud[b] = len = Math.sqrt(len);
            if (len == 0) continue;
            for (int k = 0; k < 6; k++) {
                double size = 0;
                for (double w : WEIGHT[k]) size += w * w;
                size = Math.sqrt(size);
                for (int r = 0; r < 12; r++) {
                    double s = 0;
                    for (int i = 0; i < TONE[k].length; i++) s += c[(r + TONE[k][i]) % 12] * WEIGHT[k][i];
                    score[b * 72 + k * 12 + r] = s / (len * size) - PRICE[k] + (deep > 0 ? 0.28 * g[r] / deep : 0);
                }
            }
        }
        double[] best = new double[72];                     // caminho mais provável: trocar custa, e custa menos no começo do compasso
        int[] back = new int[beats * 72];
        for (int b = 0; b < beats; b++) {
            int top = 0;
            for (int i = 1; i < 72; i++) if (best[i] > best[top]) top = i;
            double jump = best[top] - (b % 4 == 0 ? 0.12 : b % 2 == 0 ? 0.18 : 0.27);
            for (int i = 0; i < 72; i++) {
                boolean stay = best[i] >= jump;
                back[b * 72 + i] = stay ? i : top;
                best[i] = (stay ? best[i] : jump) + score[b * 72 + i];
            }
        }
        int i = 0;
        double peak = 0;
        for (int k = 1; k < 72; k++) if (best[k] > best[i]) i = k;
        for (double v : loud) peak = Math.max(peak, v);
        String[] out = new String[beats];
        for (int b = beats - 1; b >= 0; b--) { out[b] = loud[b] > peak * 0.05 ? NAME[i % 12] + KIND[i / 12] : ""; i = back[b * 72 + i]; }
        return out;
    }
}
