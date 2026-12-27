package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A apresentação, na primeira vez (#86): boas-vindas, treino, a música da pessoa e a primeira partida. Igual a web/js/intro.js.
 *  Textos e notas do treino em shared/apresenta.json. Quem decide se ela aparece é Game, pelo que está guardado em "intro". */
final class Intro {
    private static final int LANES = 4, FROM = 400;         // FROM: a primeira nota já aponta no fundo da esteira
    private static final int[] PINS = {0, 1, 3};
    private static final String[] PADS = {"L2", "L1", "R1", "R2"};

    /** O treino: as regras da partida em poucas notas. Cada passo se repete até sair; o ponteiro não anda, e ninguém perde. */
    static final class Lesson {
        private final JSONObject train;
        String mode;                                        // touch ou pad: só o dedo arrasta
        int at;
        double now, end;
        boolean ok, tried;
        Rules rules;
        Library.Chart chart;
        private final Rules.Events on;

        Lesson(JSONObject train, String mode, Rules.Events on) { this.train = train; this.on = on; turn(mode); }
        int count() { int n = 0; for (int i = 0; i < train.optJSONArray("steps").length(); i++) if (train.optJSONArray("steps").optJSONObject(i).has(mode)) n++; return n; }
        JSONObject step() { return train.optJSONArray("steps").optJSONObject(at); }          // o que só o dedo faz fica no fim
        String says() { return end == 0 ? step().optString(mode) : train.optString(ok ? "good" : "again"); }
        void turn(String mode) { this.mode = mode; at = Math.min(at, count() - 1); begin(); }
        private void begin() {
            JSONArray l = step().optJSONArray("notes");
            Rules.Note[] n = new Rules.Note[l.length()];
            for (int i = 0; i < n.length; i++) n[i] = new Rules.Note(l.optJSONArray(i).optInt(0), l.optJSONArray(i).optInt(1), 0, l.optJSONArray(i).optInt(2));
            if (mode.equals("touch")) Thumbs.fit(n, LANES, 0, true, false, false);
            int beat = train.optInt("beat");
            chart = new Library.Chart();
            chart.beats = new int[n[n.length - 1].ms / beat + 12];
            chart.bar = new boolean[chart.beats.length];
            for (int i = 0; i < chart.beats.length; i++) { chart.beats[i] = i * beat; chart.bar[i] = i % 4 == 0; }
            rules = new Rules(n, 0, LANES, false, null, on);
            now = FROM; end = 0; ok = tried = false;
        }
        /** Notas que valeram: a comprida, só segurada em mais da metade. */
        int done() {
            int k = 0;
            for (Rules.Note n : rules.notes) {
                boolean good = n.st == 1;
                if (n.end != null) for (double e : n.end) good &= e < 0 || e >= n.ms + n.sus / 2.0;
                if (good) k++;
            }
            return k;
        }
        /** Depois das notas do quadro. Devolve true quando acabou o último passo. */
        boolean judge() {
            rules.rock = 500;
            Rules.Note last = rules.notes[rules.notes.length - 1];
            if (end == 0 && now > last.ms + last.sus + 500) { end = now; ok = done() >= step().optInt("need"); }
            if (end == 0 || now - end < 900) return false;
            if (ok && ++at == count()) { at--; return true; }
            begin();
            return false;
        }
        /** O polegar que mostra como faz, até a pessoa apertar: {pista, apertado, quanto já arrastou}. */
        float[] hand(int side) {
            if (!mode.equals("touch") || tried || end != 0) return null;
            for (Rules.Note n : rules.notes) {
                int lane = -1;
                for (int i = LANES - 1; i >= 0; i--) if ((n.mask >> i & 1) != 0 && Thumbs.side(i, LANES) == side) lane = i;
                double t = now - n.ms;
                if (lane < 0 || t > n.sus + 420) continue;
                boolean pull = n.pull != null && n.pull[side] != 0;
                return new float[] {lane, t >= -40 && t < Math.max(n.sus, pull ? 380 : 140) ? 1 : 0, pull ? (float) Math.min(1, Math.max(0, (t - 60) / 260)) : 0};
            }
            return null;
        }
    }

    final JSONObject texts;
    private final Game g;
    private final Art a;
    volatile String page = "", bad = "";
    Lesson lesson;
    private Game.Screen from = Game.Screen.MENU;
    private volatile int run;                               // conversão que esta tela espera; mudar o número larga dela
    private volatile int stopped;                           // a que a pessoa cancelou
    private volatile float progress;
    private volatile String name = "";
    private volatile Studio.Item mine;
    private int waiting;                                    // arquivos escolhidos de uma vez que ainda faltam

    Intro(Game g, Art a, JSONObject texts) { this.g = g; this.a = a; this.texts = texts; }
    private String t(String part, String key) { return texts.optJSONObject(part).optString(key); }

    void start() { from = Game.Screen.MENU; page("ola"); }
    /** Direto na escolha do arquivo, pelo convite da lista. */
    void song() { from = Game.Screen.SONGS; page("musica"); }
    private void page(String p) {
        page = p; lesson = null;
        g.go(p.equals("treino") ? Game.Screen.TRAIN : Game.Screen.INTRO);
        g.first();
        if (p.equals("musica")) { bad = ""; g.studio.status = g.studio.busy ? g.studio.status : ""; g.seen(); }        // daqui em diante a pessoa já sabe do que se trata: não volta sozinha
        if (p.equals("treino")) { lesson = new Lesson(texts.optJSONObject("train"), g.padInUse() ? "pad" : "touch", g.lessonEvents()); g.train(true); } else g.train(false);
    }
    void skip() {
        if (page.equals("treino")) { page("musica"); return; }
        boolean ready = page.equals("pronta");
        g.seen();
        leave();
        if (ready || from == Game.Screen.SONGS) g.toSongs(); else g.toMenu();
    }
    private synchronized void leave() { page = ""; lesson = null; }

    /** Um arquivo escolhido chega de outra thread; vários, um por vez. */
    private void got(java.io.File copy, String file, String title, String artist) {
        final int me;
        synchronized (this) {
            if (page.equals("musica")) { run++; waiting = 0; mine = null; bad = ""; progress = 0; name = Studio.names(file, title, artist)[0]; page = "espera"; g.first(); }
            me = run; waiting++;
        }
        g.bring(copy, file, title, artist, new Game.Taken() {
            public boolean at(float v) { if (me == run) progress = v; return me != stopped; }
            public void done(Studio.Item x, String why) { over(me, x, why); }
        });
    }
    private synchronized void over(int me, Studio.Item x, String why) {
        if (me != run) return;
        waiting--;
        if (x != null && mine == null) mine = x;
        if (!page.equals("espera")) {                       // pulou: a conversão seguiu sozinha
            if (x != null) g.tips.later(t("ready", "title"), x.title + ". " + t("ready", "list"));
            return;
        }
        if (waiting > 0) return;
        if (mine != null) page = "pronta";
        else { bad = why.contains("Tente") ? why : why + " " + t("song", "other"); page = "musica"; }
        g.first();
    }
    private void cancel() { synchronized (this) { stopped = run++; page = "musica"; bad = ""; g.first(); } }

    void draw(float vw) {
        String p = page;
        boolean up = g.upright();
        float cx = vw / 2, w = 372, x = up ? cx - w / 2 : cx - 92, mid = x + w / 2, top = up ? -g.lift() : 0;
        if (p.equals("ola")) {
            a.spr("LOGO", cx - (up ? 130 : 105), up ? top + 64 : 4, up ? 260 : 210, up ? 98 : 79);
            float y = says(x, w, 164, cx, t("hello", "title"));
            text(t("hello", "text"), mid, y + 58, 17.5f, 300, Art.INK);
            g.button(t("hello", "go"), mid - 115, y + 100, 230, 48, true, true, () -> page("treino"));
        } else if (p.equals("musica")) {
            float y = says(x, w, 190, cx, t("song", "title"));
            a.text(t("song", "text"), mid, y + 55, 17.5f, Art.INK, 0, false, false);
            g.button(null, x + 18, y + 70, w - 36, 60, true, false, () -> { bad = ""; g.studio.status = ""; if (g.studio.busy) bad = "Espere acabar a conversão que está andando."; else g.host.pick(this::got); });
            a.face("radio", x + 46, y + 75, 50);
            a.text(t("song", "go"), mid + 32, y + 100, 24, Art.CREAM, 0, true, false);
            String now = !bad.isEmpty() ? bad : !g.studio.busy && !g.studio.status.isEmpty() ? g.studio.status : t("song", "safe");
            text(now, x + 98, y + 158 - (lines(now, 14, 156).size() - 1) * 8, 14, 156, 0xff7a1f12);
            g.button(t("song", "house"), x + w - 178, y + 138, 160, 40, false, false, () -> g.house());
        } else if (p.equals("espera")) {
            float y = says(x, w, 176, cx, t("wait", "title"));
            a.text(a.fit(name, 20, w - 40), mid, y + 58, 20, 0xff14376e, 0, false, false);
            a.rect(x + 18, y + 74, w - 36, 18, Art.INK); a.rect(x + 20, y + 76, w - 40, 14, 0xfff3deab); a.rect(x + 20, y + 76, (w - 40) * progress, 14, Art.RED);
            a.text(t("wait", "text"), mid, y + 108, 17, Art.INK, 0, false, false);
            g.button(t("wait", "stop"), mid - 60, y + 124, 120, 40, false, false, this::cancel);
        } else if (p.equals("pronta")) {
            float y = says(x, w, 164, cx, t("ready", "title"));
            a.text(a.fit(mine.title, 20, w - 40), mid, y + 58, 20, 0xff14376e, 0, false, false);
            a.text(t("ready", "text").replace("@", g.level()), mid, y + 83, 17, Art.INK, 0, false, false);
            g.button(t("ready", "go"), x + 18, y + 102, 163, 48, true, true, () -> { Studio.Item m = mine; g.own(m); });
            g.button(t("song", "house"), x + 191, y + 102, 163, 48, false, false, () -> g.house());
        }
        g.plate(t("hello", "skip"), vw - 118, top + 10, 104, 42, false, this::skip);
    }
    void begun() { g.seen(); leave(); }                     // foi para a partida

    /** O papel da fala, com o bico para perto da boca de quem canta. Devolve o alto. */
    private float says(float x, float w, float h, float cx, String title) {
        if (g.upright()) {                                  // em pé, a fala fica embaixo de quem canta, com o bico para cima
            float y = 236, ax = x + 24, tx = x + 4, ty = y - 44;
            a.rect(x + 4, y + 5, w, h, 0x80000000);
            a.paper(x, y, w, h);
            a.quad(ax, y + 5, tx, ty, ax + 26, y + 5, ax, y + 5, 0xffdcc391);
            a.line(ax + 0.6f, y + 2, tx, ty, 3.4f, Art.RED); a.line(ax + 25.4f, y + 2, tx, ty, 3.4f, Art.RED);
            a.rect(ax + 2, y, 22, 10, 0xffdcc391);
            a.text(title, x + w / 2, y + 30, 28, Art.RED, 0, true, false);
            return y;
        }
        float y = 349 - h, mx = cx - 214, my = 126, ay = Math.max(y + 13, Math.min(my - 5, y + h - 50)), px = x + 5, py = ay + 13;
        double far = Math.hypot(mx - px, my - py), q = Math.min(1, 56 / far);
        float tx = (float) (px + (mx - px) * q), ty = (float) (py + (my - py) * q);
        a.rect(x + 4, y + 5, w, h, 0x80000000);
        a.paper(x, y, w, h);
        a.quad(px, ay, tx, ty, px, ay + 26, px, ay, 0xffdcc391);
        a.line(px - 3, ay + 0.6f, tx, ty, 3.4f, Art.RED); a.line(px - 3, ay + 25.4f, tx, ty, 3.4f, Art.RED);
        a.rect(x, ay + 2, 10, 22, 0xffdcc391);
        a.text(title, x + w / 2, y + 30, 28, Art.RED, 0, true, false);
        return y;
    }
    /** Quebra em quantas linhas precisar. */
    private java.util.List<String> lines(String s, float size, float w) { return lines(a, s, size, w); }
    static java.util.List<String> lines(Art a, String s, float size, float w) {
        java.util.List<String> l = new java.util.ArrayList<>();
        String now = "";
        for (String k : s.split(" ")) {
            String more = now.isEmpty() ? k : now + " " + k;
            if (!now.isEmpty() && a.width(more, size) > w) { l.add(now); now = k; } else now = more;
        }
        l.add(now);
        return l;
    }
    private void text(String s, float x, float y, float size, float w, int color) { int i = 0; for (String l : lines(s, size, w)) a.text(l, x, y + i++ * size * 1.16f, size, color, 0, false, false); }

    /** Por cima da esteira: a tira da aula, os nomes dos botões e o polegar que mostra. */
    void lesson(float vw, float[][] pads) {
        Lesson l = lesson;
        float cx = vw / 2, size = 19, tw = a.width(l.says(), size), k = l.count() * 29, w = Math.max(400, tw + k + 40), x = Math.min(cx - 10 - w / 2, vw - 124 - w);
        boolean up = g.upright();                           // em pé, as notas da aula em cima e a frase embaixo delas
        float y = up ? 62 : 0;
        if (up) { size *= Math.min(1, (vw - 40) / tw); w = vw - 12; x = 6; }
        a.rect(x + 4, y + 7, w, 38, 0x80000000);
        a.paper(x, y + 2, w, 40);
        float at = up ? 16 : x + (w - tw - k - 10) / 2;
        for (int i = 0; i < l.count(); i++) a.spr((i <= l.at ? "GEM" : "TARGET") + PINS[i], at + i * 29, up ? 20 : 11.5f, 28, 21, i == l.at ? 255 : i < l.at ? 200 : 125);
        a.text(l.says(), up ? cx : at + k + 10, y + 22, size, Art.INK, up ? 0 : -1, false, false);
        g.plate(t("train", "skip"), vw - 118, 10, 104, 42, false, this::skip);
        if (l.mode.equals("pad")) { if (!g.taught()) for (int i = 0; i < LANES; i++) a.text(PADS[i], g.board.laneX(i, LANES), up ? pads[i][1] + 62 : 338, 21, 0xffffe6b0, 0, false, true); return; }
        for (int s = 0; s < 2; s++) {
            float[] h = l.hand(s);
            if (h == null) continue;
            float[] p = pads[(int) h[0]];
            float px = p[0] + (s == 1 ? -1 : 1) * h[2] * 58, py = p[1] + (h[1] > 0 ? 4 : 20), z = h[1] > 0 ? 1.25f : 1.34f, turn = s == 1 ? -36 : 36;
            // a ponta do dedo fica em (px, py): o meio do desenho está a 34 pontos dela
            double r = Math.toRadians(turn);
            a.turn("THUMB", (float) (px - Math.sin(r) * 34 * z), (float) (py + Math.cos(r) * 34 * z), 110 * z, 56 * z, turn - 90, 0, 255);
        }
    }
    /** Um quadro do treino, já com as notas julgadas. */
    void judged() { if (lesson.judge()) page("musica"); }
}
