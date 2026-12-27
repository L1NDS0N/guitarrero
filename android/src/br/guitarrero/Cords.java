package br.guitarrero;

/** Cordas da esteira: vibram no acerto, engrossam na nota segurada, afrouxam no erro e arrebentam quando uma sequência grande acaba. Igual a web/js/strings.js. */
final class Cords {
    static final int PLUCK = 1, LIMP = 2, SNAP = 3, SNAP_MS = 620;
    private static final int N = 48;
    private static final double FAR = Math.log(4.17), PI = Math.PI;
    private static final double[] Z = new double[N + 1];
    static { for (int i = 0; i <= N; i++) Z[i] = Math.exp(FAR * i / N); }
    private final double[] x = new double[N + 1], z = new double[N + 1];
    private final float[] xy = new float[(N + 1) * 4];
    private int n;
    private final Art a;
    private final Board board;
    float cx;                                               // meio da esteira na tela
    Cords(Art a, Board board) { this.a = a; this.board = board; }

    private static int waves(double tom) { return 2 + (int) Math.round(6 * tom); }
    private static double beat(double tom, double t) { return Math.cos(2 * PI * (7 + 7 * tom) * t / 1000); }
    private void put(double px, double pz) { x[n] = px; z[n++] = pz; }

    private void ribbon(float x0, double w0, double w1, int color) {
        for (int i = 0; i < n; i++) {
            int j = i * 2, k = (n * 2 - 1 - i) * 2;
            float y = board.yAt((float) z[i]);
            xy[j] = cx + (float) ((x0 + w0 * x[i] - w1) / z[i]); xy[j + 1] = y;
            xy[k] = cx + (float) ((x0 + (w1 == 0 ? -w0 : w0) * x[i] + w1) / z[i]); xy[k + 1] = y;
        }
        a.poly(xy, n * 2, color);
    }

    /** kind e t: o que aconteceu por último na corda e há quanto tempo; tom de 0 (grave) a 1 (aguda); bend: quanto a pessoa ondula a nota segurada (Tilt). Falso: corda parada, quem chama desenha a linha comum. */
    boolean draw(int kind, double t, double tom, float x0, int rgb, double bend) {
        n = 0;
        if (bend != 0) {
            for (int i = 0; i <= N; i++) put(Tilt.sway(bend, t, (double) i / N), Z[i]);
            ribbon(x0, 1, 1.2, Art.alpha(rgb, 0.75f));
            return true;
        }
        if (kind == PLUCK) {
            double e = Math.exp(-t / 170), amp = (6.5 - 2.5 * tom) * e, w = beat(tom, t);
            if (e < 0.05) return false;
            int k = waves(tom);
            for (int i = 0; i <= N; i++) put(amp * Math.sin(PI * k * i / N), Z[i]);
            ribbon(x0, 1, 0, Art.alpha(rgb, (float) (0.16 * e)));            // rastro da vibração
            for (int i = 0; i <= N; i++) x[i] *= w;
            ribbon(x0, 1, 2.6, Art.alpha(rgb, (float) (0.28 * e)));
            ribbon(x0, 1, 1.2, Art.alpha(rgb, (float) (0.5 + 0.5 * e)));
            return true;
        }
        if (kind == LIMP && t < 480) {
            double e = Math.min(1, t / 60) * Math.min(1, (480 - t) / 320);
            for (int i = 0; i <= N; i++) { double s = Math.sin(PI * i / N); put(e * (13 * s * s + 4 * Math.sin(5 * PI * i / N) * s) * Math.min(1.5, Math.sqrt(Z[i])), Z[i]); }
            ribbon(x0, 1, 1.7, Art.alpha(0xc4bcb8, (float) (0.9 * e)));
            return true;
        }
        if (kind == SNAP && t < SNAP_MS) {                  // duas pontas que se enrolam
            double k = Math.min(1, t / 190), len = 0.47 - 0.18 * k;
            for (int side = 0; side < 2; side++) {
                n = 0;
                for (int i = 0; i < 29; i++) {
                    double q = i / 28.0, pz = Math.exp(FAR * (side == 1 ? 1 - q * len : q * len));
                    put((side == 1 ? 30 : -30) * k * Math.pow(q, 2.2) * Math.cos(5 * q * k) * Math.min(1.6, Math.sqrt(pz)), pz);
                }
                ribbon(x0, 1, 1.7, Art.alpha(0xc4bcb8, (float) (0.9 * Math.min(1, (SNAP_MS - t) / 200))));
            }
            return true;
        }
        return false;
    }

    /** Nota segurada: a corda grossa, com brilho, vibrando dos alvos até ze, onde a nota acaba. */
    void held(double t, double tom, float x0, int rgb, double ze, double bend) {
        if (ze < 1.005) return;
        double amp = (8 - 2.5 * tom) * beat(tom, t);
        int k = waves(tom), m = Math.min(N, Math.max(2, (int) Math.ceil(N * Math.log(ze) / FAR)));
        n = 0;
        for (int i = 0; i <= m; i++) { double pz = Math.pow(ze, (double) i / m), q = Math.log(pz) / FAR; put(amp * Math.sin(PI * k * q) + Tilt.sway(bend, t, q), pz); }
        ribbon(x0, 1, 21, Art.alpha(rgb, 0.07f)); ribbon(x0, 1, 16, Art.alpha(rgb, 0.09f)); ribbon(x0, 1, 11.5, Art.alpha(rgb, 0.13f)); ribbon(x0, 1, 8, Art.alpha(rgb, 0.24f));
        ribbon(x0, 1, 5.6, 0xff000000 | rgb);
        ribbon(x0, 1, 2, 0xebffffff);
    }
}
