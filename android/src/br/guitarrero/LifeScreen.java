package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** O resumo da partida e a página da pessoa: números, treino, conquistas, estante e adornos do rosto. As contas estão em Life e Prize; aqui é só a tela
 *  e onde se guarda. Fica em "life", "prize" e "last". Igual a web/js/vida.js.
 *  Na conta (#97) vão as conquistas, e com elas os adornos; números, histórico e estante são de cada aparelho. */
final class LifeScreen {
    private static final String[] TABS = {"Jornada", "Treino", "Conquistas", "Estante", "Rosto", "Personalizar"};
    static final int CUSTOM = 5;                            // a aba de personalizar
    private static final String[][] TOOLS = {               // o que se personaliza: a tela, o nome e o que é. Igual a web/js/vida.js
        {"pedaleira", "Pedaleira", "Pedais e amplificadores, o som das suas notas longas. Monte, ouça e enfeite."},
        {"botoes", "Meus botões", "Os bichos e os estilos dos botões da esteira. Você ganha as peças jogando."}};
    private static final int[] RGB = {0xff28e650, 0xffff3232, 0xffffdc28, 0xff3c82ff, 0xffff911e, 0xffba46ff};
    private static final int SOFT = 0xcc2a1510, DIM = 0x332a1510, GOOD = 0xff2f7d32;
    static final float W = 600, UP_W = 428;          // largura da folha: deitada, em pé (uma coluna embaixo da outra)
    static final float UP_H = 634, PAGE_H = UP_H + 36;      // a folha em pé: o resumo da partida; a página, com as abas em duas fileiras
    private float in = W - 32;
    private final Game g;
    private final Art a;
    final Prize.Table table;
    final Life life;
    final Prize prize;
    final List<Life.Past> last;
    int tab;
    private int page, shown = -1;                           // página das conquistas; peça escolhida na estante ou no rosto
    private Life.Sum sum;
    private Prize.News news;
    private int mean, lanes;

    /** Os nomes de conquistas de outra pessoa, na ordem da página. */
    List<String> names(org.json.JSONArray ids) { List<String> l = new ArrayList<>(); String all = "" + ids; for (Prize.Mark m : table.marks) if (all.contains("\"" + m.id + "\"")) l.add(m.name); return l; }
    LifeScreen(Game g, Art a, Prize.Table table) {
        this.g = g; this.a = a; this.table = a.life = table;
        life = Life.read(g.host.load("life", "")); prize = Prize.read(g.host.load("prize", "")); last = Life.past(g.host.load("last", ""));
    }
    /** Conquistas de outro aparelho da mesma conta: valem aqui também, sem fragmentos, que ficam com quem ganhou. */
    void join(JSONObject got) {
        boolean any = false;
        for (Prize.Mark m : table.marks) if (got != null && got.has(m.id) && !prize.got.contains(m.id)) any = prize.got.add(m.id);
        if (any) g.host.save("prize", prize.toString());
    }
    private static String num(long n) { return String.format(Locale.GERMANY, "%,d", n); }
    private static String clock(long ms) { return ms / 60000 + ":" + (ms / 1000 % 60 < 10 ? "0" : "") + ms / 1000 % 60; }
    private static String span(long ms) { long m = ms / 60000; return m < 60 ? m + " min" : m / 60 + " h " + m % 60 + " min"; }
    private static String ago(int d) { return d <= 0 ? "hoje" : d == 1 ? "ontem" : "há " + d + " dias"; }

    JSONArray worn() { return prize.wear.isEmpty() ? null : new JSONArray(prize.wear); }       // para a sala: só as chaves
    void badge(float x, float y, float w) {                 // no menu: quem está jogando
        g.button(null, x, y, w, 46, false, false, () -> open(0));
        a.face(g.pic, x + 4, y + 4, 38, prize.wear);
        if (w > 60) a.text(a.fit(g.who(), 16, w - 56), x + 50, y + 23, 16, Art.INK, -1, false, false);
    }
    void open(int tab) { this.tab = tab; page = 0; shown = -1; g.go(Game.Screen.LIFE); }

    /* ---------------------------------------------- fim da partida */

    /** Resume a partida e, se quem tocou foi a pessoa (keep), guarda. now: até onde a música foi, em ms; stars: as do recorde, antes e agora. */
    void finish(Rules r, Library.Song song, double now, boolean keep, int[] stars) {
        pieces = java.util.Collections.emptyList();
        int day = Life.today(), done = r.failed() ? 0 : 1;
        sum = new Life.Sum(r.notes, lanes = r.lanes); mean = life.mean(r.diff); news = null;
        if (!keep || sum.seen == 0) return;
        Life.Match m = new Life.Match();
        m.id = song.id; m.title = song.title; if (!song.part.isEmpty()) m.part = song.part; m.diff = r.diff; m.lanes = r.lanes; m.day = day; m.all = r.notes.length; m.best = r.best; m.done = done == 1; m.sum = sum;
        m.ms = (int) Math.round(Math.max(0, Math.min(now, song.length) - song.lead));
        life.record(m);
        Life.Past p = new Life.Past();
        p.at = System.currentTimeMillis() / 1000; p.id = song.id; p.title = song.title.codePointCount(0, song.title.length()) > 40 ? song.title.substring(0, song.title.offsetByCodePoints(0, 40)) : song.title;
        p.diff = r.diff; p.lanes = r.lanes; p.pct = r.pct(); p.score = r.score; p.best = r.best; p.done = done; p.off = sum.off;
        Life.push(last, p);
        news = prize.earn(life, table, day);
        pieces = g.skins.finish(news, day, stars[0], stars[1], r.best);
        g.host.save("life", life.toString()); g.host.save("last", Life.text(last)); g.host.save("prize", prize.toString());
    }
    /** Prêmios de torneio: guarda e devolve o nome dos adornos que eles soltaram; nada, se já eram da pessoa. */
    List<String> award(String... ids) {
        List<String> l = new ArrayList<>();
        Prize.News n = prize.award(table, ids);
        for (Prize.Mark m : n.got) for (Prize.Worn w : table.worn) if (w.by.equals(m.id)) l.add(w.name);
        if (n.any()) g.host.save("prize", prize.toString());
        return l;
    }
    boolean fresh() { return news != null && (news.any() || !pieces.isEmpty()); }
    private List<String> pieces = java.util.Collections.emptyList();       // o que caiu da Oficina

    void drawEnd(float vw, Rules r, Library.Song song, String title, boolean record, long old, String place, String level) {
        boolean tall = g.upright();
        in = (tall ? UP_W : W) - 32;
        float x = (vw - in) / 2, y = g.card(in + 32, tall ? UP_H : 344, title), rx = tall ? x : x + 306, rw = tall ? in : in - 306, lw = tall ? in : 280;
        if (!r.failed()) for (int i = 0; i < 5; i++) a.spr(i < r.stars() ? "STAR_ON" : "STAR_OFF", x + (tall ? in / 2 - 99 : 34) + i * 41, y + 57, 34, 34);
        List<String[]> rows = new ArrayList<>();
        rows.add(new String[] {"Pontos", num(r.score) + (record ? " (recorde)" : "")});
        rows.add(new String[] {g.singing() ? "Sílabas" : "Acertos", r.hits + " de " + r.notes.length});
        rows.add(new String[] {"Precisão", r.pct() + "%"});
        rows.add(new String[] {"Maior sequência", "" + r.best});
        if (!record && old > 0) rows.add(new String[] {"Recorde", num(old)});
        if (mean >= 0 && !g.singing()) rows.add(new String[] {"Sua média no " + level, mean + "%"});
        float ry = y + (r.failed() ? 70 : 107);
        for (String[] s : rows) { a.text(s[0], x, ry, 16, Art.INK, -1, false, false); a.text(s[1], x + lw, ry, 16, Art.INK, 1, false, false); ry += 22; }
        gains(x, ry - 6, lw, tall ? y + 306 : y + 289);
        if (!place.isEmpty()) { if (tall) a.text(place, vw / 2, y + UP_H - 66, 14, Art.RED, 0, false, false); else a.text(a.fit(place, 14, 130), x, y + 312, 14, Art.RED, -1, false, false); }
        if (tall) y += 252;
        a.face(g.pic, rx, y + 58, 40, prize.wear);
        a.text(a.fit(g.who(), 17, rw - 128), rx + 50, y + 78, 17, Art.INK, -1, false, false);
        long[][] lane = new long[6][2];
        for (int i = 0; i < 6; i++) for (int k = 0; k < 2; k++) lane[i][k] = sum.lane[i][k];
        if (!g.singing()) colors(lane, lanes, rx, y + 109, rw, 42);      // cantando não há cores nem dedo adiantado
        if (sum.hits > 0 && !g.singing()) timing(rx, y + 196, rw);
        if (sum.seen > 0) stretch(song.lead, rx, y + 236, rw);
    }
    private void gains(float x, float y, float w, float end) {
        if (!fresh()) return;
        List<String> l = new ArrayList<>();
        int piece = news.made.isEmpty() ? -1 : news.made.get(news.made.size() - 1);
        if (piece >= 0) l.add("Suvenir inteiro: " + table.keeps.get(piece).name);
        List<String> plain = new ArrayList<>();             // a que trouxe algo para a pedaleira vem antes, e logo abaixo o que ela trouxe
        for (Prize.Mark m : news.got) {
            List<String> won = g.rack.won(java.util.Collections.singletonList(m));
            (won.isEmpty() ? plain : l).add("Conquista: " + m.name);
            l.addAll(won);
        }
        l.addAll(plain);
        l.addAll(pieces);
        if (!news.met.isEmpty()) l.add(news.met.size() == 1 ? "Meta do dia: " + news.met.get(0).text : news.met.size() + " metas do dia cumpridas");
        int room = Math.max(1, (int) ((end - y - 8) / 19)), n = l.size() > room ? room - 1 : l.size();
        float h = Math.min(l.size(), room) * 19 + 8, ix = piece >= 0 ? 44 : 8;
        a.rect(x, y, w, h, 0x26a32a16);
        if (piece >= 0) a.keep(piece, x + 3, y + h / 2 - 19, 38);
        for (int i = 0; i < n; i++) a.text(a.fit(l.get(i), 14.5f, w - ix - 6), x + ix, y + 13.5f + i * 19, 14.5f, Art.RED, -1, false, false);
        if (n < l.size()) a.text("e mais " + (l.size() - n) + ", na sua página", x + ix, y + 13.5f + n * 19, 14.5f, Art.RED, -1, false, false);
    }
    /** Acerto em cada cor; a pior ganha o destaque, se houve erro. lanes 0: só as que já apareceram. */
    private void colors(long[][] lane, int lanes, float x, float y, float w, float h) {
        List<Integer> on = new ArrayList<>();
        int worst = -1;
        for (int i = 0; i < 6; i++) {
            if (lane[i][1] == 0 && (lanes == 0 || i < Life.color(0, lanes) || i > Life.color(lanes - 1, lanes))) continue;
            on.add(i);
            if (lane[i][1] > 0 && lane[i][0] < lane[i][1] && (worst < 0 || lane[i][0] * lane[worst][1] < lane[worst][0] * lane[i][1])) worst = i;
        }
        if (on.isEmpty()) return;
        float step = w / on.size(), bw = Math.min(34, step - 8);
        for (int k = 0; k < on.size(); k++) {
            int i = on.get(k), p = Life.pct(lane[i][0], lane[i][1]);
            float cx = x + step * (k + 0.5f), bh = lane[i][1] > 0 ? Math.max(2, h * p / 100) : 0;
            a.rect(cx - bw / 2 - 1.5f, y - 1.5f, bw + 3, h + 3, Art.INK);
            a.rect(cx - bw / 2, y, bw, h, 0xff4a2c20);
            a.rect(cx - bw / 2, y + h - bh, bw, bh, RGB[i]);
            a.text(lane[i][1] > 0 ? p + "%" : "-", cx, y + h + 11, 14.5f, i == worst ? Art.RED : Art.INK, 0, false, false);
            a.text(table.color(i), cx, y + h + 25, 12, i == worst ? Art.RED : SOFT, 0, false, false);
            if (i == worst) a.rect(cx - 18, y + h + 33, 36, 2, Art.RED);
        }
    }
    private void timing(float x, float y, float w) {
        int n = sum.early + sum.just + sum.late;
        float e = w * sum.early / n, j = w * sum.just / n;
        a.rect(x - 1.5f, y - 1.5f, w + 3, 15, Art.INK);
        a.rect(x, y, e, 12, 0xff3c82ff); a.rect(x + e, y, j, 12, GOOD); a.rect(x + e + j, y, w - e - j, 12, 0xffd9701c);
        a.text("Cedo " + sum.early, x, y + 23, 13, Art.INK, -1, false, false);
        a.text("Na hora " + sum.just, x + w / 2, y + 23, 13, Art.INK, 0, false, false);
        a.text("Tarde " + sum.late, x + w, y + 23, 13, Art.INK, 1, false, false);
    }
    private void stretch(int lead, float x, float y, float w) {      // a música em dez pedaços
        float step = w / Life.PARTS;
        int hard = -1;
        if (sum.hard != null) for (int i = 0; i < Life.PARTS && hard < 0; i++) { int[] p = sum.parts[i]; if (p[1] >= 4 && p[0] < p[1] && Life.pct(p[0], p[1]) == sum.hard[2]) hard = i; }
        for (int i = 0; i < Life.PARTS; i++) {
            int[] p = sum.parts[i];
            float h = p[1] > 0 ? Math.max(1.5f, 26f * p[0] / p[1]) : 0;
            a.rect(x + i * step + 1, y, step - 2, 26, DIM);
            a.rect(x + i * step + 1, y + 26 - h, step - 2, h, i == hard ? Art.RED : 0xff8a5a34);
        }
        a.text(sum.hard == null ? "Nenhum trecho deu trabalho" : "Mais difícil: " + clock(Math.max(0, sum.hard[0] - lead)) + " a " + clock(Math.max(0, sum.hard[1] - lead)) + ", com " + sum.hard[2] + "%", x, y + 39, 13.5f, Art.INK, -1, false, false);
    }

    /* ---------------------------------------------- a página */

    void draw(float vw) {
        boolean tall = g.upright();
        in = (tall ? UP_W : W) - 32;
        float x = (vw - in) / 2, y = g.card(in + 32, tall ? PAGE_H : 348, ""), step = (in + 4) / TABS.length;
        a.face(g.pic, x + 6, y + 18, 46, prize.wear);
        g.button(g.who(), x + 66, y + 20, in - 66 - 156, 42, false, false, () -> g.host.ask("Seu nome", g.who(), Names.MAX, g::rename));
        g.button("Sortear", x + in - 148, y + 20, 88, 42, false, false, () -> { String[] n = a.names.draw(g.who()); g.rename(n[0]); g.host.save("pic", g.pic = n[1]); });
        g.close(x + in + 4, y + 17, g::toMenu);
        if (!tall) g.group(TABS, tab, x, y + 74, step * TABS.length - 4, 34, this::turn);
        else for (int i = 0; i < 2; i++) { final int from = i * 3; g.group(java.util.Arrays.copyOfRange(TABS, from, from + 3), tab - from, x, y + 74 + i * 42, in, 40, k -> turn(from + k)); }
        float top = y + (tall ? 164 : 118);
        if (tab == 0) journey(x, top, tall); else if (tab == 1) training(x, top, tall); else if (tab == 2) medals(x, top, tall); else if (tab == 3) shelf(x, top, tall); else if (tab == 4) wardrobe(x, top, tall); else custom(x, top, tall);
    }
    private void turn(int k) { tab = k; page = 0; shown = -1; }
    private void custom(float x, float y, boolean tall) {
        float w = tall ? in : (in - 12) / 2, h = tall ? 230 : 214, top = tall ? 128 : 100;
        for (int i = 0; i < TOOLS.length; i++) {
            float bx = tall ? x : x + i * (w + 12), by = tall ? y + i * (h + 12) : y;
            g.button(null, bx, by, w, h, false, false, i == 0 ? g.rack::open : g.skins::open);
            g.buttons.get(g.buttons.size() - 1).text = TOOLS[i][1];
            a.rect(bx + 10, by + 10, w - 20, top, 0xff4a2c1a);
            if (i == 0) g.rack.sample(bx + 18, by + 18, w - 36, top - 16); else g.skins.sample(bx + 18, by + 18, w - 36, top - 16);
            a.text(TOOLS[i][1], bx + 14, by + top + 30, 21, Art.INK, -1, false, false);
            List<String> l = Intro.lines(a, TOOLS[i][2], 14, w - 28);
            for (int k = 0; k < l.size(); k++) a.text(l.get(k), bx + 14, by + top + 54 + k * 18, 14, Art.INK, -1, false, false);
        }
    }
    private void bar(float x, float y, float w, long have, long need, boolean got) {
        a.rect(x, y, w, 5, DIM); a.rect(x, y, w * Math.min(have, need) / need, 5, got ? GOOD : Art.RED);
    }
    private void journey(float x, float y, boolean tall) {
        int day = Life.today();
        float lw = tall ? in : 270;
        String[][] f = {{"Tempo tocado", span(life.ms())}, {"Partidas", num(life.n())}, {"Precisão", life.notes() > 0 ? Life.pct(life.hits(), life.notes()) + "%" : "-"}, {"Maior sequência", num(life.best())}, {"Com 100%", num(life.full())}, {"Músicas", num(life.songs.size())}};
        for (int i = 0; i < f.length; i++) {
            float fx = x + i % 3 * (tall ? in / 3 : 92);
            a.text(f[i][1], fx, y + 10 + i / 3 * 40, 18, Art.RED, -1, false, false);
            a.text(f[i][0], fx, y + 26 + i / 3 * 40, 12, SOFT, -1, false, false);
        }
        a.text("Metas de hoje", x, y + 94, 17, Art.RED, -1, true, false);
        List<Prize.Mark> goals = table.today(day);
        for (int i = 0; i < goals.size(); i++) {
            Prize.Mark m = goals.get(i);
            boolean got = prize.day == day && prize.met.contains(m.id);
            long have = got ? m.need : Prize.measure(life, m.stat, day);
            float ly = y + 116 + i * 34;
            a.text(a.fit(m.text, 14, lw - 70), x, ly, 14, Art.INK, -1, false, false);
            a.text(got ? "Feita" : num(Math.min(have, m.need)) + " de " + num(m.need), x + lw, ly, 13.5f, got ? GOOD : SOFT, 1, false, false);
            bar(x, ly + 11, lw, have, m.need, got);
        }
        float rx = tall ? x : x + 296;
        if (tall) y += 226;
        a.text("Últimas partidas", rx, y + 8, 17, Art.RED, -1, true, false);
        if (last.isEmpty()) a.text("Toque uma música, e ela aparece aqui.", rx, y + 34, 14, Art.INK, -1, false, false);
        for (int i = 0; i < Math.min(6, last.size()); i++) {
            Life.Past p = last.get(i);
            long t = p.at * 1000;
            float ly = y + 30 + i * 32;
            a.text(a.fit(p.title, 14.5f, lw - 60), rx, ly, 14.5f, Art.INK, -1, false, false);
            a.text(g.lib.difficulties[p.diff] + ", " + p.lanes + " cordas, " + ago(day - Life.dayOf(t, -java.util.TimeZone.getDefault().getOffset(t) / 60000)), rx, ly + 14, 11.5f, SOFT, -1, false, false);
            a.text(p.done == 1 ? p.pct + "%" : "apagou", tall ? rx + in : rx + 272, ly + 5, 16, p.done == 1 ? Art.INK : Art.RED, 1, false, false);
        }
    }
    private void training(float x, float y, boolean tall) {
        int day = Life.today();
        Object[] tip = life.lesson(last);
        String s = table.tip((String) tip[0]).replace("@", tip[0].equals("corda") ? table.color((Integer) tip[1]) : "" + tip[1]);
        List<String> l = Intro.lines(a, s, 14.5f, in);
        for (int i = 0; i < l.size(); i++) a.text(l.get(i), x, y + 6 + i * 17, 14.5f, Art.INK, -1, false, false);
        int[] t = life.trend(day);
        float top = y + 6 + l.size() * 17 + 4;
        if (t != null) {
            int d = Math.abs(t[0] - t[1]);
            a.text("Precisão nesta semana: " + t[0] + "%, " + (d == 0 ? "igual à" : d + (d == 1 ? " ponto " : " pontos ") + (t[0] > t[1] ? "a mais que na" : "a menos que na")) + " anterior.", x, top, 14.5f, Art.RED, -1, false, false);
        }
        long[][] c = life.curve(day, 14);
        if (tall) y += 24;                                  // o conselho quebra em mais linhas
        float col = tall ? in / c.length : 19;
        long most = 60000;
        for (long[] d : c) most = Math.max(most, d[0]);
        for (int k = 0; k < 2; k++) {
            float gy = y + 74 + k * 76;
            a.text(k == 0 ? "Minutos por dia, até " + most / 60000 : "Precisão por dia", x, gy, 13, SOFT, -1, false, false);
            for (int i = 0; i < c.length; i++) {
                float h = k == 0 ? 44f * c[i][0] / most : c[i][2] > 0 ? 44f * c[i][1] / c[i][2] : 0;
                a.rect(x + i * col, gy + 10, col - 3, 44, DIM); a.rect(x + i * col, gy + 54 - h, col - 3, h, k == 0 ? Art.RED : GOOD);
            }
        }
        float rx = tall ? x : x + 296, rw = tall ? in : 272;
        if (tall) y += 164;
        if (life.notes() == 0) { a.text("Aqui entram o acerto em cada cor e a precisão", rx, y + 90, 14, Art.INK, -1, false, false); a.text("em cada dificuldade.", rx, y + 107, 14, Art.INK, -1, false, false); return; }
        colors(life.lane, 0, rx, y + 60, rw, 34);
        for (int i = 0; i < 4; i++) row(g.lib.difficulties[i], life.diff[i], rx, y + 150 + i * 18);
        for (int i = 0; i < 5; i++) row(Rules.LANES[i] + " cordas", life.cords[i == 0 ? 0 : i == 1 ? 4 : i - 1], rx + (tall ? in - 130 : 142), y + 150 + i * 16);
    }
    private void row(String name, long[] v, float x, float y) {
        a.text(name, x, y, 14, v[0] > 0 ? Art.INK : 0x772a1510, -1, false, false);
        a.text(v[2] > 0 ? Life.pct(v[1], v[2]) + "%" : "-", x + 130, y, 14, v[0] > 0 ? Art.INK : 0x772a1510, 1, false, false);
    }
    private void medals(float x, float y, boolean tall) {
        int day = Life.today(), pages = (table.marks.size() + 7) / 8;
        float mw = tall ? in : 276;
        List<Prize.Mark> l = new ArrayList<>();
        for (int k = 1; k >= 0; k--) for (Prize.Mark m : table.marks) if (prize.got.contains(m.id) == (k == 1)) l.add(m);
        for (int i = page * 8; i < Math.min(l.size(), page * 8 + 8); i++) {
            Prize.Mark m = l.get(i);
            boolean got = prize.got.contains(m.id);
            long have = got ? m.need : Prize.measure(life, m.stat, day);
            float mx = tall ? x : x + i % 2 * 292, my = y + (tall ? i % 8 * 49 : i % 8 / 2 * 43);
            a.text(m.name, mx, my + 6, 15.5f, got ? Art.RED : Art.INK, -1, false, false);
            a.text(got ? "Feita" : num(Math.min(have, m.need)) + " de " + num(m.need), mx + mw, my + 6, 13, got ? GOOD : SOFT, 1, false, false);
            a.text(m.text, mx, my + 21, 12.5f, SOFT, -1, false, false);
            bar(mx, my + 30, mw, have, m.need, got);
        }
        if (tall) { a.text("Cada uma vale " + Prize.MEDAL + " fragmentos.", x, y + 421, 14, Art.INK, -1, false, false); y += 227; }
        else a.text(prize.got.size() + " de " + l.size() + ". Cada uma vale " + Prize.MEDAL + " fragmentos de suvenir.", x, y + 194, 14, Art.INK, -1, false, false);
        g.button("<", x + in - 180, y + 176, 56, 36, false, true, () -> page = (page + pages - 1) % pages);
        a.text(page + 1 + " de " + pages, x + in - 90, y + 194, 14, Art.INK, 0, false, false);
        g.button(">", x + in - 56, y + 176, 56, 36, false, true, () -> page = (page + 1) % pages);
    }
    private void shelf(float x, float y, boolean tall) {
        int n = prize.whole(table), loose = prize.loose(table);
        int cols = tall ? 4 : 6;
        float step = in / cols, high = tall ? 116 : 92;
        for (int i = 0; i < table.keeps.size(); i++) {
            final int k = i;
            float sx = x + i % cols * step, sy = y + i / cols * high;
            g.button(null, sx + 2, sy, step - 4, 86, false, false, () -> shown = k);
            if (shown == i) { a.rect(sx + 2, sy, step - 4, 86, 0x33a32a16); }
            if (i < n) a.keep(i, sx + step / 2 - 30, sy + 3, 60); else a.text("?", sx + step / 2, sy + 34, 30, 0x552a1510, 0, true, false);
            a.text(i < n ? a.fit(table.keeps.get(i).name, 12, step - 8) : i == n ? loose + " de " + Prize.EACH : "", sx + step / 2, sy + 74, 12, i < n ? Art.INK : Art.RED, 0, false, false);
        }
        String s = shown >= 0 && shown < n ? table.keeps.get(shown).name + ": " + table.keeps.get(shown).text
            : n == table.keeps.size() ? "A estante está completa!" : Prize.EACH + " fragmentos fazem um suvenir. Eles vêm das metas do dia e das conquistas.";
        note(s, x, y + (tall ? 364 : 200));
    }
    private void wardrobe(float x, float y, boolean tall) {
        int cols = tall ? 6 : table.worn.size();
        float step = in / cols;
        for (int i = 0; i < table.worn.size(); i++) {
            final Prize.Worn w = table.worn.get(i);
            final int k = i;
            boolean open = prize.free(w);
            float wx = x + i % cols * step, y0 = y + i / cols * 52;
            g.button(null, wx + 1.5f, y0, step - 3, 46, prize.wear.contains(w.id), false, () -> { shown = k; if (prize.wear(table, w.id)) g.host.save("prize", prize.toString()); });
            a.face(g.pic, wx + step / 2 - 17, y0 + 6, 34, java.util.Collections.singletonList(w.id));
            if (!open) a.rect(wx + 1.5f, y0, step - 3, 46, 0xb8f3deab);
        }
        String s = "Toque num adorno para pôr ou tirar. Os apagados vêm com as conquistas.";
        if (shown >= 0 && shown < table.worn.size()) { Prize.Worn w = table.worn.get(shown); s = w.name + (prize.free(w) ? "" : ": falta a conquista " + table.mark(w.by).name + " (" + table.mark(w.by).text + ")"); }
        note(s, x, y + (tall ? 116 : 62));
        int n = tall ? 5 : a.names.size() / 2;
        float s2 = in / n, high = tall ? s2 - 2 : 64;
        if (tall) y += 74;
        for (int i = 0; i < a.names.size(); i++) {
            final String k = a.names.key(i);
            g.faceButton(k, x + i % n * s2 + 4, y + 80 + i / n * high, s2 - 10, k.equals(g.pic), () -> g.host.save("pic", g.pic = k));
        }
    }
    /** O recado de baixo: numa linha com a tela deitada; em pé, em quantas precisar. */
    private void note(String s, float x, float y) {
        if (!g.upright()) { a.text(a.fit(s, 14, in), x, y, 14, Art.INK, -1, false, false); return; }
        List<String> l = Intro.lines(a, s, 14, in);
        for (int i = 0; i < l.size(); i++) a.text(l.get(i), x, y + i * 17, 14, Art.INK, -1, false, false);
    }
}
