package br.guitarrero;

import android.graphics.Bitmap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * A esteira da outra pessoa, em sala de duas: ela manda os eventos da partida (Tape) e aqui a partida dela é refeita, um pouco atrasada.
 * Só lê o tempo de quem joga: nada daqui encosta no relógio, nas regras ou no toque. Contas iguais a web/js/rival.js, por roteiro; desenho igual a rivalview.js.
 */
final class Rival {
    static final int COMPACT = 0, SIDE = 1, OFF = 2;
    static final String[] NAMES = {"Compacta", "Lado a lado", "Não ver"};
    private static final int START = 300, LEAST = 200, MOST = 1200, SPARE = Tape.NEAR + 30, KEEP = 40, LOST = 1500;      // atraso no começo, menor e maior; folga até o próximo lote; lotes lembrados; lote de quem ainda está recuperando não conta
    private static final double[] WIDTH = {74, 62, 54, 47, 42};      // de 2 a 6 pistas
    private static final double RIM = 9, HY = 85, FAR = 215, DEPTH = 3.2, END = 1 + DEPTH, TOP = HY + FAR / END, TALL = 360 - TOP, NEAR = FAR / (360 - HY);
    static final float UPRIGHT = 790;                       // em pé, tela mais curta que isto fica sem a esteira dela: a de quem joga é larga e tomaria o lugar
    private static final double FLOOR = 354, AIR = 6;        // onde a de lado termina; folga entre as duas e até os botões
    private static final int HEAD = 12;                     // a linha com o instrumento e a dificuldade, na compacta

    static double rim(int lanes) { return WIDTH[lanes - 2] * lanes / 2 + RIM; }

    /** Lado a lado, onde cabe: tamanho, meio da esteira de quem joga, meio da outra e o alto dela; null se encostaria em algo. own: meia largura da daqui na linha dos alvos; round: {x, y, raio}. */
    static double[] place(double vw, double own, int lanes, double[][] round) {
        for (double s : new double[] {0.62, 0.58, 0.54, 0.5, 0.46, 0.42}) {
            double top = FLOOR - TALL * s, a = 0, b = vw, c = 0;      // o meio da minha não passa de a para a esquerda, nem o da outra de b para a direita; c: do meio de uma ao da outra
            for (int y = 140; y <= FLOOR; y += 2) {
                double mine = own * (y - HY) / FAR, its = y < top ? 0 : rim(lanes) * s * (360 - (FLOOR - y) / s - HY) / FAR;
                a = Math.max(a, edge(vw, round, y, true) + mine + AIR);
                if (its != 0) { b = Math.min(b, edge(vw, round, y, false) - its - AIR); c = Math.max(c, mine + its + AIR); }
            }
            if (b - a < c) continue;
            double cx = Math.min(vw / 2, b - c);
            return new double[] {s, cx, cx < vw / 2 ? b : (cx + c + b) / 2, top};
        }
        return null;
    }
    private static double edge(double vw, double[][] round, double y, boolean left) {
        double e = left ? 0 : vw;
        for (double[] q : round) {
            if (q[0] < vw / 2 != left || Math.abs(y - q[1]) >= q[2]) continue;
            double d = Math.sqrt(q[2] * q[2] - (y - q[1]) * (y - q[1]));
            e = left ? Math.max(e, q[0] + d) : Math.min(e, q[0] - d);
        }
        return e;
    }
    /** Tamanho da compacta: cabe na largura da placa e em tall de altura. */
    static double small(int lanes, double tall) { return Math.min(tall / TALL, 98 * NEAR / 2 / rim(lanes)); }

    /** Letra e medalhões sem entrar em nada: meio dos medalhões, 1 se só os de agora em diante, meio da letra e largura dela. left: onde acaba o que está pendurado à esquerda; right: onde começa o da direita. */
    static double[] words(double cx, double left, double right) {
        if (cx - 230 >= left) return new double[] {cx - 175, 0, cx + 41, 310};
        double m = left + 18, a = m + 62, b = Math.min(cx + 196, right);
        return new double[] {m, 1, (a + b) / 2, Math.min(310, b - a)};
    }

    /** A partida da outra pessoa, do começo, com as notas como a tela dela as mudou; k: o campo dos lotes (Tape). */
    interface Maker { Rules make(int k); }

    private final Maker maker;
    private final int lanes, off;
    int mode = COMPACT;
    final Tape.Feed feed = new Tape.Feed();
    Rules play;
    private int k = -1;
    double delay = START, at = -1e9;
    private double now = -1e9, frame = 16;
    private final double[] lags = new double[KEEP];
    private int lots;
    double[] spot;
    boolean tight;
    private boolean said;
    private double seen = -1e9, painted = -1e9;
    private String key = "";

    /** off: quanto a gravação daqui está deslocada; lanes: pistas dela. */
    Rival(Maker maker, int lanes, int off) { this.maker = maker; this.lanes = lanes; this.off = off; }

    private int next() { return feed.l.n / 3; }
    /** Há o que mostrar? Jogo antigo do outro lado não manda nada, e fica só o placar. */
    boolean on() { return mode != OFF && next() > 0; }
    /** O pedido para a sala: quero ver, a partir do evento que ainda não tenho. */
    JSONObject ask() { return Online.msg("view", "on", mode != OFF, "n", next()); }

    /** Chegou um lote da sala, no tempo now de quem joga aqui. false: falta um pedaço antes dele, é preciso pedir de novo. */
    boolean hear(JSONObject m, double now) {
        JSONArray e = m.optJSONArray("e");
        if (off != 0) { JSONArray l = new JSONArray(); for (int i = 0; i < e.length(); i++) l.put(i % 3 == 0 ? e.optLong(i) + off : e.optLong(i)); e = l; }
        if (!feed.push(m.optInt("n"), e)) return false;
        if (play == null || m.optInt("k") != k) { k = m.optInt("k"); play = maker.make(k); feed.rewind(); }
        double lag = now - feed.l.a[feed.l.n - 3];
        if (lag < LOST) lags[lots++ % KEEP] = lag;
        return true;
    }
    /** A cada quadro, com o tempo de quem joga aqui. O atraso segue a rede devagar, para a esteira não tremer, e ela nunca volta nem passa do que já chegou. */
    void step(double now) {
        double dt = Math.max(0, Math.min(100, now - this.now)), want = START;
        if (lots > 0) {
            want = -1e9;
            for (int i = 0; i < Math.min(lots, KEEP); i++) want = Math.max(want, lags[i]);
            want = Math.min(MOST, Math.max(LEAST, want + SPARE));
        }
        this.now = now;
        delay += Math.max(-0.05 * dt, Math.min(0.25 * dt, want - delay));
        if (play == null) return;
        at = Math.max(at, Math.min(now - delay, feed.l.a[feed.l.n - 3]));
        feed.step(play, at);
    }
    /** A cada quadro mostrado, na hora t da tela: já é hora de pintar esta esteira de novo? Se faltam quadros, é ela quem perde primeiro. */
    boolean due(double t) {
        double dt = Math.min(200, t - seen);
        seen = t;
        if (dt > 0) frame += (dt - frame) * 0.1;
        if (t - painted < (frame < 19 ? 28 : frame < 26 ? 61 : 120)) return false;
        painted = t;
        return true;
    }
    /** A forma que cabe nesta tela; thumbs: com os botões nela; tall: em pé, sempre a compacta. Devolve quanto a esteira de quem joga chega para o lado. */
    double fit(double vw, double own, double[][] round, boolean thumbs, boolean tall) {
        String now = on() + " " + mode + " " + vw + " " + own + " " + round.length + " " + thumbs + " " + tall;
        if (!now.equals(key)) {
            key = now;
            spot = on() && mode == SIDE && !tall ? place(vw, own, lanes, round) : null;
            tight = on() && mode == SIDE && spot == null;
            said = false;
        }
        return spot == null ? 0 : spot[1] - vw / 2;
    }
    /** Pediu lado a lado e não coube: true uma vez, para avisar. */
    boolean warn() { return tight && !said && (said = true); }

    /* ---------------------------------------------- desenho: simples, sem fogo, cordas nem vibração, numa imagem guardada que só é pintada de novo quando dá tempo */

    private static final int K = 2;
    private static final float PIN = 1.14f;
    String part = "", diff = "";                            // o que ela toca, para mostrar
    Library.Chart chart;
    float speed = 1;
    private int beat;
    private Bitmap img;
    private android.graphics.Canvas pen;                    // o que pinta nela
    // O que se está pintando: o meio e o tamanho
    private float cx, s;

    /** Onde fica a placa dela; x e y: o lugar de sempre. */
    float plateX(float x, float vw) { double[] p = spot; return !on() || p == null ? x : (float) Math.min(p[2] - 50, vw - 290); }      // o dedo pergunta de outra linha
    float plateY(float y) { return !on() || spot == null ? y : 113; }

    /** Embaixo da placa em (x, y), ou ao lado. low: quanto a de lado ainda tem de subir, na entrada; tall e wide: a altura e a largura que há para a compacta; t: hora da tela. */
    void draw(Art a, float x, float y, float low, float tall, float wide, long t) {
        if (!on() || play == null) return;
        s = (float) (spot != null ? spot[0] : Math.min(small(lanes, tall), (wide - 2) * NEAR / 2 / rim(lanes)));
        float w = (float) (2 * rim(lanes) / NEAR * s) + 2, h = (float) (TALL * s) + 1;
        int pw = (int) Math.ceil(w * K), ph = (int) Math.ceil(h * K);
        boolean fresh = img == null || img.getWidth() != pw || img.getHeight() != ph;
        if (fresh) { img = Bitmap.createBitmap(pw, ph, Bitmap.Config.ARGB_8888); pen = new android.graphics.Canvas(img); pen.scale(K, K); }
        if (due(t) || fresh) {
            android.graphics.Canvas screen = a.c;
            img.eraseColor(0);
            a.c = pen;
            cx = w / 2;
            try { paint(a); } finally { a.c = screen; }
        }
        if (spot != null) {
            float mid = (float) spot[2], top = (float) spot[3] + low;
            a.image(img, mid - w / 2, top, w, h, 255);
            a.painted(part + ", " + diff, mid, top - 8, 10.5f, 0, 0xffffe6b0, 0, false);
            return;
        }
        float top = y + 45, high = HEAD + h + 2;
        a.rect(x + 1, top, wide - 2, high, 0xe00a060e);
        a.image(img, x + wide / 2 - w / 2, top + HEAD, w, h, 255);
        a.rect(x, top, 2, high + 2, 0xff8a5a34); a.rect(x + wide - 2, top, 2, high + 2, 0xff8a5a34); a.rect(x, top + high, wide, 2, 0xff8a5a34);
        a.painted(part, x + 5, top + 6.5f, 9.5f, 0, 0xffffe6b0, -1, false); a.painted(diff, x + wide - 5, top + 6.5f, 9.5f, 0, 0xffffd8a0, 1, false);
    }

    private float y(double z) { return (float) (HY + FAR / z - TOP) * s; }
    private double z(double ms) { return 1 + (ms - at) / (Rules.APPROACH[play.diff] / speed) * DEPTH; }
    private float mid(int l) { return (float) ((l - (lanes - 1) / 2.0) * WIDTH[lanes - 2]); }
    private void trap(Art a, double x0, double x1, double za, double zb, int color) {
        a.quad((float) (cx + x0 / za * s), y(za), (float) (cx + x1 / za * s), y(za), (float) (cx + x1 / zb * s), y(zb), (float) (cx + x0 / zb * s), y(zb), color);
    }
    private void pin(Art a, String id, float x, double z, double al) {
        float w = (float) (WIDTH[lanes - 2] * PIN / z * s);
        a.spr(id, (float) (cx + x / z * s) - w / 2, y(z) - w * 0.492f, w, w * 0.75f, (int) (255 * al));
    }
    private void paint(Art a) {
        Rules p = play;
        int n = lanes;
        int[] pick = Board.PICK[Board.idx(n)];
        double lw = WIDTH[n - 2], half = lw * n / 2, appr = Rules.APPROACH[p.diff] / speed;
        for (int y = 0; y < TALL * s; y++) {                // uma linha de madeira por linha da tela, correndo com a música
            double z = FAR / (y / s + 0.5 + TOP - HY), v = 1 - ((z - 1) / DEPTH + at / appr) * 443 / 128;
            a.strip("WOOD", (int) ((v - Math.floor(v)) * 128) & 127, (float) (cx - half / z * s), y, (float) (half * 2 / z * s));
        }
        for (int i = 0; i < 6; i++) trap(a, -half, half, END - (END - 1.4) * (i + 1) / 6, END - (END - 1.4) * i / 6, Art.alpha(0x0a0508, 0.8f - i * 0.13f));
        if (p.spOn) trap(a, -half, half, NEAR, END, 0x382878ff);
        if (p.missFlash > 0) trap(a, -half, half, NEAR, END, Art.alpha(0xff1e0a, (float) p.missFlash / 900));
        for (int k = -1; k < 2; k += 2) trap(a, k * half, k * (half + RIM), NEAR, END, p.spOn ? 0xff50c8ff : 0xffb8703a);
        for (int l = 1; l < n; l++) trap(a, mid(l) - lw / 2 - 1, mid(l) - lw / 2 + 1, NEAR, END, 0x59d6aa78);
        int[] beats = chart.beats;
        if (beat < beats.length && beats[beat] > at) beat = 0;
        for (int i = beat; i < beats.length; i++) {
            double z = z(beats[i]);
            if (z > END) break;
            if (z < NEAR) { beat = i; continue; }
            if (chart.bar[i]) trap(a, -half, half, z * 0.97, z * 1.03, 0x80ffdea0);
        }
        for (int l = 0; l < n; l++) {
            Rules.Note h = p.hold[l];
            pin(a, ((p.held >> l & 1) != 0 ? "TARGET_ON" : "TARGET") + pick[l], mid(l), 1, 1);
            if (h != null) trap(a, mid(l) - 6, mid(l) + 6, 1, Math.min(END, Math.max(1, z(h.ms + h.sus))), p.spOn ? 0xff6edcff : 0xff000000 | Board.COLOR[pick[l]]);
        }
        int end = p.first;
        while (end < p.notes.length && z(p.notes[end].ms) <= END) end++;
        for (int i = end - 1; i >= p.first; i--) {          // de trás para a frente
            Rules.Note o = p.notes[i];
            if (o.st == 1 || o.st == 3) continue;
            double z = z(o.ms), za = Math.max(NEAR, z), ze = Math.min(END, z(o.ms + o.sus));
            boolean lost = o.st == 2, hopo = (o.flags & Rules.HOPO) != 0;
            for (int l = 0; l < n; l++) if ((o.mask >> l & 1) != 0) {
                if (o.sus > 0 && ze > za) trap(a, mid(l) - 5, mid(l) + 5, za, ze, lost ? 0xcc5a5458 : p.spOn ? 0xd95ad2ff : 0xd9000000 | Board.COLOR[pick[l]]);
                if (z >= NEAR) pin(a, p.spOn ? hopo ? "HOPO_SP" : "GEM_SP" + pick[l] : ((o.flags & Rules.SP) != 0 ? "STARGEM" : hopo ? "HOPO" : "GEM") + pick[l], mid(l), z, lost ? 0.35 : Math.min(1, (END - z) * 1.6));
            }
        }
        if (p.breu > 0) trap(a, -half, half, 1.3, END, Art.alpha(0x020208, 0.92f * (float) Math.min(1, p.breu / 500)));
        if (p.dead >= 0 && p.dead < n) trap(a, mid(p.dead) - lw * 0.46, mid(p.dead) + lw * 0.46, NEAR, END, 0xcc080406);
    }
}
