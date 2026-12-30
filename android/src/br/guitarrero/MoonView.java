package br.guitarrero;

import android.graphics.Bitmap;

/** Desenho das luas do manche: deitada na esteira, no lugar do pino, e de frente ao lado dela, na hora do giro. Igual a web/js/moonview.js. */
final class MoonView {
    static final float SIZE = 78;                           // tamanho de frente
    private static final float RIM = 0.394f, SHOW = 700, BIG = 1.4f, TURN = (float) (2 * Math.PI);      // raio da corda na largura do desenho; quanto dura o brilho; quanto a da esteira passa de um pino
    private final Art a;
    boolean calm;                                           // "Menos movimento"
    MoonView(Art a) { this.a = a; }

    private static float span(int kind) { return kind == Moons.FULL ? TURN : TURN / 2; }
    /** Quadro da folha (tools/moons.py): a meia-lua fica do lado por onde o dedo passa; sem volta marcada (manche), à esquerda. front: de frente. */
    private static int frame(int kind, int turn, boolean front) { return (front ? 5 : 0) + (kind == Moons.FULL ? 4 : turn > 0 ? (Moons.start(turn) + Moons.way(turn) + 5) % 4 : 0); }
    /** Onde a volta começa, em radianos a partir do alto, e para que lado vai. */
    private static float from(int turn) { return turn > 0 ? Moons.start(turn) * TURN / 4 : 0; }
    private static int way(int turn) { return turn > 0 ? Moons.way(turn) : 1; }
    private void moon(int i, float x, float y, float w, float al) {
        Bitmap b = a.moons;
        if (b == null) return;
        boolean flat = i < 5;
        a.cut(b, i * b.getHeight(), flat ? b.getHeight() * 3 / 4 : b.getHeight(), x - w / 2, y - w * (flat ? 0.492f : 0.54f), w, w * (flat ? 0.75f : 1), (int) (255 * al));
    }
    /** Brasa pela corda da beira, de start (radianos; 0 é o alto) e por end (negativo: para o outro lado), com o rastro tail para trás. flat: deitada. */
    void ember(float x, float y, float w, boolean flat, float end, float tail, boolean blue, float al, float start) {
        float rx = w * RIM, ry = rx * (flat ? 0.5f : 0.94f), s = end < 0 ? -1 : 1, z = w * 0.13f;
        int n = 9;
        for (int j = n; j >= 0; j--) {
            float q = start + end - s * Math.min(Math.abs(end), tail) * j / n, k = 1 - j / (n + 1f);
            a.glow(x + (float) Math.sin(q) * rx, y - (float) Math.cos(q) * ry, w * (0.10f + 0.10f * k), blue ? 0x5abeff : j < 3 ? 0xffbe5a : 0xff6e1e, al * (0.25f + 0.6f * k));
        }
        a.light("SPARK", x + (float) Math.sin(start + end) * rx - z / 2, y - (float) Math.cos(start + end) * ry - z / 2, z, z, al);
    }
    /** O gesto mostrado: um cometa em volta; parado, um risco com a seta na ponta. */
    private void hint(int kind, float x, float y, float w, boolean flat, double now, boolean blue, float al, int turn) {
        float all = span(kind), o = from(turn);
        int s = way(turn);
        if (!calm) {
            double t = now / (kind == Moons.FULL ? 1300 : 900);
            float k = (float) (t - Math.floor(t));
            ember(x, y, w, flat, s * all * Math.min(1, k * 1.25f), 1.5f, blue, al * Math.min(1, (1 - k) * 5), o);
            return;
        }
        float end = s * (kind == Moons.FULL ? all * 0.94f : all), rx = w * RIM;
        ember(x, y, w, flat, end, all, blue, al, o);
        a.turn("ARROW_R", x + (float) Math.sin(o + end) * rx, y - (float) Math.cos(o + end) * rx * (flat ? 0.5f : 0.94f), w * 0.34f, w * 0.17f, (float) Math.toDegrees(o + end) + (s < 0 ? 180 : 0), 0, (int) (255 * al));
    }

    /** Na esteira, no lugar do pino: (x, y) é o centro da base. */
    void note(int kind, float x, float y, float w, double now, int col, boolean blue, float al, int turn) {
        w *= BIG;
        a.glow(x, y, w * 0.75f, col, 0.5f * al);            // a cor da pista, e o luar
        a.glow(x, y - w * 0.04f, w * (calm ? 0.8f : 0.78f + 0.08f * (float) Math.sin(now / 130)), 0xe1ebff, 0.55f * al);
        moon(frame(kind, turn, false), x, y, w, al);
        if (w > 18) hint(kind, x, y - w * 0.04f, w, true, now, blue, al, turn);
    }

    /** No toque, em volta do próprio botão: o caminho do dedo e, com a nota na mão, quanto já foi. side: o polegar. */
    void around(Moons m, Rules.Note n, int side, float x, float y, float r, double now, boolean blue) {
        float w = r * 1.12f / RIM, part = m.hand() != null && m.hand().n == n ? (float) m.half(side) : 0;
        int t = n.turn[side];
        if (part > 0.08f) ember(x, y, w, false, way(t) * part * span(n.moon), 7, blue, 1, from(t));
        else hint(n.moon, x, y, w, false, now, blue, 1, t);
    }

    /** De frente, ao lado da esteira (half: a que distância do meio), para não cobrir as notas: o giro que falta e, quando vale, o brilho. Nas duplas, uma de cada lado. */
    void draw(Moons m, double now, float cx, float half, float y, int lanes, boolean blue) {
        Moons.Moon h = m.hand();
        float k = (float) Math.max(0, (now - m.wonAt) / SHOW);
        for (int s = 0; s < 2 && m.won != null && k < 1; s++) {
            if (!on(m.won.n, s, lanes)) continue;
            float x = cx + (s == 1 ? 1 : -1) * half, w = SIZE * (calm ? 1 : 1 + 0.35f * k), al = (float) Math.pow(1 - k, 1.2);
            a.glow(x, y, w * 0.95f, blue ? 0x5abeff : 0xffaa46, 0.8f * al);
            moon(frame(m.won.kind, turn(m.won.n, s), true), x, y, w, al);
            ember(x, y, w, false, TURN, TURN, blue, al, 0);
            if (!calm) for (int i = 0; i < 8; i++) { float r = w * (0.4f + 0.5f * k), z = 9 * (1 - k) + 1; a.light("SPARK", x + (float) Math.cos(i * 2.4) * r - z / 2, y + (float) Math.sin(i * 2.4) * r - z / 2 + 22 * k * k, z, z, al); }
        }
        float al = h == null ? 0 : (float) Math.min(1, (now - h.n.ms + 140) / 160);
        for (int s = 0; s < 2 && al > 0; s++) {
            if (!on(h.n, s, lanes)) continue;
            int t = turn(h.n, s);
            float x = cx + (s == 1 ? 1 : -1) * half, part = (float) (t > 0 ? m.half(s) : m.part());
            moon(frame(h.kind, t, true), x, y, SIZE, al);
            if (part > 0.08f) ember(x, y, SIZE, false, (t > 0 ? way(t) : m.spun() < 0 ? -1 : 1) * part * span(h.kind), 7, blue, al, from(t));
            else hint(h.kind, x, y, SIZE, false, now, blue, al, t);
        }
    }
    static int turn(Rules.Note n, int side) { return n.turn == null ? 0 : n.turn[side]; }
    private static boolean on(Rules.Note n, int side, int lanes) { return n.turn != null ? n.turn[side] > 0 : Thumbs.side(31 - Integer.numberOfLeadingZeros(n.mask), lanes) == side; }
}
