package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/** A tela da campanha (#167): escolher as músicas, ver o caminho e tocar a próxima. Igual a web/js/campanhaview.js; as contas são de Campanha.
 *  Segue os menus novos (#192): papel para a informação, as músicas no escuro, um botão principal só. Fica em "campanha", e as vencidas também na conta. */
final class CampanhaScreen {
    static final float UP_W = 372, UP_H = 640;
    private static final float ROW = 49, STEP = 55;
    private static final int DARK = 0xe00d0a16, HOT = 0xffbe2a16, DIM = 0xffb3a588, GOLD = 0xffffa040;
    final Campanha data;
    private final Game g;
    private final Art a;
    private String sel = "";
    private boolean picking, aim;                           // escolhendo as músicas; levar o foco ao principal e a escolhida para a vista
    private float scroll, view;

    CampanhaScreen(Game g, Art a) { this.g = g; this.a = a; data = Campanha.read(g.host.load("campanha", "")); }
    private void store() { g.host.save("campanha", data.text()); }
    /** Vencida em outro aparelho da mesma conta: vale aqui também. A chave "causo" é da história. */
    void join(JSONObject car) {
        if (car == null) return;
        JSONObject mine = new JSONObject();
        try { for (String k : Pack.keys(car)) if (k.startsWith("meu-")) mine.put(k, car.get(k)); } catch (JSONException e) { throw new IllegalStateException(e); }
        String was = data.text();
        data.join(mine);
        if (!data.text().equals(was)) store();
    }
    void win(String id, int stars) { data.win(id, stars); store(); }

    /** Só as da pessoa, e só as que têm notas em toda dificuldade: a campanha nunca para numa vazia. */
    private List<Library.Song> here() {
        List<Library.Song> l = new ArrayList<>();
        for (Library.Song s : g.lib.songs) if (g.lib.mine(s) && s.notes[0] > 0 && s.notes[1] > 0 && s.notes[2] > 0 && s.notes[3] > 0) l.add(s);
        return l;
    }
    private static List<String> ids(List<Library.Song> l) { List<String> k = new ArrayList<>(); for (Library.Song s : l) k.add(s.id); return k; }
    List<String> list() { return data.list(ids(here())); }
    /** Onde ela está: a primeira ainda não vencida; o tamanho da lista, se acabou. */
    int at() { return data.at(list()); }
    boolean done() { return at() == list().size(); }
    /** A que vem depois, se já abriu. */
    Library.Song after(String id) { String k = data.after(list(), id); return k == null ? null : g.song(k); }

    /** Ao chegar, do menu ou de uma partida: escolhida, a próxima. */
    void open() { picking = false; sel = ""; aim = true; g.go(Game.Screen.CAMPAIGN); }
    void back() { if (picking && list().size() >= Campanha.MIN) { picking = false; aim = true; } else g.toMenu(); }
    void drag(float dy) { scroll -= dy; }

    void draw(float vw) {
        final List<Library.Song> mine = here(), all;
        final List<String> l = data.list(ids(mine));
        if (l.size() < Campanha.MIN) picking = true;
        if (picking) all = mine; else { all = new ArrayList<>(); for (String k : l) all.add(g.song(k)); }
        if (!picking && !data.open(l, l.indexOf(sel))) sel = l.get(Math.min(data.at(l), l.size() - 1) % l.size());
        if (!picking && aim && data.at(l) == l.size()) sel = l.get(0);
        boolean up = g.upright();
        float top = up ? -g.lift() + 9 : 9, end = up ? 360 + g.lift() - 9 : 351, w = up ? Math.min(vw - 20, 520) : Math.min(vw - 20, 770), x = (vw - w) / 2;
        float th = up ? 44 : 42;                             // em pé a folha é menor: o alvo do dedo precisa de mais
        float py = top + (up ? 2 * th + 15 : 51), pw = up ? w : 236, px = x + w - pw, ph = up ? picking ? 176 : 216 : end - py, lx = x, ly = up ? py + ph + 9 : py, lw = up ? w : w - 250;
        view = end - ly;
        a.rect(0, up ? -g.lift() : 0, vw, up ? 360 + 2 * g.lift() : 360, 0x8005040c);
        rows(all, l, lx, ly, lw);
        // em cima
        g.button("Voltar", x, top, 74, th, false, false, this::back);
        a.text("Campanha", x + 88, top + 21, 27, GOLD, -1, true, true);
        String other = picking ? "Pôr música" : "Mudar as músicas";
        float ow = up ? w : picking ? 100 : 144;
        g.button(other, up ? x : x + w - ow, up ? top + th + 7 : top, ow, th, false, false, picking ? (Runnable) () -> g.studio(false) : () -> { picking = true; scroll = 0; g.focus = -1; });
        // o papel
        a.paper(px, py, pw, ph);
        float ix = px + 16, iw = pw - 32, y = py + 28;
        if (picking) {
            boolean ok = l.size() >= Campanha.MIN;
            y = title("Escolha " + Campanha.MIN + " músicas suas ou mais", ix, y, iw);
            a.text(Campanha.need(l), ix, y, 18, 0xff96221a, -1, false, false);
            y += 24;
            for (String s : Intro.lines(a, all.isEmpty() ? "Aqui entram as músicas que você põe em Minhas Músicas." : "A ordem em que você marca é a ordem da campanha.", 15, iw)) { a.text(s, ix, y, 15, Art.INK, -1, false, false); y += 18; }
            float by = py + ph - 66;
            if (ok) g.button("Pronto", ix, by, iw, 50, true, true, () -> { picking = false; aim = true; });
            else { a.rect(ix - 1.5f, by - 1.5f, iw + 3, 53, 0xff544634); a.rect(ix, by, iw, 50, 0xffc4b69a); a.text("Pronto", ix + iw / 2, by + 25, 21, 0xff544634, 0, true, false); }
        } else {
            final Library.Song now = g.song(sel);
            y = title(data.far(l), ix, y, iw);
            List<String> name = Intro.lines(a, now.title, 18, iw);
            for (int i = 0; i < Math.min(2, name.size()); i++) { a.text(a.fit(i == 1 && name.size() > 2 ? name.get(1) + "..." : name.get(i), 18, iw), ix, y, 18, Art.INK, -1, false, false); y += 21; }
            float cw = iw / 4, dy = py + ph - 72 - th;
            for (int d = 0; d < 4; d++) { final int k = d; g.button(g.lib.difficulties[d], ix + d * cw, dy, cw, th, d == g.hard(), false, () -> g.level(k)); }
            g.button("Tocar", ix, py + ph - 66, iw, 50, true, true, () -> g.tour(now));
        }
        if (aim) { aim = false; if (g.padInUse()) g.focus = g.places().size() - 1; }
    }
    private float title(String s, float x, float y, float w) {
        String[] t = a.wrap(s, 22, w);
        float size = a.shrink(t, 22, w);
        for (String k : t) { a.text(k, x, y, size, Art.RED, -1, true, false); y += 23; }
        return y + 3;
    }
    /** As músicas, uma por linha: as escolhidas com o número delas, ou o caminho com as estrelas. */
    private void rows(List<Library.Song> all, List<String> l, float x, float y, float w) {
        if (all.isEmpty()) { a.text("Nenhuma música sua ainda.", x + w / 2, y + Math.min(view / 2, 60), 17, Art.CREAM, 0, false, true); return; }
        float tall = all.size() * STEP - (STEP - ROW);
        int first = g.places().size(), at = g.padInUse() && g.focus >= first && g.focus < first + all.size() ? g.focus - first : aim && !picking ? l.indexOf(sel) : -1;
        if (at >= 0) scroll = Math.max((at + 1) * STEP - view, Math.min(scroll, at * STEP));
        scroll = Math.max(0, Math.min(scroll, tall - view));
        a.c.save();
        a.c.clipRect(x - 3, y - 3, x + w + 3, y + view + 3);
        for (int i = 0; i < all.size(); i++) {
            final Library.Song s = all.get(i);
            final int k = l.indexOf(s.id);
            Integer stars = data.won.get(s.id);
            boolean can = picking || data.open(l, i), on = picking ? k >= 0 : s.id.equals(sel);
            float ry = y + i * STEP - scroll, from = Math.max(y, ry), to = Math.min(y + view, ry + ROW);
            boolean f = g.spot(x, from, w, to - from, () -> { if (picking) { data.toggle(s.id); store(); } else if (can) sel = s.id; });
            if (to <= from) continue;
            if (f) a.round(x - 3, ry - 3, w + 6, ROW + 6, 8, 0xff5b9bff);
            a.round(x, ry, w, ROW, 6, on ? HOT : DARK);
            int ink = can ? Art.CREAM : DIM;
            a.ring(x + 26, ry + ROW / 2, 13.5f, 2, ink);
            if (!picking || k >= 0) a.text("" + (picking ? k + 1 : i + 1), x + 26, ry + ROW / 2, 15, ink, 0, false, false);
            String side = picking ? "" : can ? "Agora" : "Fechada";
            float room = w - 52 - 12;
            if (!picking && stars != null) { for (int j = 0; j < 5; j++) a.spr(j < stars ? "STAR_ON" : "STAR_OFF", x + w - 92 + j * 16, ry + ROW / 2 - 8, 16, 16); room -= 90; }
            else if (!side.isEmpty()) { a.text(side, x + w - 12, ry + ROW / 2, 15, ink, 1, false, false); room -= a.width(side, 15) + 10; }
            a.text(a.fit(s.title, 17, room), x + 52, ry + 16, 17, ink, -1, false, false);
            a.text(a.fit(s.artist.isEmpty() ? "Sem artista" : s.artist, 13, room), x + 52, ry + 35, 13, on ? Art.CREAM : DIM, -1, false, false);
        }
        a.c.restore();
        if (tall > view) a.rect(x + w + 3, y + scroll / tall * view, 3, view * view / tall, HOT);
    }
}
