package br.guitarrero;

import android.graphics.Canvas;
import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Telas e partida. Quem chama frame() e os toques é a MainActivity (ou o teste). */
final class Game implements Rules.Events {
    enum Screen { MENU, LOADING, PLAY, PAUSE, END }
    enum Key { UP, DOWN, LEFT, RIGHT, OK, BACK, START, STAR }
    interface Host {
        String load(String key, String def);
        void save(String key, String value);
        void quit();
        void log(String s);
    }

    private static final float[] SPEED = {1, 1.25f, 1.5f};
    private static final String[] SPEED_NAME = {"1.0x", "1.25x", "1.5x"};
    // Controle: L2, L1, R1, R2, X, Quadrado (0 a 5), a mesma ordem do PS1
    private static final int[][] PAD = {{1, 2}, {0, 1, 2, 3}, {0, 1, 2, 3, 4}, {0, 1, 2, 3, 4, 5}};

    private final Art a;
    private final Yard yard;
    private final Board board;
    private final Library lib;
    private final Sound snd;
    private final Host host;
    private float vw = 640;
    volatile Screen screen = Screen.MENU;
    volatile Rules rules;
    private Library.Chart chart;
    private Library.Song song;
    private int diff, lanes, speed, offset, pausedAt, beatAt;
    private String tab = "";
    boolean auto;
    private volatile float progress;
    private volatile String error;
    private volatile int job;                               // carga atual; mudar o número cancela a anterior
    private volatile Runnable ready;
    private boolean record, usePad;

    // Entrada: chega de outra thread
    private final Map<Integer, float[]> fingers = new HashMap<>();
    private final List<float[]> taps = new ArrayList<>();
    private final List<Key> keys = new ArrayList<>();
    private final List<double[]> edges = new ArrayList<>();             // instante na música, apertos novos, pistas seguradas
    private int padHeld, prevHeld;
    private float dragY, scroll;
    private boolean dragged;

    private static final class Button { float x, y, w, h; Runnable go; }
    private final List<Button> buttons = new ArrayList<>();
    private int focus = -1;
    private String focusLabel = "";
    private boolean moved;

    Game(Art a, Library lib, Sound snd, Host host) {
        this.a = a; this.lib = lib; this.snd = snd; this.host = host;
        yard = new Yard(a);
        board = new Board(a);
        diff = num("diff", 1, 3); lanes = num("lanes", 4, 6); speed = num("speed", 0, 2);
        offset = Math.max(-150, Math.min(300, Integer.parseInt(host.load("offset", "0"))));
        if (lanes != 2 && lanes < 4) lanes = 4;
        song = lib.songs.isEmpty() ? null : lib.songs.get(0);
    }
    private int num(String k, int def, int max) { return Math.max(0, Math.min(max, Integer.parseInt(host.load(k, "" + def)))); }

    void size(float vw, float scale) { this.vw = vw; yard.size(vw, scale); board.size(vw, lanes); }

    /* ---------------------------------------------- entrada */

    synchronized void touch(int id, float x, float y, int kind) {      // 0 encosta, 1 arrasta, 2 solta, 3 cancela tudo
        if (kind == 3) { fingers.clear(); return; }
        usePad = false;
        focus = -1;
        if (screen == Screen.PLAY) {
            if (kind == 2) { if (fingers.remove(id) != null) edge(0); return; }
            int m = board.touch(x, y);
            float[] old = fingers.get(id);
            if (kind == 0) {
                if (x > vw - 190 && x < vw - 144 && y < 50) { taps.add(new float[] {x, y}); return; }
                if (m == 0) { if (y > 50) keys.add(Key.STAR); return; }
            } else if (old == null || m == 0) return;
            if (old != null && (int) old[0] == m) return;
            fingers.put(id, new float[] {m});
            edge(m & ~(old == null ? 0 : (int) old[0]));     // escorregar para outro botão também conta
            return;
        }
        if (kind == 0) { dragY = y; dragged = false; fingers.put(id, new float[] {0}); }
        else if (!fingers.containsKey(id)) return;
        else if (kind == 1) {
            if (Math.abs(y - dragY) > 8) dragged = true;
            if (dragged && screen == Screen.MENU && x < vw / 2) { scroll -= y - dragY; dragY = y; }
        } else { fingers.remove(id); if (!dragged) taps.add(new float[] {x, y}); }
    }

    synchronized void pad(int button, boolean down) {
        int bit = 1 << button, old = padHeld;
        padHeld = down ? padHeld | bit : padHeld & ~bit;
        if (down) usePad = true;
        if (screen == Screen.PLAY && padHeld != old) {
            int[] map = PAD[lanes == 2 ? 0 : lanes - 3];
            int m = 0;
            for (int l = 0; l < lanes; l++) if (map[l] == button) m |= 1 << l;
            edge(down ? m : 0);
        }
    }
    synchronized void key(Key k) { keys.add(k); if (screen != Screen.PLAY) usePad = true; }

    /** Guarda a hora do toque: num aparelho lento, a nota é julgada por ela, e não pelo quadro seguinte. */
    private void edge(int down) { edges.add(new double[] {snd.position() - offset, down, held()}); }
    private void advance(double t, int h, int down) {
        t = Math.max(t, rules.now);
        while (t - rules.now > 40) rules.step(rules.now + 40, prevHeld, 0);
        rules.step(t, h | down, down);
        prevHeld = h;
    }
    private synchronized void clearInput() { fingers.clear(); taps.clear(); keys.clear(); edges.clear(); prevHeld = held(); }
    private int held() {
        int m = 0;
        for (float[] f : fingers.values()) m |= (int) f[0];
        int[] map = PAD[lanes == 2 ? 0 : lanes - 3];
        for (int l = 0; l < lanes; l++) if ((padHeld >> map[l] & 1) != 0) m |= 1 << l;
        return m;
    }

    /* ---------------------------------------------- fluxo */

    @Override public void hit() { snd.duck(false); }
    @Override public void miss() { snd.duck(true); snd.fx("miss", 0.9f + (float) Math.random() * 0.28f, 0.6f); }
    @Override public void star() { snd.fx("starpower", 1, 0.7f); }
    @Override public void say(String s) { board.say(s, frameT); }

    /** Abre uma música direto, sem o menu (teste e demonstração). */
    void open(String id, int diff, int lanes, int speed) {
        for (Library.Song s : lib.songs) if (s.id.equals(id)) song = s;
        this.diff = diff; this.lanes = lanes; this.speed = speed;
        begin();
    }

    private void begin() {
        if (song == null) return;
        final Library.Song s = song;
        final int me = ++job, d = diff, n = lanes;
        progress = 0; error = null; ready = null;
        screen = Screen.LOADING;
        snd.ambience(false);
        Thread t = new Thread(() -> {
            try {
                Library.Chart c = lib.chart(s);
                Rules.Note[] notes = c.notes(d, n);
                File f = lib.audio(s, v -> { if (me == job) progress = v; return me == job; });
                if (me != job) return;
                snd.load(s.bundled, f);
                synchronized (this) { if (me == job) ready = () -> { chart = c; play(notes); }; }
            } catch (Exception e) {
                host.log("ERRO " + e);
                if (me == job) error = s.bundled == null && s.root == null ? "A música não chegou. Confira a internet e tente de novo." : "Esta música não abriu.";
            }
        }, "carga");
        t.setDaemon(true);
        t.start();
    }

    private void play(Rules.Note[] notes) {
        rules = new Rules(notes, diff, lanes, auto, this);
        board.size(vw, lanes);
        board.reset();
        beatAt = 0;
        clearInput();
        snd.start(0);
        screen = Screen.PLAY;
        host.log("PLAY " + song.id + " " + notes.length);
    }
    private void restart() { try { play(chart.notes(diff, lanes)); } catch (org.json.JSONException e) { menu(); } }
    void pause() {
        if (screen != Screen.PLAY) return;
        pausedAt = (int) Math.max(0, snd.position());
        snd.stop();
        screen = Screen.PAUSE;
        clearInput();
    }
    private void resume() { clearInput(); snd.start(pausedAt); screen = Screen.PLAY; }
    private void menu() { job++; snd.stop(); screen = Screen.MENU; snd.ambience(true); }
    private String bestKey(Library.Song s) { return "best/" + s.id + "/" + diff + "/" + lanes; }

    private void finish() {
        snd.stop();
        String[] old = host.load(bestKey(song), "0 0").split(" ");
        record = !rules.failed() && !auto && rules.score > Long.parseLong(old[0]);
        if (record) host.save(bestKey(song), rules.score + " " + rules.stars());
        if (rules.failed()) snd.fx("gameover", 1, 0.9f);
        clearInput();
        screen = Screen.END;
        host.log("END " + song.id + " " + rules.hits + "/" + rules.notes.length + " misses " + rules.misses + " score " + rules.score);
    }

    /* ---------------------------------------------- quadro */

    private long frameT;

    void frame(Canvas c, long t) {
        frameT = t;
        a.c = c;
        Runnable r;
        synchronized (this) { r = ready; ready = null; }
        if (r != null && screen == Screen.LOADING) r.run();
        if (screen == Screen.PLAY) {
            double now = snd.position() - offset;
            int h;
            List<double[]> es;
            boolean star = false, stop = false;
            synchronized (this) {
                h = held();
                es = new ArrayList<>(edges);
                edges.clear();
                for (Key k : keys) { star |= k == Key.STAR || k == Key.UP; stop |= k == Key.START || k == Key.BACK; }
                stop |= !taps.isEmpty();
                keys.clear(); taps.clear();
            }
            for (double[] e : es) advance(Math.min(e[0], now), (int) e[2], (int) e[1]);
            advance(now, h, 0);
            if (star) rules.star();
            while (beatAt + 1 < chart.beats.length && chart.beats[beatAt + 1] <= now) beatAt++;
            double b0 = chart.beats[beatAt], b1 = beatAt + 1 < chart.beats.length ? chart.beats[beatAt + 1] : b0 + 500;
            yard.beat = beatAt + Math.min(1, Math.max(0, (now - b0) / (b1 - b0)));
            yard.mult = rules.mult(); yard.starOn = rules.spOn; yard.scared = rules.rock < 333; yard.menu = yard.fail = false;
            yard.draw(t);
            board.draw(rules, chart, now, SPEED[speed]);
            board.hud(rules, now, song.length, t, !usePad);
            a.circle(vw - 167, 27, 17, 0x99140806);
            a.rect(vw - 173, 20, 4, 14, Art.CREAM); a.rect(vw - 165, 20, 4, 14, Art.CREAM);
            if (rules.failed() || now >= song.length - 300) finish();
            else if (stop) pause();
            return;
        }
        yard.beat = t / 520.0; yard.mult = 3; yard.starOn = yard.scared = false; yard.menu = true;
        yard.fail = screen == Screen.END && rules.failed();
        yard.draw(t);
        buttons.clear();
        moved = false;
        if (screen == Screen.MENU) drawMenu();
        else if (screen == Screen.LOADING) drawLoading();
        else if (screen == Screen.PAUSE) drawPause();
        else drawEnd();
        uiInput();
    }

    private void uiInput() {
        List<float[]> tap; List<Key> key;
        synchronized (this) { tap = new ArrayList<>(taps); key = new ArrayList<>(keys); taps.clear(); keys.clear(); }
        for (float[] p : tap) for (Button b : buttons) if (p[0] >= b.x && p[0] < b.x + b.w && p[1] >= b.y && p[1] < b.y + b.h) { b.go.run(); return; }
        for (Key k : key) {
            if (k == Key.BACK) { back(); return; }
            if (k == Key.START && screen == Screen.PAUSE) { resume(); return; }
            if (k == Key.OK || k == Key.START) { if (focus >= 0 && focus < buttons.size()) buttons.get(focus).go.run(); return; }
            move(k);
        }
    }
    private void back() {
        if (screen == Screen.MENU) host.quit();
        else if (screen == Screen.PAUSE) resume();
        else menu();
    }
    private void move(Key k) {                              // controle: vai para o botão mais perto naquela direção
        if (focus < 0 || focus >= buttons.size()) { focus = buttons.size() - 1; return; }
        Button f = buttons.get(focus);
        int dx = k == Key.RIGHT ? 1 : k == Key.LEFT ? -1 : 0, dy = k == Key.DOWN ? 1 : k == Key.UP ? -1 : 0, to = focus;
        float best = 1e9f;
        for (int i = 0; i < buttons.size(); i++) {
            Button b = buttons.get(i);
            float x = b.x + b.w / 2 - f.x - f.w / 2, y = b.y + b.h / 2 - f.y - f.h / 2, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx);
            if (along > 4 && along + off * 2.5f < best) { best = along + off * 2.5f; to = i; }
        }
        focus = to;
        moved = true;
    }

    private boolean button(String s, float x, float y, float w, float h, boolean on, boolean big, Runnable go) {
        Button b = new Button();
        b.x = x; b.y = y; b.w = w; b.h = h; b.go = go;
        boolean f = usePad && focus == buttons.size();
        buttons.add(b);
        a.rect(x - 1.5f, y - 1.5f, w + 3, h + 3, f ? 0xff1c56b0 : Art.INK);
        if (f) a.rect(x - 3, y - 3, w + 6, h + 6, 0xff1c56b0);
        a.rect(x, y, w, h, on ? Art.RED : 0xfff3deab);
        if (s != null) a.text(s, x + w / 2, y + h / 2, big ? 21 : 14.5f, on ? Art.CREAM : Art.INK, 0, big, false);
        return f;
    }
    private void set(String k, int v) { host.save(k, "" + v); }

    private void drawMenu() {
        float ox = Math.max(12, (vw - 720) / 2), full = vw - ox * 2, lw = full * 0.53f, rx = ox + lw + 10, rw = full - lw - 10, y0 = 54, h = 298;
        a.spr("LOGO", ox, 6, 182, 44);
        List<String> tabs = new ArrayList<>(lib.categories.keySet());
        if (tabs.size() > 1) {
            String name = tab.isEmpty() ? "Todas as faixas" : lib.categories.get(tab);
            button(a.fit(name, 14.5f, rw - 20) + "  >", rx, 11, rw, 34, false, false, () -> {
                int i = tabs.indexOf(tab) + 1;
                tab = i < tabs.size() ? tabs.get(i) : "";
                scroll = 0;
                song = null;
                for (Library.Song s : lib.songs) if (song == null && (tab.isEmpty() || s.category.equals(tab))) song = s;
            });
        }
        a.paper(ox, y0, lw, h);
        List<Library.Song> list = new ArrayList<>();
        for (Library.Song s : lib.songs) if (tab.isEmpty() || s.category.equals(tab)) list.add(s);
        float top = y0 + 14, room = h - 28, rh = 44;
        int first = buttons.size();
        if (usePad && focus >= first && focus < first + list.size()) {
            float y = (focus - first) * rh;
            if (y < scroll) scroll = y;
            if (y + rh > scroll + room) scroll = y + rh - room;
        }
        scroll = Math.max(0, Math.min(scroll, list.size() * rh - room));
        a.c.save();
        a.c.clipRect(ox + 10, top, ox + lw - 10, top + room);
        for (int i = 0; i < list.size(); i++) {
            Library.Song s = list.get(i);
            float y = top + i * rh - scroll, x = ox + 14, w = lw - 28;
            Button b = new Button();
            b.x = x; b.w = w; b.y = Math.max(top, y); b.h = Math.min(top + room, y + rh) - b.y;
            b.go = () -> { if (usePad && song == s) begin(); else song = s; };
            boolean f = usePad && focus == buttons.size(), on = s == song;
            buttons.add(b);
            if (b.h <= 0) continue;
            if (f) a.rect(x, y, w, rh - 2, 0xff1c56b0);
            if (on) a.rect(x + (f ? 3 : 0), y + (f ? 3 : 0), w - (f ? 6 : 0), rh - 2 - (f ? 6 : 0), Art.RED); else a.rect(x, y + rh - 2, w, 1, 0x592a1510);
            String[] best = host.load(bestKey(s), "0 0").split(" ");
            String info = best[0].equals("0") ? s.artist : String.format(java.util.Locale.GERMANY, "%,d pontos", Long.parseLong(best[0]));
            int ink = on ? Art.CREAM : Art.INK;
            a.text(a.fit(s.title, 17, w - 100), x + 8, y + 14, 17, ink, -1, false, false);
            a.text(a.fit(info, 12, w - 100), x + 8, y + 32, 12, ink, -1, false, false);
            int stars = Integer.parseInt(best[1]);
            for (int k = 0; k < stars; k++) a.spr("STAR_ON", x + w - 92 + k * 17, y + 5, 16, 16);
            a.text(String.format(java.util.Locale.ROOT, "%d:%02d", s.length / 60000, s.length / 1000 % 60) + (s.root == null && s.bundled == null ? ", baixa ao tocar" : ""), x + w - 8, y + 32, 12, ink, 1, false, false);
        }
        a.c.restore();

        a.paper(rx, y0, rw, h);
        float x = rx + 18, w = rw - 36;
        options("Dificuldade", lib.difficulties, null, diff, x, y0 + 14, w, i -> set("diff", diff = i));
        options("Trilhas", new String[] {"2", "4", "5", "6"}, Rules.LANES, lanes, x, y0 + 78, w, i -> { set("lanes", lanes = i); board.size(vw, i); });
        options("Velocidade", SPEED_NAME, null, speed, x, y0 + 142, w, i -> set("speed", speed = i));
        if (song != null) {
            a.text(a.fit(song.title + ": " + song.notes[diff] + " notas", 14, w), x, y0 + 219, 14, Art.INK, -1, false, false);
            button("Tocar", x, y0 + 233, w, 46, true, true, this::begin);
        }
    }
    private interface Pick { void at(int v); }
    private void options(String title, String[] names, int[] values, int now, float x, float y, float w, Pick go) {
        a.text(title, x, y + 9, 15, Art.RED, -1, true, false);
        float bw = (w - 5 * (names.length - 1)) / names.length;
        for (int i = 0; i < names.length; i++) {
            int v = values == null ? i : values[i];
            button(names[i], x + i * (bw + 5), y + 21, bw, 34, v == now, false, () -> go.at(v));
        }
    }

    private float card(float w, float h, String title) {
        float y = (Art.H - h) / 2;
        a.paper((vw - w) / 2, y, w, h);
        a.text(title, vw / 2, y + 32, 25, Art.RED, 0, true, false);
        return y;
    }
    private void drawLoading() {
        float x = vw / 2 - 180, y = card(400, 170, song.title);
        if (error != null) a.text(error, vw / 2, y + 76, 14, Art.INK, 0, false, false);
        else { a.rect(x, y + 66, 360, 18, Art.INK); a.rect(x + 2, y + 68, 356, 14, 0xfff3deab); a.rect(x + 2, y + 68, 356 * (song.bundled != null ? 1 : progress), 14, Art.RED); }
        button("Voltar", vw / 2 - 70, y + 110, 140, 38, false, false, this::menu);
    }
    private void drawPause() {
        float x = vw / 2 - 190, y = card(420, 270, "Pausa pro café");
        options("Velocidade", SPEED_NAME, null, speed, x, y + 50, 380, i -> set("speed", speed = i));
        a.text("Atraso do som", x, y + 136, 15, Art.RED, -1, true, false);
        button("-", x + 160, y + 118, 50, 36, false, true, () -> set("offset", offset = Math.max(-150, offset - 5)));
        a.text(offset + " ms", x + 270, y + 136, 16, Art.INK, 0, false, false);
        button("+", x + 330, y + 118, 50, 36, false, true, () -> set("offset", offset = Math.min(300, offset + 5)));
        button("Recomeçar", x, y + 208, 110, 40, false, false, this::restart);
        button("Sair", x + 120, y + 208, 80, 40, false, false, this::menu);
        button("Continuar", x + 210, y + 202, 170, 48, true, true, this::resume);
    }
    private void drawEnd() {
        Rules r = rules;
        int p = r.pct();
        float x = vw / 2 - 170, y = card(380, 290, r.failed() ? "Correu pra dentro de casa!" : p >= 95 ? "Lenda do Sertão" : p >= 80 ? "Cabra da Peste" : p >= 60 ? "Tocador de Viola" : "Assombrou até os cachorro");
        if (!r.failed()) for (int i = 0; i < 5; i++) a.spr(i < r.stars() ? "STAR_ON" : "STAR_OFF", vw / 2 - 100 + i * 41, y + 50, 36, 36);
        String[][] rows = {{"Pontos", String.format(java.util.Locale.GERMANY, "%,d", r.score) + (record ? " (recorde)" : "")}, {"Acertos", r.hits + " de " + r.notes.length}, {"Precisão", p + "%"}, {"Maior sequência", "" + r.best}};
        for (int i = 0; i < 4; i++) {
            a.text(rows[i][0], x, y + 108 + i * 25, 16, Art.INK, -1, false, false);
            a.text(rows[i][1], x + 340, y + 108 + i * 25, 16, Art.INK, 1, false, false);
        }
        button("Escolher outra", x, y + 224, 140, 44, false, false, this::menu);
        button("Tocar de novo", x + 150, y + 222, 190, 48, true, true, this::restart);
    }
}
