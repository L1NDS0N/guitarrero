package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** "Tocar com gestos" (#278): ligar a câmera, experimentar os dedos, acertar o tempo e os dedos no braço, e a escolinha de Libras, tudo dentro do jogo. As mesmas telas e os mesmos recados de web/js/maos.js. */
final class HandScreen implements Eyes.Ear {
    static final float UP_H = 716;
    private static final String[] TABS = {"Pinça", "Libras", "Braço"}, WAYS = {Hand.PINCH, "libras", "braco"};
    private static final String[] FINGER = {"indicador", "médio", "anelar"}, FOUR = {"indicador", "dedo médio", "anelar", "mínimo"}, NAME = {"verde", "vermelho", "amarelo", "azul", "laranja", "roxo"};
    private static final String[] INTRO = {
        "Encoste o polegar num dedo: cada dedo toca uma cor. Deixe o aparelho parado e vire as palmas para a câmera.",
        "Cada cor é uma letra do alfabeto manual de Libras. Aprenda cada uma na frente da câmera; as que você souber entram na música, uma de cada vez.",
        "Em teste. Atravesse o antebraço na frente da câmera, pouse nele os quatro dedos da outra mão e segure um instante: as cores ficam onde eles estão. Daí em diante, encostou, toca; levantou, solta.",
    };
    private static final int BEAT = 600, BEATS = 12, SKIP = 3, LEAD = 500, RATE = 22050;      // acertar o tempo: as primeiras batidas são só para pegar o passo
    private static final int CAL = 0xffffe9c0, NIGHT = 0xff1a1420, DARK = 0xff2a1510, SKIN = 0xffc98d62;
    private final Game g;
    private final Art a;
    private Game.Screen from = Game.Screen.SONGS;
    private final Escola school = new Escola(0);
    private volatile Lesson lesson;
    private volatile Arm.Known taught;                      // a aula acabou: falta guardar
    private Arm.Known rested;
    private volatile int did;                               // os dedos que já valeram desde que a tela abriu
    private int was;
    private String note = "", speed = "";
    private double till, told;
    private String log;                                     // os registros, abertos no lugar do resto
    private boolean copied;
    private final List<Double> taps = new ArrayList<>();    // a hora de cada toque, enquanto se acerta o tempo
    private int turn;
    private volatile boolean ticking;
    private double began;
    private final List<Double> shifts = new ArrayList<>();
    private float nameX, nameY;
    private final long[] knocks = new long[5];

    HandScreen(Game g, Art a) { this.g = g; this.a = a; }
    private static double clock() { return System.nanoTime() / 1e6; }
    private int way() { String m = g.hand.way(); return m.equals("libras") ? 1 : m.equals("braco") ? 2 : 0; }
    private int lanes() { return way() == 1 ? 6 : way() == 2 ? Math.min(Arm.MOST, g.lanes()) : g.lanes(); }

    void open(Game.Screen back) {
        from = back; log = null; note = ""; lesson = null; taught = null; did = was = 0;
        school.open(g.hand.letters());
        g.go(Game.Screen.HANDS); up = true;
        if (g.hand.on) start();
    }
    private boolean up;
    /** Outra tela tomou o lugar. */
    void shut() { if (!up) return; up = false; quiet(); lesson = null; g.hand.leave(); }
    void back() {
        if (log != null) { log = null; return; }
        quiet(); lesson = null; up = false;
        Eyes e = g.hand.eyes();
        if (e == null || !e.live()) g.hand.close();         // ainda abrindo: desiste
        g.hand.leave(); g.hand.why = null;
        g.go(from);
    }
    private void start() { did = was = 0; rested = null; g.hand.tune(lanes(), this, false); }
    private void off() { quiet(); lesson = null; g.hand.off(); }
    private void way(int k) { if (k == way()) return; quiet(); lesson = null; note = ""; did = was = 0; g.hand.mode(WAYS[k]); if (g.hand.looking && g.hand.eyes() != null) start(); }
    private void say(String s, int ms) { note = s; till = clock() + ms; }

    /* ---------------------------------------------- o que o leitor conta, na thread dele */

    @Override public boolean read(double t, int k, double[][] p, double wide) {
        Lesson l = lesson;
        if (l == null) return false;
        if (l.put(t, k, p, wide) && l.known != null) { taught = l.known; lesson = null; }
        return true;
    }
    @Override public void event(double t, int held) {
        if ((held & ~was) != 0 && ticking) synchronized (taps) { taps.add(t); }
        was = held; did |= held;
    }

    /* ---------------------------------------------- acertar o tempo */

    private static float[] beats() {
        float[] out = new float[(LEAD + BEATS * BEAT + 400) * RATE / 1000];
        for (int i = 0; i < BEATS; i++) {
            int at = (LEAD + i * BEAT) * RATE / 1000;
            for (int j = 0; j < RATE / 10; j++) out[at + j] += (float) (0.25 * Math.pow(0.004, j / (0.09 * RATE)) * Math.sin(2 * Math.PI * (i % 4 == 0 ? 930 : 620) * j / RATE));
        }
        return out;
    }
    /** Doze batidas: a pessoa belisca junto, e o meio das diferenças é o que a câmera e o corpo dela atrasam além do que se mede. */
    private void train() {
        lesson = null; note = "";
        g.snd.ambience(false);
        final int me = ++turn;
        synchronized (taps) { taps.clear(); }
        shifts.clear(); began = clock(); busy = true;
        Thread t = new Thread(() -> {
            File f = new File(g.lib.files.cache(), "batidas" + me + ".wav");
            try { TunerScreen.wav(f, beats()); synchronized (this) { if (me != turn) return; g.snd.load(null, f, 0, null); g.snd.start(0); ticking = true; } }
            catch (IOException e) { g.host.log("ERRO batidas " + e); }
            finally { f.delete(); }
        }, "batidas");
        t.setDaemon(true); t.start();
    }
    private boolean busy;
    private synchronized void quiet() { turn++; ticking = false; if (!busy) return; busy = false; g.snd.stop(); g.snd.ambience(true); }
    /** A cada quadro. true: é a hora de uma batida. */
    private boolean tick() {
        if (!busy) return false;
        double now = clock(), pos = ticking ? g.snd.position() : -1;
        if (pos > 0) shifts.add(now - pos);
        boolean over = pos > LEAD + BEATS * BEAT + 200;
        if (!over && now - began < 12000) return pos >= LEAD && (pos - LEAD) % BEAT < 120 && pos < LEAD + BEATS * BEAT;
        quiet();
        double fix = Double.NaN;
        if (over) {
            java.util.Collections.sort(shifts);
            double shift = shifts.get(shifts.size() >> 1);      // do relógio das leituras ao da música
            List<Double> offs = new ArrayList<>();
            synchronized (taps) {
                for (int i = SKIP; i < BEATS; i++) { double best = 1e9; for (double x : taps) { double d = x - shift - LEAD - i * BEAT - g.offset(); if (Math.abs(d) < Math.abs(best)) best = d; } if (Math.abs(best) < BEAT / 2) offs.add(best); }
            }
            double[] l = new double[offs.size()];
            for (int i = 0; i < l.length; i++) l[i] = offs.get(i);
            fix = Air.fixOf(l);
        }
        if (Double.isNaN(fix)) say("Não deu para acertar. " + (way() == 2 ? "Toque" : "Belisque") + " uma vez em cada batida.", 5000);
        else { g.hand.fix((int) fix); g.clicks.say("certo"); say("Tempo acertado.", 5000); }
        return false;
    }

    /* ---------------------------------------------- a tela */

    /** Cinco toques seguidos no título abrem os registros (#263). */
    void tap(float x, float y) {
        if (log != null || Math.abs(x - nameX) > 100 || Math.abs(y - nameY) > 17) return;
        System.arraycopy(knocks, 1, knocks, 0, 4);
        knocks[4] = System.nanoTime();
        if (knocks[0] != 0 && knocks[4] - knocks[0] < 2500000000L) { java.util.Arrays.fill(knocks, 0); log = g.hand.log(lanes()); copied = false; }
    }
    private float lines(String s, float x, float y, float w, float size, int color) {
        for (String l : Intro.lines(a, s, size, w)) { a.text(l, x, y, size, color, -1, false, false); y += size + 3.5f; }
        return y;
    }

    void draw(float vw, long t) {
        Hand hand = g.hand;
        if (!hand.near()) { quiet(); g.go(from); hand.adjust(g.lanes()); return; }      // o nativo falhou aqui: a página, de reserva
        boolean tall = g.upright();
        float w = tall ? 412 : 620, h = tall ? UP_H - 14 : 344, top = (Art.H - h) / 2, left = vw / 2 - w / 2 + 14, in = w - 28;
        a.paper((vw - w) / 2, top, w, h);
        nameX = left + 95; nameY = top + 27;
        if (log != null) { report(left, top, in, h); return; }
        a.text("Tocar com gestos", left, nameY, 23, Art.RED, -1, true, false);
        if (taught != null) { hand.teach(taught); taught = null; say("Pronto! Toque nas cores do seu braço.", 4000); start(); }
        Eyes e = hand.looking ? hand.eyes() : null;
        boolean live = e != null && e.live(), opening = hand.looking && !live && hand.why == null, hot = tick();
        int way = way(), lanes = lanes(), held = 0;
        if (tall) g.group(TABS, way, left, top + 50, in, 42, this::way); else g.group(TABS, way, left + 252, top + 9, 270, 36, this::way);
        g.close(left + in + 2, top + 5, this::back);

        float iw = tall ? 262 : 236, ih = iw * 9 / 16, ix = tall ? vw / 2 - iw / 2 : left + 15, iy = top + (tall ? 149 : 96);
        if (live) {
            g.quadro.draw(e, ix, iy, iw, ih, t, false, -1);
            if (hot) a.border(ix + 2, iy + 2, iw - 4, ih - 4, 2, 5, CAL);
            Arm arm = e.arm();
            held = arm != null ? arm.held : e.hands().held;
            if (arm != null && lesson == null && arm.known != null && arm.known.off == null && arm.known != rested) { hand.keep(rested = arm.known); say("Pronto! Levante os dedos e toque uma cor de cada vez.", 3500); }
        } else {
            g.quadro.mold(ix, iy, iw, ih);
            a.c.save(); a.c.clipRect(ix, iy, ix + iw, iy + ih);
            int l = way == 2 ? armDemo(ix, iy, iw, ih, lanes, t, opening || g.calm()) : demo(ix, iy, iw, ih, lanes, t, opening || g.calm(), way == 1);
            a.c.restore();
            held = l < 0 ? 0 : 1 << l;
            if (opening) { float bw = iw * 0.62f, bx = ix + (iw - bw) / 2, by = iy + ih * 0.8f; a.rect(bx, by, bw, 16, Art.INK); a.rect(bx + 2, by + 2, bw - 4, 12, 0xfff3deab); a.rect(bx + 2, by + 2, (bw - 4) * hand.at, 12, Art.RED); }
        }
        float y = iy + ih + (tall ? 27 : 26);
        if (live) speed(e, way); else speed = "";
        if (live) a.text(speed, ix + iw / 2, y, 12.5f, Art.INK, 0, false, false);
        y += live ? 16 : 0;
        if (tall) a.text("A imagem fica neste aparelho: nada é gravado nem enviado.", vw / 2, y, 12.5f, 0xcc2a1510, 0, false, false);
        else { a.text("A imagem fica neste aparelho:", ix + iw / 2, y, 12.5f, 0xcc2a1510, 0, false, false); a.text("nada é gravado nem enviado.", ix + iw / 2, y + 15, 12.5f, 0xcc2a1510, 0, false, false); }

        float x = tall ? left : left + 274, cw = tall ? in : in - 274, end = top + h - 12;
        y = top + (tall ? 376 : 66);
        if (live && way == 1) {
            String s = school.step(clock(), held, seen(e));
            if (school.learned) { school.learned = false; hand.learn(school.known); g.clicks.say("certo"); }
            y = school(x, y - 12, cw);
            a.rect(x, y - 10, 4, 34, Art.RED);
            lines(s, x + 11, y, cw - 11, 14, Art.INK);
        } else {
            if (!live || way == 0) y = lines(INTRO[way], x, y, cw, 13.5f, Art.INK) - 2;
            y = pins(x, y - 2, cw, way, lanes, held, live ? did : 0) + 20;
            String s = live ? tell(e, way, lanes) : opening ? hand.text : hand.why != null ? hand.why : "Ligue a câmera para experimentar. Na primeira vez, baixa cerca de " + (way == 1 ? 9 : 4) + " MB.";
            a.rect(x, y - 10, 4, 40, hand.why != null && !live ? 0xff7a1f12 : Art.RED);
            lines(s, x + 11, y, cw - 11, 15, hand.why != null && !live && !opening ? 0xff7a1f12 : Art.INK);
        }
        float bh = tall ? 44 : 40, row = end - bh;
        if (!live) { if (opening) g.off("Ligar a câmera", x, row, cw, bh); else g.button("Ligar a câmera", x, row, cw, bh, true, true, this::start); return; }
        g.button("Pronto", way == 1 ? x + 110 : x, row, way == 1 ? cw - 110 : cw, bh, true, true, this::back);
        if (way == 1) { g.button("Desligar", x, row, 102, bh, false, false, this::off); return; }
        row -= bh + 7;
        int n = way == 2 ? 3 : 2;
        float bw = (cw - 8 * (n - 1)) / n, bx = x;
        if (way == 2) { g.button("Acertar os dedos", bx, row, bw, bh, false, false, this::learn); bx += bw + 8; }
        if (busy) g.off("Acertar o tempo", bx, row, bw, bh); else g.button("Acertar o tempo", bx, row, bw, bh, false, false, this::train);
        g.button("Desligar", bx + bw + 8, row, bw, bh, false, false, this::off);
    }
    private void learn() { quiet(); note = ""; did = was = 0; rested = null; g.hand.tune(lanes(), this, true); lesson = new Lesson(clock()); }

    /** A aula espera os dedos no ar: para o teste. */
    boolean lifting() { Lesson l = lesson; return l != null && l.step == 1; }
    private static int seen(Eyes e) {
        Arm arm = e.arm();
        int n = 0;
        for (int i = 0; i < 2; i++) if ((arm != null ? arm.side[i].points : e.hands().side[i].points) != null) n++;
        return n;
    }
    private void speed(Eyes e, int way) {
        if (clock() < told) return;                         // duas vezes por segundo, para dar tempo de ler
        told = clock() + 500;
        double rate = e.rate();
        speed = "Câmera: " + Math.round(e.camera) + "/s" + (rate > 1 ? ", leitura: " + Math.round(rate) + "/s" + (way != 1 ? ", atraso: " + Math.round(e.lag(g.hand.fix())) + " ms" : "") : "");
    }
    /** O recado, com a câmera ligada. */
    private String tell(Eyes e, int way, int lanes) {
        double now = clock();
        int n = seen(e);
        Lesson l = lesson;
        boolean fresh = now < till && !note.isEmpty();
        if (busy) return way == 2 ? "Toque no braço junto de cada batida, com um dedo." : "Belisque junto de cada batida, com qualquer dedo.";
        if (l != null) {
            boolean late = now - l.from > 9000;
            if (l.step != 0 && now - l.from > 20000) { lesson = new Lesson(now); say("Vamos de novo, do começo.", 3000); return note; }
            if (fresh) return note;
            return n == 0 ? "Não vejo as mãos. Mostre o braço inteiro e a outra mão." : l.step == 0 ? late ? "Segure os quatro dedos parados no braço, com luz de frente." : "Pouse os quatro dedos no braço, um em cada lugar, e segure."
                : l.weak >= 0 ? "Levante mais o " + FOUR[l.weak] + "." : late ? "Levante os quatro dedos do braço, bem para cima, e segure." : "Agora levante os quatro dedos, sem tirar a mão do lugar, e segure.";
        }
        if (fresh) return note;
        if (did == (1 << lanes) - 1) return "Tudo pronto: todos os dedos valeram.";
        if (n > 0 && e.timed() && e.camera < 20) return "A câmera está lenta. Mais luz no ambiente ajuda.";
        if (way == 2) return e.arm() != null && e.arm().known != null ? "Encoste um dedo de cada vez no braço." : new String[] {"Atravesse o antebraço na frente da câmera.", "Agora pouse nele os quatro dedos da outra mão e segure um instante.", "Pouse os quatro dedos no braço e segure um instante."}[n];
        return n == 2 ? "Encoste o polegar em cada dedo, um de cada vez." : n == 1 ? "Mostre também a outra mão." : "Mostre as duas mãos para a câmera.";
    }

    private static int hue(int l, int lanes) { return lanes == 2 ? l * 3 : l; }
    /** Os dedos e a cor de cada um: aceso enquanto toca, com um visto depois de valer uma vez. Devolve onde acaba. */
    private float pins(float x, float y, float w, int way, int lanes, int held, int did) {
        int first = way == 1 ? 0 : way == 2 ? lanes : lanes + 1 >> 1;
        if (way == 1) return y - 16;
        float gap = 8, each = (w - (way == 2 ? 0 : gap)) / lanes, h = 72;
        for (int b = 0, l = 0; b < (way == 2 ? 1 : 2); b++) {
            int n = b == 0 ? first : lanes - first;
            float bx = x + (b == 0 ? 0 : first * each + gap), bw = n * each;
            a.round(bx, y, bw, h, 6, Art.INK); a.round(bx + 2, y + 2, bw - 4, h - 4, 4, 0xfff3deab);
            a.text(way == 2 ? "No seu braço" : b == 0 ? "Mão esquerda" : "Mão direita", bx + bw / 2, y + 12, 12, Art.INK, 0, false, false);
            for (int i = 0; i < n; i++, l++) {
                int f = way == 2 ? l : 0;
                if (way != 2) while (Hands.laneOf(b, f, lanes) != l) f++;
                boolean on = (held >> l & 1) != 0;
                float cx = bx + each * (i + 0.5f);
                if (on) a.round(cx - each / 2 + 3, y + 20, each - 6, h - 24, 4, Art.INK);
                a.circle(cx, y + 37, 14, on ? CAL : Art.INK); a.circle(cx, y + 37, 12, Quadro.COLORS[hue(l, lanes)]);
                if ((did >> l & 1) != 0) { a.line(cx - 5.5f, y + 37, cx - 1.5f, y + 41.5f, 3.4f, Art.INK); a.line(cx - 2, y + 42, cx + 6, y + 32, 3.4f, Art.INK); }
                String s = way == 2 ? NAME[hue(l, lanes)] : FINGER[f];
                a.text(s, cx, y + 60, Math.min(13, 13 * (each - 4) / Math.max(1, a.width(s, 13))), on ? CAL : Art.INK, 0, false, false);
            }
        }
        return y + h;
    }
    /** As seis letras e a lição de agora. Devolve onde vai o recado. */
    private float school(float x, float y, float w) {
        boolean tall = g.upright();
        float gap = 4, each = (w - gap * 5) / 6, h = 62;
        for (int l = 0; l < 6; l++) {
            final int k = l;
            float bx = x + l * (each + gap);
            g.button(null, bx, y, each, h, school.at == l, false, () -> school.pick(k));
            boolean on = school.at == l || g.held(bx, y, each, h), knows = (school.known >> l & 1) != 0;
            int ink = on ? Art.CREAM : Art.INK;
            g.quadro.sign(l, bx + each / 2 - 15, y + 2, 30);
            a.text(Libras.KEYS[l], bx + each / 2 - (knows ? 6 : 0), y + 39, 16, ink, 0, true, false);
            if (knows) { float cx = bx + each / 2 + 9; a.line(cx - 4, y + 39, cx - 1, y + 42.5f, 2.6f, ink); a.line(cx - 1.4f, y + 43, cx + 5, y + 34, 2.6f, ink); }
            a.text(Libras.color(l), bx + each / 2, y + 54, 11.5f, ink, 0, false, false);
        }
        y += h + 8;
        float s = tall ? 124 : 92, tx = x + s + 8;
        int at = school.at;
        g.quadro.sign(at, x, y, s);
        a.text(Libras.KEYS[at] + " de " + Libras.color(at), tx, y + 11, 19, Art.RED, -1, true, false);
        float ty = lines(Libras.HOW[at], tx, y + 31, w - s - 8, 13.5f, Art.INK);
        for (int i = 0; i < Escola.TIMES; i++) { a.circle(tx + 7 + i * 20, ty + 3, 6.5f, Art.RED); if (i >= school.good) a.circle(tx + 7 + i * 20, ty + 3, 4.5f, 0xfff3deab); }
        return y + s + 14;
    }
    private void report(float x, float top, float w, float h) {
        a.text("Registros", x, top + 27, 23, Art.RED, -1, true, false);
        a.text("Só números do leitor. Nada sai daqui se você não colar em algum lugar.", x, top + 50, Math.min(13, 13 * w / a.width("Só números do leitor. Nada sai daqui se você não colar em algum lugar.", 13)), Art.INK, -1, false, false);
        float y = top + 64, end = top + h - 64, at = y + 13;
        a.round(x, y, w, end - y, 6, Art.INK); a.round(x + 2, y + 2, w - 4, end - y - 4, 4, 0xfff3deab);
        for (String s : log.split("\n")) for (String l : Intro.lines(a, s, 11, w - 20)) { if (at > end - 8) break; a.text(at > end - 22 ? "(o resto vai junto ao copiar)" : l, x + 10, at, 11, Art.INK, -1, false, false); at += 13.5f; }
        g.button("Voltar", x, top + h - 54, 110, 42, false, false, this::back);
        g.button(copied ? "Copiado" : "Copiar", x + 120, top + h - 54, w - 120, 42, true, true, () -> { g.host.copy(log); copied = true; });
    }

    /* ---------------------------------------------- antes de a câmera ligar: as mãos desenhadas, como em maos.js */

    private static final float[][] POSE = {{.42f, 1}, {.57f, .92f}, {.7f, .8f}, {.8f, .69f}, {.88f, .58f}, {.6f, .56f}, {.645f, .38f}, {.665f, .27f}, {.68f, .17f}, {.47f, .52f}, {.48f, .31f}, {.48f, .19f}, {.48f, .08f}, {.35f, .55f}, {.32f, .36f}, {.31f, .25f}, {.3f, .15f}, {.24f, .62f}, {.18f, .47f}, {.15f, .38f}, {.12f, .3f}};
    private static final float[][] MEET = {{.79f, .42f}, {.72f, .38f}, {.64f, .4f}};       // onde o polegar encontra cada dedo
    private static final int TURN = 1300;                   // ms em cada um
    private static final int[] PALM = {0, 1, 5, 9, 13, 17};
    private static final int[][] LIMBS = {{13, 14, 15, 16}, {17, 18, 19, 20}, {9, 10, 11, 12}, {5, 6, 7, 8}, {1, 2, 3, 4}};
    private static void to(float[][] at, int i, float x, float y, float k) { at[i][0] += (x - at[i][0]) * k; at[i][1] += (y - at[i][1]) * k; }
    /** k: 0 a mão aberta, 1 o polegar encostado no dedo f. */
    private static float[][] posed(int f, float k) {
        float[][] at = new float[21][];
        for (int i = 0; i < 21; i++) at[i] = POSE[i].clone();
        if (k <= 0) return at;
        int b = 5 + 4 * f;
        float x = MEET[f][0], y = MEET[f][1], bx = POSE[b][0], by = POSE[b][1];
        to(at, b + 1, bx + (x - bx) * .3f, by + (y - by) * .3f - .13f, k); to(at, b + 2, bx + (x - bx) * .8f, by + (y - by) * .75f - .09f, k); to(at, b + 3, x, y + .01f, k); to(at, 3, x + .06f, y + .15f, k); to(at, 4, x + .01f, y + .03f, k);
        return at;
    }
    private void limb(float[][] p, int[] of, float w, int color) { for (int i = 0; i < of.length; i++) { a.circle(p[of[i]][0], p[of[i]][1], w / 2, color); if (i > 0) a.line(p[of[i - 1]][0], p[of[i - 1]][1], p[of[i]][0], p[of[i]][1], w, color); } }
    /** A mão cheia, com contorno; p em pontos da tela. */
    private void flesh(float[][] p, float tall, float thumb) {
        for (int pass = 0; pass < 2; pass++) {
            float more = pass == 0 ? tall * .03f : 0;
            int color = pass == 0 ? DARK : SKIN;
            float[] palm = new float[12];
            for (int i = 0; i < 6; i++) { palm[i * 2] = p[PALM[i]][0]; palm[i * 2 + 1] = p[PALM[i]][1]; }
            a.poly(palm, 6, color); limb(p, new int[] {0, 1, 5, 9, 13, 17, 0}, tall * .1f + more, color);
            for (int[] l : LIMBS) limb(p, l, tall * (l[0] == 1 ? thumb : .095f) + more, color);
        }
    }
    private static float press(long t, int lane) { return lane < 0 ? 0 : Math.max(0, Math.min(1, (float) Math.sin(t % TURN / (double) TURN * Math.PI) * 1.9f - .35f)); }
    /** As duas mãos ensinando a pinça, uma pista de cada vez. Devolve a pista em que o polegar está encostado, ou -1. */
    private int demo(float x, float y, float w, float h, int lanes, long t, boolean still, boolean signs) {
        int lane = still || signs ? -1 : (int) (t / TURN % lanes);
        float k = press(t, lane), tall = h * .82f;
        a.rect(x, y, w, h, NIGHT);
        for (int side = 0; side < 2; side++) {
            int f = -1;
            for (int i = 0; i < 3; i++) if (lane >= 0 && Hands.laneOf(side, i, lanes) == lane) f = i;
            float[][] p = posed(Math.max(0, f), f < 0 ? 0 : k);
            for (float[] q : p) { q[0] = side == 1 ? x + w * .98f - q[0] * tall : x + w * .02f + q[0] * tall; q[1] = y + h * .12f + q[1] * tall; }
            flesh(p, tall, .115f);
            if (signs) continue;
            a.circle(p[4][0], p[4][1], tall * .043f, DARK); a.circle(p[4][0], p[4][1], tall * .029f, CAL);
            for (int i = 0; i < 3; i++) {
                int l = Hands.laneOf(side, i, lanes);
                if (l < 0) continue;
                float r = i == f && k > .9f ? .075f : .05f; float[] q = p[8 + 4 * i];
                a.circle(q[0], q[1], tall * (r + .007f), DARK); a.circle(q[0], q[1], tall * (r - .007f), Quadro.COLORS[hue(l, lanes)]);
            }
        }
        return k > .9f ? lane : -1;
    }
    /** O antebraço atravessado e a outra mão com os quatro dedos nele, levantando um de cada vez. Devolve a pista tocada, ou -1. */
    private int armDemo(float x, float y, float w, float h, int lanes, long t, boolean still) {
        int lane = still ? -1 : (int) (t / TURN % lanes);
        float k = press(t, lane), tall = h * .8f, ay = y + h * .27f;
        int[] fingers = new int[lanes];
        for (int i = 0; i < lanes; i++) fingers[i] = 20 - 4 * (i + 4 - lanes);
        float[][] p = new float[21][];
        for (int i = 0; i < 21; i++) p[i] = POSE[i].clone();
        for (int i = 5; i < 21; i++) { int n = (i - 5) % 4, l = -1; for (int j = 0; j < lanes; j++) if (fingers[j] == i + 3 - n) l = j; if (n > 0 && l != lane) p[i][1] += new float[] {0, .05f, .1f, .16f}[n]; }       // no ar, o dedo está mais curto, fora do braço
        for (float[] q : p) { q[0] = x + w * .28f + q[0] * tall; q[1] = y + h * .2f + q[1] * tall; }
        a.rect(x, y, w, h, NIGHT);
        for (int pass = 0; pass < 2; pass++) {
            int color = pass == 0 ? DARK : 0xffb97e55; float more = pass == 0 ? h * .025f : 0;
            a.line(x - w * .1f, ay + h * .1f, x + w * .74f, ay, h * .3f + more, color); a.circle(x + w * .74f, ay, (h * .24f + more) / 2, color);
            a.line(x + w * .74f, ay, x + w * .88f, ay - h * .01f, h * .24f + more, color); a.circle(x + w * .88f, ay - h * .01f, (h * .24f + more) / 2, color);
        }
        float[][] spots = new float[lanes][];
        for (int i = 0; i < lanes; i++) spots[i] = new float[] {x + w * .28f + POSE[fingers[i]][0] * tall, ay + h * .035f};
        g.quadro.bands(spots, h * .3f, k > .9f ? 1 << lane : 0, new float[] {0, 1e6f});
        flesh(p, tall, .09f);
        return k > .9f ? lane : -1;
    }
}
