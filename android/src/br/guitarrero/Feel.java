package br.guitarrero;

/** O que se sente e se vê na batida: vibração (de fábrica) e luzes (opção), com a palavra do erro escrita. Igual a web/js/feel.js. */
final class Feel {
    interface Buzz { void go(int ms, float force); }        // ms 0 para
    private static final int GAP = 334, LIFE = 320, WORD = 900;     // no máximo 3 pulsos por segundo (fotossensibilidade)
    static final float HUM = 0.2f;                          // força do zumbido; abaixo de 0,3 o aparelho sem controle de força vibra picotado

    boolean on = true, hum = true, lights;                  // vibração, zumbido no modo azul, luzes
    private final Buzz buzz;
    private int beat, rank, mult;
    private double at, missAt, quiet, until, second, humming, sp, snap, pull, big;
    private boolean strong, star;

    Feel(Buzz b) { buzz = b; reset(); }
    void reset() {
        beat = -1; at = missAt = quiet = until = snap = pull = big = -1e9; strong = star = false;
        rank = 0; mult = 1; second = humming = sp = 0;
    }

    /** level: vibração fraca não corta uma mais forte que ainda não acabou. */
    private void tap(int ms, float force, int level, double now) {
        if (!on || now < until && level < rank) return;
        until = now + ms; rank = level; humming = 0;        // corta o zumbido, que volta em seguida
        buzz.go(ms, force);
    }
    /** Acabou, pausou ou saiu: nada de zumbido esquecido. */
    void stop() { second = 0; if (humming != 0) { humming = 0; buzz.go(0, 0); } }

    /** i: batida atual; ms: quando ela cai; bar: começo de compasso; p: a partida. */
    void step(int i, double ms, boolean bar, double now, Rules p) {
        if (p != null) watch(now, p);
        if (i != beat) {
            beat = i;
            if (now >= ms && now - ms <= 150 && ms - at >= GAP) {   // senão, atrasada (volta da pausa) ou rápida demais
                at = ms; strong = bar;
                if (now >= quiet) tap(bar ? 45 : 22, bar ? 0.8f : 0.4f, 1, now);
            }
        }
        if (second != 0 && now >= second) { second = 0; tap(30, 0.8f, 3, now); }
        if (on && hum && star && now >= until && now >= humming - 100) { humming = now + 600; buzz.go(600, HUM); }
    }
    // Do mais forte ao mais fraco: corda arrebentada, garrafa, cachaça ganha ou multiplicador, combinação grande, arrastar, batida
    private void watch(double now, Rules p) {
        int m = p.spOn ? p.mult() / 2 : p.mult();
        double cut = -1e9;
        for (int l = 0; l < p.lanes; l++) if (p.cord[l] == Cords.SNAP) cut = Math.max(cut, p.cordAt[l]);
        if (cut > snap) tap(320, 1, 6, now);
        if (p.spOn && !star) tap(260, 1, 5, now);
        if (!p.spOn && star) stop();
        star = p.spOn;
        if (m > mult || p.sp - sp >= Rules.SP_MAX / 8) { tap(30, 0.8f, 3, now); second = now + 110; }
        if (p.bigAt > big) tap(60, 1, 3, now); else if (p.pulled > pull) tap(18, 0.7f, 2, now);
        snap = cut; mult = m; sp = p.sp; big = p.bigAt; pull = p.pulled;
    }
    void miss(double now) {
        missAt = now;
        if (now >= quiet) { quiet = now + 260; tap(200, 1, 4, now); }
    }
    /** Perdeu o jogo. */
    void fail(double now) { stop(); tap(600, 1, 7, now); }

    /** 0 a 1: força da luz. */
    float light(double now) { double k = 1 - (now - at) / LIFE; return !lights || k < 0 || k > 1 ? 0 : (float) (k * (strong ? 1 : 0.55)); }
    /** Clarão no horizonte do cenário (scene.c), 0xRRGGBB. */
    int lamp(double now, int rgb) {
        float k = light(now);
        return Math.round((rgb >> 16 & 255) * k) << 16 | Math.round((rgb >> 8 & 255) * k) << 8 | Math.round((rgb & 255) * k);
    }
    void draw(Art a, float vw, float vh, double now, int rgb) {
        float k = light(now) * 0.13f;
        for (int i = 0; i < 12 && k > 0; i++) {             // degraus finos no lugar do degradê
            int c = Art.alpha(rgb, k * (12 - i) / 12);
            float x = i * 3.3f, y = i * 2;
            a.rect(x, 0, 3.3f, vh, c); a.rect(vw - x - 3.3f, 0, 3.3f, vh, c);
            a.rect(0, y, vw, 2, c); a.rect(0, vh - y - 2, vw, 2, c);
        }
        double g = now - missAt;
        if (lights && g >= 0 && g < WORD) a.text("IUUUH!", vh > vw ? vw / 2 : vw / 2 - 170, vh > vw ? vh * 0.42f : 190, 30, Art.alpha(0xff8a6a, (float) Math.min(1, (WORD - g) / 250)), 0, true, true);
    }
}
