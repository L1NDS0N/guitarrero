package br.guitarrero;

/** A entrada da música: a praça, a plateia de costas, a tolda e a cortina que abre. Só imagem; o relógio é o da música. Igual a web/js/entrance.js. */
final class Entrance {
    static final int OPENS = 2100, QUICK = 600, COUNT = 1200;           // ms: quando a cortina abre, recomeço, contagem
    static final int FULL = 0, AGAIN = 1, NONE = 2, FADE = 3;           // inteira, só a cortina, nada (volta da pausa), menos movimento
    private static final int[] LONG = {OPENS + 600 + COUNT, COUNT, 0, COUNT};      // cada uma acaba aqui, e só então a primeira nota aparece
    private final Art a;
    private final Hud hud;
    int kind = NONE;
    double clear;                                                       // instante da música em que a esteira fica livre
    int pre;                                                            // quanto a entrada corre antes de a música começar
    double skipped = Double.NaN;                                        // instante em que a pessoa pulou, na sala
    // O ponto da cena, depois de at()
    double e;
    float plaza, open = 1, fall = 1, dark;
    boolean words = true;

    Entrance(Art a, Hud hud) { this.a = a; this.hud = hud; }

    /** first: a primeira nota; ahead: quanto antes ela aparece no fim da esteira; lead: onde a música soa, o mais tarde que a contagem espera. */
    void open(int kind, double first, double ahead, int lead) {
        this.kind = kind; skipped = Double.NaN;
        clear = Math.min(lead, first - ahead);
        pre = (int) Math.ceil(Math.max(0, LONG[kind] - clear));
    }
    private static float soft(double e, double a, double b) { return Hud.soft((e - a) / (b - a)); }
    private static float mix(float a, float b, float k) { return a + (b - a) * k; }

    void at(double now) {
        plaza = dark = 0; open = fall = 1; words = true;
        e = now + pre;
        if (kind == FADE) dark = 1 - soft(e, 0, QUICK);
        else if (kind == AGAIN) { open = soft(e, 60, QUICK); words = e > QUICK / 2; }
        else if (kind == FULL) {
            e = Math.max(e, Double.isNaN(skipped) ? 0 : OPENS + now - skipped);
            plaza = 1 - soft(e, 1820, OPENS); open = soft(e, OPENS, 2700); fall = Hud.clamp((e - 2200) / 600, 0, 1); words = e >= 2800;
        }
    }
    boolean canSkip() { return plaza > 0 && e < OPENS; }

    /** 3, 2, 1 com a esteira ainda vazia. */
    int countAt(double now) { return kind == NONE || now < clear - COUNT || now >= clear ? 0 : (int) Math.ceil((clear - now) / 400); }
    void count(double now) {
        int n = countAt(now);
        if (n == 0) return;
        float k = (float) ((clear - now) % 400 / 400), s = 74 + 14 * k * k, x = hud.vw / 2, y = hud.H > hud.vw ? hud.H * 0.42f : 150;
        a.glow(x, y, 92, 0xff8228, 0.34f);
        a.bit("DISC_ON", x - s / 2, y - s / 2, s, s);
        a.painted("" + n, x, y + 2, s * 0.62f, 0, 0xffffecc4, 0, true);
    }

    private static final int[][] HOUSES = {{-486, 2}, {-388, 3}, {-268, 1}, {-162, 0}, {44, 3}, {164, 2}, {262, 1}, {368, 0}};      // x e casa
    private static final float[][] HOUSE = {{112, 92}, {104, 94.5f}, {96, 103}, {118, 92}};       // largura e altura de cada uma
    private static final float[][] CROWD = {{0, -118, 1, 0.92f, 2}, {1, -46, 0.95f, 0.94f, 2}, {2, 40, 1, 0.9f, 2}, {0, 122, 0.9f, 0.93f, 2},      // figura, x, tamanho, altura, fila
        {1, -212, 1.7f, 1.12f, 1}, {0, -96, 1.75f, 1.18f, 1}, {2, 12, 1.7f, 1.2f, 1}, {1, 104, 1.7f, 1.17f, 1}, {0, 216, 1.7f, 1.12f, 1}, {0, -196, 3.1f, 1.62f, 0}, {1, 178, 3.2f, 1.6f, 0}};
    private static final float[] CHURCH = {-96, 0, -96, 150, -70, 176, -44, 150, -44, 128, 0, 158, 44, 128, 44, 0}, NEAR = {2.3f, 1.35f, 0.8f}, SINK = {78, 62, 40};
    private static final int[][] SIZE = {{68, 133}, {62, 124}, {51, 95}};
    private final float[] tower = new float[16];

    /** Faixa que muda de cor de cima para baixo. */
    private void fade(float y0, float y1, int c0, int c1) {
        int n = Math.max(1, (int) ((y1 - y0) / 6));
        for (int i = 0; i < n; i++) {
            float k = (i + 0.5f) / n;
            int c = 0xff000000;
            for (int s = 0; s < 24; s += 8) c |= (int) mix(c0 >> s & 255, c1 >> s & 255, k) << s;
            a.rect(x0, y0 + (y1 - y0) * i / n, wide, (y1 - y0) / n + 0.6f, c);
        }
    }

    // Tela em pé: a praça de sempre, maior e no meio, com mais céu e mais chão. Aqui, a parte da tela em medidas da praça
    private float x0, wide, y0, y1;
    private void square() {
        float zoom = hud.H > hud.vw ? 1.45f : 1, lift = hud.H > hud.vw ? hud.H * 0.44f - 180 * zoom : 0;
        wide = hud.vw / zoom; x0 = 0; y0 = -lift / zoom; y1 = y0 + hud.H / zoom;
        a.c.save(); a.c.translate(0, lift); a.c.scale(zoom, zoom);
        painted();
        a.c.restore();
    }
    private void painted() {
        float w = wide, tall = a.marks.get("T.tall")[0], k = soft(e, 0, 1650), into = soft(e, 1500, 2100), tw = mix(mix(176, 372, k), 1500, into * into);
        float far = (float) Math.pow(tw / 176, 0.45), cx = w / 2, th = tw * tall, my = (a.marks.get("T.left")[1] + a.marks.get("T.right")[1]) / 2 * th, ty = mix(mix(150, 168, k), 180, into) - my, ground = ty + th;
        fade(y0, 216, 0x070a22, 0x1a1c48); fade(216, y1, 0x1a1c48, 0x0c0810);
        for (int i = 0; i < 40; i++) a.rect(i * 137.5f % w, y0 + 6 + i * 53 % (110 - y0), 0.9f, 0.9f, 0xb3dce2ff);
        float floor = mix(236, 262, k) + into * 60;
        for (int i = 0; i < 8; i++) { tower[i * 2] = cx + (CHURCH[i * 2] + 30) * far; tower[i * 2 + 1] = floor - CHURCH[i * 2 + 1] * far; }
        a.poly(tower, 8, 0xff161226);                       // a igreja, ao fundo
        for (int[] h : HOUSES) {                            // a luz da tolda bate na quina mais perto dela
            float hw = HOUSE[h[1]][0], hh = HOUSE[h[1]][1];
            a.c.save(); a.c.translate(cx + (h[0] + hw / 2) * far, floor - (hh - 3) * far); if (h[0] > 0) a.c.scale(-1, 1);
            a.bit("T_HOUSE" + h[1], -hw / 2 * far, 0, hw * far, hh * far);
            a.c.restore();
        }
        fade(floor, y1, 0x2a1a1a, 0x0a0608);
        a.bit("GROUND", cx - 450 * far, floor, 900 * far, 131 * far);
        a.glow(cx, ground, tw * 0.9f, 0xff7828, 0.20f);
        for (int s = -1; s < 2; s += 2) for (int i = 0; i < 9; i++) {      // varal de lâmpadas
            float v = i / 8f, x = cx + s * (70 + v * 300) * far, y = (40 + 26 * (float) Math.sin(v * Math.PI) + (i & 1) * 5) * mix(1, 0.7f, k) - into * 90;
            a.glow(x, y, 13 * far, 0xffbe64, 0.75f); a.glow(x, y, 4.5f * far, 0xfff0c8, 1);
        }
        a.bit("T_TENT", cx - tw / 2, ty, tw, th);
        for (float[] p : CROWD) {                           // quem está mais perto passa mais depressa e some por baixo
            int id = (int) p[0], row = (int) p[4];
            float z = 1 + (tw / 176 - 1) * NEAR[row] * 0.62f, s = p[2] * z * 0.92f, u = cx + p[1] * z * (row == 0 ? 1.12f : 1), v = 190 + (p[3] - 0.62f) * 150 + (z - 1) * SINK[row], pw = SIZE[id][0] * s, ph = SIZE[id][1] * s;
            if (v > y1 + 6) continue;
            a.bit("T_CROWD" + id, u - pw / 2, v, pw, ph);
        }
    }

    /** A praça por cima de tudo, enquanto não chegou à boca do teatro. */
    void draw(boolean bar, boolean touch) {
        if (plaza > 0) {
            square();
            if (plaza < 1) { a.fade = 1 - plaza; hud.shut(0); hud.mouth(bar); a.fade = 1; }
            if (e < 1700) a.painted(touch ? "Toque para pular" : "Aperte um botão para pular", hud.vw - 14, hud.H - 16, 15, 0, 0xffe6d6be, 1, false);
        }
        if (dark > 0) a.rect(0, 0, hud.vw, hud.H, Art.alpha(0x080408, dark));
    }
}
