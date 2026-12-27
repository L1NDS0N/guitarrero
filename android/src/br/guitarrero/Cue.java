package br.guitarrero;

/** O comando que quebra a garrafa, embaixo do DALE, para o que está na mão: SACODE no celular, ESPAÇO no teclado, o botão no controle. Igual a web/js/cue.js. */
final class Cue {
    static final int KEYS = 1, PAD = 2;
    volatile int hand;                                      // última tecla: de teclado (KEYS) ou de controle (PAD); 0: nenhuma, como no MIDI
    private final Art a;
    private final float[] xy = new float[16];
    Cue(Art a) { this.a = a; }

    /** Dá para quebrar a garrafa agora (no duelo, soltar o feitiço). */
    static boolean ready(Rules p) { return p.duel ? !p.powers.isEmpty() : p.sp >= Rules.SP_MIN && !p.spOn; }
    /** A garrafa pronta treme um pouco, descansa e treme de novo: de -1 a 1. */
    static double quiver(double now) { double k = Math.abs(now) % 1800 / 540; return k < 1 ? Math.sin(Math.PI * k) * Math.sin(now / 26) : 0; }

    private void box(float x, float y, float w, float h, float r, int color) {       // cantos cortados
        float[] p = {x + r, y, x + w - r, y, x + w, y + r, x + w, y + h - r, x + w - r, y + h, x + r, y + h, x, y + h - r, x, y + r};
        System.arraycopy(p, 0, xy, 0, 16);
        a.poly(xy, 8, color);
    }
    private void phone(float x, float y, double now, boolean still) {       // o celular balançando, com os riscos do vaivém
        a.c.save(); a.c.translate(x, y);
        if (!still) a.c.rotate((float) Math.toDegrees(Math.sin(now / 75) * 0.3));
        box(-13, -8, 26, 16, 2, 0xff140806); box(-12, -7, 24, 14, 1.6f, 0xffffe6b0); a.rect(-8.5f, -5.2f, 17, 10.4f, 0xff3a6ea8); a.circle(10.2f, 0, 1, 0xff140806);
        a.c.restore();
        for (int s = -1; s < 2; s += 2) for (int i = 0; i < 4; i++) {
            double b = -0.5 + i * 0.25, e = b + 0.25;
            a.line(x + s * 17 * (float) Math.cos(b), y + 17 * (float) Math.sin(b), x + s * 17 * (float) Math.cos(e), y + 17 * (float) Math.sin(e), 1.8f, 0xffaee8ff);
        }
    }
    /** high: a altura da tela em pé, ou 0. touch: jogando com o dedo, e as peças ficam mais em cima; shakes: o sensor está lendo. still: menos movimento. */
    void draw(Rules p, float vw, float high, boolean touch, boolean shakes, double now, boolean still) {
        if (!ready(p)) return;
        float x = vw - (high > 0 ? 44 : touch ? 124 : p.duel ? 56 : 80), y = high > 0 ? high - Hud.DALE_Y + 24 : touch ? 162 : p.duel ? 180 : 211;       // embaixo da plaquinha, fora da esteira
        if (touch && shakes) { phone(x - 33, y, now, still); a.text("SACODE!", x - 12, y, 15, 0xffffe6b0, -1, false, true); }
        else if (touch || hand == 0) a.text("TOQUE!", x, y, 15, 0xffffe6b0, 0, false, true);
        else {
            float w = hand == KEYS ? 66 : 60, r = hand == KEYS ? 3 : 6;
            box(x - w / 2 - 1.2f, y - 10.2f, w + 2.4f, 22.4f, r, 0xff140806); box(x - w / 2, y - 9, w, 20, r, 0xff8a6a4c); box(x - w / 2, y - 9, w, 17, r, 0xffffe6b0);
            a.text(hand == KEYS ? "ESPAÇO" : "SELECT", x, y, 13, 0xff2a1510, 0, false, false);
        }
    }
}
