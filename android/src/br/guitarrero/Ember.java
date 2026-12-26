package br.guitarrero;

/** Luz de fogueira: o clarão com faísca e fumacinha, e o gesto que aponta para onde o dedo vai. Serve a qualquer figura da esteira. Igual a web/js/ember.js, conferido por roteiro. */
final class Ember {
    static final double BEAT = 720;                         // ms de um gesto inteiro
    private final Art a;
    float ox, oy;                                           // de aim: quanto a figura andou
    /** De spark e rise. */
    static final class Bit { double x, y, size; }
    private final Bit b = new Bit();

    Ember(Art a) { this.a = a; }
    private static double part(double v) { return v - Math.floor(v); }
    private static double clamp(double v) { return Math.min(1, Math.max(0, v)); }

    /** O gesto, de 0 (parada) a 1 (no fim do caminho): espera, vai depressa, segura e volta sem pressa. */
    static double push(double now) {
        double t = part(now / BEAT), back = clamp((t - 0.62) / 0.38);
        return (1 - Math.pow(1 - clamp((t - 0.08) / 0.32), 3)) * (1 - back * back * (3 - 2 * back));
    }
    /** Faísca i do gesto: x é quanto andou na direção e y, quanto subiu. Sai quando a figura arranca. */
    static void spark(double now, int i, Bit o) {
        double t = clamp((part(now / BEAT) - 0.14 - i * 0.07) / 0.5);
        o.x = t * (0.75 + i * 0.2); o.y = 0.5 * Math.sin(i * 2.4 + 1) * t + 0.35 * t * t; o.size = t > 0 && t < 1 ? (1 - t) * (1 - i * 0.12) : 0;
    }
    /** Brasa i que sobe do fogo. */
    static void rise(double now, int i, Bit o) {
        double t = part(now / 1100 + i * 0.37);
        o.x = Math.sin(i * 2.4 + t * 3) * (0.35 + 0.3 * t); o.y = t; o.size = Math.sin(Math.PI * t) * (1 - 0.5 * t);
    }
    /** Fogo não brilha por igual. */
    static double flicker(double now) { return 0.86 + 0.09 * Math.sin(now / 90) + 0.05 * Math.sin(now / 37); }

    private void lit(String id, double x, double y, double r, double al) { a.lit(id, (float) (x - r), (float) (y - r), (float) r * 2, (float) r * 2, (float) al); }
    private void puff(double x, double y, double r, double al) { veil("PUFF", x - r, y - r, r * 2, r * 2, al); }
    private void veil(String id, double x, double y, double w, double h, double al) { float was = a.fade; a.fade = (float) (was * clamp(al)); a.bit(id, (float) x, (float) y, (float) w, (float) h); a.fade = was; }

    /** Clarão de raio r. blue: chama azul; still: parado, sem faísca nem fumaça; n: quantas faíscas. */
    void fire(double x, double y, double r, double now, boolean blue, boolean still, double al, int n) {
        String f = blue ? "_SP" : "";
        if (!still && n > 0) for (int i = 0; i < 2; i++) { rise(now * 0.6, i + 5, b); puff(x + b.x * r * 0.6, y - (0.35 + b.y) * r, r * (0.25 + 0.3 * b.y), al * 0.30 * b.size); }
        lit("EMBER" + f, x, y, r, al * (still ? 0.9 : flicker(now)));
        if (!still) for (int i = 0; i < n; i++) { rise(now, i, b); lit("FAISCA" + f, x + b.x * r * 0.8, y - b.y * r, 1 + r * 0.07 * b.size, al * Math.min(1, b.size * 1.4)); }
    }

    /** O que aponta: fio de fogo e fuligem em volta (halo, com a direção dx, dy) e, de perto (near), a faísca que corre na frente e a fumacinha que fica. Deixa em ox e oy quanto a figura andou. */
    void aim(String halo, double x, double y, double r, int dx, int dy, double now, boolean blue, boolean still, boolean near, double al) {
        String f = blue ? "_SP" : "";
        double push = still ? 0 : push(now), go = push * r * 0.55, z = clamp((part(now / BEAT) - 0.2) / 0.7);
        ox = (float) (dx * go); oy = (float) (dy * go);
        if (near && !still && z > 0 && z < 1) puff(x - dx * r * (0.9 + 0.25 * z), y - dy * r * (0.9 + 0.25 * z) - r * 0.4 * z, r * (0.28 + 0.3 * z), al * 0.6 * Math.sin(Math.PI * z));
        a.c.save(); a.c.translate((float) x + ox, (float) y + oy); a.c.rotate(dy < 0 ? -90 : dx < 0 ? 180 : 0);
        veil(halo + f, -r * 1.5, -r * 0.75, r * 3, r * 1.5, al * (still ? 1 : flicker(now)));
        a.c.restore();
        if (!near || still) return;
        lit("EMBER" + f, x + ox + dx * r * 0.7, y + oy + dy * r * 0.7, r * 0.8, al * 0.75 * push);      // a ponta esquenta quando arranca
        for (int i = 0; i < 4; i++) {
            spark(now, i, b);
            if (b.size == 0) continue;
            double q = r * (0.7 + b.x * 1.1), w = r * b.y * 0.7;
            lit("FAISCA" + f, x + dx * q + dy * w, y + dy * q - Math.abs(dx) * w, 1 + r * 0.24 * b.size, al * Math.min(1, b.size * 1.6));
        }
    }

    /** Chama azul por trás da plaquinha da garrafa. */
    void plate(float x, float y, float w, double now, boolean still) {
        fire(x + w / 2, y + 6, w * 0.75, now, true, still, 0.8, 3);
        for (int i = 0; i < 4; i++) { float h = w * (i % 3 != 0 ? 0.62f : 0.46f); a.light("FLAME_SP" + (still ? i * 2 : (int) Math.floor(Math.abs(now) / 80 + i * 3) & 7), x + w * (0.02f + i * 0.235f), y + 8 - h, w * 0.26f, h); }
    }
    /** Punhado de faíscas que se espalha; k vai de 0 a 1. */
    void burst(double x, double y, double r, double k, boolean blue) {
        if (k <= 0 || k >= 1) return;
        lit(blue ? "EMBER_SP" : "EMBER", x, y, r * (0.7 + 0.3 * k), 1 - k);
        for (int i = 0; i < 10; i++) {
            double q = i * Math.PI / 5 + 0.3 * Math.sin(i * 7), d = r * (0.35 + (0.55 + 0.2 * (i % 3)) * (1 - (1 - k) * (1 - k)));
            lit(blue ? "FAISCA_SP" : "FAISCA", x + Math.cos(q) * d, y + Math.sin(q) * d + r * 0.35 * k * k, 1 + r * 0.06 * (1 - k), 1 - k);
        }
    }
}
