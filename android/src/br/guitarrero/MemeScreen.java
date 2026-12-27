package br.guitarrero;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Memes na sala: lista, busca, envio e o som, que sai direto do MyInstants para este aparelho. Igual a web/js/memebox.js; as contas estão em Memes.
 * Nada é pedido ao site enquanto a pessoa não abre a lista ou não aceita receber; nada daqui encosta no relógio da música nem espera no desenho.
 */
final class MemeScreen {
    static final int X = 114, Y = 77, R = 18;               // o botão na partida, a contar da direita: entre o de falar e o trapézio
    static final int LEFT = 238, TOP = 98, W = 146, ROW = 32;       // a listinha, embaixo dele: fora da esteira e acima dos botões de tocar
    // Com a tela em pé: embaixo da voz e do filtro, e a listinha por cima do trapézio
    private static final int UP_X = 30, UP_Y = 308, UP_LEFT = 152, UP_TOP = 100;
    int x() { return g.upright() ? UP_X : X; }
    int y() { return g.upright() ? UP_Y : Y; }
    int left() { return g.upright() ? UP_LEFT : LEFT; }
    int top() { return g.upright() ? UP_TOP : TOP; }
    private static final int ROWS = 5, OPEN = 7000, FADE = 4000;
    private static final String[] TABS = {"Em alta", "Buscar", "Favoritos", "Recentes"};
    private static final String CLOSED = "O MyInstants está fora do ar. Favoritos e Recentes continuam aqui.";
    private static final List<Memes.Meme> NONE = new ArrayList<>();

    private final Game g;
    private final Art a;
    private final Memes.Player player;                      // null: aparelho sem isto, e os memes não aparecem
    final Memes.Line line = new Memes.Line();
    private final Memes.Pace pace = new Memes.Pace();
    private final Memes.Finder finder = new Memes.Finder();
    private final Queue<Runnable> inbox = new ConcurrentLinkedQueue<>();     // o que chegou de outra linha: busca, teclado e dedo
    boolean in, out;                                        // receber e mandar, em Opções
    private boolean ok;                                     // já disse que quer receber
    private int volume, tab, page;
    private List<Memes.Meme> fav, last, hot = NONE, got = NONE;
    private String words = "", warn = "";
    private long warnAt, now;
    private Object asked;                                   // a busca mais nova
    private Memes.Meme asks, playing;                       // o que espera a resposta da pessoa; o que está tocando
    private volatile boolean open, shown;                   // a listinha da partida; o botão está na tela
    private long openAt;
    private volatile float vw = 640;
    private volatile boolean hush;

    MemeScreen(Game g, Art a, Memes.Player player) {
        this.g = g; this.a = a; this.player = player;
        JSONObject o;
        try { o = new JSONObject(g.host.load("memeBox", "{}")); } catch (JSONException e) { o = new JSONObject(); }
        fav = Memes.kept(o.optJSONArray("fav")); last = Memes.kept(o.optJSONArray("last"));
        reload();
    }
    void reload() {
        ok = g.host.load("memeOk", "0").equals("1");
        try { volume = Math.max(0, Math.min(100, Integer.parseInt(g.host.load("memeVol", "70")))); } catch (NumberFormatException e) { volume = 70; }
    }
    private void save() { try { g.host.save("memeBox", new JSONObject().put("fav", Memes.pack(fav)).put("last", Memes.pack(last)).toString()); } catch (JSONException e) { throw new IllegalStateException(e); } }
    /** Receber mudou em Opções: ligar de propósito já é o sim. */
    void changed() { ok = in; g.host.save("memeOk", ok ? "1" : "0"); if (!in) mute(); }
    private void mute() { asks = null; line.stop(); sync(); }
    /** O aplicativo saiu da frente: cala já. */
    void away() { hush = true; if (player != null) player.stop(); }

    boolean able() { return player != null; }
    boolean waiting() { return asks != null; }               // para os testes
    boolean busy() { return playing != null; }              // idem
    String told() { return warn; }                          // idem
    private void note(String s) { warn = s; warnAt = now; }

    /* ---------------------------------------------- o que chega */

    /** m veio de alguém da sala, por qualquer caminho; aqui não se confia em quem mandou. */
    void hear(JSONObject m, String name) {
        Memes.Meme x = Memes.clean(m, name);
        if (x == null || player == null || !g.chatty() || !in || !pace.pass(name, now, 500)) return;
        if (!ok) { asks = x; return; }                      // a pergunta: na sala, no meio da tela; na partida, na listinha
        take(x);
    }
    /** Pela ligação direta: só há uma pessoa do outro lado. */
    void news(JSONObject m) {
        if (!m.optString("e").equals("meme") || !g.chatty()) return;
        JSONArray p = g.room.optJSONArray("players");
        if (p != null && p.length() == 2) hear(m, Names.shown(p, 1 - g.room.optInt("you")));
    }
    private void answer(boolean yes) {
        Memes.Meme x = asks;
        asks = null; open = false;
        in = ok = yes;
        g.host.save("memes", yes ? "1" : "0"); g.host.save("memeOk", yes ? "1" : "0");
        if (!yes) mute(); else if (x != null) take(x);
        g.focus = -1;
    }
    private void take(Memes.Meme x) { if (line.push(x, now)) { last = Memes.put(last, new Memes.Meme(x.f, x.title, "")); save(); } sync(); }

    /* ---------------------------------------------- o que sai */

    private void mail(Memes.Meme m) {
        long left = pace.wait("", now);
        if (!g.chatty() || !out) return;
        if (left > 0) { note("Espere " + (left + 999) / 1000 + " s para mandar outro."); return; }
        pace.pass("", now, 0);
        note("");
        if (!g.talk.meme(m.f, m.title)) g.net.send(Online.msg("meme", "f", m.f, "title", m.title));
        take(new Memes.Meme(m.f, m.title, "Você"));         // quem manda ouve junto
    }

    /* ---------------------------------------------- o som */

    /** Só aqui se pede algo ao site: toca o da vez e larga o que passou. */
    private void sync() {
        if (line.now == playing) return;
        if (playing != null) player.stop();
        playing = line.now;
        open = false;
        if (playing != null) player.play(playing.url(), volume / 100f * 0.8f);
    }
    /** A cada quadro, em qualquer tela. */
    void poll(long t) {
        now = t;
        if (player == null) return;
        for (Runnable r; (r = inbox.poll()) != null; ) r.run();
        if (hush || !g.chatty() && (playing != null || asks != null)) { hush = false; mute(); }
        if (!warn.isEmpty() && t - warnAt > (g.screen == Game.Screen.PLAY ? FADE : 20000)) warn = "";
        if (open && t - openAt > OPEN || g.screen != Game.Screen.PLAY) open = false;
        if (g.screen != Game.Screen.PLAY) shown = false;
        if (playing == null) return;
        int s = player.state();
        if (s == Memes.Player.PLAYING) line.live(t);
        if (s == Memes.Player.FAILED) note("Esse som não abriu. O MyInstants pode estar fora do ar.");
        if (s == Memes.Player.FAILED || s == Memes.Player.OVER) line.next(t);
        else { line.step(t); if (line.now != playing && s == Memes.Player.LOADING) note("O MyInstants demorou demais."); }
        sync();
    }
    private void stop() { line.stop(); sync(); }
    /** Só para mim. */
    private void test(Memes.Meme m) { boolean same = playing != null && playing.f.equals(m.f) && playing.from.isEmpty(); line.stop(); if (!same) line.push(new Memes.Meme(m.f, m.title, ""), now); note(""); sync(); }
    private boolean own() { return playing != null && !playing.from.isEmpty(); }

    /* ---------------------------------------------- busca, direto do aparelho */

    private void look(final String q) {
        final Object me = asked = new Object();
        final long t = now;
        note(q.isEmpty() ? "Buscando os em alta..." : "Procurando...");
        Thread th = new Thread(() -> {
            List<Memes.Meme> l = null;
            String why = "";
            try { l = finder.search(q, t); } catch (IOException | RuntimeException e) { why = "calma".equals(e.getMessage()) ? "Muita busca agora. Espere um minuto." : CLOSED; }
            final List<Memes.Meme> found = l;
            final String say = why;
            inbox.add(() -> {
                if (found != null && q.isEmpty()) hot = found;
                if (me != asked) return;
                if (found != null && !q.isEmpty()) { got = found; page = 0; }
                note(found != null && found.isEmpty() ? "Nada com essas palavras." : say);
            });
        }, "memes");
        th.setDaemon(true);
        th.start();
    }

    /* ---------------------------------------------- na partida */

    private boolean button() { return own() || out || asks != null; }
    /** Dedo na tela da partida, na linha da interface. true: era daqui. */
    boolean tap(float x, float y) {
        if (!shown) return false;
        if (open) {
            int i = (int) Math.floor((y - top()) / ROW);
            if (x >= vw - left() && x < vw - left() + W && i >= 0 && i < 3) { inbox.add(() -> pick(i)); return true; }
            inbox.add(() -> open = false);                  // fora dela, fecha, e o toque segue para o jogo
            return Math.hypot(x - vw + x(), y - y()) < R + 4;
        }
        if (Math.hypot(x - vw + x(), y - y()) >= R + 4) return false;
        inbox.add(() -> {
            if (own()) { stop(); return; }
            open = true; openAt = now;
            if (asks == null && quick().size() < 3) look("");
        });
        return true;
    }
    private List<Memes.Meme> quick() { return Memes.quick(fav, last, hot); }
    private void pick(int i) {
        if (!open) return;
        if (asks != null) { if (i > 0) answer(i == 1); return; }
        List<Memes.Meme> l = quick();
        if (i < l.size()) { open = false; mail(l.get(i)); }
    }
    /** No meio da música: o botão, quem mandou o quê e a listinha. */
    void play(float vw) {
        this.vw = vw;
        shown = player != null && button();
        if (!shown && warn.isEmpty()) return;
        float x = vw - left();
        if (shown) {
            a.circle(vw - x(), y(), R + 1.5f, 0x99ffe6b0);
            a.circle(vw - x(), y(), R, own() || asks != null ? 0xffa32a16 : 0xdd140806);
            a.text(own() ? "Parar" : "Meme", vw - x(), y(), 12.5f, Art.CREAM, 0, false, false);
        }
        List<Memes.Meme> l = quick();
        if (!open || asks == null && l.isEmpty() && !warn.isEmpty()) {      // lista vazia: o porquê, inteiro, embaixo do rosto de quem toca
            if (own() || asks != null) tag(own() ? playing.from + ":" : asks.from, own() ? playing.title : "mandou um meme", x);
            else if (!warn.isEmpty()) tag("", warn, x);
            return;
        }
        String[] s = asks != null ? new String[] {"Ouvir memes do site?", "Receber", "Não receber"} : new String[Math.max(1, l.size())];
        if (asks == null) { if (l.isEmpty()) s[0] = "Escolha na sala, em Memes."; else for (int i = 0; i < l.size(); i++) s[i] = l.get(i).title; }
        for (int i = 0; i < s.length; i++) {
            boolean flat = asks != null ? i == 0 : l.isEmpty();
            if (!flat) a.rect(x - 1.5f, top() + i * ROW - 1.5f, W + 3, ROW - 1, Art.INK);
            a.rect(x, top() + i * ROW, W, ROW - 4, flat ? 0xcc140806 : asks != null && i == 1 ? Art.RED : 0xfff3deab);
            a.text(a.fit(s[i], 13, W - 10), x + W / 2f, top() + i * ROW + ROW / 2f - 2, 13, flat || asks != null && i == 1 ? Art.CREAM : Art.INK, 0, false, false);
        }
    }
    private void tag(String who, String what, float x) {
        float y = g.upright() ? UP_Y + 26 : 151;
        if (who.isEmpty()) { a.rect(x, y, W, 50, 0xcc140806); g.redo.text(what, x + 4, y + 10, W - 8, 11.5f, Art.CREAM); return; }
        String[] t = a.wrap(what, 12, W - 10);
        a.rect(x, y, W, 20 + t.length * 13, 0xcc140806);
        a.text(a.fit(who, 12, W - 10), x + 5, y + 10, 12, 0xffffd36a, -1, false, false);
        for (int i = 0; i < t.length; i++) a.text(a.fit(t[i], 12, W - 10), x + 5, y + 23 + i * 13, 12, Art.CREAM, -1, false, false);
    }
    /** Nas outras telas da sala: o que toca, escrito, com o botão de parar. */
    void strip(float vw) {
        if (!own() || !g.chatty() || g.screen == Game.Screen.ROOM || g.screen == Game.Screen.MEMES) return;
        a.rect(vw / 2 - 170, 3, 340, 34, 0xee140806);
        a.text(a.fit(playing.from + ": " + playing.title, 14, 250), vw / 2 - 162, 20, 14, Art.CREAM, -1, false, false);
        g.button("Parar", vw / 2 + 100, 5, 66, 30, true, false, this::stop);
    }

    /* ---------------------------------------------- na sala */

    /** A linha da sala enquanto um meme toca; vazia: nada. */
    String line() { return own() ? playing.from + ": " + playing.title : ""; }
    void button(float x, float y, float w, float h) { if (player != null) g.button(own() ? "Parar" : "Memes", x, y, w, h, own(), false, () -> { if (own()) stop(); else open(); }); }
    void open() { tab = page = 0; note(""); g.go(Game.Screen.MEMES); if (hot.isEmpty()) look(""); }
    /** O primeiro que chega pergunta; true: a pergunta está na tela. */
    boolean asking(float vw) {
        if (asks == null) return false;
        float x = vw / 2 - 260, y = g.card(560, 270, "Receber memes?");
        a.text(a.fit(asks.title, 22, 520), vw / 2, y + 72, 22, Art.RED, 0, true, false);
        g.redo.text(asks.from + " mandou um meme. Eles tocam direto do site MyInstants, onde qualquer pessoa publica, sem revisão, e o site vê o endereço da sua internet, como em qualquer página. Dá para mudar em Opções.", x, y + 104, 520, 15, Art.INK);
        g.button("Não receber", x + 264, y + 208, 256, 46, false, false, () -> answer(false));
        g.button("Receber", x, y + 208, 256, 46, true, true, () -> answer(true));
        return true;
    }

    void draw(float vw) {
        if (asking(vw)) return;
        float full = Math.min(vw - 24, 720), ox = (vw - full) / 2, y0 = 50, h = 302, lw = full * 0.66f, x = ox + 14, w = lw - 28, rx = ox + lw + 8, rw = full - lw - 8, px = rx + 14, pw = rw - 28;
        a.text("Memes", ox + 6, 27, 28, Art.CREAM, -1, true, true);
        g.button("Voltar", ox + full - 110, 9, 110, 34, false, false, () -> g.go(Game.Screen.ROOM));
        a.paper(ox, y0, lw, h);
        float tw = (w - 12) / 4;
        for (int i = 0; i < 4; i++) { final int k = i; g.button(TABS[i], x + i * (tw + 4), y0 + 13, tw, 34, tab == i, false, () -> { tab = k; page = 0; note(""); if (k == 0 && hot.isEmpty()) look(""); if (k == 1 && words.isEmpty()) ask(); }); }
        List<Memes.Meme> l = tab == 0 ? hot : tab == 1 ? got : tab == 2 ? fav : last;
        int pages = Math.max(1, (l.size() + ROWS - 1) / ROWS);
        page = Math.min(page, pages - 1);
        for (int i = page * ROWS; i < Math.min(l.size(), (page + 1) * ROWS); i++) {
            final Memes.Meme m = l.get(i);
            float y = y0 + 53 + (i - page * ROWS) * 39;
            boolean on = playing != null && playing.f.equals(m.f) && playing.from.isEmpty();
            a.rect(x, y, w, 36, 0x1a2a1510);
            String[] t = a.wrap(m.title, 13.5f, w - 188);
            for (int k = 0; k < t.length; k++) a.text(a.fit(t[k], 13.5f, w - 188), x + 7, y + (t.length > 1 ? 10 + k * 16 : 18), 13.5f, Art.INK, -1, false, false);
            g.button(on ? "Parar" : "Ouvir", x + w - 176, y + 1, 56, 34, on, false, () -> test(m));
            g.button(null, x + w - 116, y + 1, 38, 34, Memes.has(fav, m.f), false, () -> { fav = Memes.has(fav, m.f) ? without(fav, m.f) : Memes.put(fav, m); save(); });
            a.spr(Memes.has(fav, m.f) ? "STAR_ON" : "STAR_OFF", x + w - 107, y + 8, 20, 20);
            if (out) g.button("Mandar", x + w - 74, y + 1, 74, 34, true, false, () -> mail(m));
        }
        if (l.isEmpty()) a.text(tab == 2 ? "Toque na estrela de um meme para guardar aqui." : tab == 3 ? "O que você mandar ou receber aparece aqui." : tab == 1 && words.isEmpty() ? "Toque em Buscar e escreva." : "", ox + lw / 2, y0 + 120, 14, Art.INK, 0, false, false);
        float by = y0 + h - 47;
        if (tab == 1) g.button(a.fit(words.isEmpty() ? "Escrever a busca" : "Busca: " + words, 14.5f, w - 170), x, by, w - 160, 34, false, false, this::ask);
        if (pages > 1) {
            g.button("<", x + w - 150, by, 44, 34, false, false, () -> page = Math.max(0, page - 1));
            a.text(page + 1 + " de " + pages, x + w - 75, by + 17, 13, Art.INK, 0, false, false);
            g.button(">", x + w - 44, by, 44, 34, false, false, () -> page = Math.min(pages - 1, page + 1));
        }

        a.paper(rx, y0, rw, h);
        g.button("Receber: " + (in ? "ligado" : "desligado"), px, y0 + 14, pw, 36, in, false, () -> answer(!in));
        a.text("Volume", px, y0 + 70, 14.5f, Art.INK, -1, false, false);
        a.text(volume + "%", px + pw / 2 + 24, y0 + 70, 14.5f, Art.INK, 0, false, false);
        g.button("-", px, y0 + 82, pw / 2 - 3, 34, false, true, () -> loud(-10));
        g.button("+", px + pw / 2 + 3, y0 + 82, pw / 2 - 3, 34, false, true, () -> loud(10));
        String say = own() ? line() : !warn.isEmpty() ? warn : out ? "" : "Mandar memes está desligado em Opções.";
        g.redo.text(say, px, y0 + 132, pw, 13, 0xff7a1f12);
        if (own()) g.button("Parar", px, y0 + 182, pw, 32, true, false, this::stop);
        g.redo.text("Sons do MyInstants, enviados por quem usa o site.", px, y0 + 226, pw, 11.5f, 0xcc2a1510);
        g.button("Abrir o site (sai da sala)", px, y0 + h - 47, pw, 34, false, false, () -> g.host.browse(Memes.SITE));
    }
    private void ask() { g.host.ask("Buscar meme", words, 60, s -> inbox.add(() -> { String q = Memes.norm(s); if (!q.isEmpty()) { words = q; got = NONE; look(q); } })); }
    private void loud(int d) { volume = Math.max(0, Math.min(100, volume + d)); g.host.save("memeVol", "" + volume); if (player != null) player.volume(volume / 100f * 0.8f); }
    private static List<Memes.Meme> without(List<Memes.Meme> l, String f) { List<Memes.Meme> o = new ArrayList<>(); for (Memes.Meme m : l) if (!m.f.equals(f)) o.add(m); return o; }
}
