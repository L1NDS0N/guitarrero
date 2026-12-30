package br.guitarrero;

/** Onde ficam os botões da tela (#157): um em cima do outro, lado a lado ou onde a pessoa os puser; e a tela em que ela escolhe e arrasta. Igual a web/js/arrange.js: as contas são conferidas por tests/arrange_test.mjs. */
final class Arrange {
    static final int STACK = 0, ROW = 1, FREE = 2;
    static final String[] NAMES = {"Fliperama", "Lado a lado", "Livre"};
    static final String HIDDEN = "Com “Tocar nos pinos” ligado, em Jogo, os botões não aparecem.";
    static final String KEY = "botoes";                     // o arranjo; com "/4" no fim, o lugar de cada botão, para 4 notas
    static final float TOP = 100, GAP = 4, CLOSE = 0.96f;    // CLOSE: encostar pode, um tico, como nos arcos de 5 e 6 notas; acima de TOP ficam a pausa, a letra e o toque que solta o Star Power
    private static final float[][][] ARC = {{{70, 262, 56}}, {{46, 226, 41}, {112, 290, 41}}, {{36, 216, 34}, {94, 250, 34}, {128, 311, 34}}};      // a contar da beira: 1+1, 2+2, 3+2 e 3+3, num arco que acompanha o polegar
    private static final float[][] KEEP = {{167, 169}, {114, 168}};       // colunas da voz, dos memes e das frases, nas salas: x a contar da direita, e até onde descem; a segunda, só em tela estreita
    private static final float WIDE = 776, FINGER = 26;

    /** x, y e raio de cada botão. half: meia largura da esteira no pé, que a fileira não cobre. saved: o que write guardou. */
    static float[][] pads(int kind, String saved, int lanes, float vw, float vh, float half) {
        float[][] out = new float[lanes][];
        int left = (lanes + 1) / 2;
        for (int l = 0; l < lanes; l++) {
            boolean right = l >= left;
            int n = right ? lanes - left : left, i = right ? lanes - 1 - l : l;      // quantos deste lado, e qual, da beira para dentro
            float[] p = ARC[n - 1][i].clone();
            if (kind == ROW && n > 1) {
                p[2] = Math.min(p[2], (vw / 2 - half - GAP * (n + 1)) / 2 / n);
                p[0] = GAP + p[2] + i * (2 * p[2] + GAP); p[1] = 290;
            }
            if (right) p[0] = vw - p[0];
            out[l] = p;
        }
        if (kind != FREE || saved.isEmpty()) return out;
        String[] at = saved.split(" ");
        if (at.length != lanes) return out;
        float[][] free = new float[lanes][];
        try {
            for (int l = 0; l < lanes; l++) {
                String[] v = at[l].split(",");
                float x = Float.parseFloat(v[0]);
                free[l] = new float[] {x < 0 ? vw + x : x, Float.parseFloat(v[1]), out[l][2]};
            }
        } catch (RuntimeException e) { return out; }        // guardado estragado: o de sempre
        for (int l = 0; l < lanes; l++) if (!fits(free, l, free[l][0], free[l][1], vw, vh)) return out;
        return free;
    }
    /** Cada lugar a contar da beira mais perto: serve em tela de outra largura. */
    static String write(float[][] pads, float vw) {
        StringBuilder s = new StringBuilder();
        for (float[] p : pads) s.append(s.length() > 0 ? " " : "").append(Math.round(p[0] > vw / 2 ? p[0] - vw : p[0])).append(',').append(Math.round(p[1]));
        return s.toString();
    }
    /** O botão l cabe ali: dentro da tela, sem encostar em outro nem nos botões das salas. */
    static boolean fits(float[][] pads, int l, float x, float y, float vw, float vh) {
        float r = pads[l][2];
        if (!(x >= r && x <= vw - r && y >= TOP + r - 1 && y <= vh - r + 1)) return false;      // assim, NaN também não cabe
        for (int i = 0; i < pads.length; i++) if (i != l && Math.hypot(x - pads[i][0], y - pads[i][1]) < CLOSE * (r + pads[i][2])) return false;
        for (int i = 0; i < (vw < WIDE ? 2 : 1); i++) if (Math.hypot(x - vw + KEEP[i][0], Math.max(0, y - KEEP[i][1])) < r + FINGER) return false;
        return true;
    }
    /** Leva o botão l para perto de (x, y), até onde der: esbarrou em algo, desliza por um dos lados. Devolve se saiu do lugar. */
    static boolean move(float[][] pads, int l, float x, float y, float vw, float vh) {
        float r = pads[l][2], px = pads[l][0], py = pads[l][1], nx = Math.max(r, Math.min(vw - r, x)), ny = Math.round(Math.max(TOP + r, Math.min(vh - r, y)));
        nx = nx > vw / 2 ? vw + Math.round(nx - vw) : Math.round(nx);      // em ponto inteiro, como write guarda: senão, encostado no vizinho, o lugar guardado não caberia mais
        float[][] tries = {{nx, ny}, {nx, py}, {px, ny}};
        for (float[] t : tries) if ((t[0] != px || t[1] != py) && fits(pads, l, t[0], t[1], vw, vh)) { pads[l] = new float[] {t[0], t[1], r}; return true; }
        return false;
    }

    /* ---------------------------------------------- a tela */

    private final Game g;
    private final Art a;
    private Rules rules;
    private Library.Chart chart;
    private int id = -1, held;                              // dedo que arrasta, e o botão que ele leva
    private float dx, dy;
    private boolean moved;
    Arrange(Game g, Art a) { this.g = g; this.a = a; }

    void open() {
        rules = new Rules(new Rules.Note[0], 1, g.lanesNow(), false, null, g);
        chart = new Library.Chart();
        chart.beats = new int[] {0, 500, 1000, 1500, 2000, 2500, 3000, 3500}; chart.bar = new boolean[] {true, false, false, false, true, false, false, false};
        id = -1;
        g.arranging(true);
    }
    /** Devolve se o toque é de um botão. Só no arranjo Livre eles saem do lugar. */
    boolean touch(int finger, float x, float y, int kind) {
        float[][] pads = g.board.pads;
        if (kind == 0) {
            if (id >= 0 || g.board.kind != FREE || y < TOP - 4) return false;
            for (int l = 0; l < pads.length; l++) if (Math.hypot(x - pads[l][0], y - pads[l][1]) < pads[l][2] + 4) { id = finger; held = l; dx = pads[l][0] - x; dy = pads[l][1] - y; return true; }
            return false;
        }
        if (kind != 3 && finger != id || id < 0) return false;
        if (kind == 1) moved |= move(pads, held, x + dx, y + dy, g.sw, g.sh); else id = -1;
        return true;
    }
    private void keep(String at) { g.host.save(KEY + "/" + g.lanesNow(), at); }
    private void pick(int kind) {
        if (kind == FREE && g.host.load(KEY + "/" + g.lanesNow(), "").isEmpty()) keep(write(g.board.pads, g.sw));      // começa de onde está
        g.host.save(KEY, "" + kind);
        g.arranging(true);
    }
    void draw(long t) {
        synchronized (g) {
            if (moved && id < 0) { moved = false; keep(write(g.board.pads, g.sw)); }
            rules.held = id < 0 ? 0 : 1 << held;
        }
        Board b = g.board;
        b.draw(rules, chart, 0, 1);
        b.hud(rules, 0, 60000, t, true, 1, 1, true, g.calm());
        float w = 460, x = g.sw / 2 - w / 2, y = 2, bw = (w - 24 - 18) / 4;
        a.rect(x + 4, y + 5, w, 96, 0x80000000);
        a.paper(x, y, w, 96);
        a.text("Botões na tela, com " + g.lanesNow() + " notas", x + 12, y + 16, 16, Art.RED, -1, false, false);
        a.text(b.kind == FREE ? "Arraste cada um para onde quiser" : "Para arrastar cada um, toque em Livre", x + 12, y + 34, 13.5f, Art.INK, -1, false, false);
        if (b.kind == FREE) g.button("Voltar ao padrão", x + w - 152, y + 7, 140, 34, false, false, () -> { keep(""); pick(STACK); });
        for (int i = 0; i < 3; i++) { final int k = i; g.button(NAMES[i], x + 12 + i * (bw + 6), y + 47, bw, 42, i == b.kind, false, () -> pick(k)); }
        g.button("Pronto", x + 12 + 3 * (bw + 6), y + 47, bw, 42, true, true, this::back);
    }
    void back() {
        synchronized (g) { if (moved) { moved = false; keep(write(g.board.pads, g.sw)); } id = -1; }
        g.arranging(false);
    }
}
