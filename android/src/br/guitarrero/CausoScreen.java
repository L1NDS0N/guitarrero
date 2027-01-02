package br.guitarrero;

import android.graphics.Bitmap;
import java.io.IOException;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** As telas da história da carreira (#168): a lista das cenas do capítulo e a cena, com palco, bonecos e falas. Igual a web/js/causoview.js; as contas são de Causo e os textos, de shared/causo.json.
 *  Os desenhos (tools/causo.py e palcos.py) não vão no APK: são baixados quando a história é aberta, e largados ao sair dela. */
final class CausoScreen {
    static final int FOOT = 268, TALL = 214, UP = 236;      // iguais aos da web
    private static final float SIZE = 0.92f, GAP = 0.74f, DEEP = 0.85f;
    private static final String INVITE = "cv.causo";        // o convite para a primeira cena já foi feito: fica junto das dicas vistas
    private static final int VERSE = -196, NIGHT = 0x0b0a18, PLAIN = 0xfff6e2b0, MAIN = 0xffbe2a16;
    final JSONObject T;
    private final JSONArray scenes, chapters;
    private final Map<String, int[]> dolls = new HashMap<>();
    private final Game g;
    private final Art a;
    Causo c;                                                // a cena que está passando; null: a lista
    int page;                                               // o capítulo que a lista mostra
    private int k, step, light;                             // light: a cor da luz do palco, 0xrrggbb
    private Game.Screen from = Game.Screen.MENU;
    private Runnable done;
    private long last;
    private volatile Bitmap back, sheet;
    private volatile Bitmap[] small = {};                   // as miniaturas da lista
    private volatile int run;                               // o pedido de agora: o que chega de um antigo não vale
    volatile boolean failed;
    boolean plain;                                          // os desenhos não vieram, e a pessoa quis seguir só com o texto

    CausoScreen(Game g, Art a, JSONObject T, JSONObject dolls) {
        this.g = g; this.a = a; this.T = T; scenes = T.optJSONArray("scenes"); chapters = T.optJSONArray("chapters");
        for (Iterator<String> i = dolls.keys(); i.hasNext(); ) {
            String n = i.next();
            JSONArray p = dolls.optJSONArray(n);
            int[] v = new int[p.length()];
            for (int j = 0; j < v.length; j++) v[j] = p.optInt(j);
            this.dolls.put(n, v);
        }
        int was = 0;
        try { was = Integer.parseInt(g.host.load("causo", "0")); } catch (NumberFormatException e) { /* fica no começo */ }
        step = Causo.tidy(was, scenes.length());
    }
    int step() { return step; }
    boolean ready() { return sheet != null; }
    private void save(int to) { if (to != step) { step = to; g.host.save("causo", String.valueOf(to)); } }
    /** O que veio da conta: nunca volta atrás. */
    void join(int other) { save(Causo.tidy(Math.max(step, other), scenes.length())); }

    /** A lista. from: a tela para onde o Voltar leva. */
    void open(Game.Screen from) {
        this.from = from; done = null; stop();
        g.go(Game.Screen.STORY);
        turn(page < 0 ? k / Causo.PART : (step >> 1) / Causo.PART);
    }
    /** Passa para outro capítulo da lista; as miniaturas são só as dele. */
    private void turn(int to) {
        page = Math.min(chapters.length() - 1, Math.max(0, to)); small = new Bitmap[0];
        final int me = ++run, first = page * Causo.PART;
        fetch(() -> {
            Bitmap[] l = new Bitmap[Causo.PART];
            for (int i = 0; i < l.length && me == run; i++) { try { l[i] = g.host.story(scenes.optJSONObject(first + i).optString("place"), 4); } catch (IOException | OutOfMemoryError e) { g.host.log("história: " + e); } if (me == run) small = l.clone(); }
        });
    }
    void back() {
        if (c != null) { end(); return; }
        small = new Bitmap[0];
        g.back(from);
    }
    /** Direto numa cena, para quem conduz a carreira: done corre no fim, também se a pessoa pular. null: o fim é a lista. */
    void play(int k, Runnable done) {
        stop();
        this.k = k; this.done = done; c = new Causo(scenes.optJSONObject(k)); last = 0; plain = false;
        JSONArray l = c.scene.optJSONArray("light");
        light = l.optInt(0) << 16 | l.optInt(1) << 8 | l.optInt(2);
        g.go(Game.Screen.SCENE);
        load();
    }
    /** Venceu uma música. Devolve o número da cena que abriu, ou -1. Quem ainda não viu nenhuma é chamado para a primeira, uma vez só. n e at: o tamanho da campanha e onde ela está; 0, fora dela. */
    int win(int n, int at) {
        int to = Causo.won(step, scenes.length(), n, at);
        if (to != step) { save(to); return to / 2; }
        String told = g.host.load("tips", "");
        if (step > 0 || (" " + told + " ").contains(" " + INVITE + " ")) return -1;
        g.host.save("tips", (told + " " + INVITE).trim());
        return 0;
    }
    /** A cena que passa antes da música i de n da campanha, ou -1. */
    int before(int n, int i) { return Causo.before(step, n, i); }
    /** O que dizer no convite: na primeira cena de um capítulo, o nome dele. */
    String news(int k) { return k % Causo.PART == 0 ? chapters.optString(k / Causo.PART) : name(k); }
    String name(int k) { return (k % Causo.PART + 1) + ". " + scenes.optJSONObject(k).optString("name"); }
    private void stop() { c = null; run++; back = sheet = null; failed = false; }
    private void end() {
        Runnable then = done;
        save(Causo.watched(step, k));
        stop();
        if (then != null) then.run(); else { page = -1; open(from); }
    }
    private void fetch(Runnable r) { Thread t = new Thread(r, "historia"); t.setDaemon(true); t.start(); }
    private void load() {
        failed = false;
        final int me = ++run;
        final JSONObject scene = c.scene;
        fetch(() -> {
            try {
                Bitmap b = g.host.story(scene.optString("place"), 1), s = g.host.story("bonecos", 1);
                if (b == null || s == null) throw new IOException("sem desenho");
                if (me == run) { back = b; sheet = s; }
            } catch (IOException | OutOfMemoryError e) { g.host.log("história: " + e); if (me == run) failed = true; }      // sem memória para os desenhos, resta o texto
        });
    }

    /* ------------------------------------------------ a cena */

    void next() {
        if (c == null) return;
        if (failed && !plain) { load(); return; }
        if (sheet == null && !plain) return;
        if (c.next()) end();
    }
    void before() {
        if (c == null) return;
        if (failed && !plain) { plain = true; return; }     // os desenhos não vieram: a história segue
        c.before();
    }
    /** Teclas e controle da cena; verdadeiro: eram para cá. */
    boolean key(Game.Key k) {
        if (g.screen != Game.Screen.SCENE) return false;
        if (k == Game.Key.OK || k == Game.Key.START || k == Game.Key.RIGHT) next();
        else if (k == Game.Key.LEFT) before();
        else if (k == Game.Key.BACK) back();
        return true;
    }
    void frame(long t) {
        Causo s = c;
        if (s == null) return;
        boolean up = g.upright(), art = sheet != null, wait = !art && !failed, bad = failed && !plain;
        if (art || plain) s.tick(Math.min(100, last == 0 ? 0 : t - last));
        last = t;
        float w = g.sw, h = g.sh, foot = up ? h - UP : FOOT, q = up ? SIZE : 1, gap = up ? GAP : 1, mid = w / 2;
        boolean verse = s.step().has("verse"), calm = g.calm();
        if (!plain) a.rect(0, 0, w, h, 0xff000000 | NIGHT);
        if (art) {
            Bitmap b = back;
            float z = Math.max(up ? Math.min(DEEP, (foot + 40) / b.getHeight()) : h / b.getHeight() * 1.03f, w / b.getWidth() * 1.03f), bw = b.getWidth() * z, top = up ? foot + 40 - b.getHeight() * z : 0;
            float over = up ? Math.max(w / 2 + 6 - bw, Math.min(-w / 2 - 6, -bw * (float) s.scene.optDouble("look", 0.5))) : -bw / 2;        // em pé só cabe um pedaço do cenário: look diz qual fica no meio
            a.image(b, mid + over + (calm ? 0 : (float) Math.sin(s.at * 0.7 + s.t / 9000) * 5), top, bw, b.getHeight() * z, 255);
            for (int i = 0; top > 0 && i < 35; i++) a.rect(0, top + i * 2, w, 2, (int) (255 * (1 - i / 35f)) << 24 | NIGHT);      // em pé, o palco fica embaixo e some no escuro em cima
            if (up && !verse && h >= 782) a.text(name(k), mid, top / 2 + 40, 28, Art.CREAM, 0, true, true);
            if (verse) doll("pitoco", mid + (up ? h < 782 ? -120 : -90 : VERSE), foot, q, "fala", s.typing() && (long) (s.t / 105) % 2 == 0, 0, true, Causo.DROP, calm);
            else {
                int i = 0;
                for (Causo.Doll d : s.cast()) { boolean me = d.who.equals(s.step().optString("who")); doll(d.who, mid + (float) d.x * gap, foot, q, s.pose(d), me && s.mouth(), i++, me && s.typing(), calm ? Causo.DROP : s.age(d), calm); }
            }
            for (int i = 0; i < 25; i++) a.rect(0, foot - 46 + i * 2, w, 2, (int) (235 * (i + 1) / 25f) << 24 | NIGHT);       // os bonecos somem no escuro, embaixo
            a.rect(0, foot + 4, w, h - foot, 235 << 24 | NIGHT);
        }
        // as falas
        JSONObject cast = T.optJSONObject("cast"), x = s.step();
        boolean fresh = !wait && !bad, verse2 = fresh && verse, note = fresh && x.has("note"), end = s.at == s.steps() - 1;
        float pw = up ? w - 20 : Math.min(624, w - 12), px = mid - pw / 2, py = up ? h - 224 : h - 91, ph = up ? 212 : 88, bh = 48;
        a.rect(px + 4, py + 5, pw, ph, 0x80000000);
        a.paper(px, py, pw, ph);
        String who = !fresh ? s.scene.optString("name") : verse2 ? cast.optString("pitoco") : x.has("who") ? cast.optString(x.optString("who")) : "";
        String said = wait ? T.optString("loading") : bad ? T.optString("failed") : verse2 ? name(k) : s.text();
        boolean left = !wait && (bad || s.at > 0);
        String go = bad ? T.optString("retry") : T.optString(end && !s.typing() ? "finish" : "next");
        float gw = up ? 160 : Math.max(108, a.width(go, 18) + 44), lw = bad ? a.width(T.optString("text"), 15) + 24 : 44, by = up ? py + ph - 12 - bh : py + (ph - bh) / 2;
        float tx = up ? px + 16 : px + 14 + (left ? lw + 10 : 0), tw = up ? pw - 32 : px + pw - 14 - gw - 10 - tx, size = up ? 21 : 17;
        List<String> l = Intro.lines(a, said, size, tw);
        while (l.size() > (up ? 5 : 3) - (who.isEmpty() || up ? 0 : l.size() > 2 && size > 15.5f ? 1 : 0) && size > 13) l = Intro.lines(a, said, size -= 0.5f, tw);
        float row = size * 1.12f, all = l.size() * row + (who.isEmpty() ? 0 : size), ty = up ? py + 28 : py + ph / 2 - all / 2 + row / 2;
        if (!who.isEmpty()) { a.text(who, tx, ty, up ? 19 : 15, 0xff96221a, -1, true, false); ty += up ? 28 : size; }
        int n = fresh && !verse2 ? s.shown() : 999;
        for (String line : l) { String part = n >= line.length() ? line : line.substring(0, Math.max(0, n)); a.text(part, note ? tx + tw / 2 - a.width(line, size) / 2 : tx, ty, size, note ? 0xff14376e : Art.INK, -1, false, false); ty += row; n -= line.length() + 1; }
        if (verse2) verse(s, up ? h < 782 ? mid - 60 : mid - 165 : mid - 88, up ? Math.max(66, h - 716) : 12, up ? h < 782 ? 270 : 330 : 300, up ? 250 : 238);
        button(go, px + pw - 14 - gw, by, gw, bh, true, !wait, this::next);
        if (left) button(bad ? T.optString("text") : "‹", px + 14, by, lw, bh, false, true, this::before);
        float sw = a.width(T.optString("skip"), 16) + 26;
        button(T.optString("skip"), w - sw - 10, 8, sw, 44, false, true, this::back);
        g.spot(0, 0, w, h, this::next);                     // tocar em qualquer lugar da cena também avança
    }
    private void verse(Causo s, float x, float y, float w, float h) {
        a.rect(x + 4, y + 5, w, h, 0x80000000);
        a.paper(x, y, w, h);
        String[] l = s.text().split("\n");
        float size = 21, row = (h - 38) / l.length;
        for (String line : l) size = Math.min(size, size * (w - 40) / Math.max(1, a.width(line, size)));
        int n = s.shown();
        for (int i = 0; i < l.length; i++) { a.text(n >= l[i].length() ? l[i] : l[i].substring(0, Math.max(0, n)), x + 22, y + 19 + row * (i + 0.5f), size, Art.INK, -1, false, false); n -= l[i].length() + 1; }
    }
    private void doll(String who, float x, float foot, float k, String pose, boolean wide, int i, boolean talk, double age, boolean calm) {
        String n = pose.isEmpty() ? who : who + "_" + pose;
        int[] base = dolls.get(who), p = dolls.containsKey(n) ? dolls.get(n) : base, m = wide ? dolls.get(n + "_boca") : null;
        float q = TALL * k / base[3] * 1.12f, w = p[2] * q, h = p[3] * q;
        double[] s = calm ? new double[3] : Causo.sway(c.t + c.at * 700, i, talk, age);
        a.c.save();
        a.c.translate(x + (float) s[0] * k, foot + 6 - h + (float) s[1] * k); a.c.rotate((float) Math.toDegrees(s[2]));      // gira em volta de onde as cordas prendem
        a.light(light);
        a.part(sheet, 1, p[0], p[1], p[2], p[3], -w / 2, 0, w, h, 255);
        if (m != null) a.part(sheet, 1, m[0], m[1], m[2], m[3], -w / 2 + m[4] * q, m[5] * q, m[2] * q, m[3] * q, 255);
        a.light(0xffffff);
        a.c.restore();
    }
    /** Os botões da #192: claro, e vermelho só no principal. */
    private void button(String s, float x, float y, float w, float h, boolean main, boolean on, Runnable go) {
        if (on) g.zone(x, y, w, h, go);
        a.round(x, y + 3, w, h, 6, 0x8c000000);
        a.round(x, y, w, h, 6, Art.INK); a.round(x + 2.2f, y + 2.2f, w - 4.4f, h - 4.4f, 4, !on ? 0xffc4b69a : main ? MAIN : PLAIN);
        a.text(s, x + w / 2, y + h / 2, s.equals("‹") ? 26 : main ? 18 : Math.min(16, 16 * (w - 14) / Math.max(1, a.width(s, 16))), !on ? 0xff544634 : main ? Art.CREAM : Art.INK, 0, main, false);
    }

    /* ------------------------------------------------ a lista */

    void draw(float vw) {
        boolean up = g.upright();
        float top = -g.lift(), full = 360 + 2 * g.lift();
        a.rect(0, top, vw, full, 0xe00d0a16);
        float gy = up ? top + 10 : 8;
        String[] title = a.wrap(chapters.optString(page), up ? 20 : 25, vw - 224);
        for (int i = 0; i < title.length; i++) a.text(title[i], up ? 104 : vw / 2, gy + 24 + (i - (title.length - 1) / 2f) * 24, up ? 20 : 25, Art.CREAM, up ? -1 : 0, true, true);
        int n = Causo.PART;
        float gap = 9, all = up ? vw - 20 : Math.min(780, vw - 24), w = up ? all : (all - gap * (n - 1)) / n, h = up ? Math.min(120, (full - 90 - gap * n) / n) : 210, x0 = (vw - all) / 2, y0 = up ? top + 72 : 90;
        for (int i = 0; i < n; i++) card(page * n + i, x0 + (up ? 0 : i * (w + gap)), y0 + (up ? i * (h + gap) : 0), w, h);
        g.loose(T.optString("back"), up ? 10 : 14, gy, 84, Buttons.LEAST, false, false, this::back);
        for (int i = 0; i < 2; i++) { final int to = page + 2 * i - 1; final float x = vw - (up ? 10 : 14) - 102 + i * 54; if (to < 0 || to >= chapters.length()) g.off(i == 0 ? "‹" : "›", x, gy, 48, Buttons.LEAST); else g.loose(i == 0 ? "‹" : "›", x, gy, 48, Buttons.LEAST, false, false, () -> turn(to)); }
    }
    private void card(final int i, float x, float y, float w, float h) {
        boolean can = Causo.open(step, i), seen = Causo.seen(step, i), fresh = can && !seen;
        String state = T.optString(can ? seen ? "again" : "watch" : step >= 2 * i - 1 ? "locked" : "first");
        boolean cur = can && g.zone(x, y, w, h);
        if (can) g.act(() -> play(i, null));
        if (fresh) for (int r = 5; r > 0; r--) a.round(x - r * 2, y - r * 2, w + r * 4, h + r * 4, 6 + r * 2, 0x26ff8a3c);
        if (cur) a.round(x - 5, y - 5, w + 10, h + 10, 9, 0xffff9a3c);
        a.round(x, y, w, h, 6, fresh ? 0xffffb070 : Art.INK);
        a.rect(x + 2, y + 2, w - 4, h - 4, 0xff1a1420);
        Bitmap[] l = small;
        Bitmap b = i % Causo.PART < l.length ? l[i % Causo.PART] : null;
        float foot = g.upright() ? 46 : 74, ph = h - 4 - foot;
        if (b != null) {                                    // enche o alto do cartão, sem esticar
            float z = Math.max((w - 4) / b.getWidth(), ph / b.getHeight());
            a.c.save(); a.c.clipRect(x + 2, y + 2, x + w - 2, y + 2 + ph);
            a.image(b, x + w / 2 - b.getWidth() * z / 2, y + 2 + (ph - b.getHeight() * z) / 2, b.getWidth() * z, b.getHeight() * z, 255);
            a.c.restore();
        }
        if (!can) a.rect(x + 2, y + 2, w - 4, h - 4, 0x9e080612);
        int ink = can ? Art.CREAM : 0xffd8c49a;
        String[] t = a.wrap(name(i), 16, w - 14);
        float ty = y + h - foot + (g.upright() ? 10 : t.length > 1 ? 7 : 14);
        for (int j = 0; j < t.length; j++) a.text(t[j], x + w / 2, ty + j * 17, a.shrink(t, 16, w - 12), ink, 0, true, false);
        float bh = g.upright() ? 24 : 36;
        if (fresh) a.rect(x + 2, y + h - 2 - bh, w - 4, bh, MAIN);
        List<String> s = Intro.lines(a, state, 13.5f, w - 14);
        for (int j = 0; j < s.size(); j++) a.text(s.get(j), x + w / 2, y + h - 2 - bh / 2 + (j - (s.size() - 1) / 2f) * 15, 13.5f, ink, 0, false, false);
    }
}
