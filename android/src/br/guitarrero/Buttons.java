package br.guitarrero;

/** O desenho dos botões, num lugar só (#192); na web é o começo de style.css. Quem guarda onde estão e o que fazem é a Game. */
final class Buttons {
    static final int SEAL = 0xffbe2a16, DEEP = 0xff7e160a, CLAY = 0xfff6e2b0, OFF = 0xffc4b69a, OFF_INK = 0xff544634, OFF_PART = 0xff7e6c50, EDGE = 0xffffb070;
    static final int BLUE = 0xff1c56b0, EMBER = 0xffff9a3c;                   // o foco: azul no papel, brasa no escuro
    /** 48 dp do Moto G24 deitado, nas medidas do jogo. */
    static final float LEAST = 42;
    private static final float R = 6, LINE = 2.2f;

    /** main: o principal da tela; on: escolhido; down: o dedo está em cima; off: não dá; focus: a cor do contorno, ou 0. */
    static void box(Art a, float x, float y, float w, float h, boolean main, boolean on, boolean down, boolean off, int focus) {
        if (focus != 0) a.round(x - 5, y - 5, w + 10, h + 10, R + 5, focus);
        else if (!down && !off) a.round(x - LINE / 2 + 1, y + 2.5f, w + LINE, h + LINE / 2, R + 1, 0x662a1510);
        a.round(x - LINE / 2, y - LINE / 2, w + LINE, h + LINE, R + LINE / 2, off ? OFF_INK : Art.INK);
        a.round(x + LINE / 2, y + LINE / 2, w - LINE, h - LINE, R - LINE / 2, fill(main, on, down, off));
        if (main && !off) a.border(x + 4, y + 4, w - 8, h - 8, 3, 1, EDGE);
    }
    private static int fill(boolean main, boolean on, boolean down, boolean off) { return off ? OFF : main ? down ? DEEP : SEAL : on ? down ? DEEP : SEAL : down ? SEAL : CLAY; }
    static int ink(boolean main, boolean on, boolean down, boolean off) { return off ? OFF_INK : main || on || down ? Art.CREAM : Art.INK; }

    /** A letra no meio; o Voltar leva a seta, em qualquer tela. */
    static void label(Art a, String s, float x, float y, float w, float h, float size, boolean main, int ink) {
        boolean back = s.equals("Voltar");
        if (main) size = a.shrink(new String[] {s}, size, w - 14); else size = Math.min(size, size * (w - (back ? 20 : 6)) / Math.max(1, a.width(s, size)));
        a.text(s, x + w / 2 + (back ? 7 : 0), y + h / 2, size, ink, 0, main, false);
        if (back) arrow(a, x + w / 2 - a.width(s, size) / 2 - 5, y + h / 2, ink);
    }
    /** O X das janelas: redondo, de centro cx, cy. */
    static void close(Art a, float cx, float cy, float r, boolean down, int focus) {
        if (focus != 0) a.circle(cx, cy, r + 5, focus); else if (!down) a.circle(cx + 1, cy + 3, r + 1, 0x662a1510);
        a.circle(cx, cy, r + LINE / 2, Art.INK); a.circle(cx, cy, r - LINE / 2, down ? SEAL : CLAY);
        int ink = down ? Art.CREAM : Art.INK; float d = r * .36f;
        a.line(cx - d, cy - d, cx + d, cy + d, 3, ink); a.line(cx - d, cy + d, cx + d, cy - d, 3, ink);
    }
    /** Os botões redondos do tocador: -1 a música de antes, 1 a seguinte, 0 ouvir e 2 pausar, que são vermelhos. */
    static void play(Art a, float cx, float cy, float r, int what, boolean down, int focus) {
        boolean red = what == 0 || what == 2;
        if (focus != 0) a.circle(cx, cy, r + 5, focus); else if (!down) a.circle(cx + 1, cy + 3, r + 1, 0x662a1510);
        a.circle(cx, cy, r + LINE / 2, Art.INK); a.circle(cx, cy, r - LINE / 2, red ? down ? DEEP : SEAL : down ? SEAL : CLAY);
        int ink = red || down ? Art.CREAM : Art.INK;
        if (what == 2) { a.rect(cx - 6, cy - 7, 4.4f, 14, ink); a.rect(cx + 1.6f, cy - 7, 4.4f, 14, ink); return; }
        int n = what == 0 ? 1 : 2, h = what == 0 ? 8 : 6;
        for (int k = 0; k < n; k++) for (int i = 0; i < h * 2; i++) {
            float w = (what == 0 ? 13f : 8f) * (1 - Math.abs(i - h + .5f) / h), x = what == 0 ? cx - 5 : what > 0 ? cx - 7 + k * 8 : cx + 7 - k * 8 - w;
            a.rect(x, cy - h + i, w, 1.05f, ink);
        }
    }
    private static void arrow(Art a, float x, float y, int ink) { a.line(x + 2.5f, y - 5.5f, x - 3, y + 0.4f, 2.2f, ink); a.line(x - 3, y - 0.4f, x + 2.5f, y + 5.5f, 2.2f, ink); }

    /** Uma parte do grupo: i de n, com a divisória entre duas que não estão escolhidas. */
    static void part(Art a, String s, float x, float y, float w, float h, boolean on, boolean down, boolean bar, int focus) {
        if (focus != 0) a.round(x - 4, y - 4, w + 8, h + 8, R + 4, focus);
        if (focus != 0 || on || down) {
            a.round(x - LINE / 2, y - LINE / 2, w + LINE, h + LINE, R + LINE / 2, Art.INK);
            a.round(x + LINE / 2, y + LINE / 2, w - LINE, h - LINE, R - LINE / 2, fill(false, on, down, false));
        } else if (bar) a.rect(x - 0.5f, y + h * .22f, 1, h * .56f, 0x992a1510);
        label(a, s, x, y, w, h, 14.5f, false, ink(false, on, down, false));
    }
}
