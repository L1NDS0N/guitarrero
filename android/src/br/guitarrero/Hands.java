package br.guitarrero;

/** A mão na frente da câmera vira pistas: igual a web/js/hands.js, conferido por roteiro. Entram os 21 pontos por mão (Eyes); sai o que cada mão belisca. */
class Hands {
    static final double PRESS = 0.33, FREE = 0.5;           // distância das pontas pelo tamanho da mão: encostou, soltou
    private static final int[] TIP = {8, 12, 16};           // indicador, médio e anelar
    private static final double LOST = 130, OPEN = 300, HIGH = 0.3;
    /** Pista de cada dedo (0 indicador, 1 médio, 2 anelar), do meio da esteira para fora; -1, o dedo não toca nada. */
    static int laneOf(int side, int finger, int lanes) { int left = lanes + 1 >> 1, l = side == 1 ? left + finger : left - 1 - finger; return side == 1 && l >= lanes ? -1 : l; }
    private static double far(double[][] p, int a, int b, double wide) { return Math.hypot((p[a][0] - p[b][0]) * wide, p[a][1] - p[b][1]); }
    /** Quanto falta para o polegar encostar em cada dedo. */
    static double[] gaps(double[][] p, double wide) {
        double size = Math.max(far(p, 0, 9, wide), far(p, 5, 17, wide) * 1.2);
        if (size == 0) size = 1;
        double[] g = new double[3];
        for (int i = 0; i < 3; i++) g[i] = far(p, 4, TIP[i], wide) / size;
        return g;
    }
    private static boolean open(double[][] p, double wide) {
        for (int t = 8; t <= 20; t += 4) if (!(far(p, t, 0, wide) > far(p, t - 2, 0, wide) * 1.12)) return false;
        double[] g = gaps(p, wide);
        return Math.min(g[0], Math.min(g[1], g[2])) > FREE;
    }

    static final class Side { double seen = -1e9, t, since; int finger = -1, lane = -1, maybe = -1, next = -1; double[] gap; volatile double[][] points; }
    interface Out { void event(double t, int held); void star(); }
    final int lanes;
    final Side[] side = {new Side(), new Side()};
    private final int[] now = {-1, -1};
    private double up;
    int held;
    Hands(int lanes) { this.lanes = lanes; }

    /** Lê o que a mão faz e devolve a hora da mudança; a pista fica em s.next. */
    double touch(Side s, int k, double[][] p, double t, double wide) {
        double[] gap = gaps(p, wide);
        int near = 0, was = s.finger;
        for (int f = 0; f < 3; f++) if (laneOf(k, f, lanes) < 0) gap[f] = 9;
        for (int f = 1; f < 3; f++) if (gap[f] < gap[near]) near = f;
        if (gap[near] < PRESS && (was < 0 || gap[was] > PRESS)) s.finger = near;        // de um dedo para o outro sem abrir a mão também vale
        else if (was >= 0 && gap[was] > FREE) s.finger = -1;
        double at = t;
        if (s.finger != was) {
            int f = s.finger >= 0 ? s.finger : was;
            double line = s.finger >= 0 ? PRESS : FREE, a = s.gap == null ? gap[f] : s.gap[f], b = gap[f];
            if (a != b) at = s.t + (t - s.t) * Math.min(1, Math.max(0, (line - a) / (b - a)));
        }
        s.gap = gap;
        s.next = s.finger < 0 ? -1 : laneOf(k, s.finger, lanes);
        return at;
    }
    /** Notícia da mão k: t é quando a imagem foi feita; p, os pontos, já como no espelho, ou null se ela não está ali; wide, largura da imagem pela altura. */
    void see(double t, int k, double[][] p, double wide, Out out) {
        Side s = side[k];
        s.points = p;
        if (p != null || t - s.seen > LOST) {
            double at = t;
            if (p != null) { at = touch(s, k, p, t, wide); s.seen = s.t = t; } else { s.finger = s.next = -1; s.gap = null; }
            int lane = s.next;
            if (lane != s.lane) {
                s.lane = now[k] = lane;
                held = (now[0] < 0 ? 0 : 1 << now[0]) | (now[1] < 0 ? 0 : 1 << now[1]);
                out.event(at, held);
            }
        }
        boolean both = true;
        for (Side x : side) { double[][] q = x.points; both = both && q != null && q[12][1] < HIGH && open(q, wide); }
        if (!both) up = 0; else if (up == 0) up = t;
        if (up > 0 && t - up >= OPEN) { up = -1; out.star(); }         // uma vez só: é preciso baixar as mãos para soltar outro
    }
}
