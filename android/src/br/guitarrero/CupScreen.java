package br.guitarrero;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Tela dos torneios (#109): horários, inscrição, chave com os placares andando, pódio e ranking. As falas estão em Cup e o protocolo, em
 *  server/README.md. Igual a web/js/torneio.js. A partida em si é a de sempre, em Game. */
final class CupScreen {
    private static final float W = 600, IN = 568;
    private static final int SOFT = 0xcc2a1510, DIM = 0x332a1510, WON = 0x473c7828, MINE = 0xff14376e, STAR = 0xff9a5b00;
    private final Game g;
    private final Art a;
    private final Online net;                               // sempre o servidor da internet
    JSONObject info, cup;
    private JSONArray live, top;
    private long skew;                                      // relógio do servidor menos o daqui
    private int phase = -1, page;                           // fase escolhida no dedo, e página dela; -1, a que está valendo, e a da pessoa
    private boolean ranks, ever;
    private List<String> gains = new ArrayList<>();

    CupScreen(Game g, Art a, Online net) { this.g = g; this.a = a; this.net = net; }

    Online net() { return net; }                            // para os testes
    static String hour(long t) { Calendar c = Calendar.getInstance(); c.setTimeInMillis(t); return String.format(Locale.US, "%02d:%02d", c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE)); }
    private static int day(long t) { Calendar c = Calendar.getInstance(); c.setTimeInMillis(t); return c.get(Calendar.DAY_OF_YEAR); }
    private static String num(long n) { return String.format(Locale.GERMANY, "%,d", n); }
    private long now() { return System.currentTimeMillis() + skew; }
    private int you() { return cup == null ? -1 : cup.optInt("you", -1); }
    private JSONObject who(int i) { return cup.optJSONArray("people").optJSONObject(i); }
    private String state() { return cup == null ? "" : cup.optString("phase"); }
    /** Dentro de um torneio que ainda não acabou: a conexão tem de voltar se cair. */
    boolean inside() { return you() >= 0 && !state().equals("fim") && !who(you()).optBoolean("out"); }

    void open() {
        ranks = false;
        g.go(Game.Screen.CUP);
        net.watch = true;
        net.ask(Online.msg("cups"));
    }
    void back() {
        if (ranks) { ranks = false; return; }
        if (inside()) { leave(); return; }
        net.watch = false;
        net.send(Online.msg("cups", "on", false));
        g.toMenu();
    }
    void leave() { net.cup = null; net.send(Online.msg("cup-out")); }
    void lost() { info = cup = null; live = top = null; net.cup = null; }
    void enter() { net.ask(Online.msg("cup-enter", "name", g.who(), "pic", g.pic)); }

    /* ---------------------------------------------- do servidor */

    void cups(JSONObject m) { info = m; skew = m.optLong("now") - System.currentTimeMillis(); }
    void got(JSONObject m) {
        JSONObject was = cup;
        if (was == null || was.optLong("at") != m.optLong("at")) { gains.clear(); phase = -1; }
        if (was == null || was.optJSONArray("rounds").length() != m.optJSONArray("rounds").length() || !was.optString("phase").equals(m.optString("phase"))) { live = null; phase = page = -1; }
        cup = m; skew = m.optLong("now") - System.currentTimeMillis();
        net.cup = inside() ? Online.msg("cup-enter", "name", g.who(), "pic", g.pic, "key", m.optString("key")) : null;
        if (m.has("prize")) { List<String> got = g.person.award(m.optString("prize").equals("campeao") ? new String[] {"torneio", "campeao"} : new String[] {"torneio"}); if (!got.isEmpty()) gains = got; }
    }
    void scores(JSONObject m) { live = m.optJSONArray("s"); }
    void top(JSONObject m) { if (m.optBoolean("ever") == ever) top = m.optJSONArray("list"); }
    private void ask(boolean ever) { ranks = true; this.ever = ever; top = null; net.ask(Online.msg("cup-top", "ever", ever)); }

    /* ---------------------------------------------- desenho */

    /** Nome e, se houver, as estrelas de campeão. */
    private void name(JSONObject p, float x, float y, float size, float w, int ink) {
        int stars = p.optInt("stars");
        String many = stars > 1 ? "" + stars : "";
        float room = stars == 0 ? 0 : size + 4 + a.width(many, size - 1);
        String n = a.fit(p.optString("name"), size, w - room);
        a.text(n, x, y, size, ink, -1, false, false);
        if (stars == 0) return;
        float sx = x + a.width(n, size) + 3;
        a.spr("STAR_ON", sx, y - size / 2, size, size);
        if (stars > 1) a.text(many, sx + size + 1, y, size - 1, STAR, -1, false, false);
    }
    void badge() { g.button("Torneios", 14, 9, 110, 46, false, false, g::toCups); }

    void draw(float vw, String notice) {
        if (ranks) { board(vw); return; }
        String[] w = info == null ? new String[] {"Torneios", "", ""} : Cup.words(info, cup, now(), CupScreen::hour);
        float x = (vw - W) / 2 + 16, y = g.card(W, 348, w[0]), at = y + 98;
        a.text(a.fit(w[1], 18, IN), vw / 2, y + 60, 18, Art.INK, 0, false, false);
        a.text(a.fit(w[2], 14, IN), vw / 2, y + 80, 14, SOFT, 0, false, false);
        boolean open = state().equals("aberto"), me = you() >= 0;
        if (cup == null || open || cup.optBoolean("few")) {
            hours(vw, at);
            if (open && !me) {
                a.text("Seu nome no torneio", x + 60, at + 74, 14, Art.INK, -1, false, false);
                g.button(g.who(), x + 200, at + 56, 220, 38, false, false, () -> g.host.ask("Seu nome", g.who(), Names.MAX, g::rename));
            }
            if (open) people(x, at + (me ? 62 : 104), y + 286);
        } else {
            if (state().equals("fim")) at = podium(vw, x, at);
            matches(x, at, y + 288 - at);
        }
        if (!notice.isEmpty()) a.text(a.fit(notice, 13.5f, IN), vw / 2, y + 283, 13.5f, 0xff7a1f12, 0, false, false);
        float by = y + 294;
        if (open && !me) { g.button("Voltar", x, by, 110, 40, false, false, this::back); g.button("Ranking", x + 118, by, 130, 40, false, false, () -> ask(false)); g.button("Entrar no torneio", x + 256, by - 2, IN - 256, 44, true, true, () -> { if (g.cupName()) enter(); }); }
        else { g.button(inside() ? "Desistir" : "Voltar", x, by, 130, 40, false, false, this::back); g.button("Ranking dos torneios", x + 138, by, IN - 138, 40, false, false, () -> ask(false)); }
    }
    private void hours(float vw, float y) {
        JSONArray l = info == null ? null : info.optJSONArray("list");
        for (int i = 0; l != null && i < l.length(); i++) {
            long t = l.optLong(i), now = now();
            boolean here = cup != null && cup.optLong("at") == t && !state().equals("fim"), past = t < now && !here;
            float w = 120, x = vw / 2 - (l.length() * (w + 10) - 10) / 2 + i * (w + 10);
            a.rect(x - 1.5f, y - 1.5f, w + 3, 49, past ? DIM : Art.INK);
            a.rect(x, y, w, 46, here ? Art.RED : 0xfff3deab);
            int ink = here ? Art.CREAM : past ? 0x882a1510 : Art.INK;
            a.text(hour(t), x + w / 2, y + 17, 20, ink, 0, false, false);
            a.text(here ? "aberto" : past ? "já foi" : day(t) == day(now) ? "hoje" : "amanhã", x + w / 2, y + 36, 12.5f, ink, 0, false, false);
        }
    }
    private void people(float x, float y, float end) {
        JSONArray l = cup.optJSONArray("people");
        int rows = (int) ((end - y) / 27), n = l.length(), room = Math.min(n, rows * 4), show = n > room ? room - 1 : room;
        for (int i = 0; i < show; i++) {
            JSONObject p = l.optJSONObject(i);
            float px = x + i % 4 * 143, py = y + i / 4 * 27;
            a.face(p.optString("pic"), px, py, 24);
            name(p, px + 29, py + 12, 14, 108, i == you() ? MINE : p.optBoolean("on") ? Art.INK : 0x882a1510);
        }
        if (show < n) a.text("e mais " + (n - show), x + show % 4 * 143, y + show / 4 * 27 + 12, 14, SOFT, -1, false, false);
    }
    private float podium(float vw, float x, float y) {      // devolve onde a chave continua
        List<JSONObject> best = new ArrayList<>();
        JSONArray l = cup.optJSONArray("people");
        for (int k = 1; k <= 3; k++) for (int i = 0; i < l.length(); i++) if (Cup.place(l.optJSONObject(i)) == k) best.add(l.optJSONObject(i));
        float w = Math.min(150, IN / Math.max(1, best.size())), px = vw / 2 - w * best.size() / 2;
        for (int i = 0; i < best.size(); i++) {
            JSONObject p = best.get(i);
            int k = Cup.place(p);
            float size = k == 1 ? 52 : 38, cx = px + w * i;
            a.face(p.optString("pic"), cx, y + 52 - size, size);
            a.text(k + "º", cx + size + 6, y + 18, 18, Art.RED, -1, true, false);
            name(p, cx + size + 6, y + 40, 13.5f, w - size - 10, p == who(Math.max(0, you())) && you() >= 0 ? MINE : Art.INK);
        }
        y += 60;
        if (!gains.isEmpty()) {
            a.rect(x, y, IN, 22, 0x26a32a16);
            a.text(a.fit("Novo para o seu rosto: " + join(gains), 14, IN - 12), vw / 2, y + 11.5f, 14, Art.RED, 0, false, false);
            y += 28;
        }
        return y;
    }
    private static String join(List<String> l) { StringBuilder b = new StringBuilder(); for (String s : l) b.append(b.length() > 0 ? " e " : "").append(s); return b.toString(); }
    private void matches(float x, float y, float h) {
        final int[] all = Cup.phases(cup);
        JSONArray rounds = cup.optJSONArray("rounds");
        final int last = rounds.length() - 1, at = phase < 0 ? last : phase;
        float tw = (IN - 5 * (all.length - 1)) / all.length;
        for (int i = 0; i < all.length; i++) { final int k = i; g.button(Cup.phaseName(all[i]), x + i * (tw + 5), y, tw, 28, i == at, false, () -> { phase = k == last ? -1 : k; page = -1; }); }
        y += 35; h -= 35;
        int cols = all[at] == 1 ? 1 : 2, rows = Math.max(1, Math.min((int) (h / 39), 4)), per = cols * rows, pages = (all[at] + per - 1) / per;
        float cw = cols == 1 ? 330 : pages > 1 ? 254 : 281, ch = Math.min(56, h / Math.min(rows, (all[at] + cols - 1) / cols)) - 5, x0 = cols == 1 ? x + IN / 2 - cw / 2 : x;
        if (page < 0) for (int i = page = 0; at <= last && i < all[at]; i++) { JSONObject m = rounds.optJSONArray(at).optJSONObject(i); if (you() >= 0 && (m.optInt("a") == you() || !m.isNull("b") && m.optInt("b") == you())) page = i / per; }      // a da pessoa primeiro
        for (int i = page * per; i < Math.min(all[at], (page + 1) * per); i++) {
            int k = i - page * per;
            float mx = x0 + k % cols * (cw + 6), my = y + k / cols * (ch + 5);
            JSONObject m = at <= last ? rounds.optJSONArray(at).optJSONObject(i) : null;
            boolean on = m != null && m.optBoolean("on");
            a.rect(mx - 1.5f, my - 1.5f, cw + 3, ch + 3, on ? Art.RED : 0x882a1510);
            a.rect(mx, my, cw, ch, 0xffeed9a4);
            if (m == null) { a.text("A definir", mx + cw / 2, my + ch / 2, 14, 0x882a1510, 0, false, false); continue; }
            JSONArray s = at == last && on && live != null ? live.optJSONArray(i) : null;
            for (int q = 0; q < 2; q++) side(m, q, s == null ? null : s.optJSONArray(q), mx, my + q * ch / 2, cw, ch / 2);
            a.rect(mx, my + ch / 2 - 0.5f, cw, 1, 0x662a1510);
        }
        if (pages > 1) g.button((page + 1) + "/" + pages, x + IN - 44, y, 44, h - 5, false, false, () -> page = (page + 1) % pages);
    }
    private void side(JSONObject m, int q, JSONArray s, float x, float y, float w, float h) {
        String key = q == 0 ? "a" : "b";
        if (m.isNull(key)) { a.text("passa direto", x + 8, y + h / 2, 13, 0x882a1510, -1, false, false); return; }
        int i = m.optInt(key);
        boolean done = !m.isNull("w"), won = done && m.optInt("w") == i;
        if (won) a.rect(x, y, w, h, WON);
        if (s != null) { a.rect(x, y + h - 3, w, 3, DIM); a.rect(x, y + h - 3, w * s.optInt(1) / 1000, 3, Art.RED); }
        JSONObject p = who(i);
        int ink = i == you() ? MINE : done && !won ? 0x992a1510 : Art.INK;
        a.face(p.optString("pic"), x + 2, y + 1, h - 3);
        JSONArray end = m.optJSONArray("s");
        String score = s != null ? num(s.optLong(0)) + "  " + s.optInt(2) + "x" : end != null ? num(end.optLong(q)) : "";
        float sw = a.width(score, 14);
        name(p, x + h + 4, y + h / 2, 14.5f, w - h - sw - 18, ink);
        a.text(score, x + w - 6, y + h / 2, 14, ink, 1, false, false);
    }
    private void board(float vw) {
        float x = vw / 2 - 190, y = g.card(430, 340, "Ranking dos torneios");
        g.button("Este mês", x, y + 50, 187, 32, !ever, false, () -> ask(false));
        g.button("Desde sempre", x + 193, y + 50, 187, 32, ever, false, () -> ask(true));
        if (top == null || top.length() == 0) a.text(top == null ? "Buscando..." : "Ninguém pontuou ainda. O primeiro lugar está livre!", vw / 2, y + 160, 14.5f, Art.INK, 0, false, false);
        for (int i = 0; top != null && i < top.length(); i++) {
            JSONObject p = top.optJSONObject(i);
            float ry = y + 98 + i * 19.5f;
            a.text((i + 1) + "º", x + 24, ry, 15, Art.RED, 1, false, false);
            name(p, x + 34, ry, 15, 230, Art.INK);
            a.text(p.optInt("points") == 1 ? "1 ponto" : num(p.optLong("points")) + " pontos", x + 380, ry, 15, Art.INK, 1, false, false);
        }
        g.button("Voltar", vw / 2 - 60, y + 294, 120, 34, false, false, this::back);
    }
}
