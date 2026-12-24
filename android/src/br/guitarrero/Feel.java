package br.guitarrero;

/** "Jogar sem ouvir": a batida e o erro viram luz na borda, palavra na tela e vibração. Igual a web/js/feel.js. */
final class Feel {
    interface Buzz { void go(int ms, float force); }
    private static final int GAP = 334, LIFE = 320, WORD = 900;     // no máximo 3 pulsos por segundo (fotossensibilidade)

    boolean on;
    private final Buzz buzz;
    private int beat;
    private double at, missAt, quiet;
    private boolean strong;

    Feel(Buzz b) { buzz = b; reset(); }
    void reset() { beat = -1; at = missAt = quiet = -1e9; strong = false; }

    /** i: batida atual; ms: quando ela cai; bar: começo de compasso. */
    void step(int i, double ms, boolean bar, double now) {
        if (!on || i == beat) return;
        beat = i;
        if (now < ms || now - ms > 150 || ms - at < GAP) return;    // atrasada (volta da pausa) ou rápida demais
        at = ms; strong = bar;
        if (now >= quiet) buzz.go(bar ? 45 : 22, bar ? 0.8f : 0.4f);
    }
    void miss(double now) {
        if (!on) return;
        missAt = now;
        if (now >= quiet) { quiet = now + 260; buzz.go(200, 1); }
    }

    /** 0 a 1: força da luz na borda. */
    float light(double now) { double k = 1 - (now - at) / LIFE; return !on || k < 0 || k > 1 ? 0 : (float) (k * (strong ? 1 : 0.55)); }
    void draw(Art a, float vw, double now, boolean star) {
        float k = light(now) * 0.7f;
        int rgb = star ? 0x5abeff : 0xffaa3c;
        for (int i = 0; i < 12 && k > 0; i++) {             // degraus finos no lugar do degradê
            int c = Art.alpha(rgb, k * (12 - i) / 12);
            float x = i * 4, y = i * 2.5f;
            a.rect(x, 0, 4, 360, c); a.rect(vw - x - 4, 0, 4, 360, c);
            a.rect(0, y, vw, 2.5f, c); a.rect(0, 360 - y - 2.5f, vw, 2.5f, c);
        }
        double g = now - missAt;
        if (on && g >= 0 && g < WORD) a.text("IUUUH!", vw / 2 - 170, 190, 30, Art.alpha(0xff8a6a, (float) Math.min(1, (WORD - g) / 250)), 0, true, true);
    }
}
