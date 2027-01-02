package br.guitarrero;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Recordes de uma música: Meu, Da turma e Global (só as do projeto, no servidor). Guarda as marcas em "marcas" e troca as da turma na sala:
 * na Wi-Fi, por quem abriu a sala; na internet, só pela ligação direta. É web/js/records.js.
 */
final class RecordsScreen {
    private static final String[] TABS = {"Meu", "Da turma", "Global"};
    private final Game g;
    private final Art a;
    final Scores book;
    String cheer = "";                                      // a festa do fim da partida
    int tab;
    private Library.Song song;
    private int diff, lanes, two;
    private Game.Screen from = Game.Screen.MENU;
    private JSONArray top;
    private String late = "";                               // servidor de antes do ranking por instrumento

    RecordsScreen(Game g, Art a) { this.g = g; this.a = a; book = Scores.read(g.host.load("marcas", ""), Scores.today()); }
    private void save() { g.host.save("marcas", book.toString()); }
    /** Espaço e limpeza: saem as minhas marcas destas músicas; null: todas, as da turma também. */
    void forget(java.util.Collection<String> ids) {
        if (ids == null) { book.maps.clear(); g.host.drop(java.util.Collections.singleton("marcas")); return; }
        boolean any = false;
        for (Scores.Tune t : book.maps) if (ids.contains(t.song.split("[/~.]")[0])) { t.song = ""; t.mine.clear(); any = true; }
        if (any) save();
    }

    /* ---------------------------------------------- partida */

    private static String where(Library.Song s, int diff, int lanes) { return s.map() + "/" + diff + "/" + lanes; }
    /** Pontos e estrelas do recorde guardado pelo jogo; vazio: não há. Da regra antiga valem só as estrelas. */
    private long[] record(String where) {
        String now = g.host.load("best2/" + where, ""), old = g.host.load("best/" + where, "");
        String[] s = (now.isEmpty() ? old : now).split(" ");
        return s.length < 2 ? new long[0] : new long[] {now.isEmpty() ? 0 : Long.parseLong(s[0]), Long.parseLong(s[1])};
    }
    private void tidy(String id, Library.Song s, int diff, int lanes, long most) {
        List<String> own = new ArrayList<>();
        for (Library.Song x : g.lib.songs) if (x.id.startsWith("meu-") && x.hand) { own.add(x.map()); if (x.before != null) own.add(x.before); if (x.twin != null) own.add(x.twin); }
        book.sweep(own);
        long[] r = record(where(s, diff, lanes));
        if (r.length > 0) book.older(id, where(s, diff, lanes), r[0], 0, (int) r[1], most);
    }
    /** Fim de uma partida sozinha; chame antes de guardar o recorde novo. As notas saem do arquivo: as da partida mudam para os polegares. */
    void solo(Rules r, Library.Song s, Library.Chart c, boolean robot) {
        cheer = "";
        if (robot) return;
        Rules.Note[] notes = notes(c, r.diff, r.lanes);
        String id = Scores.print(notes, r.diff, r.lanes), at = where(s, r.diff, r.lanes);
        long most = Scores.cap(notes), crew = 0;
        long[] old = record(at);
        tidy(id, s, r.diff, r.lanes, most);
        boolean had = old.length > 0 || !book.rows(id, false, 0, "", "", most).isEmpty();
        for (Scores.Row x : book.rows(id, true, 0, "", "", most)) if (!x.you) crew = Math.max(crew, x.score);
        if (!r.failed() && r.score > 0) book.mine(id, at, new Scores.Row(r.score, r.pct(), r.stars(), 0, Scores.today()));
        save();
        cheer = Scores.cheer(r.score, old.length > 0 ? old[0] : 0, had, crew, r.failed());
    }
    private static Rules.Note[] notes(Library.Chart c, int diff, int lanes) { return notes(c.notes, diff, lanes); }
    private static Rules.Note[] notes(JSONArray l, int diff, int lanes) { try { return Library.Chart.notes(l, diff, lanes); } catch (JSONException e) { return new Rules.Note[0]; } }

    /* ---------------------------------------------- sala */

    private String at = "";                                 // a sala e a pessoa de agora: gente nova recebe as minhas marcas de novo
    private String name = "", pic = "";
    private int letters;
    private int[] diffs = {};                               // a dificuldade de cada lugar na largada
    private int seat;                                       // o meu

    void room(JSONObject m, boolean lan) {
        JSONArray p = m.optJSONArray("players");
        JSONObject q = p.length() != 2 ? null : p.optJSONObject(1 - m.optInt("you"));
        String now = q == null ? "" : m.optString("room") + m.optString("key") + q.optString("name");
        if (now.equals(at)) return;
        at = now;
        if (q == null) return;
        name = q.optString("name"); pic = q.optString("pic"); letters = 0;
        if (lan) for (JSONArray l : book.tell()) g.net.send(Online.msg("turma", "l", l));      // anfitrião antigo ignora
    }
    /** Notícia da ligação direta (share.js). */
    void news(JSONObject m) {
        if (m.optString("e").equals("open")) g.talk.run("turma", "sheets", new JSONArray(book.tell()));
        if (m.optString("e").equals("turma")) heard(m.optJSONArray("l"));
    }
    void heard(JSONArray l) {
        if (at.isEmpty() || ++letters > Scores.LETTERS || !Scores.good(l, Scores.today())) return;
        String id = book.heard(l, name, pic, Scores.today());
        save();
        if (id != null) passed(book.find(id));
    }
    /** Alguém da turma me passou numa música que ainda tenho: é notícia para depois (Notice). */
    private void passed(Scores.Tune t) {
        long mine = 0, top = 0;
        for (Scores.Row r : t.mine) mine = Math.max(mine, r.score);
        for (Scores.Row r : t.crew) if (r.name.equals(name)) top = Math.max(top, r.score);
        for (Library.Song s : g.lib.songs) if (t.song.startsWith(s.map() + "/")) { g.bells.passed(name, s.title, top, mine); return; }
    }
    /** A melhor porcentagem da pessoa nesta música, assim; 0: não há marca. */
    int pct(Library.Song s, int diff, int lanes) {
        int top = 0;
        for (Scores.Tune t : book.maps) if (t.song.equals(where(s, diff, lanes))) for (Scores.Row r : t.mine) top = Math.max(top, r.pct);
        return top;
    }
    void load(JSONArray p, int you) {
        diffs = new int[p.length()]; seat = you;
        for (int i = 0; i < diffs.length; i++) diffs[i] = p.optJSONObject(i).optInt("diff");
    }
    /** Resultado da sala: a marca de cada um entra na hora, mesmo que o aparelho da outra pessoa seja de uma versão antiga. */
    void result(JSONObject m, Library.Chart c, int lanes, boolean robot) {
        JSONArray p = m.optJSONArray("players");
        if (c == null || p == null || m.optBoolean("failed")) return;
        boolean gone = false;                               // com mais de duas pessoas, quem sai muda a ordem: aí só a minha entra
        for (int i = 0; i < p.length(); i++) gone |= p.optJSONObject(i).optBoolean("left");
        for (int i = 0; i < p.length(); i++) {
            JSONObject q = p.optJSONObject(i);
            boolean me = i == m.optInt("you");
            if (q.optBoolean("left") || q.optBoolean("failed") || q.isNull("pct") || me && robot) continue;
            int at = me ? seat : diffs.length == 2 ? 1 - seat : gone ? -1 : i;
            if (at < 0 || at >= diffs.length) continue;
            int d = diffs[at];
            JSONArray its = c.all.get(q.optString("part", Studio.PARTS[0]));       // as notas do instrumento de cada um
            Rules.Note[] n = notes(its == null ? c.notes : its, d, lanes);
            long score = q.optLong("score");
            int pct = q.optInt("pct");
            if (score <= 0 || score > Scores.cap(n) || pct > 100) continue;
            Scores.Row r = new Scores.Row(score, pct, Rules.stars(pct), 1, Scores.today());
            String id = Scores.print(n, d, lanes);
            if (me) book.mine(id, "", r); else book.friend(id, q.optString("name"), q.optString("pic"), r);
        }
        save();
    }

    /* ---------------------------------------------- tela */

    private static final class Look { String id; long most; }
    private final Map<String, Look> looks = new HashMap<>();        // onde -> impressão; null: não abriu
    private volatile Object[] done;                         // onde e o que se achou, vindo da outra linha
    private String busy = "", tidied = "";                   // tidied: já trouxe para cá o recorde sem data

    void open(Library.Song s, int diff, int lanes) {
        from = g.screen; song = s; tidied = ""; this.diff = diff; this.lanes = lanes;
        if (tab == 2 && !world()) tab = 0;
        g.go(Game.Screen.RANK);
        look();
    }
    void back() { if (from == Game.Screen.MENU) g.toMenu(); else g.go(from); }
    private boolean world() { return g.world() && song.root == null; }
    void top(JSONObject m) {                                // resposta atrasada de outra escolha não vale
        if (song != null && m.optString("song").equals(song.id) && m.optInt("diff") == diff && m.optInt("lanes") == lanes) {
            if (m.optString("part", Studio.PARTS[0]).equals(song.playing())) top = m.optJSONArray("list");
            else if (!m.has("part")) late = "O servidor ainda não tem ranking deste instrumento. Tente mais tarde.";
        }
    }
    private void look() {
        top = null; late = "";
        if (tab == 2) { g.askTop(Game.asked("top", song, diff, lanes)); return; }
        final String at = where(song, diff, lanes);
        if (looks.containsKey(at) || at.equals(busy)) return;
        busy = at;
        final Library.Song s = song;
        final int d = diff, n = lanes;
        Thread t = new Thread(() -> {                       // ler o arquivo de notas pode demorar mais que um quadro
            Look l = null;
            try { Rules.Note[] all = notes(g.lib.chart(s), d, n); l = new Look(); l.id = Scores.print(all, d, n); l.most = Scores.cap(all); }
            catch (Exception e) { g.host.log("ERRO marcas " + e); }        // também o que ninguém previu: a linha é só dela, e o erro fecharia o jogo
            done = new Object[] {at, l};
        }, "marcas");
        t.setDaemon(true);
        t.start();
    }
    private void pick(Runnable r) { r.run(); look(); }

    void draw(float vw) {
        Object[] got = done;
        if (got != null) {
            done = null;
            looks.put((String) got[0], (Look) got[1]);
            busy = "";
            if (!looks.containsKey(where(song, diff, lanes))) look();
        }
        Stall f = new Stall(g, a, vw, song.title, from == Game.Screen.MENU ? "Ranking" : null, 860);
        final List<String> own = g.lib.mine(song) ? new ArrayList<>() : maps(song);       // músicas da casa: o recorde de cada instrumento
        boolean parts = own.size() > 1;
        float side = f.tall ? f.w : Math.min(250, f.w * 0.42f), h = Buttons.LEAST, gap = f.tall ? 6 : Math.min(9, (f.h - 5 * h) / 4), gy = f.y;
        g.group(world() ? TABS : java.util.Arrays.copyOf(TABS, 2), tab, f.x, gy, side, h, k -> pick(() -> tab = k)); gy += h + gap;
        if (parts) { String[] names = new String[own.size()]; for (int i = 0; i < names.length; i++) names[i] = Studio.name(own.get(i)); g.group(names, own.indexOf(song.playing()), f.x, gy, side, h, k -> pick(() -> song = song.copy().turn(own.get(k)))); gy += h + gap; }
        g.group(g.lib.difficulties, diff, f.x, gy, side, h, k -> pick(() -> diff = k)); gy += h + gap;
        g.group(CORDS, lanes - 2, f.x + 58, gy, side - 58, h, k -> pick(() -> lanes = k + 2)); a.text("Cordas", f.x, gy + h / 2, 15, Art.CREAM, -1, false, true); gy += h + gap;
        if (tab < 2) { g.group(TWO, two, f.x, gy, side, h, k -> two = k); gy += h + gap; }
        float px = f.tall ? f.x : f.x + side + 12, py = f.tall ? gy : f.y, pw = f.tall ? f.w : f.w - side - 12, ph = f.y + f.h - py;
        a.paper(px, py, pw, ph);
        show = Math.max(3, Math.min(10, (int) ((ph - 44) / ROW)));
        if (tab == 2) world(px + 16, py + 28, pw - 32); else mine(px + 16, py + 28, pw - 32);
        f.rail(g, vw);
    }
    private static final String[] CORDS = {"2", "3", "4", "5", "6"}, TWO = {"Sozinho", "A dois"};
    private static final float ROW = 24;
    private int show = 10;                                  // linhas que cabem
    private static List<String> maps(Library.Song s) { List<String> l = new ArrayList<>(s.parts.keySet()); l.retainAll(Studio.MAPS); return l; }
    /** O instrumento seguinte desta música, ou null se só há um. */
    static String after(Library.Song s) { List<String> l = maps(s); return l.size() < 2 ? null : l.get((l.indexOf(s.playing()) + 1) % l.size()); }
    private void mine(float x, float y, float w) {
        String at = where(song, diff, lanes);
        if (song.notes[diff] == 0) { say("Esta música não tem notas nesta dificuldade.", x, y + 40, w); return; }
        if (!looks.containsKey(at)) return;
        Look l = looks.get(at);
        if (l == null) { say("Esta música não abriu.", x, y + 40, w); return; }
        if (!at.equals(tidied)) { tidy(l.id, song, diff, lanes, l.most); tidied = at; }
        List<Scores.Row> all = book.rows(l.id, tab == 1, two, g.me(), g.face(), l.most);
        int today = Scores.today(), mates = 0, me = -1;
        for (int i = 0; i < all.size(); i++) if (all.get(i).you) me = i; else mates++;
        for (int i = 0; i < Math.min(show, all.size()); i++) {
            int at2 = tab == 1 && i == show - 1 && me >= show ? me : i;      // fora dos primeiros, a minha marca fecha a lista
            Scores.Row r = all.get(at2);
            float ry = y + i * ROW;
            if (tab == 1 && r.you) a.rect(x - 6, ry - 11, w + 12, 22, 0x26a32a16);
            a.text(at2 + 1 + "º", x + 20, ry, 15, Art.RED, 1, false, false);
            float day = Math.max(46, a.width(Scores.when(r.day, today), 12.5f)), end = x + w - Math.min(day, 66) - 8, name = end - 42 - 58 - x - 48;
            if (tab == 1) { a.face(r.pic, x + 26, ry - 9, 18); a.text(a.fit(r.you ? r.name + " (você)" : r.name, 15, name), x + 48, ry, 15, Art.INK, -1, false, false); }
            else for (int k = 0; k < r.stars; k++) a.spr("STAR_ON", x + 27 + k * 14, ry - 8, 14, 14);
            a.text(String.format(java.util.Locale.GERMANY, "%,d", r.score), end - 42, ry, 15, Art.INK, 1, false, false);
            if (r.pct > 0) a.text(r.pct + "%", end, ry, 15, Art.INK, 1, false, false);
            a.text(Scores.when(r.day, today), x + w, ry, 12.5f, 0xcc2a1510, 1, false, false);
        }
        long[] old = record(at);
        if (tab == 0 && all.isEmpty()) say(two == 0 && old.length > 0 && old[1] > 0 ? Scores.stale(old[1]) : Scores.EMPTY[0], x, y + 40, w);
        else if (tab == 1 && mates == 0) { say(Scores.EMPTY[1], x, y + 40, w); say("As marcas chegam de quem entra numa sala com você.", x, y + 110, w); }
    }
    private void world(float x, float y, float w) {
        if (top == null) { say(late.isEmpty() ? g.told() : late, x, y + 40, w); return; }
        if (top.length() == 0) say("Ninguém tocou assim ainda. O primeiro lugar está livre!", x, y + 40, w);
        for (int i = 0; i < Math.min(show, top.length()); i++) {
            JSONObject q = top.optJSONObject(i);
            float ry = y + i * ROW;
            a.text((i + 1) + "º", x + 20, ry, 15, Art.RED, 1, false, false);
            a.text(a.fit(q.optString("name"), 15, w - 110), x + 30, ry, 15, Art.INK, -1, false, false);
            a.text(String.format(java.util.Locale.GERMANY, "%,d", q.optLong("score")), x + w, ry, 15, Art.INK, 1, false, false);
        }
    }
    private void say(String s, float x, float y, float w) {
        String[] t = a.wrap(s, 14.5f, w - 40);
        for (int i = 0; i < t.length; i++) a.text(a.fit(t[i], 14.5f, w - 20), x + w / 2, y + i * 19, 14.5f, 0xff7a1f12, 0, false, false);
    }
    /** No fim da partida: a festa e o lugar no ranking em até duas linhas centradas em (x, y), e o botão para esta tela. */
    void end(float x, float y, float w, String place, float bx, float by, Library.Song s, int diff, int lanes) {
        String say = (cheer + " " + place).trim();
        List<String> t = Intro.lines(a, say, 14, w);
        float size = t.size() > 2 ? 12 : 14;                // num lugar estreito, três linhas menores
        if (t.size() > 2) t = Intro.lines(a, say, size, w);
        int n = Math.min(3, t.size());
        for (int i = 0; i < n; i++) a.text(a.fit(t.get(i), size, w), x, y + (i - (n - 1) / 2f) * (size + 1), size, Art.RED, 0, false, false);
        g.button("Recordes", bx, by, 72, 32, false, false, () -> open(s, diff, lanes));
    }
}
