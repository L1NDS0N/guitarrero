package br.guitarrero;

import android.graphics.Bitmap;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** Meus botões (#210): a tela da Oficina, as peças que caem no fim da partida e os botões pintados da esteira. Igual a web/js/botoes.js; as contas são de Oficina, e a pintura, de Atelie. */
final class ButtonsScreen {
    static final float UP_H = 690;
    private static final String KEY = "oficina";
    private static final String[] COLORS = {"Verde", "Vermelho", "Amarelo", "Azul", "Laranja", "Roxo"}, TABS = {"Estilos", "Selos", "Sorteios"};
    static final int[] RAR = {Art.INK, 0xff1c5a33, 0xff7a1f6d, 0xffa3290f};
    private static final int WAVE_MS = 480;
    private final Game g;
    private final Art a;
    final Oficina.Table table;
    final Oficina mine;
    final Atelie atelie;                                    // também pinta os pedais e amplificadores (DecorScreen)
    private final String[] made = new String[Oficina.LANES];      // o que já se pediu para pintar em cada pista
    private final Map<String, Bitmap> chips = new ConcurrentHashMap<>();
    private final Set<String> asked = new HashSet<>();
    private int lane, tab, page, waveOn = -1;
    private long waveAt;
    private boolean row;
    volatile boolean stuck;                                 // não deu para buscar o desenho
    private String said = "";
    final Map<String, float[]> where = new HashMap<>();     // o meio de cada peça da página de agora

    ButtonsScreen(Game g, Art a, Oficina.Table table) {
        this.g = g; this.a = a; this.table = table;
        mine = Oficina.read(g.host.load(KEY, ""), (int) System.nanoTime());
        atelie = new Atelie(g.host, g.lib.files);
        dress();
    }
    private Collection<String> got() { return g.person.prize.got; }
    void save() { g.host.save(KEY, mine.toString()); }
    /** As peças que vieram da conta. */
    void join(Collection<String> ids) { if (mine.join(table, ids)) { save(); dress(); } }

    /** Fim de partida: sorteia e devolve o que veio, uma linha cada. old e now: estrelas do recorde antes e agora. */
    List<String> finish(Prize.News news, int today, int old, int now, int best) {
        List<String> ids = new ArrayList<>();
        for (Prize.Mark m : news.got) ids.add(m.id);
        List<Oficina.Got> won = new ArrayList<>();
        for (String m : ids) if (!table.sure(m).isEmpty() && !mine.tem.contains(table.sure(m))) won.add(new Oficina.Got(table.sure(m), true));
        int n = mine.rolls(table, today, news.met.size(), Oficina.shine(old, now), best);
        for (int i = 0; i < n; i++) won.add(mine.draw(table, got()));
        if (n > 0) save();
        Collections.sort(won, (x, y) -> x.fresh != y.fresh ? x.fresh ? -1 : 1 : table.piece(y.id).rar - table.piece(x.id).rar);
        List<String> l = new ArrayList<>();
        for (Oficina.Got w : won) l.add(line(w));
        return l;
    }
    private String line(Oficina.Got w) { Oficina.Piece p = table.piece(w.id); return (p.style ? "Estilo " : p.id.startsWith("a.") ? "Adesivo " : "Selo ") + (w.fresh ? "novo: " : "repetido: ") + p.name + " (" + table.rarity[p.rar].toLowerCase(java.util.Locale.ROOT) + ")"; }

    /* ---------------------------------------------- a esteira */

    /** Pinta o que a pessoa usa e entrega à esteira. Enquanto não fica pronto, ou sem internet, aparece o botão do jogo. */
    void dress() {
        for (int i = Oficina.LANES - 1; i >= 0; i--) {
            final int l = i;
            String[] u = mine.worn(table, got(), l);
            final String want = u == null ? null : u[0] + "+" + u[1];
            synchronized (made) { if (want == null ? made[l] == null : want.equals(made[l])) continue; made[l] = want; }
            a.skin(l, null);
            if (want == null) continue;
            atelie.button(table.piece("s." + u[0]), table.piece("e." + u[1]), l, art -> {
                synchronized (made) {
                    if (!want.equals(made[l])) return;      // já trocou de novo
                    if (art == null) { made[l] = null; stuck = true; } else { a.skin(l, art); stuck = false; }
                }
            });
        }
    }

    /* ---------------------------------------------- tela */

    void open() { page = 0; said = ""; synchronized (asked) { asked.retainAll(chips.keySet()); } dress(); g.go(Game.Screen.BUTTONS); }
    void back() { g.person.open(LifeScreen.CUSTOM); }
    private void did() { save(); dress(); }
    private String name(int l) { String[] u = mine.worn(table, got(), l); return u == null ? "O botão do jogo" : table.piece("s." + u[0]).name + ", " + table.piece("e." + u[1]).name; }
    private void lines(String t, float x, float y, float w, float size, int max) { List<String> l = Intro.lines(a, t, size, w); for (int i = 0; i < Math.min(max, l.size()); i++) a.text(l.get(i), x, y + i * size * 1.25f, size, Art.INK, -1, false, false); }
    private float size(String t, float most, float w) { return Math.min(most, most * w / Math.max(1, a.width(t, most))); }

    void draw(float vw, long t) {
        boolean up = g.upright();
        float ox = Math.max(12, (vw - 780) / 2), full = vw - ox * 2, lw = up ? full : full * 0.47f, rx = up ? ox : ox + lw + 8, rw = up ? full : full - lw - 8, top = up ? 180 - UP_H / 2 : 0, y0 = top + 50, h = 302;
        a.text("Meus botões", ox + 6, top + 27, 28, Art.CREAM, -1, true, true);
        g.close(ox + full, top + 4, true, this::back);
        bench(ox, y0, lw, h, t);
        shelf(rx, up ? y0 + h + 8 : y0, rw, up ? UP_H - 50 - h - 14 : h, up);
    }
    /** Os quatro primeiros botões de agora, para a página da pessoa: no meio de uma faixa. */
    void sample(float x, float y, float w, float h) {
        float step = w / 4, pw = Math.min(step - 6, h / 0.75f), py = y + (h - pw * 0.75f) / 2;
        for (int l = 0; l < 4; l++) {
            Bitmap own = a.skins.get("GEM" + l);
            float px = x + l * step + (step - pw) / 2;
            if (own != null) a.image(own, px, py, pw, pw * 0.75f, 255); else a.spr("GEM" + l, px, py, pw, pw * 0.75f);
        }
    }
    private void bench(float x0, float y0, float lw, float h, final long t) {
        a.paper(x0, y0, lw, h);
        float x = x0 + 13, w = lw - 26, y = y0 + 12, cw = w / 3, ch = 79, pw = Math.min(cw - 10, 98);
        a.rect(x, y, w, ch * 2, 0xff4a2c1a);
        for (float k = x + 24; k < x + w; k += 24) a.rect(k, y, 1.5f, ch * 2, 0xff3a2013);
        for (int i = 0; i < Oficina.LANES; i++) {
            final int l = i;
            float cx = x + i % 3 * cw, cy = y + i / 3 * ch;
            if (l == lane) { a.rect(cx + 2, cy + 2, cw - 4, ch - 4, 0xfff4c04e); a.rect(cx + 4, cy + 4, cw - 8, ch - 8, 0xff5d3a20); }
            Bitmap own = a.skins.get("GEM" + l);
            float px = cx + (cw - pw) / 2, py = cy + (ch - pw * 0.75f) / 2;
            if (own != null) a.image(own, px, py, pw, pw * 0.75f, 255); else a.spr("GEM" + l, px, py, pw, pw * 0.75f);
            g.zone(cx, cy, cw, ch, () -> { lane = l; said = ""; waveOn = l; waveAt = System.nanoTime() / 1000000; });
        }
        if (waveOn >= 0 && !g.calm()) {                      // o acerto, no botão tocado
            long k = (System.nanoTime() / 1000000 - waveAt) * Pintor.WAVES / WAVE_MS;
            Bitmap wave = a.skins.get("WAVE" + waveOn);
            if (k >= Pintor.WAVES) waveOn = -1; else if (wave != null) a.frame(wave, (int) k, x + (waveOn % 3 + 0.5f) * cw - pw * 0.9f, y + (waveOn / 3 + 0.5f) * ch - pw * 0.5f, pw * 1.8f, pw, lit(waveOn));
        }
        y += ch * 2 + 14;
        boolean any = false;
        for (int l = 0; l < Oficina.LANES; l++) any |= mine.worn(table, got(), l) != null;
        lines(!said.isEmpty() ? said : stuck && any ? "Sem internet para buscar o desenho. Ele aparece quando a conexão voltar." : COLORS[lane] + ": " + name(lane) + ".", x, y, w, 13.5f, 2);
        y = y0 + h - 12 - 76;
        g.button("Estilo na fileira toda", x, y, w, 35, row, false, () -> row = !row);
        g.button("Botão do jogo", x, y + 41, w / 2 - 3, 35, false, false, () -> { mine.plain(lane); said = ""; did(); });
        g.button("Todos do jogo", x + w / 2 + 3, y + 41, w / 2 - 3, 35, false, false, () -> { mine.plain(-1); said = ""; did(); });
    }
    /** A onda deste botão é de luz, que se soma ao fogo; as outras têm traço escuro. */
    boolean lit(int l) { String[] u = mine.worn(table, got(), l); return u == null || table.piece("e." + u[1]).wave == 1; }

    private void shelf(float x0, float y0, float rw, float h, boolean up) {
        a.paper(x0, y0, rw, h);
        float x = x0 + 13, w = rw - 26, y = y0 + 12, room = h - 24 - 42 - 38;
        List<Oficina.Piece> list = new ArrayList<>(), lack = new ArrayList<>();
        int[] have = new int[2];
        for (int r = 0; r < 4; r++) for (Oficina.Piece p : table.all) {
            if (p.rar != r || p.id.startsWith("a.")) continue;       // os adesivos moram na pedaleira
            boolean in = mine.has(table, got(), p.id);
            if (in) have[p.style ? 0 : 1]++;
            if (p.style == (tab == 0)) (in ? list : lack).add(p);
        }
        g.group(new String[] {TABS[0] + ": " + have[0], TABS[1] + ": " + have[1], TABS[2]}, tab, x, y, w, 36, k -> { tab = k; page = 0; });
        y += 42;
        if (tab == 2) { luck(x, y, w); return; }
        list.addAll(lack);
        int cols = up ? 4 : 3, rows = 2, per = cols * rows;
        final int pages = (list.size() + per - 1) / per;
        page = Math.min(page, pages - 1);
        where.clear();
        float cw = w / cols, ch = room / rows, side = Math.min(cw - 14, ch - 38);
        String[] u = mine.worn(table, got(), lane);
        String seal = u != null ? u[0] : table.home("s.");
        for (int k = 0; k < per && page * per + k < list.size(); k++) {
            final Oficina.Piece p = list.get(page * per + k);
            final boolean in = mine.has(table, got(), p.id);
            float cx = x + k % cols * cw, cy = y + k / cols * ch, ix = cx + (cw - side) / 2;
            boolean on = u != null && u[p.style ? 1 : 0].equals(p.key);
            if (on) { a.rect(cx + 1, cy, cw - 2, ch - 3, Art.RED); a.rect(cx + 3, cy + 2, cw - 6, ch - 7, 0xfff3deab); }
            Bitmap i = chip(p, seal);
            if (i != null) a.image(i, ix, cy + 5, side, side, in ? 255 : 70); else a.rect(ix, cy + 5, side, side, 0x302a1510);
            int many = mine.many(p.id);
            a.text(p.name, cx + cw / 2, cy + side + 14, size(p.name, 13.5f, cw - 6), in ? Art.INK : 0x992a1510, 0, false, false);
            a.text(table.rarity[p.rar] + (many > 1 ? " x" + many : ""), cx + cw / 2, cy + side + 26, 11, in ? RAR[p.rar] : 0x992a1510, 0, false, false);
            where.put(p.name, new float[] {cx + cw / 2, cy + ch / 2, 0});
            g.zone(cx, cy, cw, ch - 2, () -> {
                if (!in) { String by = by(p.id); said = p.name + ": vem " + (by == null ? "num sorteio." : "com a conquista " + g.person.table.mark(by).name + ", ou num sorteio."); return; }
                mine.put(table, got(), lane, p.style ? null : p.key, p.style ? p.key : null, row && p.style); said = ""; did();
            });
        }
        float py = y0 + h - 12 - 34;
        g.button("<", x, py, 56, 34, false, true, () -> page = (page + pages - 1) % pages);
        a.text(page + 1 + " de " + pages, x + w / 2, py + 17, 14, Art.INK, 0, false, false);
        g.button(">", x + w - 56, py, 56, 34, false, true, () -> page = (page + 1) % pages);
    }
    /** A conquista que dá esta peça; null: só sorteio. */
    String by(String id) { for (Prize.Mark m : g.person.table.marks) if (table.sure(m.id).equals(id)) return m.id; return null; }
    Bitmap chip(Oficina.Piece p, String seal) {
        final String key = p.style ? p.id + "/" + seal : p.id;
        Bitmap b = chips.get(key);
        if (b != null) return b;
        synchronized (asked) { if (!asked.add(key)) return null; }
        if (chips.size() > 60) { chips.clear(); synchronized (asked) { asked.clear(); asked.add(key); } }
        atelie.chip(key, p.style ? table.piece("s." + seal) : p, p.style ? p : null, art -> { if (art != null) chips.putAll(art); else stuck = true; });
        return null;
    }
    private void luck(float x, float y, float w) {
        lines("Metas do dia, estrelas novas e sequências longas soltam um sorteio. As conquistas difíceis dão uma peça certa.", x, y + 4, w, 12.5f, 3);
        y += 52;
        for (int i = 0; i < 4; i++, y += 41) {
            final int r = i;
            int all = 0, in = 0, n = mine.spare(table, r);
            for (Oficina.Piece p : table.all) if (p.rar == r) { all++; if (mine.has(table, got(), p.id)) in++; }
            a.rect(x, y, w, 38, 0x1a2a1510);
            a.text(table.rarity[r], x + 8, y + 12, 15, RAR[r], -1, false, false);
            a.text(table.odds[r] + " em cada 100. Você tem " + in + " de " + all, x + 8, y + 28, 11.5f, Art.INK, -1, false, false);
            a.text(n + (n == 1 ? " repetida" : " repetidas"), x + w - 84, y + 12, 11.5f, Art.INK, 1, false, false);
            if (n >= table.fuse) g.button("Juntar " + table.fuse, x + w - 78, y + 2, 76, 34, true, false, () -> { Oficina.Got o = mine.melt(table, got(), r); if (o != null) said = line(o) + "."; did(); });
        }
        a.text(a.fit("Depois de " + (table.safe - 1) + " sorteios sem uma rara, a próxima é garantida.", 11.5f, w), x, y + 7, 11.5f, Art.INK, -1, false, false);
    }
}
