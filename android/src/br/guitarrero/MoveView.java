package br.guitarrero;

/** Desenho das manobras do manche (Moves): a flecha no pino, a nota longa que entorta para o lado pedido e, ao lado da esteira, o manche fazendo o gesto. Igual a web/js/moveview.js. */
final class MoveView {
    private static final String[] TIP = {null, "Empurre o manche para o lado da nota!", "Manche para lá e para cá, no ritmo!", "Aperte e empurre o manche!", "Os dois manches para fora!"};
    private static final float GLOW = 700, FADE = 260, SIZE = MoonView.SIZE, TURN = (float) (2 * Math.PI);      // quanto dura o brilho de quem acertou, e a marca de quem errou
    private final Art a;
    private final Ember ember;
    private final MoonView moon;
    private final boolean[] told = new boolean[TIP.length];
    private final float[] xy = new float[(28 + 1) * 4];
    private final Board board;
    MoveView(Art a, Ember ember, MoonView moon, Board board) { this.board = board; this.a = a; this.ember = ember; this.moon = moon; }

    /** Como se faz, uma vez por visita, quando a primeira de cada tipo vem chegando; ou null. */
    String tip(Moves m, double now) {
        Moves.Move x = m.next();
        if (x == null || told[x.kind] || now < x.n.ms - Moves.SHOW) return null;
        told[x.kind] = true;
        return TIP[x.kind];
    }

    /** Para onde a pista l pede: nos dois manches, a da esquerda vai para a esquerda e a outra, para a direita. */
    private static int toward(Moves.Move m, int l) { return m.dir != 0 ? m.dir : m.n.mask >> l + 1 != 0 ? -1 : 1; }
    private void point(float x, float y, float r, int d, double now, boolean blue, boolean still, boolean near, float al) {
        ember.aim("HALO_R", x, y, r, d, 0, now, blue, still, near, al);
        a.spr(d < 0 ? "ARROW_L" : "ARROW_R", x + ember.ox - r, y - r / 2, r * 2, r, (int) (255 * al));
    }
    /** Por cima do pino, na pista l: (x, y) é o centro da base. */
    void note(Moves.Move m, int l, float x, float y, float w, double now, boolean blue, boolean still, float al) {
        float h = y - w * 0.56f;
        if (m.kind != Moves.PUMP) { point(x, h, w * 0.38f, toward(m, l), now, blue, still, w > 22, al); return; }
        float go = still ? 0 : (float) -Math.cos(Math.PI * now / m.beat) * w * 0.10f;
        for (int d = -1; d < 2; d += 2) if ((d < 0 ? m.n.mask & (1 << l) - 1 : m.n.mask >> l + 1) == 0) point(x + d * w * 0.36f + go, h, w * 0.32f, d, now, blue, true, w > 22, al);       // as duas vão e vêm juntas; em acorde, uma em cada ponta
    }
    /** A nota longa que entorta. mid: meio da pista; z0 e z1: onde ela começa e acaba; za e zb: a parte à vista. */
    void tail(Moves.Move m, int l, float cx, float mid, float z0, float z1, float za, float zb, int col, float al) {
        tail(m, l, cx, mid, z0, z1, za, zb, 6.6f, 0, Art.alpha(0x10080a, al * 0.75f));
        tail(m, l, cx, mid, z0, z1, za, zb, 5, 0, Art.alpha(col, al));
        tail(m, l, cx, mid, z0, z1, za, zb, 1.4f, -0.2f, Art.alpha(0xffffff, al * 0.42f));
    }
    private void tail(Moves.Move m, int l, float cx, float mid, float z0, float z1, float za, float zb, float r, float dx, int color) {
        int n = 28;
        for (int i = 0; i <= n; i++) {
            float z = za + (zb - za) * i / n, q = (z - z0) / (z1 - z0), y = board.yAt(z);
            double off = toward(m, l) * (m.kind == Moves.PUMP ? 12 * Math.sin(Math.PI * q * m.n.sus / m.beat) * Math.min(1, Math.min(q * 6, (1 - q) * 6)) : 17 * Math.sin(Math.PI * q));
            int j = i * 2, k = (n * 2 + 1 - i) * 2;
            xy[j] = cx + (float) (mid + off + dx - r) / z; xy[j + 1] = y;
            xy[k] = cx + (float) (mid + off + dx + r) / z; xy[k + 1] = y;
        }
        a.poly(xy, n * 2 + 2, color);
    }

    /** Um manche visto de frente, num aro de corda como o das luas; off: de -1 a 1, onde está a bola. */
    private void stick(float x, float y, float off, boolean gray, float al) {
        float r = SIZE * 0.394f, bx = x + off * r * 0.52f, half = (float) Math.PI / 26;
        a.circle(x, y, r + 5, Art.alpha(0x10080a, 0.85f * al)); a.circle(x, y, r - 2, Art.alpha(0x2a2140, al)); a.circle(x, y, r * 0.44f, Art.alpha(0x120b1c, al));
        for (int i = 0; i < 26; i++) {
            float q = (i * 2 + 1) * half, sx = (float) Math.cos(q), sy = (float) Math.sin(q), tx = -sy * (r + 1) * half * 1.06f, ty = sx * (r + 1) * half * 1.06f, px = x + sx * (r + 1), py = y + sy * (r + 1);
            a.line(px - tx, py - ty, px + tx, py + ty, 6, Art.alpha(gray ? i % 2 != 0 ? 0x4a4448 : 0x6a6468 : i % 2 != 0 ? 0x8a5426 : 0xe0a860, al));
        }
        a.line(x, y, bx, y, 11, Art.alpha(0x1a100e, al));
        a.circle(bx, y, r * 0.50f, Art.alpha(0x1a100e, al)); a.circle(bx, y, r * 0.44f, Art.alpha(gray ? 0x5a5458 : 0xa32a16, al));
        a.circle(bx - r * 0.05f, y, r * 0.30f, Art.alpha(gray ? 0x6a6468 : 0xc8452a, al)); a.circle(bx - r * 0.16f, y, r * 0.11f, Art.alpha(gray ? 0x8a8488 : 0xffe9c0, al));
    }
    /** De frente, ao lado da esteira, para não cobrir as notas: aparece antes da nota, mostra o gesto e depois onde o manche está; valeu, brilha; passou, se apaga. */
    void draw(Moves m, double now, float cx, float side, float py, boolean blue, boolean still) {
        Moves.Move x = m.next();
        double k = (now - m.lastAt) / (m.lastOk ? GLOW : FADE);
        if (m.last != null && m.on && k < 1) for (int s = -1; s < 2; s += 2) if (m.last.dir == 0 || m.last.dir == s) {
            float px = cx + s * side, al = (float) (1 - Math.max(0, k));
            if (!m.lastOk) { stick(px, py, 0, true, al); continue; }
            a.glow(px, py, SIZE * 0.95f, blue ? 0x5abeff : 0xffaa46, 0.8f * al);
            stick(px, py, s, false, al); arrow(px, py, s, now, blue, al);
            moon.ember(px, py, SIZE, false, s * TURN, 7, blue, al, 0);
            if (!still) for (int i = 0; i < 8; i++) { float r = SIZE * (0.4f + 0.5f * (1 - al)), z = 9 * al + 1; a.light("SPARK", px + (float) Math.cos(i * 2.4) * r - z / 2, py + (float) Math.sin(i * 2.4) * r - z / 2 + 22 * (1 - al) * (1 - al), z, z, al); }
        }
        if (x == null || now <= x.n.ms - Moves.SHOW) return;
        float al = (float) Math.min(1, (now - x.n.ms + Moves.SHOW) / 160);
        for (int s = -1; s < 2; s += 2) if (x.dir == 0 || x.dir == s) {
            boolean pump = x.kind == Moves.PUMP;
            float px = cx + s * side;
            double hand = x.dir == 0 ? m.x[s < 0 ? 0 : 1] : Math.abs(m.x[1]) > Math.abs(m.x[0]) ? m.x[1] : m.x[0], show = pump ? s * Math.cos(Math.PI * (now - x.n.ms) / x.beat) : s * (still ? 1 : Ember.push(now));
            stick(px, py, (float) (Math.abs(hand) > 0.25 ? hand : show), false, al);
            for (int d = -1; d < 2; d += 2) if (pump ? still || (show < 0 ? -1 : 1) == d : d == s) arrow(px, py, d, now, blue, al);
            if (m.part > 0.08) moon.ember(px, py, SIZE, false, (float) (s * TURN * m.part), 7, blue, al, 0);
        }
    }
    /** A flecha por fora do aro, do lado d. */
    private void arrow(float x, float y, int d, double now, boolean blue, float al) { point(x + d * SIZE * 0.62f, y, SIZE * 0.24f, d, now, blue, true, true, al); }
}
