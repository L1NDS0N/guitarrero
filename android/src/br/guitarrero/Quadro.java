package br.guitarrero;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;

/** O quadrinho com a mão da pessoa (#242): a imagem da câmera, os dedos em linha, a ponta de cada um na cor da pista e quantas vezes por segundo a mão é lida, numa moldura de cordel. Igual a drawHands e mold, em maos.js. */
final class Quadro {
    static final int[] COLORS = {0xff3fbf4b, 0xffe2392c, 0xfff2c12e, 0xff3c82e6, 0xfff0832a, 0xff9a55d0};        // as cores das pistas
    static final int[][] BONES = {{0, 1, 2, 3, 4}, {0, 5, 6, 7, 8}, {5, 9, 10, 11, 12}, {9, 13, 14, 15, 16}, {13, 17, 18, 19, 20}, {0, 17}};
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
    /** O desenho da letra l de Libras, no quadrado de lado s, como no espelho. */
    void sign(int l, float x, float y, float s) {
        if (a.signs == null) return;
        float k = a.signs.getHeight();
        a.c.save(); a.c.translate(x + s, y); a.c.scale(-1, 1); a.part(a.signs, 1, Math.round(l * k), 0, Math.round(k), Math.round(k), 0, 0, s, s, 255); a.c.restore();
    }
    /** Em Libras, o sinal que vem aí, à esquerda da mão. */
    private void sheet(int mask, float x, float y, float h) {
        a.rect(x, y, h, h, 0xff0b0a18);
        float each = h / Math.max(1, Integer.bitCount(mask)), at = x;
        for (int l = 0; l < 6; l++) if ((mask >> l & 1) != 0) { sign(l, at, y + h - each, each); a.text(Libras.KEYS[l], at + h * 0.04f, y + h * 0.15f, h * 0.26f, COLORS[l], -1, true, true); at += each; }
    }
    /** A imagem e a mão dentro da moldura; pace: escreve a velocidade; next: os sinais que vêm aí, em Libras, ou -1. */
    void draw(Eyes e, float x, float y, float w, float h, long t, boolean pace, int next) {
        mold(x, y, w, h);
        if (e == null || !e.live()) return;
        if (next >= 0) { sheet(next, x, y, h); x += h; w -= h; }
        int[] size = e.size();
        if (pic == null || pic.getWidth() != size[0]) { pic = Bitmap.createBitmap(size[0], size[1], Bitmap.Config.ARGB_8888); seen = -1; }
        if (seen != e.seen) { seen = e.seen; e.picture(pic); }
        if (next < 0) a.image(pic, x, y, w, h, 255); else {                                              // a imagem é mais larga que o lugar: o recorte vai atrás da mão
            double sum = 0; int n = 0;
            for (Hands.Side s : e.hands().side) if (s.points != null) { sum += s.points[9][0]; n++; }
            float cut = size[1] * w / h, most = (size[0] - cut) / 2, want = n == 0 ? 0 : Math.max(-most, Math.min(most, (float) (sum / n - 0.5) * size[0]));
            pan += (want - pan) * 0.12f;
            a.part(pic, 1, Math.round(most + pan), 0, Math.round(cut), size[1], x, y, w, h, 255);
        }
        Arm arm = e.arm();
        if (arm != null) { arm(e, arm, x, y, w, h, t, pace); return; }
        a.rect(x + w / 2 - 0.4f, y, 0.8f, h, 0x40ffe9c0);
        Hands hands = e.hands();
        boolean signs = hands instanceof Libras.Signs;
        // A imagem cobre o lugar dela inteiro, cortando o que sobra em cima e embaixo ou dos lados
        double wide = e.wide, vw = Math.max(next < 0 ? w : h * size[0] / (double) size[1], h * wide), vh = vw / wide, x0 = x + (w - vw) / 2 - (next < 0 ? 0 : pan * h / size[1]), y0 = y + (h - vh) / 2, k = 1 - Math.exp((drew - t) / 22.0);
        drew = t;
        float r = Math.max(1.3f, h / 42);
        a.c.save(); a.c.clipRect(x, y, x + w, y + h);
        for (int side = 0; side < 2; side++) {
            double[][] p = hands.side[side].points, d = drawn[side];
            if (p == null) { drawn[side] = null; continue; }
            if (d == null) { d = drawn[side] = new double[21][2]; for (int i = 0; i < 21; i++) d[i] = p[i].clone(); }
            else for (int i = 0; i < 21; i++) for (int j = 0; j < 2; j++) d[i][j] += (p[i][j] - d[i][j]) * k;       // desliza até a última leitura em vez de saltar
            for (int[] b : BONES) for (int i = 1; i < b.length; i++) a.line((float) (x0 + d[b[i - 1]][0] * vw), (float) (y0 + d[b[i - 1]][1] * vh), (float) (x0 + d[b[i]][0] * vw), (float) (y0 + d[b[i]][1] * vh), r * 0.5f, 0xd9ffe9c0);
            dot(d[4], x0, y0, vw, vh, r * 1.1f, CAL);
            if (signs) { int l = hands.side[side].lane; for (int i : TIP) dot(d[i], x0, y0, vw, vh, r * (l < 0 ? 1.1f : 1.6f), l < 0 ? CAL : COLORS[l]); continue; }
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

    /* Guitarra no braço (#169): faixas de cordel em volta do antebraço, por baixo da mão que toca. Igual a drawTouch, em maos.js, e a armview.js; pintadas à parte, para a mão poder recortá-las. */
    private static final int INK = 0xff140a0c, CAL = 0xffffe9c0, FINE = 2, EDGES = 9;
    private static final int[] TIP = {8, 12, 16, 20}, PALM = {0, 1, 5, 9, 13, 17};
    private static final float[][] CACTUS = {{0, -0.75f, 0, 0.85f, 0.44f}, {0, 0.35f, -0.6f, 0.35f, 0.3f}, {-0.6f, 0.35f, -0.6f, -0.25f, 0.3f}, {0, 0.05f, 0.6f, 0.05f, 0.3f}, {0.6f, 0.05f, 0.6f, -0.5f, 0.3f}};
    private static final float[] BIRD = {-0.95f, 0.1f, -0.45f, -0.7f, -0.05f, -0.05f, 0.5f, -0.8f, 0.45f, 0.05f, 0.95f, 0.3f, 0.35f, 0.42f, -0.1f, 0.8f, -0.15f, 0.35f};
    private static final Paint RUB = new Paint(Paint.ANTI_ALIAS_FLAG);
    static { RUB.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR)); RUB.setColor(0xff000000); }
    private Bitmap layer;
    private Canvas on;

    private void arm(Eyes e, Arm arm, float x, float y, float w, float h, long t, boolean pace) {
        double wide = e.wide, vw = Math.max(w, h * wide), vh = vw / wide, x0 = (w - vw) / 2, y0 = (h - vh) / 2, k = 1 - Math.exp((drew - t) / 22.0);
        double[] size = new double[1];
        double[][] spots;
        double[][][] now = new double[2][][];
        int[] order;
        int held, plays = -1;
        boolean known;
        synchronized (e) {                                  // as leituras chegam de outra thread
            spots = arm.bands(wide, size); order = arm.order(); held = arm.held; known = arm.known != null;
            for (int i = 0; i < 2; i++) { now[i] = arm.side[i].points; if (arm.side[i].plays) plays = i; }
        }
        drew = t;
        float[][][] hand = new float[2][][];
        for (int s = 0; s < 2; s++) {
            double[][] p = now[s], d = drawn[s];
            if (p == null) { drawn[s] = null; continue; }
            if (d == null) { d = drawn[s] = new double[21][]; for (int i = 0; i < 21; i++) d[i] = p[i].clone(); }
            else for (int i = 0; i < 21; i++) for (int j = 0; j < 2; j++) d[i][j] += (p[i][j] - d[i][j]) * k;
            hand[s] = new float[21][];
            for (int i = 0; i < 21; i++) hand[s][i] = new float[] {(float) (x0 + d[i][0] * vw), (float) (y0 + d[i][1] * vh)};
        }
        float r = Math.max(1.3f, h / 42);
        float[][] mine = plays < 0 ? null : hand[plays];
        int lw = Math.round(w * FINE), lh = Math.round(h * FINE);
        if (layer == null || layer.getWidth() != lw || layer.getHeight() != lh) { layer = Bitmap.createBitmap(lw, lh, Bitmap.Config.ARGB_8888); on = new Canvas(layer); }
        else layer.eraseColor(0);
        Canvas was = a.c;
        a.c = on; on.save(); on.scale(FINE, FINE);
        try {
            if (spots != null) {
                float[][] at = new float[spots.length][];
                for (int i = 0; i < at.length; i++) at[i] = new float[] {(float) (x0 + spots[i][0] * vw), (float) (y0 + spots[i][1] * vh)};
                bands(at, (float) (size[0] * vh * 0.8), held, mine == null ? null : mine[0]);
                if (mine != null) rub(mine, (float) (size[0] * vh * 0.2));
            }
            for (int s = 0; s < 2; s++) if (hand[s] != null && (spots == null || s != plays)) for (int[] b : BONES) for (int i = 1; i < b.length; i++) a.line(hand[s][b[i - 1]][0], hand[s][b[i - 1]][1], hand[s][b[i]][0], hand[s][b[i]][1], r * 0.4f, 0xb3ffe9c0);
            if (spots != null && mine != null) for (int l = 0; l < order.length; l++) {
                boolean lit = (held >> l & 1) != 0;
                float[] p = mine[TIP[order[l]]];
                float q = r * (lit ? 1.8f : 1.3f);
                a.circle(p[0], p[1], q + r * 0.35f, INK); a.circle(p[0], p[1], q + r * 0.18f, lit ? CAL : COLORS[order.length == 2 ? l * 3 : l]);
                on.drawCircle(p[0], p[1], q - r * 0.3f, RUB);
            }
        } finally { on.restore(); a.c = was; }
        a.image(layer, x, y, w, h, 255);
        double rate = e.rate();
        float px = Math.max(9, h * 0.14f), foot = y + h - Math.max(6, h * 0.1f);
        if (!known && pace) { a.text("Pouse os 4 dedos", x + w / 2, foot - px * 1.1f, px, Art.CREAM, 0, false, true); a.text("no braço e segure", x + w / 2, foot, px, Art.CREAM, 0, false, true); }
        else if (pace && rate > 0) a.text(Math.round(rate) + "/s", x + w - 3, foot, px, Art.CREAM, 1, false, true);
    }
    /** O braço fica embaixo dos dedos: a mão que toca recorta as faixas. */
    private void rub(float[][] p, float wide) {
        RUB.setStrokeWidth(wide);
        for (int[] b : BONES) for (int i = 0; i < b.length; i++) {
            if (i > 0) { RUB.setStyle(Paint.Style.STROKE); on.drawLine(p[b[i - 1]][0], p[b[i - 1]][1], p[b[i]][0], p[b[i]][1], RUB); }
            RUB.setStyle(Paint.Style.FILL); on.drawCircle(p[b[i]][0], p[b[i]][1], wide / 2, RUB);
        }
        android.graphics.Path palm = new android.graphics.Path();
        for (int i = 0; i < PALM.length; i++) if (i == 0) palm.moveTo(p[0][0], p[0][1]); else palm.lineTo(p[PALM[i]][0], p[PALM[i]][1]);
        palm.close(); on.drawPath(palm, RUB);
    }
    private float pan;                                      // em Libras, quanto o recorte saiu do meio, em pontos da imagem
    void bands(float[][] spots, float tall, int held, float[] from) {
        int n = spots.length;
        float mx = 0, my = 0;
        for (float[] s : spots) { mx += s[0] / n; my += s[1] / n; }
        double xx = 0, xy = 0, yy = 0;
        for (float[] s : spots) { xx += (s[0] - mx) * (s[0] - mx); xy += (s[0] - mx) * (s[1] - my); yy += (s[1] - my) * (s[1] - my); }
        double angle = Math.atan2(2 * xy, xx - yy) / 2;       // o rumo do braço é o dos dedos pousados
        if ((spots[n - 1][0] - spots[0][0]) * Math.cos(angle) + (spots[n - 1][1] - spots[0][1]) * Math.sin(angle) < 0) angle += Math.PI;      // as cores sempre crescem nesse rumo
        float cos = (float) Math.cos(angle), sin = (float) Math.sin(angle), h = tall / 2, step = tall / (EDGES - 1);
        float[] at = new float[n], cut = new float[n + 1];
        for (int i = 0; i < n; i++) at[i] = (spots[i][0] - mx) * cos + (spots[i][1] - my) * sin;
        for (int i = 1; i < n; i++) at[i] = Math.max(at[i], at[i - 1] + step);      // dedo torto não faz faixa ao contrário
        float gap = (at[n - 1] - at[0]) / (n - 1);
        if (gap == 0) gap = tall * 0.5f;
        cut[0] = at[0] - Math.abs(gap) / 2; cut[n] = at[n - 1] + Math.abs(gap) / 2;
        for (int i = 1; i < n; i++) cut[i] = (at[i] + at[i - 1]) / 2;
        int side = from == null || (from[1] - my) * cos - (from[0] - mx) * sin > 0 ? -1 : 1;
        for (int lit = 0; lit < 2; lit++) for (int l = 0; l < n; l++) if ((held >> l & 1) == lit) {
            float[] xyz = new float[EDGES * 4];
            for (int i = 0; i < EDGES * 2; i++) {
                float u = i < EDGES ? cut[l + 1] : cut[l], v = (i < EDGES ? 1 : -1) * (i % EDGES * step - h);
                u += i % EDGES % 2 == 1 ? step * 0.4f : -step * 0.4f;
                xyz[i * 2] = mx + u * cos - v * sin; xyz[i * 2 + 1] = my + u * sin + v * cos;
            }
            int color = COLORS[n == 2 ? l * 3 : l];
            a.poly(xyz, EDGES * 2, lit == 1 ? color : color & 0xffffff | 0xbd000000);
            for (int i = 0; i < EDGES * 2; i++) { int j = (i + 1) % (EDGES * 2); a.line(xyz[i * 2], xyz[i * 2 + 1], xyz[j * 2], xyz[j * 2 + 1], tall * (lit == 1 ? 0.06f : 0.03f), lit == 1 ? CAL : INK); }
            float u = (cut[l] + cut[l + 1]) / 2, q = Math.min((cut[l + 1] - cut[l]) * 0.36f, tall * 0.17f), v = side * (h - q * 1.5f);
            figure(l, mx + u * cos - v * sin, my + u * sin + v * cos, q);
        }
    }
    /** Mandacaru, sol, estrela e asa-branca. */
    private void figure(int l, float x, float y, float r) {
        if (l == 0) for (float[] s : CACTUS) { a.line(x + s[0] * r, y + s[1] * r, x + s[2] * r, y + s[3] * r, s[4] * r, INK); a.circle(x + s[2] * r, y + s[3] * r, s[4] * r / 2, INK); }
        else if (l < 3) {
            int n = l == 1 ? 24 : 10;
            float[] p = new float[n * 2];
            for (int i = 0; i < n; i++) { double g = -Math.PI / 2 + i * 2 * Math.PI / n, q = i % 2 == 1 ? r * (l == 1 ? 0.62 : 0.42) : r; p[i * 2] = x + (float) (Math.cos(g) * q); p[i * 2 + 1] = y + (float) (Math.sin(g) * q); }
            a.poly(p, n, INK);
            if (l == 1) a.circle(x, y, r * 0.34f, CAL);
        } else { float[] p = BIRD.clone(); for (int i = 0; i < p.length; i += 2) { p[i] = x + p[i] * r; p[i + 1] = y + p[i + 1] * r; } a.poly(p, p.length / 2, INK); }
    }
}
