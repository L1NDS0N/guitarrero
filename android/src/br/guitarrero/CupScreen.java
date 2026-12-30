package br.guitarrero;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Tela dos torneios (#109). Da semana: os três do dia, a chave de domingo e o ranking. Entre amigos: código ou Wi-Fi, roda e chave ao vivo. As falas estão em
 *  Cup e o protocolo, em server/README.md. Igual a web/js/torneio.js. A partida em si é a de sempre, em Game. */
final class CupScreen {
    static final float UP_H = 640;                          // altura da folha em pé
    private float W, IN, H;                                 // a folha, a largura de dentro e a altura: em pé, estreita e comprida
    private boolean up;
    private static final int SOFT = 0xcc2a1510, DIM = 0x332a1510, WON = 0x473c7828, MINE = 0xff14376e, STAR = 0xff9a5b00;
    private final Game g;
    private final Art a;
    private final Online wan;                               // o servidor da internet; na Wi-Fi, o torneio entre amigos usa g.net
    JSONObject week, cup, sent;                             // sent: o fim de uma tentativa que ainda não teve resposta
    boolean friends;                                        // a aba
    private JSONArray live, top;
    private long skew, retryAt;                             // relógio do servidor menos o daqui; quando tentar mandar de novo
    private int phase = -1, page;                           // fase escolhida no dedo, e página dela; -1, a que está valendo, e a da pessoa
    private boolean ranks, ever, rules;
    private List<String> gains = new ArrayList<>();

    CupScreen(Game g, Art a, Online wan) { this.g = g; this.a = a; this.wan = wan; }

    static String hour(long t) { Calendar c = Calendar.getInstance(); c.setTimeInMillis(t); return String.format(Locale.US, "%02d:%02d", c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE)); }
    private static String num(long n) { return String.format(Locale.GERMANY, "%,d", n); }
    private long now() { return System.currentTimeMillis() + skew; }
    private JSONObject shown() { return friends ? cup : week; }
    private int you() { return shown() == null ? -1 : shown().optInt("you", -1); }
    private JSONObject who(int i) { return shown().optJSONArray("people").optJSONObject(i); }
    private String state() { return shown() == null ? "" : shown().optString("phase"); }
    /** Sentado num torneio entre amigos: a conexão tem de voltar se cair. */
    boolean inside() { int i = cup == null ? -1 : cup.optInt("you", -1); return i >= 0 && !cup.optJSONArray("people").optJSONObject(i).optBoolean("out"); }
    private boolean boss() { return inside() && cup.optInt("you") == cup.optInt("boss"); }
    private JSONObject watch() { return Online.msg("week", "key", key()); }
    /** A chave deste aparelho no torneio da semana, sorteada na primeira vez. */
    private String key() {
        String k = g.host.load("semana", "");
        if (k.length() == 32) return k;
        byte[] b = new byte[16];
        new java.security.SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder();
        for (byte v : b) s.append(String.format("%02x", v));
        g.host.save("semana", s.toString());
        return s.toString();
    }

    void open() {
        ranks = rules = false;
        g.go(Game.Screen.CUP);
        if (g.onLan()) return;
        wan.watch = watch();
        wan.ask(wan.watch);
    }
    void back() {
        if (ranks || rules) { ranks = rules = false; return; }
        if (cup != null) { leave(); return; }
        if (sent == null) wan.watch = null;
        wan.send(Online.msg("week", "on", false));
        g.toMenu();
    }
    void leave() {
        g.net.cup = null; cup = null; live = null;
        g.net.send(Online.msg("cup-out"));
        g.offLan();
    }
    /** A conexão acabou. O placar que faltou vai de novo daqui a pouco. */
    void lost(boolean lan) {
        cup = null; live = null; g.net.cup = null;
        if (lan) return;
        week = null; top = null;
        if (sent != null) retryAt = System.currentTimeMillis() + 5000;
    }
    void tick() {
        if (sent == null || System.currentTimeMillis() < retryAt) return;
        retryAt += 8000;                                    // sem resposta até lá, repete
        wan.watch = watch(); wan.ask(sent);
    }
    /** Fim de uma tentativa: repete até o servidor responder. */
    void end(String id, JSONObject result) {
        try { result.put("t", "week-end").put("id", id).put("key", key()); } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
        sent = result;
        retryAt = System.currentTimeMillis() + 8000;
        wan.watch = watch(); wan.ask(sent);
    }
    private void enter(JSONObject m) {
        if (!g.cupName()) return;
        try { g.net.ask(m.put("name", g.who()).put("pic", g.pic)); } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
    }
    void create() { enter(Online.msg("cup-new")); }
    void enter(String code) { enter(Online.msg("cup-enter", "code", code)); }
    void go(int k) { enter(Online.msg("week-go", "key", key(), "k", k)); }

    /* ---------------------------------------------- do servidor */

    void gotWeek(JSONObject m) {
        if (week == null || !week.optString("phase").equals(m.optString("phase"))) phase = page = -1;
        week = m; skew = m.optLong("now") - System.currentTimeMillis();
        if (m.optBoolean("crown")) prize("campeao");
    }
    private List<String> prize(String id) { List<String> l = g.person.award(id); if (!l.isEmpty()) gains = l; return l; }
    /** Devolve título e linha de baixo, ou nulo se não era esta. */
    String[] done(JSONObject m) {
        if (sent == null || !sent.optString("id").equals(m.optString("id"))) return null;
        sent = null; retryAt = 0;
        if (m.optBoolean("ok")) prize("torneio");
        return Cup.done(m);
    }
    void got(JSONObject m) {
        JSONObject was = cup;
        if (was == null || was.optJSONArray("rounds").length() != m.optJSONArray("rounds").length() || !was.optString("phase").equals(m.optString("phase"))) { live = null; phase = page = -1; }
        cup = m; friends = true; skew = m.optLong("now") - System.currentTimeMillis();
        g.net.cup = inside() ? Online.msg("cup-enter", "name", g.who(), "pic", g.pic, "code", m.optString("code"), "key", m.optString("key")) : null;
    }
    void gone() { cup = null; live = null; g.net.cup = null; g.offLan(); }
    void scores(JSONObject m) { live = m.optJSONArray("s"); }
    void top(JSONObject m) { if (m.optBoolean("ever") == ever) top = m.optJSONArray("list"); }
    private void ask(boolean ever) { ranks = true; this.ever = ever; top = null; wan.ask(Online.msg("cup-top", "ever", ever)); }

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
    /** No canto do menu; em pé, Game a põe no pé da tela. */
    void badge(float x, float w) { g.plate("Torneios", x, 9, w, 40, false, g::toCups); }

    void draw(float vw, String notice) {
        up = g.upright(); W = up ? 428 : 600; IN = W - 32; H = up ? UP_H : 348;
        if (ranks) { board(vw); return; }
        if (rules) { text(vw); return; }
        String[] w = friends ? Cup.words(cup, now()) : Cup.week(week, now(), CupScreen::hour);
        float x = (vw - W) / 2 + 16, y = g.card(W, H, w[0]), at = y + 47;
        if (cup == null) {
            float tw = up ? IN / 2 - 3 : 150;
            g.button("Da semana", x, at, tw, 32, !friends, false, () -> tab(false)); g.button("Entre amigos", x + tw + 6, at, tw, 32, friends, false, () -> tab(true));
            if (up) at += 38;
            float nx = up ? 0 : 320;
            g.button(a.fit("Nome: " + g.who(), 15, IN - nx - 10), x + nx, at, IN - nx, 32, false, false, () -> g.host.ask("Seu nome", g.who(), Names.MAX, g::rename));
            at += 35;
        }
        at += 11;
        for (String l : up ? a.wrap(w[1], 16.5f, IN) : new String[] {w[1]}) { a.text(a.fit(l, 16.5f, IN), vw / 2, at, 16.5f, Art.INK, 0, false, false); at += 19; }
        for (String l : up ? a.wrap(w[2], 13.5f, IN) : new String[] {w[2]}) { a.text(a.fit(l, 13.5f, IN), vw / 2, at, 13.5f, SOFT, 0, false, false); at += 16; }
        at -= 3;
        float by = y + H - 54, end = y + H - 60;
        if (!notice.isEmpty()) end -= 14;
        if (friends) party(x, vw, at, end, by); else weekly(x, vw, at, end, by);
        if (!notice.isEmpty()) a.text(a.fit(notice, 13.5f, IN), vw / 2, y + H - 65, 13.5f, 0xff7a1f12, 0, false, false);
    }
    private void tab(boolean friends) { this.friends = friends; phase = page = -1; g.quiet(); }

    /* da semana */

    private void weekly(float x, float vw, float at, float end, float by) {
        JSONObject turn = week == null ? null : week.optJSONObject("turn");
        boolean mine = turn != null && turn.optInt("left") > 0 && now() < turn.optLong("close");
        if (up && mine) end -= 50;
        if (state().equals("dias")) {
            JSONArray l = week.optJSONArray("list");
            int n = l.length();
            float cw = up ? IN : (IN - 8f * (n - 1)) / n, ch = up ? Math.min(150, (end - at - 28) / n - 8) : Math.min(132, end - at - 28);
            for (int k = 0; k < n; k++) day(l.optJSONObject(k), k, x + (up ? 0 : k * (cw + 8)), at + (up ? k * (ch + 8) : 0), cw, ch);
            spots(x, vw, at + (up ? n * (ch + 8) - 8 : ch) + 5);
        } else if (week != null) {
            JSONObject last = week.optJSONObject("last");
            if (state().equals("fim") && last != null && last.optLong("end") == week.optLong("end")) at = podium(vw, x, at, last.optJSONArray("top"));
            matches(x, at, end - at);
        }
        g.button("Voltar", x, by, 100, 40, false, false, this::back);
        if (week == null) return;
        g.button("Regras", x + 106, by, 100, 40, false, false, () -> rules = true);
        g.button("Ranking", x + 212, by, mine && !up ? 100 : IN - 212, 40, false, false, () -> ask(false));
        if (mine) g.button("Tocar a minha partida", up ? x : x + 318, up ? by - 50 : by - 2, up ? IN : IN - 318, 44, true, true, () -> go(0));
    }
    /** Um torneio do dia: quem está na frente, como a pessoa está e o botão de tocar. */
    private void day(JSONObject d, int k, float x, float y, float w, float h) {
        a.rect(x - 1.5f, y - 1.5f, w + 3, h + 3, 0x882a1510);
        a.rect(x, y, w, h, 0xffeed9a4);
        a.text(g.lib.difficulties[d.optInt("diff")], x + w / 2, y + 12, 19, Art.RED, 0, true, false);
        a.text(a.fit(g.title(d.optString("song")) + ", " + d.optInt("lanes") + " notas", 11.5f, w - 8), x + w / 2, y + 28, 11.5f, SOFT, 0, false, false);
        JSONArray top = d.optJSONArray("top");
        int rows = Math.min(top.length(), (int) ((h - 82) / 15));
        if (top.length() == 0) a.text("Ninguém tocou ainda.", x + w / 2, y + 50, 13, Art.INK, 0, false, false);
        for (int i = 0; i < rows; i++) {
            JSONObject p = top.optJSONObject(i);
            String s = num(p.optLong("score"));
            a.text(a.fit(p.optString("name"), 13, w - 16 - a.width(s, 13)), x + 5, y + 43 + i * 15, 13, Art.INK, -1, false, false);
            a.text(s, x + w - 5, y + 43 + i * 15, 13, Art.INK, 1, false, false);
        }
        if (d.has("place")) a.text(a.fit("Você: " + d.optInt("place") + "º, " + num(d.optLong("score")), 13, w - 8), x + w / 2, y + h - 40, 13, MINE, 0, false, false);
        int left = d.optInt("left");
        if (left > 0 && now() < d.optLong("close")) g.button("Tocar (" + left + ")", x + 4, y + h - 32, w - 8, 29, true, false, () -> go(k));
        else a.text(left > 0 ? "Fechado por hoje" : "Já tocou", x + w / 2, y + h - 17, 14, SOFT, 0, false, false);
    }
    private void spots(float x, float vw, float y) {
        JSONArray l = week.optJSONArray("people");
        if (l.length() == 0) return;
        String say = "Já na final:";
        float w = a.width(say, 13.5f) + 8;
        int n = Math.min(l.length(), (int) ((IN - w) / 27));
        float at = vw / 2 - (w + n * 27) / 2;
        a.text(say, at, y + 12, 13.5f, Art.INK, -1, false, false);
        for (int i = 0; i < n; i++) { if (i == you()) a.rect(at + w + i * 27 - 1, y - 1, 26, 26, MINE); a.face(l.optJSONObject(i).optString("pic"), at + w + i * 27, y, 24); }
    }
    private void text(float vw) {
        float x = (vw - W) / 2 + 18, y = g.card(W, H, "Regras do torneio da semana"), at = y + 58, size = up ? 15 : 13;
        for (String r : Cup.rules(week, CupScreen::hour)) {
            a.text("•", x, at, size + 0.5f, Art.RED, -1, false, false);
            StringBuilder b = new StringBuilder();
            for (String t : r.split(" ")) {
                if (b.length() > 0 && a.width(b + " " + t, size) > IN - 20) { a.text(b.toString(), x + 13, at, size, Art.INK, -1, false, false); at += size + 2.5f; b.setLength(0); }
                b.append(b.length() > 0 ? " " : "").append(t);
            }
            a.text(b.toString(), x + 13, at, size, Art.INK, -1, false, false);
            at += up ? 25 : 19;
        }
        g.button("Voltar", vw / 2 - 60, y + H - 46, 120, 34, true, true, this::back);
    }

    /* entre amigos */

    private void party(float x, float vw, float at, float end, float by) {
        if (cup == null) {
            boolean wifi = g.wifi();
            float bw = IN / 2 - 4, h = 54, y = at + (wifi ? 8 : 34);
            g.button("Abrir na internet", x, y, bw, h, true, true, this::create);
            g.button("Entrar com código", x + bw + 8, y, bw, h, false, false, () -> g.host.ask("As quatro letras do torneio", "", 4, s -> enter(s.trim().toUpperCase(Locale.ROOT))));
            if (wifi) {
                a.text("Na mesma Wi-Fi, sem internet:", vw / 2, y + h + 15, 13.5f, SOFT, 0, false, false);
                g.button("Abrir na Wi-Fi", x, y + h + 28, bw, h, false, false, () -> g.lanOpen(true));
                g.button("Procurar na Wi-Fi", x + bw + 8, y + h + 28, bw, h, false, false, () -> g.lanFind(true));
            }
            g.button("Voltar", x, by, 130, 40, false, false, this::back);
            return;
        }
        boolean open = state().equals("aberto"), fin = state().equals("fim"), playing = !open && !fin && inside() && Cup.place(who(you())) == 0;
        if (open) {
            if (inside()) end = setup(x, end);
            people(x, at + 2, end);
        } else {
            if (fin) at = podium(vw, x, at, cup.optJSONArray("people"));
            matches(x, at, end - at);
        }
        g.button(playing ? "Desistir" : "Sair", x, by, 130, 40, false, false, this::back);
        if (open && !inside()) g.button("Entrar no torneio", x + 138, by - 2, IN - 138, 44, true, true, () -> enter(cup.optString("code")));
        else if (open && boss() && cup.optJSONArray("people").length() > 1) g.button("Começar", x + 138, by - 2, IN - 138, 44, true, true, () -> g.net.send(Online.msg("cup-go")));
        else if (fin && boss()) g.button("Jogar de novo", x + 138, by - 2, IN - 138, 44, true, true, () -> g.net.send(Online.msg("cup-again")));
    }
    /** O que se toca. Só quem manda troca. Devolve onde a lista de gente acaba. */
    private float setup(float x, float end) {
        List<Library.Song> all = g.ours();
        String[] diffs = g.lib.difficulties;
        int n = diffs.length, cols = n + Rules.LANES.length;
        float y = end - 33, bw = (IN - 4 * cols) / cols;
        if (up) y -= 35;                                    // em pé, a dificuldade numa linha e as notas na de baixo
        for (int i = 0; i < cols; i++) {
            if (up) {
                int of = i < n ? n : cols - n, k = i < n ? i : i - n;
                float w = (IN - 4 * (of - 1)) / of;
                if (i < n) set(diffs[i], "diff", i, x + k * (w + 4), y, w); else set(Rules.LANES[k] + " notas", "lanes", Rules.LANES[k], x + k * (w + 4), y + 35, w);
                continue;
            }
            float bx = x + i * (bw + 4) + (i < n ? 0 : 4);
            if (i < n) set(diffs[i], "diff", i, bx, y, bw); else set(Rules.LANES[i - n] + " notas", "lanes", Rules.LANES[i - n], bx, y, bw);
        }
        if (all.size() < 2) return y - 4;
        int at = 0;
        for (int i = 0; i < all.size(); i++) if (all.get(i).id.equals(cup.optString("song"))) at = i;
        final String next = all.get((at + 1) % all.size()).id;
        String name = "Música: " + g.title(cup.optString("song"));
        if (boss()) g.button(a.fit(name, 16, IN - 16), x, y - 35, IN, 31, false, false, () -> g.net.send(Online.msg("cup-set", "song", next)));
        else a.text(a.fit(name, 15, IN), x + IN / 2, y - 19, 15, Art.INK, 0, false, false);
        return y - 39;
    }
    private void set(String label, String key, int v, float x, float y, float w) {
        boolean on = cup.optInt(key) == v;
        if (boss() || on) g.button(label, x, y, w, 31, on, false, () -> { if (boss()) g.net.send(Online.msg("cup-set", key, v)); });
        else a.text(label, x + w / 2, y + 16, 13.5f, 0x992a1510, 0, false, false);
    }
    private void people(float x, float y, float end) {
        JSONArray l = cup.optJSONArray("people");
        int cols = up ? 2 : 4, rows = (int) ((end - y) / 27), n = l.length(), room = Math.min(n, rows * cols), show = n > room ? room - 1 : room;
        for (int i = 0; i < show; i++) {
            JSONObject p = l.optJSONObject(i);
            float px = x + i % cols * (up ? 198 : 143), py = y + i / cols * 27;
            a.face(p.optString("pic"), px, py, 24);
            name(p, px + 29, py + 12, 14, up ? 163 : 108, i == you() ? MINE : p.optBoolean("on") ? Art.INK : 0x882a1510);
        }
        if (show < n) a.text("e mais " + (n - show), x + show % cols * (up ? 198 : 143), y + show / cols * 27 + 12, 14, SOFT, -1, false, false);
    }
    private float podium(float vw, float x, float y, JSONArray l) {      // devolve onde a chave continua
        List<JSONObject> best = new ArrayList<>();
        for (int k = 1; k <= 3; k++) for (int i = 0; i < l.length(); i++) if (Cup.place(l.optJSONObject(i)) == k) best.add(l.optJSONObject(i));
        float w = Math.min(150, IN / Math.max(1, best.size())), px = vw / 2 - w * best.size() / 2;
        for (int i = 0; i < best.size(); i++) {
            JSONObject p = best.get(i);
            int k = Cup.place(p);
            float size = k == 1 ? 52 : 38, cx = px + w * i;
            a.face(p.optString("pic"), cx, y + 52 - size, size);
            a.text(k + "º", cx + size + 6, y + 18, 18, Art.RED, -1, true, false);
            name(p, up ? cx : cx + size + 6, y + (up ? 63 : 40), 13.5f, up ? w - 8 : w - size - 10, friends && you() >= 0 && p == who(you()) ? MINE : Art.INK);
        }
        y += up ? 78 : 60;                                  // em pé, o nome fica embaixo do rosto
        if (!friends && !gains.isEmpty()) {
            a.rect(x, y, IN, 22, 0x26a32a16);
            a.text(a.fit("Novo para o seu rosto: " + join(gains), 14, IN - 12), vw / 2, y + 11.5f, 14, Art.RED, 0, false, false);
            y += 28;
        }
        return y;
    }
    private static String join(List<String> l) { StringBuilder b = new StringBuilder(); for (String s : l) b.append(b.length() > 0 ? " e " : "").append(s); return b.toString(); }
    private void matches(float x, float y, float h) {
        final int[] all = Cup.phases(shown());
        JSONArray rounds = shown().optJSONArray("rounds"), limits = shown().optJSONArray("limits");
        if (all.length == 0) return;
        final int last = friends ? rounds.length() - 1 : current(rounds), at = phase < 0 ? last : phase;
        float tw = (IN - 5 * (all.length - 1)) / all.length;
        for (int i = 0; i < all.length; i++) { final int k = i; g.button(Cup.phaseName(all[i]) + (friends ? "" : " (" + hour(limits.optLong(i)) + ")"), x + i * (tw + 5), y, tw, 28, i == at, false, () -> { phase = k == last ? -1 : k; page = -1; }); }
        y += 35; h -= 35;
        int cols = up || all[at] == 1 ? 1 : 2, rows = Math.max(1, Math.min((int) (h / 39), up ? 8 : 4)), per = cols * rows, pages = (all[at] + per - 1) / per;
        float cw = up ? pages > 1 ? IN - 50 : IN : cols == 1 ? 330 : pages > 1 ? 254 : 281, ch = Math.min(56, h / Math.min(rows, (all[at] + cols - 1) / cols)) - 5, x0 = cols == 1 && !up ? x + IN / 2 - cw / 2 : x;
        if (page < 0) for (int i = page = 0; at < rounds.length() && i < all[at]; i++) { JSONObject m = rounds.optJSONArray(at).optJSONObject(i); if (you() >= 0 && (m.optInt("a", -1) == you() || !m.isNull("b") && m.optInt("b") == you())) page = i / per; }      // a da pessoa primeiro
        for (int i = page * per; i < Math.min(all[at], (page + 1) * per); i++) {
            int k = i - page * per;
            float mx = x0 + k % cols * (cw + 6), my = y + k / cols * (ch + 5);
            JSONObject m = at < rounds.length() ? rounds.optJSONArray(at).optJSONObject(i) : null;
            boolean on = m != null && m.optBoolean("on");
            a.rect(mx - 1.5f, my - 1.5f, cw + 3, ch + 3, on ? Art.RED : 0x882a1510);
            a.rect(mx, my, cw, ch, 0xffeed9a4);
            if (m == null || m.isNull("a") && m.isNull("b")) { a.text("A definir", mx + cw / 2, my + ch / 2, 14, 0x882a1510, 0, false, false); continue; }
            JSONArray s = friends && at == last && on && live != null ? live.optJSONArray(i) : null;
            for (int q = 0; q < 2; q++) side(m, q, s == null ? null : s.optJSONArray(q), mx, my + q * ch / 2, cw, ch / 2);
            a.rect(mx, my + ch / 2 - 0.5f, cw, 1, 0x662a1510);
        }
        if (pages > 1) g.button((page + 1) + "/" + pages, x + IN - 44, y, 44, h - 5, false, false, () -> page = (page + 1) % pages);
    }
    /** A fase em que se está, na chave da semana. */
    private int current(JSONArray rounds) {
        JSONObject turn = week.optJSONObject("turn");
        if (turn != null) return turn.optInt("round");
        for (int r = 0; r < rounds.length(); r++) for (int i = 0; i < rounds.optJSONArray(r).length(); i++) if (rounds.optJSONArray(r).optJSONObject(i).isNull("w")) return r;
        return rounds.length() - 1;
    }
    private void side(JSONObject m, int q, JSONArray s, float x, float y, float w, float h) {
        String key = q == 0 ? "a" : "b";
        if (m.isNull(key)) { a.text(friends || m.optBoolean("direct") ? "passa direto" : "a definir", x + 8, y + h / 2, 13, 0x882a1510, -1, false, false); return; }
        int i = m.optInt(key);
        boolean done = !m.isNull("w"), won = done && m.optInt("w") == i;
        if (won) a.rect(x, y, w, h, WON);
        if (s != null) { a.rect(x, y + h - 3, w, 3, DIM); a.rect(x, y + h - 3, w * s.optInt(1) / 1000, 3, Art.RED); }
        JSONObject p = who(i);
        int ink = i == you() ? MINE : done && !won ? 0x992a1510 : Art.INK;
        a.face(p.optString("pic"), x + 2, y + 1, h - 3);
        JSONArray end = m.optJSONArray("s");
        String score = s != null ? num(s.optLong(0)) + "  " + s.optInt(2) + "x" : end != null && !end.isNull(q) ? num(end.optLong(q)) : !friends && done && !m.optBoolean("direct") ? "não tocou" : "";
        float sw = a.width(score, 14);
        name(p, x + h + 4, y + h / 2, 14.5f, w - h - sw - 18, ink);
        a.text(score, x + w - 6, y + h / 2, 14, ink, 1, false, false);
    }
    private void board(float vw) {
        float x = vw / 2 - 190, y = g.card(430, 340, "Ranking dos torneios");
        g.button("Este mês", x, y + 50, 187, 32, !ever, false, () -> ask(false));
        g.button("Desde sempre", x + 193, y + 50, 187, 32, ever, false, () -> ask(true));
        if (top == null || top.length() == 0) a.text(top == null ? "Buscando..." : "Os pontos entram no domingo, com o placar final.", vw / 2, y + 160, 14.5f, Art.INK, 0, false, false);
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
