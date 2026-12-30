package br.guitarrero;

import android.graphics.Bitmap;

/** O quadrinho com a mão da pessoa (#242): a imagem da câmera, os dedos em linha, a ponta de cada um na cor da pista e quantas vezes por segundo a mão é lida, numa moldura de cordel. Igual a drawHands e mold, em maos.js. */
final class Quadro {
    private static final int[] COLORS = {0xff3fbf4b, 0xffe2392c, 0xfff2c12e, 0xff3c82e6, 0xfff0832a, 0xff9a55d0};        // as cores das pistas
    private static final int[][] BONES = {{0, 1, 2, 3, 4}, {0, 5, 6, 7, 8}, {5, 9, 10, 11, 12}, {9, 13, 14, 15, 16}, {13, 17, 18, 19, 20}, {0, 17}};
    private static final float WIDE = 146, EDGE = 9, TOP = 17;       // a moldura.webp: a largura da imagem, a beirada de papel e o alto, com o prego e o barbante
    private final Art a;
    private Bitmap pic;
    private int seen = -1;
    private final double[][][] drawn = new double[2][][];
    private long drew;
    Quadro(Art a) { this.a = a; }

    /** A moldura em volta da imagem, que fica em x, y, w e h. */
    void mold(float x, float y, float w, float h) {
        float k = w / WIDE;
        a.rect(x, y, w, h, 0xff0b0a18);
        if (a.mold != null) a.image(a.mold, x - EDGE * k, y - (EDGE + TOP) * k, w + 2 * EDGE * k, h + (2 * EDGE + TOP) * k, 255);
    }
    /** A imagem e a mão dentro da moldura; pace: escreve a velocidade. */
    void draw(Eyes e, float x, float y, float w, float h, long t, boolean pace) {
        mold(x, y, w, h);
        if (e == null || !e.live()) return;
        if (pic == null) pic = Bitmap.createBitmap(Eyes.W, Eyes.H, Bitmap.Config.ARGB_8888);
        if (seen != e.seen) { seen = e.seen; e.picture(pic); }
        a.image(pic, x, y, w, h, 255);
        a.rect(x + w / 2 - 0.4f, y, 0.8f, h, 0x40ffe9c0);
        Hands hands = e.hands();
        // A imagem cobre o lugar dela inteiro, cortando o que sobra em cima e embaixo ou dos lados
        double wide = e.wide, vw = Math.max(w, h * wide), vh = vw / wide, x0 = x + (w - vw) / 2, y0 = y + (h - vh) / 2, k = 1 - Math.exp((drew - t) / 22.0);
        drew = t;
        float r = Math.max(1.3f, h / 42);
        a.c.save(); a.c.clipRect(x, y, x + w, y + h);
        for (int side = 0; side < 2; side++) {
            double[][] p = hands.side[side].points, d = drawn[side];
            if (p == null) { drawn[side] = null; continue; }
            if (d == null) { d = drawn[side] = new double[21][2]; for (int i = 0; i < 21; i++) d[i] = p[i].clone(); }
            else for (int i = 0; i < 21; i++) for (int j = 0; j < 2; j++) d[i][j] += (p[i][j] - d[i][j]) * k;       // desliza até a última leitura em vez de saltar
            for (int[] b : BONES) for (int i = 1; i < b.length; i++) a.line((float) (x0 + d[b[i - 1]][0] * vw), (float) (y0 + d[b[i - 1]][1] * vh), (float) (x0 + d[b[i]][0] * vw), (float) (y0 + d[b[i]][1] * vh), r * 0.5f, 0xd9ffe9c0);
            dot(d[4], x0, y0, vw, vh, r * 1.1f, 0xffffe9c0);
            for (int f = 0; f < 3; f++) { int l = Hands.laneOf(side, f, hands.lanes); if (l >= 0) dot(d[8 + 4 * f], x0, y0, vw, vh, r * (hands.side[side].finger == f ? 2 : 1.3f), COLORS[hands.lanes == 2 ? l * 3 : l]); }
        }
        a.c.restore();
        double rate = e.rate();
        if (pace && rate > 0) a.text(Math.round(rate) + "/s", x + w - 3, y + h - Math.max(6, h * 0.1f), Math.max(9, h * 0.14f), Art.CREAM, 1, false, true);
    }
    private void dot(double[] p, double x0, double y0, double vw, double vh, float r, int color) {
        float x = (float) (x0 + p[0] * vw), y = (float) (y0 + p[1] * vh);
        a.circle(x, y, r + 0.4f, 0xff140a0c); a.circle(x, y, r, color);
    }
}
