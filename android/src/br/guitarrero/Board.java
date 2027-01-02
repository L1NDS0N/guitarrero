package br.guitarrero;

/** Esteira, notas, textos e os botões das laterais. Mesma projeção de web/js/view.js: as medidas da esteira estão em size, e são iguais às de lá. */
final class Board {
    private static final float DEPTH = 3.2f;
    static final int[] COLOR = {0x28e650, 0xff3232, 0xffdc28, 0x3c82ff, 0xff911e, 0xba46ff};
    static final int[][] PICK = {{0, 3}, {0, 1, 2}, {0, 1, 2, 3}, {0, 1, 2, 3, 4}, {0, 1, 2, 3, 4, 5}};
    // Largura da pista na linha dos alvos: com os botões e com a tela em pé. Tocando nos pinos, deitado, a esteira vai de uma beira da tela à outra
    static final int[][] WIDTH = {{74, 62, 54, 47, 42}, {130, 120, 100, 82, 68}};
    private static final float BIG = 124;                   // o pino não cresce mais do que isso, por mais larga que seja a pista
    float H = Art.H, HY = 85, SY = 300, FAR = 215;  // alto da tela, horizonte, linha dos alvos e a distância entre os dois
    boolean wide;                                           // de beira a beira
    float lane(int n) { return wide ? vw / n : drums && pins && !tall() ? KitView.LANE : WIDTH[tall() ? 1 : 0][idx(n)]; }
    boolean pins;                                           // o dedo aperta o próprio pino: não há botões
    private final Art a;
    final Hud hud;
    float vw = 640, cx = 320;
    private double scroll, lastNow;
    private String msg = "";
    private String[] msgLines;
    private long msgAt = -9999;
    private int beat, tail;                                 // tail: a nota mais antiga que ainda pode estar passando
    /** Placar da outra pessoa da sala. */
    static final class Mate { final Sync.Ghost ghost = new Sync.Ghost(); double needle = 500; int want = 500; String name = "", pic = ""; java.util.List<String> wear = java.util.Collections.emptyList(); boolean online = true; long score; int mult = 1, rock = 500; boolean talking; String voice = "", mask = ""; Rival rival;
        Mate[] crowd; int you, how, n = -1; }                       // crowd: sala com mais de duas pessoas, todas, na ordem do servidor; how: 0 tocando, 1 caiu, 2 apagou, 3 terminou, 4 saiu
    Boolean talk;                                           // botão de falar: null some; true, falando
    /** Botão de falar e, embaixo, o filtro da voz: x a contar da direita, y dos dois e raio. Com a tela em pé, embaixo do trapézio.
     *  Em tela estreita o músico da outra pessoa está ali: vão para a coluna do botão de memes, um acima e o outro abaixo do DALE. */
    private int[] voice() { return tall() ? UP : !pins && vw < 776 ? NARROW : ROOMY; }
    private static final int[] ROOMY = {167, 77, 123, 21}, NARROW = {114, 111, 168, 16}, UP = {30, 216, 262, 21};
    float talkX() { return vw - voice()[0]; }
    float talkY() { return voice()[1]; }
    float maskY() { return voice()[2]; }
    float talkR() { return voice()[3]; }
    boolean tall() { return H > vw; }
    private static final float TALL_HY = 118, LOW = 158;    // tela em pé: horizonte, e quanto sobra embaixo dos alvos para o polegar
    String mask = "";                                       // rosto do filtro de agora
    Mate mate;
    Duo duo;                                                // os dois músicos da sala de duas pessoas; null fora dela
    volatile java.util.List<Lyrics.Line> lyrics = java.util.Collections.emptyList();
    String[] letters;                                       // em Libras, a letra de cada pista
    volatile float[][] pads = {};                           // x, y, raio, um por pista. O toque lê de outra linha: só se troca por uma lista pronta
    int kind;                                               // arranjo dos botões (Arrange), e onde a pessoa os pôs
    String spots = "";

    // O que a pessoa liga e desliga na tela Opções
    boolean showBar = true, showChords = true, tint = true, strings = true;
    int detail;                                             // perfil gráfico: 0 Alto, 1 Médio, 2 Leve, 3 Mínimo
    boolean still;                                          // menos movimento ou aparelho fraco: fogo parado, sem faísca nem fumaça
    Yard.Stage stage;
    private final Ember ember;
    private final Cords cords;
    Chords chords = Chords.NONE;
    Moons moons;                                            // luas do manche, só desta partida
    final MoonView moonView;
    Moves moves;                                            // manobras do manche, só desta partida
    final MoveView moveView;
    private final KitView kit;                              // esteira de bateria
    private final float[] plank = new float[180];

    Board(Art a) { this.a = a; cords = new Cords(a, this); ember = new Ember(a); hud = new Hud(a); moonView = new MoonView(a); moveView = new MoveView(a, ember, moonView, this); kit = new KitView(a, ember); }

    static int idx(int lanes) { return lanes - 2; }
    void reset() { tail = 0; scroll = lastNow = 0; msgAt = -9999; beat = 0; hud.reset(); }
    void say(String s, long t) { msg = s; msgAt = t; msgLines = null; }
    String saying() { return msg; }

    void size(float vw, float vh, int lanes) {
        this.vw = hud.vw = vw; H = hud.H = vh; cx = vw / 2; drums = false;
        boolean tall = vh > vw;
        wide = hud.wide = pins && !tall;
        HY = tall ? TALL_HY : 85; SY = tall ? vh - LOW : 300; FAR = SY - HY;
        if (pins) {
            float[][] on = new float[lanes][];
            for (int l = 0; l < lanes; l++) on[l] = new float[] {laneX(l, lanes), SY, Math.min(BIG, lane(lanes)) / 2};
            pads = on;
            return;
        }
        pads = Arrange.pads(kind, spots, lanes, vw, vh, lane(lanes) * lanes / 2 + RAIL_W);
        round = new double[lanes][];
        for (int l = 0; l < lanes; l++) round[l] = new double[] {pads[l][0], pads[l][1], pads[l][2] * 1.12};
    }
    /** Os botões da esteira de bateria, no lugar dos de size. */
    void drums() {
        float[][] on = KitView.pads(vw);
        drums = true; wide = hud.wide = false;              // antes das contas: a largura das pistas depende deles. De cada lado da esteira sobra o bumbo, para qualquer polegar
        if (pins) {                                         // nos próprios alvos; o bumbo é tudo o que fica embaixo deles e dos lados
            for (int l = 1; l <= KitView.COLS; l++) on[l] = new float[] {laneX(l - 1, KitView.COLS), SY, lane(KitView.COLS) / 2f};
            if (tall()) for (int s = 0; s < 2; s++) on[s * 5] = new float[] {s == 0 ? 92 : vw - 92, H - 62, 50};
        }
        pads = on;
    }
    private boolean drums;
    private double[][] round = {};                          // os botões, com a corda em volta
    /** Com a esteira da outra pessoa junto, a daqui chega para o lado. Só o desenho: o toque é nos botões. */
    void beside(Rival r, int lanes, boolean touch) {
        cx = vw / 2 + (float) r.fit(vw, lane(lanes) * lanes / 2.0 + RAIL_W, touch && !pins ? round : new double[][] {{30, 310, 58}, {vw - 64, 310, 68}}, touch, tall());      // sem os botões, a botija e a balança
    }

    /** Pistas sob o dedo: a mais perto, ou duas quando ele cai bem no meio delas. */
    int touch(float x, float y) {
        final float[][] pads = this.pads;                   // o desenho pode trocar a lista no meio desta conta
        if (pins && drums) { float z = z(y); int l = lane(x, z, KitView.COLS); return z > NEAR ? 0 : y > SY + (tall() ? 44 : 22) || l < 0 || l >= KitView.COLS ? 1 : 2 << l; }
        if (pins) { int l = laneAt(x, y, pads.length); return l < 0 ? 0 : 1 << l; }
        int near = -1, both = 0;
        float best = 1e9f;
        for (int l = 0; l < pads.length; l++) {
            float d = (float) Math.hypot(x - pads[l][0], y - pads[l][1]);
            if (d < best) { best = d; near = l; }
            if (d < pads[l][2] + 1) both |= bit(l);
        }
        if (both != 0) return both;
        return near >= 0 && best < pads[near][2] * 1.9f ? bit(near) : 0;
    }
    private int bit(int pad) { return 1 << (drums ? pad % Kit.LANES : pad); }

    float laneX(int l, int n) { return cx + (l - (n - 1) / 2f) * lane(n); }
    /** Tocando nos pinos: a pista debaixo do dedo, que se abre para baixo junto com o desenho; -1: longe dos alvos. Um dedo aperta uma só. */
    static final float NEAR = 1.6f;
    private float z(float y) { return y + 30 <= HY ? 1e9f : Math.max(1, FAR / (y + 30 - HY)); }      // no pino e embaixo dele, a pista é reta
    private int lane(float x, float z, int n) { return (int) Math.floor((x - cx) * z / lane(n) + n / 2f); }
    int laneAt(float x, float y, int n) {
        float z = z(y), l = (x - cx) * z / lane(n) + n / 2f;
        return z > NEAR || l < -0.6f || l > n + 0.6f ? -1 : Math.max(0, Math.min(n - 1, (int) Math.floor(l)));
    }
    /** Toque alto, no cenário: solta o Star Power. Entre ele e os pinos, nada, para um dedo adiantado não o gastar. */
    boolean high(float y) { return y < HY + FAR / 2.4f; }
    boolean dale(float x, float y) { return tall() && Math.abs(x - vw + Hud.DALE_X) < 42 && Math.abs(y - H + Hud.DALE_Y) < 34; }

    static float zAt(double d) { return (float) (1 + d * DEPTH); }
    float yAt(float z) { return HY + FAR / z; }
    void trap(float x0, float x1, float za, float zb, int color) {
        a.quad(cx + x0 / za, yAt(za), cx + x1 / za, yAt(za), cx + x1 / zb, yAt(zb), cx + x0 / zb, yAt(zb), color);
    }

    /** Seta de arrastar, na direção de Thumbs: a de cima e a de baixo são o mesmo desenho, virado. */
    private static String head(int dir, int side) { return Thumbs.dy(dir) != 0 ? "ARROW_U" : Thumbs.dx(dir, side) < 0 ? "ARROW_L" : "ARROW_R"; }
    private void arrow(float x, float y, float r, int dir, int side, float al) {
        int vy = Thumbs.dy(dir);
        if (vy != 0) a.turn("ARROW_U", x, y, r * 2, r, vy * 90, 0, (int) (255 * al)); else a.spr(head(dir, side), x - r, y - r / 2, r * 2, r, (int) (255 * al));
    }
    /** Seta com a luz da fogueira em volta, fazendo o gesto. near: já dá para ver faísca e fumaça. */
    private void point(float x, float y, float r, int dir, int side, double now, boolean blue, boolean still, boolean near, float al) {
        int vx = Thumbs.dx(dir, side), vy = Thumbs.dy(dir);
        ember.aim(vy != 0 ? "HALO_U" : "HALO_R", x, y, r, vx, vy, now, blue, still, near, al);
        arrow(x + ember.ox, y + ember.oy, r, dir, side, al);
    }
    /** Pino em pé na mesa: (x, y) é o centro da base. */
    void pin(String id, float x, float y, float w, float al) {
        android.graphics.Bitmap own = a.skins.get(id);
        if (own != null) a.image(own, x - w / 2, y - w * 0.492f, w, w * 0.75f, (int) (255 * al)); else a.spr(id, x - w / 2, y - w * 0.492f, w, w * 0.75f, (int) (255 * al));
    }
    private static final float PIN = 1.14f, RAIL_W = 11, RAIL_H = 6;       // pino com a sombra, em pistas; trilho

    /** Uma das setas em fila, correndo para onde o dedo deve ir. */
    private void row(float x, float y, float r, float far, int dir, int s, double phase, boolean blue) {
        float k = (float) (phase - Math.floor(phase));
        point(x + Thumbs.dx(dir, s) * k * far, y + Thumbs.dy(dir) * k * far, r, dir, s, 0, blue, true, false, Math.min(1, 1.7f * (float) Math.sin(Math.PI * k)));
    }

    /** Pinos arrastados: o que valeu sai na direção da seta, com rastro; o que escapou tomba, e a seta se parte. */
    private void gone(Rules p, int n, int[] pick, double now) {
        float w = Math.min(BIG, lane(n)) * PIN;
        for (Rules.Gone g : p.gone) {
            int s = Thumbs.side(g.l, n);
            float k = (float) (now - g.t) / (g.ok ? 480 : 640), x = laneX(g.l, n);
            int tall = Thumbs.dy(g.dir);
            float vx = Thumbs.dx(g.dir, s), vy = tall != 0 ? tall : -0.16f;
            if (k < 0 || k >= 1) continue;
            if (g.ok) {
                float d = go(k);
                for (int j = 1; j < (detail > 1 ? 2 : 5); j++) { float e = go(k - j * 0.08f); ember.fire(x + vx * e, SY - 12 + vy * e, w * (0.62f - j * 0.09f), now, p.spOn, true, (1 - k) * (0.75f - j * 0.12f), 0); }      // rastro de fogo
                for (int j = 0; j < 6; j++) {
                    float q = j * 2.4f + g.l, r = 10 + k * 34, z = 8 * (1 - k) + 1;
                    a.light("SPARK", x + vx * d * 0.55f + (float) Math.cos(q) * r - 4, SY - 14 + vy * d * 0.55f + (float) Math.sin(q) * r * 0.6f - 4 + k * k * 26, z, z);
                }
                for (int j = 2; j >= 0; j--) {
                    float e = go(k - j * 0.075f), al = (float) Math.pow(1 - k, 1.3) * (j == 0 ? 1 : j == 1 ? 0.35f : 0.16f);
                    pin((p.spOn ? "GEM_SP" : "GEM") + pick[g.l], x + vx * e, SY - 6 + vy * e, w * (1 - 0.3f * k), al);
                    if (j == 0) arrow(x + vx * (e + 20), SY - 22 + vy * (e + 20), w * 0.31f, g.dir, s, al);
                }
            } else {
                float al = (float) Math.pow(1 - k, 0.8);
                for (int j = 0; j < 5; j++) { float q = j * 1.9f + g.l; a.circle(x + (float) Math.cos(q) * (14 + 30 * k), SY - 8 - k * 26 + (float) Math.sin(q) * 10, 8 + 14 * k, Art.alpha(0x80748a, al * 0.16f)); }      // poeira
                a.turn("TARGET" + pick[g.l], x - vx * 26 * k, SY - 12 + 74 * k * k, w * 0.94f, w * 0.7f, (vx == 0 ? 1 : vx) * -86 * k, 0, (int) (255 * al));
                for (int h = -1; h < 2; h += 2) a.turn(head(g.dir, s), x + (tall != 0 ? 0 : h * 8) + h * 22 * k, SY - 34 - (tall != 0 ? h * 8 : 0) - 26 * k + 96 * k * k, w * 0.62f, w * 0.31f, tall * 90 + h * 109 * k, h, (int) (255 * al));
            }
        }
    }
    private static float go(float q) { q = Math.max(0, q); return 170 * q * (0.45f + 0.55f * q); }

    /** Nota segurada que vem vindo: fita com beira escura e luz no meio. */
    private void ribbon(float x, float za, float zb, int col, float al) {
        trap(x - 6.6f, x + 6.6f, za, zb, Art.alpha(0x10080a, al * 0.75f));
        trap(x - 5, x + 5, za, zb, Art.alpha(col, al));
        trap(x - 1.6f, x + 1.2f, za, zb, Art.alpha(0xffffff, al * 0.42f));
    }
    /** Faixa na altura do topo do trilho; s: -1 esquerda, 1 direita. */
    private void edge(int s, float x0, float x1, float za, float zb, int color) {
        a.quad(cx + s * x0 / za, yAt(za) - RAIL_H / za, cx + s * x1 / za, yAt(za) - RAIL_H / za, cx + s * x1 / zb, yAt(zb) - RAIL_H / zb, cx + s * x0 / zb, yAt(zb) - RAIL_H / zb, color);
    }

    private static int mix(int p, int q, float k) {
        int c = 0;
        for (int s = 0; s < 24; s += 8) c |= Math.round((p >> s & 255) * (1 - k) + (q >> s & 255) * k) << s;
        return c;
    }
    private static float glideAt(Rules.Note b, double t) { return (float) Thumbs.bend((t - b.from.ms) / (b.ms - b.from.ms)); }
    /** Anel da chegada do slide: um aro escuro, a cor e um fio de luz. flat: quanto ele deita. */
    private void hoop(float x, float y, float r, float flat, float k, int col, float al) {
        a.c.save(); a.c.translate(x, y); a.c.scale(1, flat);
        a.ring(0, 0, r, 9 * k, Art.alpha(0x10080a, al * 0.85f)); a.ring(0, 0, r, 5.5f * k, Art.alpha(col, al)); a.ring(0, 0, r, 1.5f * k, Art.alpha(0xffffff, al * 0.8f));
        a.c.restore();
    }
    /** Slide: a fita larga que sai do pino, atravessa para o trilho vizinho e acaba num anel, sem pino novo. b: a chegada; c0 e c1: as duas cores. */
    private void glide(Rules.Note b, double now, double appr, int n, float lw, float zNear, float zFar, int l0, int l1, int c0, int c1, boolean blue) {
        Rules.Note o = b.from;
        boolean on = o.st == 1 && !b.cut, cut = b.cut || b.st == 2;
        float x0 = (l0 - (n - 1) / 2f) * lw, x1 = (l1 - (n - 1) / 2f) * lw;
        double t0 = Math.max(o.ms, on ? now : now + (zNear - 1) / DEPTH * appr), t1 = Math.min(b.ms, now + appr);
        float al = Math.min(1, (zFar - zAt((t0 - now) / appr)) * 1.6f), dim = cut ? 0.35f : 1;
        float[] r = {17, 11, 8.6f, 2.4f};
        if (t1 > t0) {
            for (int k = on ? 0 : 1, m = detail > 1 ? 10 : 20; k < 4; k++) for (int i = 0; i < m; i++) {
                double ta = t0 + (t1 - t0) * i / m, tb = t0 + (t1 - t0) * (i + 1) / m;
                float qa = glideAt(b, ta), qb = glideAt(b, tb), za = zAt((ta - now) / appr), zb = zAt((tb - now) / appr), dx = k == 3 ? -2 : 0, xa = x0 + (x1 - x0) * qa + dx, xb = x0 + (x1 - x0) * qb + dx;
                int col = cut ? 0x5a5458 : mix(c0, c1, (qa + qb) / 2);
                a.quad(cx + (xa - r[k]) / za, yAt(za), cx + (xa + r[k]) / za, yAt(za), cx + (xb + r[k]) / zb, yAt(zb), cx + (xb - r[k]) / zb, yAt(zb),
                    k == 0 ? Art.alpha(col, 0.3f) : k == 1 ? Art.alpha(0x10080a, al * dim * 0.8f) : k == 2 ? Art.alpha(col, al * dim) : Art.alpha(0xffffff, al * dim * 0.62f));
            }
            for (int j = 0; j < 3 && !cut; j++) {           // brasas correndo pela fita, para onde o dedo deve ir
                double f = now / 620 + j / 3.0, k = still ? (j + 1) / 4.0 : f - Math.floor(f), t = o.ms + (b.ms - o.ms) * k;
                if (t < t0 || t > t1) continue;
                float z = zAt((t - now) / appr), x = cx + (x0 + (x1 - x0) * glideAt(b, t)) / z, q = 11 / z, l = al * (float) Math.sin(Math.PI * k);
                a.glow(x, yAt(z), q * 1.5f, blue ? 0x5abeff : 0xffbe5a, 0.9f * l); a.light("SPARK", x - q, yAt(z) - q, q * 2, q * 2, l);
            }
        }
        float z = Math.max(on ? 1 : zNear, zAt((b.ms - now) / appr));      // o anel da chegada; com o slide na mão, ele espera na linha
        if (z <= zFar && b.st != 1) {
            if (b.sus > 0 && z < zFar) ribbon(x1, z, Math.min(zFar, zAt((b.ms + b.sus - now) / appr)), cut ? 0x5a5458 : c1, 0.9f);
            hoop(cx + x1 / z, yAt(z) - 3 / z, Math.min(BIG, lw) * 0.40f / z, 0.5f, 1 / z, cut ? 0x5a5458 : c1, Math.min(1, (zFar - z) * 1.6f) * dim);
        }
        if (on) ember.fire(cx + (b.got >= 0 ? x1 : x0 + (x1 - x0) * glideAt(b, now)), SY - 16, Math.min(BIG, lw) * 0.8f, now, blue, still, 1, 5);      // onde o dedo deve estar agora
    }

    /** Corda torcida, um claro e um escuro, com p de pontos x, y. */
    private void rope(float[] p, float w, float al) {
        int n = p.length / 2 - 1;
        for (int pass = 0; pass < 2; pass++) for (int i = 0; i < n; i++) a.line(p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], (pass == 0 ? 9 : 6) * w + 0.6f, pass == 0 ? Art.alpha(0x10080a, 0.8f * al) : Art.alpha(i % 2 == 0 ? 0xb4702c : 0xffcf78, al));
    }
    /** Ligadas: a corda de cordel que une os dois pinos, um em cada mão, e a fita de quem fica segurado. No pull-off, a barra no fim da fita é a hora de soltar. b: a segunda nota. */
    private void tie(Rules.Note b, double now, double appr, int n, float lw, float zNear, float zFar, int c0, int c1, boolean blue) {
        Rules.Note o = b.from;
        boolean on = o.st == 1 && !b.cut, cut = b.cut || b.st == 2, flat = b.tie == Thumbs.PULL;
        float x0 = (Thumbs.source(b) - (n - 1) / 2f) * lw, x1 = (Thumbs.lane(b) - (n - 1) / 2f) * lw, end = zAt((b.ms - now) / appr), z0 = Math.max(on ? 1 : zNear, zAt((o.ms - now) / appr)), z1 = Math.min(zFar, end);
        float dim = cut ? 0.35f : 1, al = Math.min(1, (zFar - z0) * 1.6f) * dim;
        if (cut) c0 = c1 = 0x5a5458;
        for (int k = 0; k < (flat ? 2 : 1) && z1 > z0; k++) {
            float x = k == 0 ? x0 : x1;
            if (on) trap(x - 17, x + 17, z0, z1, Art.alpha(k == 0 ? c0 : c1, 0.3f));
            ribbon(x, z0, z1, k == 0 ? c0 : c1, al);
        }
        if (flat && end > zNear && end < zFar) {
            float t = 0.05f * z1, r = Math.min(BIG, lw) * 0.44f;
            if (b.sus > 0) ribbon(x1, z1, Math.min(zFar, zAt((b.ms + b.sus - now) / appr)), c1, 0.9f * dim);
            trap(x0 - r - 2, x0 + r + 2, z1 - t * 0.6f, z1 + t * 1.6f, Art.alpha(0x10080a, 0.85f * dim)); trap(x0 - r, x0 + r, z1, z1 + t, Art.alpha(c0, dim)); trap(x0 - r, x0 + r, z1 + t * 0.3f, z1 + t * 0.6f, Art.alpha(0xffffff, 0.85f * dim));
        }
        if (!flat || !on) {
            float[] p = new float[34];
            for (int i = 0; i <= 16; i++) { float k = i / 16f, z = z0 + ((flat ? z0 : z1) - z0) * k; p[i * 2] = cx + (x0 + (x1 - x0) * k) / z; p[i * 2 + 1] = yAt(z) - (10 + (float) Math.sin(Math.PI * k) * (flat ? 16 : 30)) / z; }
            rope(p, 1 / z0, al);
        }
        if (on) { ember.fire(cx + x0, SY - 16, Math.min(BIG, lw) * 0.7f, now, blue, still, 1, 4); if (flat) ember.fire(cx + x1, SY - 16, Math.min(BIG, lw) * 0.7f, now + 200, blue, still, 1, 4); }
    }

    /** Nota longa que escapou, inteira ou só o fim dela: segue apagada na esteira até acabar de passar. */
    private void lost(Rules.Note o, double now, double appr, int n, float lw, float pw, float zNear, float zFar, int[] pick) {
        float z = zAt((o.ms - now) / appr), za = Math.max(zNear, z), ze = Math.min(zFar, zAt((o.ms + o.sus - now) / appr));
        for (int l = 0; l < n; l++) {
            if ((o.mask >> l & 1) == 0 || o.st == 1 && (o.end == null || o.end[l] < 0 || o.end[l] >= o.ms + o.sus)) continue;
            float mid = (l - (n - 1) / 2f) * lw;
            if (ze > za) ribbon(mid, za, ze, 0x5a5458, 0.9f);
            if (o.st == 2 && z >= zNear) pin("GEM" + pick[l], cx + mid / z, yAt(z), pw * PIN / z, 0.35f);
        }
    }

    /** Quanto antes da hora de tocar a nota aparece no fim da esteira, em ms. */
    static double ahead(int diff, float speed) { return Rules.APPROACH[diff] / speed; }
    void draw(Rules p, Library.Chart ch, double now, float speed) {
        int n = p.kit ? KitView.COLS : p.lanes;
        float lw = lane(n), pw = Math.min(BIG, lw);          // a pista e o pino
        int[] pick = PICK[idx(n)];
        float half = lw * n / 2f, zNear = FAR / (H - HY), zFar = zAt(1);
        double appr = ahead(p.diff, speed);
        scroll += Math.max(0, now - lastNow) / appr * 443;
        lastNow = now;
        chords = ch.chords;
        Moons lua = moons != null && moons.notes == p.notes ? moons : null;
        int tone = tint ? chords.board(now) : -1;            // cor do acorde, nas bordas e nas cordas
        boolean deck = wood(half, zNear, zFar);
        if (!deck) for (int y = (int) yAt(zFar); y < H; y++) {      // sem placa de vídeo, uma linha de textura por linha
            float z = FAR / (y + 0.5f - HY);
            int v = 127 - (int) (((z - 1) / DEPTH * 443 + scroll) % 128 + 128) % 128;
            a.strip("WOOD", v, cx - half / z, y, half * 2 / z);
        }
        boolean strings = this.strings && detail < 3;       // no perfil Mínimo, paradas
        for (int i = 0, k = detail < 3 ? 6 : 3; i < k; i++) { float za = zFar - (zFar - 1.5f) * (i + 1) / k, zb = zFar - (zFar - 1.5f) * i / k; trap(-half, half, za, zb, Art.alpha(0x0a0508, 0.85f - i * 0.84f / k)); }
        if (detail < 3) a.glow(cx, yAt(zFar) + 22, half * 0.75f, 46, p.spOn ? 0x4696ff : 0xff8c32, 0.26f * (float) (0.8 + 0.2 * Math.sin(now / 90) * Math.sin(now / 37)));      // a fogueira, lá no fundo, clareia as tábuas
        if (p.spOn) trap(-half, half, zNear, zFar, 0x382878ff);
        if (tone >= 0) trap(-half, half, zNear, zFar, Art.alpha(tone, 0.08f));
        if (p.missFlash > 0) trap(-half, half, zNear, zFar, Art.alpha(0xff1e0a, (float) p.missFlash / 800));
        if (p.slipFlash > 0) { float al = (float) p.slipFlash / 420; trap(-half, half, zNear, zFar, Art.alpha(0x120a22, al * 0.5f)); trap(-half, half, 0.98f, 1.03f, Art.alpha(0xb08ce2, al * 0.8f)); }      // arrasto errado: a esteira apaga, em vez de ficar vermelha
        cords.cx = cx;
        for (int l = 0; l < n && !p.kit; l++) {
            float x = (l - (n - 1) / 2f) * lw;
            if (l == p.dead || !strings || !cords.draw(p.cord[l], now - p.cordAt[l], l / (n - 1.0), x, tone >= 0 ? tone : p.spOn ? 0x6edcff : COLOR[pick[l]], p.hold[l] == null ? 0 : p.bend))
                trap(x - 1, x + 1, zNear, zFar, p.spOn && tone < 0 ? 0x9978beff : 0x80d6aa78);
        }
        int rail = tone >= 0 ? 0xff000000 | tone : p.spOn ? 0xff50c8ff : 0xffe28c46;
        if (!deck) { trap(-half - 5, -half, zNear, zFar, rail); trap(half, half + 5, zNear, zFar, rail); }
        else for (int s = -1; s < 2; s += 2) {              // filete aceso na quina do trilho e a sombra dele na tábua
            trap(s * half, s * (half - 6), zNear, zFar, 0x6b060306);
            edge(s, half - 0.4f, half + 4, zNear, zFar, Art.alpha(rail, 0.25f)); edge(s, half - 0.4f, half + 1.5f, zNear, zFar, Art.alpha(rail, 0.9f));
        }
        for (int i = beat; i < ch.beats.length; i++) {
            float z = zAt((ch.beats[i] - now) / appr);
            if (z > zFar) break;
            if (z < zNear) { beat = i; continue; }
            float th = (ch.bar[i] ? 0.02f : 0.008f) * z, al = (ch.bar[i] ? 0.9f : 0.42f) * Math.min(1, (zFar - z) * 1.5f);      // traste de latão: sombra, corpo e fio de luz
            trap(-half, half, z - th * 2.1f, z, Art.alpha(0x080406, al * 0.6f));
            trap(-half, half, z - th, z + th, Art.alpha(0xa8682e, al));
            trap(-half, half, z, z + th * 0.8f, Art.alpha(0xffdea0, al * 0.85f));
        }
        if (p.kit) { kit.draw(this, p, now, appr, cx, lw, zNear, zFar); return; }
        for (int l = 0; l < n; l++) {
            float mid = (l - (n - 1) / 2f) * lw, w = pw * PIN;
            boolean on = (p.held >> l & 1) != 0;
            if (on && p.hold[l] == null) trap(mid - lw * 0.44f, mid + lw * 0.44f, 1, 2.1f, Art.alpha(COLOR[pick[l]], 0.22f));
            pin((on ? "TARGET_ON" : "TARGET") + pick[l], cx + mid, SY, w, 1);
            Rules.Note h = p.hold[l];
            if (h == null || p.glide != null && h == p.glide.from) continue;
            float ze = Math.min(zFar, Math.max(1, zAt((h.ms + h.sus - now) / appr)));
            int rgb = tone >= 0 ? tone : p.spOn ? 0x6edcff : COLOR[pick[l]];
            if (strings) cords.held(now - p.cordAt[l], l / (n - 1.0), mid, rgb, ze, p.bend);
            else trap(mid - 5.6f, mid + 5.6f, 1, ze, 0xff000000 | rgb);
        }
        int end = p.first;
        while (end < p.notes.length && zAt(((p.notes[end].from != null ? p.notes[end].from : p.notes[end]).ms - now) / appr) <= zFar) end++;
        tail = Math.min(tail, p.first);
        while (tail < p.first && p.notes[tail].ms + p.notes[tail].sus < now + (zNear - 1) / DEPTH * appr) tail++;
        for (int i = end - 1; i >= tail; i--) {             // de trás para a frente
            Rules.Note o = p.notes[i];
            if (o.sus > 0 && (o.st == 1 && o.to == null || o.st == 2 && i < p.first)) lost(o, now, appr, n, lw, pw, zNear, zFar, pick);
            if (o.st == 1 || o.st == 3 || i < p.first) continue;
            if (o.tie > 0 && o.from.st != 2) { tie(o, now, appr, n, lw, zNear, zFar, p.spOn ? 0x5ad2ff : COLOR[pick[Thumbs.source(o)]], p.spOn ? 0x5ad2ff : COLOR[pick[Thumbs.lane(o)]], p.spOn); if (o.tie == Thumbs.PULL) continue; }
            if (o.tie == 0 && o.from != null && o.from.st != 2) { for (int l = 0, to; l < n; l++) if ((to = Thumbs.goal(o, l)) >= 0) glide(o, now, appr, n, lw, zNear, zFar, l, to, p.spOn ? 0x5ad2ff : COLOR[pick[l]], p.spOn ? 0x5ad2ff : COLOR[pick[to]], p.spOn); continue; }
            float z = zAt((o.ms - now) / appr), al = Math.min(1, (zFar - z) * 1.6f);
            if (z > zFar) continue;
            boolean dead = o.st == 2, sp = (o.flags & Rules.SP) != 0;
            Moves.Move move = dead || moves == null || moves.notes != p.notes ? null : moves.of(o);
            for (int l = 0; l < n; l++) if ((o.mask >> l & 1) != 0) {
                boolean hopo = (o.flags & Rules.HOPO) != 0 && !a.skins.containsKey("GEM" + pick[l]) || o.tie == Thumbs.HAMMER || o.to != null && o.to.tie == Thumbs.PULL && (o.to.mask >> l & 1) != 0;
                float mid = (l - (n - 1) / 2f) * lw;
                int col = dead ? 0x5a5458 : p.spOn ? 0x5ad2ff : COLOR[pick[l]];
                if (o.sus > 0 && (dead || o.to == null)) {
                    float ze = Math.min(zFar, zAt((o.ms + o.sus - now) / appr)), za = Math.max(zNear, z);
                    if (ze > za) if (move != null) moveView.tail(move, l, cx, mid, z, zAt((o.ms + o.sus - now) / appr), za, ze, col, 0.9f); else ribbon(mid, za, ze, col, 0.9f);
                }
                if (z < zNear) continue;
                float w = pw * PIN / z, x = cx + mid / z + (p.susto > 0 ? (float) Math.sin(now / 45 + i * 2) * 8 / z : 0), y = yAt(z) + (p.susto > 0 ? (float) Math.cos(now / 38 + i) * 5 / z : 0);
                if (sp && !dead) ember.fire(x, y - w * 0.05f, w * 0.8f, now + i * 300, true, still, 0.8, 0);      // enche a garrafa: já vem com a chama azul
                int moon = dead || lua == null ? 0 : lua.of(o);
                if (moon > 0) moonView.note(moon, x, y, w, now, col, p.spOn, al, MoonView.turn(o, Thumbs.side(l, n)));
                else pin(p.spOn ? hopo ? "HOPO_SP" : "GEM_SP" + pick[l] : (sp ? "STARGEM" : hopo ? "HOPO" : "GEM") + pick[l], x, y, w, dead ? 0.35f : al);
                if (move != null) moveView.note(move, l, x, y, w, now, p.spOn, still, al);
                int s = Thumbs.side(l, n);
                if (!dead && !p.bare && o.pull != null && o.pull[s] != 0) point(x, y - w * (Thumbs.dy(o.pull[s]) != 0 ? 0.66f : 0.56f), w * 0.31f, o.pull[s], s, now, p.spOn, still, z < 3, al);
            }
        }
        for (int l = 0; l < n; l++) {                       // na mão: arraste agora
            int s = Thumbs.side(l, n), dir = p.armed == null || p.armed.pull == null || (p.armed.mask >> l & 1) == 0 ? 0 : p.armed.pull[s];
            if (p.armed != null && p.armed.moon > 0 && (p.armed.mask >> l & 1) != 0) ember.fire(cx + (l - (n - 1) / 2f) * lw, SY - 26, pw * PIN * 0.72f, now, p.spOn, still, 1, 4);      // a lua na mão
            if (dir == 0) continue;
            float x = cx + (l - (n - 1) / 2f) * lw, w = pw * PIN;
            pin(p.spOn ? "HOPO_SP" : "HOPO" + pick[l], x, SY - 5, w, 1);
            ember.fire(x, SY - 26, w * 0.72f, now, p.spOn, still, 1, 4);
            for (int j = 0; j < 3; j++) row(x, SY - 32, w * 0.33f, 40, dir, s, (now - p.armed.at) / 330 + j / 3.0, p.spOn);
        }
        if (p.susto > 0) a.spr("LOBO" + ((long) (now / 160) & 1), cx - 65 + (float) Math.sin(now / 420) * 60, 96, 130, 165, (int) Math.min(190, p.susto / 4));
        if (p.breu > 0) {                                   // Breu no Quintal: só se enxerga rente aos alvos
            float k = (float) Math.min(1, Math.min(p.breu / 500, (6000 - p.breu) / 250 + 0.1)), zb = 1.28f;
            trap(-half, half, 1.5f, zFar, Art.alpha(0x020208, 0.97f * k));
            for (int i = 0; i < 6; i++) trap(-half, half, zb + 0.22f * i / 6, zb + 0.22f * (i + 1) / 6, Art.alpha(0x020208, 0.97f * k * (i + 1) / 7));
        }
        if (p.dead >= 0 && p.dead < n) {
            float mid = (p.dead - (n - 1) / 2f) * lw;
            trap(mid - lw * 0.46f, mid + lw * 0.46f, zNear, zFar, 0xcc080406);
            a.spr("POW_CORDA", cx + mid - 24, SY - 56, 48, 34);
            a.text("Bata! " + p.deadHits, cx + mid, SY - 68, 15, 0xffffd36a, 0, false, true);
        }
        gone(p, n, pick, now);
        if (lua != null) moonView.draw(lua, now, cx, wide ? cx - 108 : Math.min(half + 52, cx - 46), tall() ? HY + 150 : wide ? 214 : 260, n, p.spOn);
        if (moves != null && moves.notes == p.notes) moveView.draw(moves, now, cx, wide ? cx - 108 : Math.min(half + 52, cx - 46), tall() ? HY + 200 : wide ? 214 : 260, p.spOn, still);
        for (int l = 0; l < n; l++) if (p.flame[l] > 0) fire(p, l, pw, pick[l], cx + (l - (n - 1) / 2f) * lw, now);
    }

    ButtonsScreen skins;                                    // quem sabe se a onda do botão desta cor é de luz
    private boolean bright(int color) { return skins == null || skins.lit(color); }
    /** Acerto: labareda, onda de choque na madeira e brasas. */
    void fire(Rules p, int l, float lw, int color, float x, double now) {
        boolean hold = p.hold[l] != null;
        float age = (float) (300 - p.flame[l]) / 300, k = hold ? 0.8f : (float) Math.min(1, p.flame[l] / 220), w = lw * (0.95f + 0.25f * k), h = w * 1.5f * (0.7f + 0.45f * k);
        a.glow(x, SY - 6, lw * 0.95f, COLOR[color], 0.55f * k);
        long i8 = (long) (now / 42 + l * 3) & 7;
        if (color == 5 && !p.spOn) a.dyed((int) i8, x - w / 2, SY - h + 9, w, h, k); else a.light((p.spOn ? "FLAME_SP" : "FLAME") + i8, x - w / 2, SY - h + 9, w, h, k);
        android.graphics.Bitmap own = a.skins.get((p.spOn ? "WAVE_SP" : "WAVE") + color);
        if (!hold && own != null) a.frame(own, Math.max(0, Math.min(Pintor.WAVES - 1, (int) (age * Pintor.WAVES))), x - lw * 1.5f, SY - lw * 0.84f, lw * 3, lw * 1.68f, bright(color));      // a do botão da Oficina já vem com os quadros e o sumiço
        else if (!hold) { float r = lw * (0.5f + 0.9f * (1 - (1 - age) * (1 - age))); a.light((p.spOn ? "WAVE_SP" : "WAVE") + color, x - r, SY - r / 2, r * 2, r, 1 - age * age * age); }   // a onda leva a gravura do pino
        for (int i = 0; i < (detail > 1 ? 3 : 7); i++) {    // cada brasa com seu rumo, sempre o mesmo
            float t = hold ? (float) ((now / 520 + i * 0.37 + l * 0.2) % 1) : age * (0.8f + i % 3 * 0.1f), z = (1 - t) * (i % 2 == 1 ? 7 : 5) + 1.5f;
            if (t >= 0) a.light("SPARK", x + (float) Math.cos(i * 2.4 + l * 1.3) * lw * (0.15f + 0.62f * t) - z / 2, SY - 10 - (26 + i * 9) * t + 22 * t * t - z / 2, z, z, (1 - t) * 0.95f);
        }
    }

    /** fall e open: as peças descendo e a cortina, na entrada; words: se já há letra, acordes, recados e botões. */
    void hud(Rules p, double now, int len, long t, boolean touch, float fall, float open, boolean words, boolean calm) {
        hud.still = still;
        hud.props.step(now, p, calm);
        hud.draw(p, now, len, mate, showBar, touch || pins, pins, fall, open, t);
        if (duo != null && fall > 0 && !tall()) duo.draw(a, hud, touch && !pins, fall, vw);
        if (!words) return;
        controls(p, now, touch);                            // por cima da cortina
        if (letters != null && now < 6000) for (int l = 0; l < p.lanes; l++) a.text(letters[l], laneX(l, p.lanes), SY + 24, 16, 0xffffe6b0, 0, true, true);      // na outra fonte o U é igual ao V
        if (talk != null) { float x = talkX(), y = talkY(), r = talkR(); a.circle(x, y, r, talk ? 0xcc3c7828 : 0x99140806); a.text("Falar", x, y, 13, Art.CREAM, 0, false, false); a.face(mask, x - r + 2, maskY() - r + 2, r * 2 - 4); }
        words(p, now, t, touch);
    }

    /** Madeira deitada em perspectiva de verdade, na placa de vídeo. */
    private boolean wood(float half, float near, float far) {
        if (stage == null) return false;
        float e = half + RAIL_W, h = RAIL_H;                // x, altura, x, altura, u, u, luz: tábua, lado de dentro e topo de cada trilho
        float[][] part = {{-half, 0, half, 0, 0.002f, 0.873f, 1}, {-half, h, -half, 0, 0.92f, 0.88f, 0.4f}, {half, 0, half, h, 0.88f, 0.92f, 0.55f}, {-e, h, -half, h, 0.88f, 0.995f, 1}, {half, h, e, h, 0.88f, 0.995f, 1}};
        for (int i = 0; i < 20; i++) {
            float[] q = part[i / 4];
            int r = i % 2;
            float z = i % 4 < 2 ? far : near, k = q[6];
            float[] v = {cx + q[r * 2] / z, yAt(z) - q[r * 2 + 1] / z, q[4 + r], (float) (1 - ((z - 1) / DEPTH * 443 + scroll % 128) / 128), k, k, k, 1, z};
            System.arraycopy(v, 0, plank, i * 9, 9);
        }
        return stage.wood(plank);
    }

    void controls(Rules p, double now, boolean touch) {
        if (p.kit) { if (touch) kit.controls(this, p, now); return; }
        if (touch && !pins) for (int l = 0; l < pads.length; l++) {
            float[] b = pads[l];
            int k = PICK[idx(p.lanes)][l];
            boolean on = (p.held >> l & 1) != 0;
            float r = b[2] * (on ? 0.94f : 1);
            android.graphics.Bitmap own = a.skins.get("PAD" + k);
            if (own != null) a.image(own, b[0] - r * 1.12f, b[1] - r * 1.2f, r * 2.24f, r * 2.24f, on ? 255 : 225);
            else a.spr((on ? "PAD_ON" : "PAD") + k, b[0] - r * 1.12f, b[1] - r * 1.2f, r * 2.24f, r * 2.24f, on ? 255 : 225);
            if (on) a.glow(b[0], b[1], r * 1.5f, COLOR[k], 0.5f);
            int s = Thumbs.side(l, p.lanes);
            Rules.Note o = p.armed;
            for (int i = p.first; o == null && i < Math.min(p.notes.length, p.first + 3); i++) if ((p.notes[i].pull != null || p.notes[i].moon > 0) && p.notes[i].st == 0 && p.notes[i].ms - now < 700) o = p.notes[i];
            if (o != null && o.moon > 0 && (o.mask >> l & 1) != 0 && moons != null) moonView.around(moons, o, s, b[0], b[1], b[2], now, p.spOn);
            if (o != null && o.pull != null && (o.mask >> l & 1) != 0 && o.pull[s] != 0) for (int j = 0; j < 2; j++) row(b[0], b[1], b[2] * 0.72f, b[2] * 0.7f, o.pull[s], s, now / 420 + j / 2.0, p.spOn);      // aqui e para lá
        }
        Rules.Note g = p.glide;
        for (int i = p.first; touch && g == null && i < Math.min(p.notes.length, p.first + 3); i++) if (p.notes[i].to != null && p.notes[i].st == 0 && p.notes[i].ms - now < 700) g = p.notes[i].to;
        if (!touch || g == null) return;                    // slide: o caminho de um botão ao outro, com o anel na chegada
        if (g.tie > 0) path(a, p, g, now, Thumbs.source(g), Thumbs.lane(g)); else for (int l = 0; l < p.lanes; l++) if (Thumbs.goal(g, l) >= 0) path(a, p, g, now, l, Thumbs.goal(g, l));
    }
    /** O caminho de um botão ao outro: do slide, ou os aros da ligada. */
    private void path(Art a, Rules p, Rules.Note g, double now, int l0, int l1) {
        float[] b = pads[l0], e = pads[l1];
        int from = COLOR[PICK[idx(p.lanes)][l0]], to = COLOR[PICK[idx(p.lanes)][l1]];
        if (g.tie > 0) {                                    // ligada: o aro que fecha é a hora de bater; o que abre, a de soltar
            double left = (g.ms - now) / (g.ms - g.from.ms);
            boolean mine = p.glide == g, two = g.tie == Thumbs.PULL;
            float k = (float) Math.min(1, Math.max(0, left));
            if (mine && two) hoop(b[0], b[1], b[2] * (1.5f - 0.45f * k), 1, 1.2f, from, 0.35f + 0.65f * (1 - k));
            else hoop(b[0], b[1], b[2] * 1.04f, 1, 1.2f, from, 1);
            if (mine && !two) hoop(e[0], e[1], e[2] * (1.04f + 0.6f * k), 1, 1.2f, to, 1); else if (two) hoop(e[0], e[1], e[2] * 1.04f, 1, 1.2f, to, 1);
            return;
        }
        int dots = Math.max(24, (int) Math.hypot(e[0] - b[0], e[1] - b[1]) / 3);
        for (int pass = 0; pass < 2; pass++) for (int i = 0; i <= dots; i++) {      // engorda no caminho: sai fina de baixo do dedo e chega larga
            float k = i / (float) dots, r = (2.5f + 5.5f * k) + (pass == 0 ? 3 : 0);
            a.circle(b[0] + (e[0] - b[0]) * k, b[1] + (e[1] - b[1]) * k, r, pass == 0 ? 0xff10080a : 0xff000000 | mix(from, to, k));
        }
        for (int j = 0; j < 3; j++) {
            double f = now / 620 + j / 3.0;
            float k = still ? (j + 1) / 4f : (float) (f - Math.floor(f)), x = b[0] + (e[0] - b[0]) * k, y = b[1] + (e[1] - b[1]) * k;
            a.glow(x, y, 17, p.spOn ? 0x5abeff : 0xffbe5a, 0.9f * (float) Math.sin(Math.PI * k)); a.light("SPARK", x - 9, y - 9, 18, 18, (float) Math.sin(Math.PI * k));
        }
        hoop(e[0], e[1], e[2] * 1.04f, 1, 1.2f, to, 1);
    }

    private static final float SKY = 270;                   // em pé, a letra fica no céu, entre a botija e Seu Zé, para não cobrir a turma; cantando, desce para junto das faixas
    private void words(Rules p, double now, long t, boolean touch) {
        boolean sing = !lyrics.isEmpty(), five = showChords && chords.ms.length > 0;
        boolean plate = touch && (!pins || wide) && mate != null && (mate.rival == null || mate.rival.spot == null);      // a placa da outra pessoa está no alto: os medalhões não entram nela
        double[] at = Rival.words(cx, plate ? 160 : cx != vw / 2 ? touch ? 62 : 68 : -1e9, vw - (touch ? 118 : 145));
        sayX = tall() && low == 0 ? cx - 15 : five && !tall() ? (float) at[2] : cx; sayW = tall() ? low == 0 ? SKY : 320 : five ? (float) at[3] : 400;
        if (sing) lyrics(now);
        if (five) hud.medals(chords, now, tall() ? cx - 26 : sing ? (float) at[0] : cx, 47, sing && !tall() && at[1] == 1);
        long age = t - msgAt, life = 1300 + msg.length() * 32;              // frase comprida fica mais tempo
        if (age >= life) return;
        float room = 360, top = tall() ? 246 : 54 + (sing ? 33 : five ? 24 : 0);
        if (msgLines == null) msgLines = a.wrap(msg, 19, room);
        float size = a.shrink(msgLines, 19, room), big = Math.min(a.shrink(msgLines, 28, room), size + Math.max(0, 160 - age) / 16f);        // entra maior, mas não passa da largura
        for (int i = 0; i < msgLines.length; i++)
            a.text(msgLines[i], cx, top - Math.max(0, age - life + 400) / (sing ? 80f : 20f) + i * size * 1.05f, big, p.spOn ? 0xffaee8ff : 0xffffd36a, 0, true, true);
    }

    static Lyrics.Line at(java.util.List<Lyrics.Line> l, double now) { for (Lyrics.Line x : l) if (now < x.end) return x; return null; }
    /** Verso atual e, em tom suave, o próximo. */
    private void lyrics(double now) {
        java.util.List<Lyrics.Line> l = lyrics;
        Lyrics.Line cur = at(l, now);
        if (cur == null) return;
        boolean on = now >= cur.start;
        int at = l.indexOf(cur), i = at + (on ? 1 : 0);
        int[][][] hot = lit;
        if (on) sing(cur.text, tall() ? low == 0 ? 84 : 196 : 43 + low, low > 0 ? 23 : 19, 0xfffff3cf, l == lines && at < hot.length ? hot[at] : null, now);
        if (i < l.size() && l.get(i).start - now < 6000) sing(l.get(i).text, tall() ? low == 0 ? 104 : 217 : 60 + low, 15, 0xffb9aca0, null, now);
    }
    float low;                                              // cantando, os versos descem para junto das faixas (SingScreen)
    private float sayX, sayW;                               // meio e largura da letra
    private java.util.List<Lyrics.Line> lines;
    private volatile int[][][] lit = {};                    // de cada verso de lines, a hora das sílabas (Silaba)
    /** Os versos e a melodia da voz, que diz quando acender cada sílaba. */
    void words(java.util.List<Lyrics.Line> l, int[][] melody) {
        if (l == lines && l == lyrics) return;
        int[][][] all = Silaba.light(l, melody);
        lines = null; lit = all; lines = l; lyrics = l;
    }
    /** row: as sílabas do verso. As já cantadas ficam douradas, e a de agora, em brasa. */
    private void sing(String s, float y, float size, int color, int[][] row, double now) {
        float w = a.width(s, size);
        if (w > sayW) { size *= sayW / w; w = a.width(s, size); }
        a.text(s, sayX, y, size, color, 0, false, true);
        int from = row == null ? 0 : Silaba.lit(row, now, false), to = row == null ? 0 : Silaba.lit(row, now, true);
        if (from > 0) a.text(s.substring(0, from), sayX - w / 2, y, size, SUNG, -1, false, false);
        if (to > from) a.text(s.substring(from, to), sayX - w / 2 + a.width(s.substring(0, from), size), y, size, HOT, -1, false, false);
    }
    private static final int SUNG = 0xffffc24d, HOT = 0xffff7a1a;
}
