package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/** Tela Avisos, em Opções (#172): o que avisar com o jogo fechado, a que horas, e o desafio de hoje. O plano dos próximos dias é refeito sempre que algo muda; as contas estão em Notice. */
final class BellScreen {
    static final float UP_H = 500;
    private static final String DARE = "desafio", KEY = "aviso", WEEK = "tornei";
    private static final String[][] ROW = {
        {"Torneio", "Abriu, falta um dia, e o resultado se você jogou."},
        {"Desafio diário", "Uma música sua, com uma meta."},
        {"Prática diária", "Um lembrete, com os seus dias seguidos."},
        {"Recorde da turma", "Alguém da sala passou você numa música."}};
    private final Game g;
    private final Art a;
    private Notice.Set set;

    BellScreen(Game g, Art a) { this.g = g; this.a = a; set = new Notice.Set(g.host.load(KEY, Notice.BASE)); }

    void open() { today(); g.go(Game.Screen.BELLS); }
    void back() { g.go(Game.Screen.OPTIONS); }
    boolean any() { return set.any(); }
    /** Espaço e limpeza: como no começo. */
    void reset() { g.host.drop(java.util.Collections.singleton(KEY)); set = new Notice.Set(Notice.BASE); plan(); }

    /* ---------------------------------------------- o plano */

    private Notice.Now now() {
        Notice.Now n = new Notice.Now();
        n.at = System.currentTimeMillis(); n.set = set; n.cups = g.cups != null; n.diff = g.diffNow(); n.level = g.lib.difficulties;
        for (long[] d : g.person.life.days) n.played.add((int) d[0]);
        n.fired = (int) num(Notice.FIRED); n.joined = num(WEEK); n.dare = saved(); n.crew = json(Notice.PASSED);
        List<Library.Song> all = new ArrayList<>();
        for (Library.Song s : g.lib.songs) if (s.root != null && s.notes[n.diff] > 0) all.add(s);
        if (all.isEmpty()) for (Library.Song s : g.lib.songs) if (s.notes[n.diff] > 0) all.add(s);       // sem música própria, a da casa
        java.util.Collections.sort(all, (x, y) -> x.id.compareTo(y.id));
        for (Library.Song s : all) n.songs.add(new Notice.Tune(s.id, s.title, g.records.pct(s, n.diff, g.lanesNow())));
        return n;
    }
    private long num(String k) { try { return Long.parseLong(g.host.load(k, "0")); } catch (NumberFormatException e) { return 0; } }
    private JSONObject json(String k) { try { return new JSONObject(g.host.load(k, "")); } catch (JSONException e) { return null; } }
    private Notice.Dare saved() { Notice.Dare d = Notice.Dare.read(json(DARE)); return d != null && g.song(d.id) == null ? null : d; }
    private void save(Notice.Dare d) { try { g.host.save(DARE, d.json().toString()); } catch (JSONException e) { throw new IllegalStateException(e); } }

    /** Refaz os avisos dos próximos dias e marca a hora do primeiro. */
    void plan() {
        Notice.Now n = now();
        List<Notice.Ring> l = Notice.plan(n);
        String text = Notice.text(l);
        if (!text.equals(g.host.load(Notice.PLAN, ""))) g.host.save(Notice.PLAN, text);
        g.host.ring(Notice.next(l, n.at));
    }
    /** O desafio de hoje: o que o aviso prometeu, ou um novo. Uma vez mostrado, não muda até amanhã. */
    Notice.Dare today() {
        int day = Life.today();
        Notice.Dare d = saved();
        if (d != null && d.day == day) return d;            // pedido a cada quadro da tela
        Notice.Now n = now();
        d = null;
        for (Notice.Ring r : Notice.read(g.host.load(Notice.PLAN, ""))) if (r.day == day && r.dare != null && g.song(r.dare.id) != null) d = r.dare;
        if (d == null) d = Notice.dare(day, n.diff, n.songs);
        if (d != null) save(d);
        return d;
    }
    /** Fim de uma partida da própria pessoa: vale para o desafio? */
    void played(Library.Song s, Rules r) {
        Notice.Dare d = saved();
        if (d != null && d.day == Life.today() && !d.done && !r.failed() && d.id.equals(s.id) && r.diff >= d.diff && r.pct() >= d.goal) { d.done = true; save(d); g.host.log("DESAFIO cumprido"); }
        plan();
    }
    /** Uma tentativa no torneio: aí o resultado interessa. */
    void joined() { g.host.save(WEEK, "" + Notice.week(System.currentTimeMillis())); }
    void passed(String name, String title, long score, long mine) {
        try { g.host.save(Notice.PASSED, new JSONObject().put("name", name).put("title", title).put("score", score).put("mine", mine).put("day", Life.today()).toString()); } catch (JSONException e) { throw new IllegalStateException(e); }
        plan();
    }

    /* ---------------------------------------------- tela */

    private void change(Runnable r) { r.run(); g.host.save(KEY, set.toString()); plan(); }
    private void lines(String t, float x, float y, float w, float size) { for (String s : Intro.lines(a, t, size, w)) { a.text(s, x, y, size, Art.INK, -1, false, false); y += size * 1.3f; } }
    void draw(float vw) {
        boolean up = g.upright();
        float ox = Math.max(12, (vw - 720) / 2), full = vw - ox * 2, lw = up ? full : full * 0.58f, rx = up ? ox : ox + lw + 10, rw = up ? full : full - lw - 10, top = up ? -70 : 0, y0 = top + 54, h = up ? 262 : 298, y1 = up ? y0 + h + 10 : y0, h1 = up ? 168 : h;
        a.text("Avisos", ox + 6, top + 28, 28, Art.CREAM, -1, true, true);
        g.button("Voltar", ox + full - 110, top + 11, 110, 34, false, false, this::back);
        a.paper(ox, y0, lw, h);
        float x = ox + 16, w = lw - 32;
        for (int i = 0; i < 4; i++) {
            final int k = i;
            float y = y0 + 16 + i * 46;
            a.text(ROW[i][0], x, y + 11, 18, Art.INK, -1, false, false);
            a.text(ROW[i][1], x, y + 30, Math.min(12.5f, 12.5f * (w - 92) / a.width(ROW[i][1], 12.5f)), 0xcc2a1510, -1, false, false);
            g.button(set.on[i] ? "Ligado" : "Desligado", x + w - 84, y + 2, 84, 34, set.on[i], false, () -> { change(() -> set.on[k] = !set.on[k]); if (set.on[k]) g.host.askTell(); });
        }
        float y = y0 + 206;
        a.text("A que horas", x, y + 16, 18, Art.INK, -1, false, false);
        g.button("-", x + w - 168, y, 44, 34, false, true, () -> change(() -> set.hour = Math.max(Notice.FROM, set.hour - 1)));
        a.text(set.hour + "h", x + w - 84, y + 17, 20, Art.RED, 0, false, false);
        g.button("+", x + w - 44, y, 44, 34, false, true, () -> change(() -> set.hour = Math.min(Notice.TO, set.hour + 1)));
        if (!up) lines("No máximo um por dia, e nenhum se você já tocou no dia.", x, y + 60, w, 13);

        a.paper(rx, y1, rw, h1);
        float px = rx + 16, pw = rw - 32;
        if (!g.host.mayTell()) {
            a.text("Falta a licença", px, y1 + 28, 20, Art.RED, -1, true, false);
            lines("O Android não deixa o jogo avisar. Libere as notificações do Guitarrêro.", px, y1 + 58, pw, 15);
            g.button("Liberar", px, y1 + h1 - 54, pw, 40, true, false, g.host::askTell);
            return;
        }
        Notice.Dare d = today();
        a.text("Desafio de hoje", px, y1 + 28, 20, Art.RED, -1, true, false);
        if (d == null) { lines("Traga uma música sua para ter um desafio por dia.", px, y1 + 58, pw, 15); return; }
        a.text(a.fit(d.title, 18, pw), px, y1 + 58, 18, Art.INK, -1, false, false);
        lines(d.done ? "Cumprido! Amanhã tem outro." : d.text(g.lib.difficulties), px, y1 + 82, pw, 15);
        if (!d.done) g.button("Tocar", px, y1 + h1 - 54, pw, 40, true, false, () -> g.play(d));
    }
}
