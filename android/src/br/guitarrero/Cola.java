package br.guitarrero;

import java.util.List;

/** O dedo no adesivo (#206, #208): onde ele está, quem foi tocado, e arrastar, girar e esticar. Só contas, iguais a web/js/cola.js, por roteiro em tests/oficina_test.mjs.
 *  Tudo em pontos da folha da peça (Pintor.Box), com y para baixo. */
final class Cola {
    private static final double RAY = 110;                  // pontos por raio nos relevos
    private Cola() {}
    /** O maior tamanho em que o bicho cabe no meio da peça: entre os botões e o pisante, ou na tela do alto-falante. */
    static int fit(Pintor.Box p, Oficina.Piece b) { boolean c = p == Pintor.CABINET; return (int) Math.min(100, Math.floor(100 * Math.min((c ? 2.6 : 2.5) * RAY / b.w, (c ? 1.95 : 2.3) * RAY / b.h))); }
    private static double[] mid(Pintor.Box p, Oficina.Sticker a) { return new double[] {p.x + p.cx + a.x / 100.0 * p.r, p.y + p.cy - a.y / 100.0 * p.r}; }
    private static double half(Pintor.Box p, int side, Oficina.Sticker a) { return side * (p.r / RAY / 200 * a.size); }
    /** Os quatro cantos, do alto à esquerda, como o relógio. O terceiro é o que estica. */
    static double[][] corners(Pintor.Box p, Oficina.Piece b, Oficina.Sticker a) {
        double[] m = mid(p, a);
        double w = half(p, b.w, a), h = half(p, b.h, a), c = Math.cos(a.turn * Math.PI / 180), s = Math.sin(a.turn * Math.PI / 180);
        double[][] q = {{-w, -h}, {w, -h}, {w, h}, {-w, h}};
        for (double[] v : q) { double x = m[0] + v[0] * c - v[1] * s, y = m[1] + v[0] * s + v[1] * c; v[0] = x; v[1] = y; }
        return q;
    }
    private static boolean on(Pintor.Box p, Oficina.Piece b, Oficina.Sticker a, double x, double y) {
        double[] m = mid(p, a);
        double c = Math.cos(a.turn * Math.PI / 180), s = Math.sin(a.turn * Math.PI / 180), u = x - m[0], v = y - m[1];
        return Math.abs(u * c + v * s) < half(p, b.w, a) && Math.abs(v * c - u * s) < half(p, b.h, a);
    }
    /** Quem está debaixo do dedo: primeiro o escolhido, depois do de cima para o de baixo; -1: ninguém. beasts: o bicho de cada um. */
    static int hit(Pintor.Box p, List<Oficina.Piece> beasts, List<Oficina.Sticker> list, int now, double x, double y) {
        if (now >= 0 && now < list.size() && on(p, beasts.get(now), list.get(now), x, y)) return now;
        for (int i = list.size() - 1; i >= 0; i--) if (on(p, beasts.get(i), list.get(i), x, y)) return i;
        return -1;
    }
    private static double[] span(double[] a, double[] b) { return new double[] {Math.hypot(b[0] - a[0], b[1] - a[1]), Math.atan2(b[1] - a[1], b[0] - a[0])}; }
    private static double[] mean(double[][] at) { return new double[] {(at[0][0] + at[1][0]) / 2, (at[0][1] + at[1][1]) / 2}; }

    /** Um adesivo na mão. */
    static final class Grip {
        final boolean two, pull;
        private final Pintor.Box p;
        private final Oficina.Sticker a;
        private final double dx, dy;
        private final double[] span;
        /** at: um dedo, ou dois; pull: pelo canto que estica. */
        Grip(Pintor.Box p, Oficina.Sticker a, double[][] at, boolean pull) {
            this.p = p; this.a = a; two = at.length > 1; this.pull = !two && pull;
            double[] m = mid(p, a), c = two ? mean(at) : at[0];
            dx = c[0] - m[0]; dy = c[1] - m[1]; span = two ? span(at[0], at[1]) : span(m, at[0]);
        }
        /** Os dedos andaram: x, y, tamanho e giro, que Sticker põe nos limites. */
        int[] drag(double[][] at) {
            double[] c = two ? mean(at) : at[0], now = two ? span(at[0], at[1]) : pull ? span(mid(p, a), at[0]) : null;
            double k = now != null ? now[0] / Math.max(4, span[0]) : 1, r = now != null ? (now[1] - span[1]) / (Math.PI / 180) : 0;
            return new int[] {pull ? a.x : (int) Math.round((c[0] - dx - p.x - p.cx) / p.r * 100), pull ? a.y : (int) Math.round((p.y + p.cy - c[1] + dy) / p.r * 100), (int) Math.round(a.size * k), (int) Math.round(a.turn + r)};
        }
    }
}
