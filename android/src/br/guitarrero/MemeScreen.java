package br.guitarrero;

import java.util.ArrayList;
import java.util.List;

/** Tela dos memes, com as mesmas abas de web/js/memes.js, e o que aparece deles na sala e na partida. */
final class MemeScreen {
    private static final String[] TABS = {"Em alta", "Buscar", "Favoritos", "Recentes", "Ajustes"};
    private final Game g;
    private final Art a;
    private final Memes m;
    int tab;
    private int page;
    private Game.Screen from;
    /** Onde tocar durante a música; quem lê é a linha dos toques. */
    private static final class Hit { float x, y, w, h; Runnable go; }
    private volatile List<Hit> hits = new ArrayList<>();
    private List<Hit> next;

    MemeScreen(Game g, Art a, Memes m) { this.g = g; this.a = a; this.m = m; }

    void open(int tab) { from = g.screen; g.go(Game.Screen.MEMES); m.note = ""; tab(tab); }
    private void tab(int i) { tab = i; page = 0; m.note = m.now == null ? "" : "Tocando: " + m.now[1]; if (i == 0 && m.hot.isEmpty()) m.search(""); }
    void back() { if (m.how.equals("me")) m.stop(); g.go(from); }

    void draw(float vw) {
        float w = 540, x = vw / 2 - w / 2, y = g.card(572, 348, "");
        for (int i = 0; i < 5; i++) { final int k = i; g.button(TABS[i], x + i * 109, y + 14, 104, 38, tab == i, false, () -> tab(k)); }
        float top = y + 62;
        if (tab == 4) settings(x, top, w);
        else {
            List<String[]> l = tab == 0 ? m.hot : tab == 1 ? m.found : tab == 2 ? m.fav : m.last;
            int rows = 5;
            if (tab == 1) { g.button(m.query.isEmpty() ? "Toque para escrever o nome do meme" : a.fit("Buscar: " + m.query, 14.5f, w - 20), x, top, w, 38, false, false,
                () -> g.host.ask("Nome do meme", m.query, Memes.QUERY, s -> m.todo.add(() -> { if (!Memes.title(s, Memes.QUERY).isEmpty()) { page = 0; m.search(s); } }))); top += 44; rows = 4; }
            int pages = Math.max(1, (l.size() + rows - 1) / rows);
            page = Math.min(page, pages - 1);
            if (l.isEmpty() && tab > 1) a.text(tab == 2 ? "Toque na estrela de um meme para guardar aqui." : "O que você mandar e receber aparece aqui.", vw / 2, top + 60, 14, Art.INK, 0, false, false);
            for (int i = 0; i < rows && page * rows + i < l.size(); i++) row(l.get(page * rows + i), x, top + i * 45, w);
            if (pages > 1) {
                final int n = pages;
                g.button("<", x, y + 294, 44, 40, false, false, () -> page = (page + n - 1) % n);
                g.button(">", x + 92, y + 294, 44, 40, false, false, () -> page = (page + 1) % n);
                a.text((page + 1) + "/" + pages, x + 68, y + 314, 13, Art.INK, 0, false, false);
            }
        }
        List<String> note = lines(m.note, 12.5f, m.now == null ? 270 : 180);
        for (int i = 0; i < Math.min(3, note.size()); i++) a.text(note.get(i), x + 144, y + 314 + (i - (Math.min(3, note.size()) - 1) / 2f) * 15, 12.5f, 0xff7a1f12, -1, false, false);
        if (m.now != null) g.button("Parar", x + 334, y + 294, 80, 40, false, false, m::stop);
        g.button("Pronto", x + 424, y + 294, 116, 40, true, true, this::back);
    }
    private void row(String[] q, float x, float y, float w) {
        star(q, x, y, 44, 40, true);
        float right = m.send ? 84 : 0;
        a.text(a.fit(q[1], 15, w - 146 - right), x + 54, y + 20, 15, Art.INK, -1, false, false);
        g.button("Ouvir", x + w - 74 - right, y, 74, 40, false, false, () -> { m.play(q, "me"); m.note = "Tocando: " + q[1]; });
        if (m.send) g.button("Mandar", x + w - 78, y, 78, 40, false, false, () -> m.post(q));
        a.rect(x, y + 42, w, 0.8f, 0x552a1510);
    }
    private void star(String[] q, float x, float y, float w, float h, boolean ui) {
        boolean on = Memes.find(m.fav, q) >= 0;
        if (ui) g.button(null, x, y, w, h, false, false, () -> m.star(q));
        a.spr(on ? "STAR_ON" : "STAR_OFF", x + w / 2 - 11, y + h / 2 - 11, 22, 22);
    }
    private void settings(float x, float y, float w) {
        g.flip("Mandar memes", "O botão na sala e na partida", m.send, x, y, w, () -> { m.send = !m.send; m.store(); });
        g.flip("Receber memes", m.get == null ? "Vai perguntar quando chegar o primeiro" : "Desligado, nada é pedido ao site quando chega um", m.get == Boolean.TRUE, x, y + 48, w, m::flip);
        a.text("Volume dos memes", x + 9, y + 116, 16, Art.INK, -1, false, false);
        g.button("-", x + 230, y + 98, 48, 38, false, true, () -> volume(-10));
        a.text(m.vol + "%", x + 334, y + 117, 16, Art.INK, 0, false, false);
        g.button("+", x + 390, y + 98, 48, 38, false, true, () -> volume(10));
        List<String> l = lines("O som vem do site MyInstants, que vê o endereço da internet de quem ouve. Quem envia os áudios para lá é o público.", 13, w - 18);
        for (int i = 0; i < l.size(); i++) a.text(l.get(i), x + 9, y + 160 + i * 17, 13, 0xcc2a1510, -1, false, false);
    }
    private void volume(int d) { m.vol = Math.max(0, Math.min(100, m.vol + d)); m.store(); if (m.now != null) m.play(m.now, m.how); }

    private List<String> lines(String s, float size, float w) {
        List<String> l = new ArrayList<>();
        String now = "";
        for (String p : s.split(" ")) {
            if (!now.isEmpty() && a.width(now + " " + p, size) > w) { l.add(now); now = ""; }
            now = a.fit(now.isEmpty() ? p : now + " " + p, size, w);
        }
        if (!now.isEmpty()) l.add(now);
        return l;
    }

    /** Aviso por cima das outras telas. A pergunta espera a resposta. */
    void banner(float vw) {
        bw = 0;
        if (m.told == null || g.screen == Game.Screen.MEMES && !m.ask) return;
        float w = m.ask ? 560 : 500, x = vw / 2 - w / 2, y = 5;
        List<String> l = lines(m.told, 14, m.about == null ? w - 24 : w - 168);
        int n = Math.min(m.ask ? 4 : 2, l.size());
        float h = m.ask ? 24 + n * 18 + 46 : Math.max(48, 14 + n * 18);
        bx = x; bw = w; bh = y + h;
        a.rect(x - 1.5f, y - 1.5f, w + 3, h + 3, Art.RED); a.rect(x, y, w, h, 0xf5180c0a);
        for (int i = 0; i < n; i++) a.text(l.get(i), x + 12, m.ask ? y + 18 + i * 18 : y + h / 2 + (i - (n - 1) / 2f) * 18, 14, Art.CREAM, -1, false, false);
        if (m.ask) {
            g.button("Receber", x + 10, y + h - 48, w / 2 - 15, 40, true, true, () -> m.answer(true));
            g.button("Não quero", x + w / 2 + 5, y + h - 48, w / 2 - 15, 40, false, false, () -> m.answer(false));
        } else if (m.about != null) {
            String[] q = m.about;
            star(q, x + w - 140, y + h / 2 - 20, 46, 40, true);
            boolean on = m.now != null && m.now[0].equals(q[0]);
            if (on) g.button("Parar", x + w - 86, y + h / 2 - 20, 78, 40, false, false, m::stop);
            else if (!g.talk.mute) g.button("Ouvir", x + w - 86, y + h / 2 - 20, 78, 40, false, false, () -> m.play(q, "me"));
        }
    }

    private float bx, bw, bh;
    /** O aviso cobre o que está embaixo dele. */
    boolean over(float x, float y) { return x >= bx && x < bx + bw && y < bh; }

    /* ---------------------------------------------- na partida: no vão à esquerda, debaixo da outra pessoa e longe dos botões */

    private static final float BX = 98, BY = 112;
    void play(float vw) {
        next = new ArrayList<>();
        if (m.shown()) {
            a.circle(BX, BY, 21, m.quick.isEmpty() ? 0x99140806 : 0xcc3c7828);
            a.text("Meme", BX, BY, 13, Art.CREAM, 0, false, false);
            hit(BX - 24, BY - 24, 48, 48, () -> { if (m.quick.isEmpty()) m.press(0); else m.shut(); });
        }
        float x = 126, w = Math.min(150, vw / 2 - 218);
        for (int i = 0; i < m.quick.size(); i++) {
            float y = 92 + i * 35;
            final int k = i + 1;
            a.rect(x, y, w, 33, i == m.pick ? 0xeaa32a16 : 0xe6f3deab);
            a.text(a.fit(k + "  " + m.quick.get(i)[1], 13, w - 12), x + 7, y + 16.5f, 13, i == m.pick ? Art.CREAM : Art.INK, -1, false, false);
            hit(x, y, w, 35, () -> m.press(k));
        }
        if (m.told != null && m.quick.isEmpty()) {
            w = Math.min(170, vw / 2 - 200);
            List<String> l = lines(m.told, 12.5f, w - 12);
            int n = Math.min(2, l.size());
            boolean bar = m.about != null;
            a.rect(x, 92, w, 8 + n * 15 + (bar ? 34 : 0), 0xb3180c0a);
            for (int i = 0; i < n; i++) a.text(n == 2 && i == 1 && l.size() > 2 ? a.fit(l.get(1) + " " + l.get(2), 12.5f, w - 12) : l.get(i), x + 6, 104 + i * 15, 12.5f, Art.CREAM, -1, false, false);
            if (bar) {
                String[] q = m.about;
                float y = 98 + n * 15;
                a.rect(x + 5, y, 44, 30, 0xe6f3deab); star(q, x + 5, y, 44, 30, false); hit(x, y - 2, 52, 36, () -> m.star(q));
                if (m.now != null && m.now[0].equals(q[0])) { a.rect(x + 54, y, 60, 30, 0xe6f3deab); a.text("Parar", x + 84, y + 15, 13, Art.INK, 0, false, false); hit(x + 52, y - 2, 64, 36, m::stop); }
            }
        }
        hits = next;
    }
    private void hit(float x, float y, float w, float h, Runnable go) { Hit b = new Hit(); b.x = x; b.y = y; b.w = w; b.h = h; b.go = go; next.add(b); }
    /** Toque durante a música; o que pegou aqui não vale como nota nem Star Power. */
    boolean touch(float x, float y) {
        for (Hit b : hits) if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) { m.todo.add(b.go); return true; }
        return false;
    }
    void clear() { if (!hits.isEmpty()) hits = new ArrayList<>(); }
}
