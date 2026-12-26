package br.guitarrero;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Tela de quem joga pela internet (#111): lista, perfil, desafio, amigos e chat particular. O que se sabe e as falas estão em Folk. Igual a web/js/gente.js.
 *  A pessoa só se apresenta ao servidor depois de ler o aviso de que aparece na lista ("folk"), e só com a conta sem senha. */
final class FolkScreen {
    private static final float W = 600, IN = 568;
    private static final int SOFT = 0xcc2a1510, SAY = 0xff7a1f12, NEW = 0xff14376e;
    private static final String WAKE = "Chamando o servidor... Se ele estava dormindo, leva até um minuto.";
    private static final String[] DAY = {"dom", "seg", "ter", "qua", "qui", "sex", "sáb"};
    private static final java.util.Set<String> MINE = new java.util.HashSet<>(java.util.Arrays.asList("me", "people", "who", "friends", "friend", "chat", "said", "reported", "daring", "dared", "dare-end"));
    final Folk folk = new Folk();
    private final Game g;
    private final Art a;
    private final Online wan;
    private String view = "lista", tab = "lista", said = "", sure = "";
    private Game.Screen from = Game.Screen.MENU;            // para onde se volta
    private int page;
    private String key, name, pic;                          // com que se apresentou
    private JSONObject want;                                // o que escolheu no aviso, até o servidor responder
    private boolean told, busy;                             // já mostrou o aviso nesta visita; o servidor sabe que há música em andamento
    private long askAt, retryAt, callAt, count;             // próxima busca da lista; nova tentativa de conexão; quando o convite apareceu
    private volatile boolean away;                          // o aplicativo saiu da tela: a linha da interface avisa, e a do desenho cuida
    private volatile String typed;                          // mensagem escrita no teclado do aparelho, que responde em outra linha
    private String draft = "";                              // não saiu: volta para quem escreveu
    private Library.Song song;                              // o desafio que a pessoa montou
    private int diff = -1, lanes;
    volatile float scroll;                                  // da conversa: quanto se subiu
    private float tall;

    FolkScreen(Game g, Art a, Online wan) { this.g = g; this.a = a; this.wan = wan; }

    private static long clock() { return System.nanoTime() / 1000000; }
    private static String num(long n) { return String.format(Locale.GERMANY, "%,d", n); }
    private String secret() { return g.cloud == null ? null : g.cloud.secret(); }
    private boolean agreed() { return g.host.load("folk", "").equals("1"); }
    static boolean mine(JSONObject m) { return MINE.contains(m.optString("t")); }

    /* ---------------------------------------------- conta e conexão */

    /** A conta, o nome ou o rosto podem ter mudado: apresenta-se de novo se preciso. */
    private void same() {
        String k = secret(), n = g.who(), p = g.pic;
        if (k != null && !agreed()) k = null;
        if (k == null ? key == null : k.equals(key) && n.equals(name) && p.equals(pic)) return;
        key = k; name = n; pic = p;
        if (k == null) { wan.me = null; if (folk.id != null) wan.send(Online.msg("me", "name", "Ninguém")); folk.clear(); return; }
        hello();
        if (wan.open()) wan.send(wan.me); else wan.connect();
    }
    private void hello() {
        JSONObject m = Online.msg("me", "key", key, "name", name, "pic", pic);
        try { if (want != null) m.put("show", want.getBoolean("show")); } catch (JSONException e) { throw new IllegalStateException(e); }
        wan.me = m;
    }
    private void agree(boolean show) { g.host.save("folk", "1"); want = Online.msg("me-set", "show", show); key = null; said = WAKE; same(); }
    /** Fora da tela a pessoa não está no jogo: some da lista, e volta quando o jogo volta. */
    void pause() { if (wan.me == null) return; away = true; wan.close(); }
    void lost() {
        if (folk.talk != null && !folk.talk.wait.isEmpty() && draft.isEmpty()) draft = folk.talk.wait.get(0).optString("text");
        folk.clear();
        if (wan.me != null) retryAt = clock() + 8000 + (long) (Math.random() * 8000);
        if (g.screen == Game.Screen.FOLK) { view = tab; said = "Sem conexão com o servidor. Tentando de novo..."; }
    }
    /** A cada quadro. playing: há música em andamento, e ninguém chama nem avisa. */
    void tick(boolean playing) {
        long now = clock();
        if (away) { away = false; folk.clear(); retryAt = 0; if (view.equals("conversa") || view.equals("perfil")) view = tab; if (wan.me != null) wan.connect(); }
        same();
        if (retryAt != 0 && now >= retryAt) { retryAt = 0; if (wan.me != null) wan.connect(); }
        folk.tick(now);
        if (folk.id != null && playing != busy) { busy = playing; wan.send(Online.msg("busy", "on", busy)); }
        if (g.screen == Game.Screen.MENU && !told && secret() != null && !agreed()) { told = true; open(); }
        if (g.screen == Game.Screen.FOLK && folk.id != null && view.equals("lista") && page == 0 && now >= askAt) { askAt = now + 5000; wan.send(Online.msg("people")); }
        String t = typed;
        if (t != null) { typed = null; write(t); }
    }

    void open() {
        if (g.screen != Game.Screen.FOLK) from = g.screen;
        g.go(Game.Screen.FOLK);
        if (wan.me != null) wan.connect();
        go(folk.id != null && folk.news() > 0 ? "amigos" : "lista", null);
    }
    /** O perfil de alguém da sala ou do resultado. */
    void see(String id) { from = g.screen; g.go(Game.Screen.FOLK); go("perfil", id); }
    private void go(String v, String id) {
        view = v; sure = ""; said = ""; page = 0; askAt = 0; scroll = 0;
        if (v.equals("lista") || v.equals("amigos")) { tab = v; folk.who = null; }
        if (!v.equals("conversa")) folk.talk = null;
        if (folk.id == null) return;
        if (v.equals("amigos")) wan.send(Online.msg("friends"));
        if (v.equals("perfil") && id != null) { folk.who = null; wan.send(Online.msg("who", "id", id)); }
        if (v.equals("conversa")) { draft = ""; wan.send(Online.msg("chat", "id", id)); }
    }
    void back() {
        if (folk.id == null || view.equals("lista") || view.equals("amigos")) { folk.talk = null; said = ""; if (from == Game.Screen.MENU) g.toMenu(); else g.go(from); }
        else if (view.equals("conversa") && folk.who != null) go("perfil", null);
        else if (from == Game.Screen.ROOM || from == Game.Screen.END) { view = tab; g.go(from); }
        else go(tab, null);
    }

    /* ---------------------------------------------- do servidor */

    void got(JSONObject m) {
        String t = m.optString("t");
        boolean here = g.screen == Game.Screen.FOLK;
        if (t.equals("said") && !m.isNull("err") && folk.talk != null) for (JSONObject w : folk.talk.wait) if (w.optLong("c") == m.optLong("c") && draft.isEmpty()) draft = w.optString("text");      // não saiu: volta para onde foi escrita
        String text = folk.got(m, clock());
        if (t.equals("me")) {
            if (folk.id != null) {
                if (want != null && want.optBoolean("show") != folk.show) wan.send(want);      // já tinha perfil de outro aparelho: vale o que escolheu agora
                want = null; busy = false;
                if (key != null) hello();
                if (here && folk.list == null) go(tab, null);
            } else if (here) said = "A conta deste aparelho não foi reconhecida. Abra Guardar progresso, nas Opções.";
        }
        if (t.equals("said") && !m.optBoolean("me") && m.isNull("err") && here && folk.talk != null && folk.talk.id.equals(m.optString("id"))) wan.send(Online.msg("read", "id", m.optString("id"), "n", m.optLong("n")));
        if (t.equals("dared") && folk.dare != null) { callAt = clock(); g.first(); if (house(folk.dare.song) == null) answer(false); }
        if (t.equals("reported")) { go("lista", null); said = "Denúncia enviada. Essa pessoa foi bloqueada e não encontra mais você."; }
        if (!text.isEmpty()) said = text;
    }
    void err(JSONObject m) { said = m.optString("text"); }
    private Library.Song house(String id) { for (Library.Song s : g.ours()) if (s.id.equals(id)) return s; return null; }

    /* ---------------------------------------------- convite */

    private void answer(boolean yes) { Folk.Dare d = folk.dare; folk.dare = null; if (d != null) wan.send(Online.msg("dare-back", "id", d.id, "on", yes)); }
    boolean calling() { return folk.dare != null; }
    void refuse() { answer(false); }
    void invite(float vw) {
        Folk.Dare d = folk.dare;
        long now = clock();
        Library.Song s = house(d.song);
        g.only();
        a.rect(0, 0, vw, Art.H, 0x99000000);
        float y = g.card(460, 236, d.name + " desafia você"), x = vw / 2 - 206;
        a.face(d.pic, x, y + 56, 76);
        a.text(a.fit(s == null ? "" : s.title, 17, 320), x + 90, y + 70, 17, Art.INK, -1, false, false);
        a.text(g.lib.difficulties[Math.max(0, Math.min(3, d.diff))] + ", " + d.lanes + " notas", x + 90, y + 91, 14.5f, Art.INK, -1, false, false);
        a.text("Sem feitiço: ganha quem fizer mais pontos.", x + 90, y + 111, 13.5f, SOFT, -1, false, false);
        a.text("Vale por mais " + Folk.secs(d.until - now), x + 90, y + 130, 13.5f, SAY, -1, false, false);
        g.button("Aceitar", x + 152, y + 160, 260, 48, true, true, () -> { if (clock() - callAt > 500) answer(true); });       // o convite pode aparecer debaixo de um toque que já vinha
        g.button("Agora não", x, y + 162, 140, 44, false, false, () -> { if (clock() - callAt > 500) answer(false); });
    }

    /* ---------------------------------------------- desenho */

    void badge() { int n = folk.id == null ? 0 : folk.news(); g.button(n > 0 ? "Jogadores (" + n + ")" : "Jogadores", 128, 9, 104, 46, n > 0, false, this::open); }

    /** Quebra em linhas; palavra maior que a linha é cortada. */
    private List<String> fold(String s, float size, float w) {
        List<String> l = new ArrayList<>();
        String now = "";
        for (String t : s.split(" ")) {
            if (!now.isEmpty() && a.width(now + " " + t, size) > w) { l.add(now); now = ""; }
            now = now.isEmpty() ? t : now + " " + t;
            while (a.width(now, size) > w) {
                int k = now.offsetByCodePoints(0, 1);
                while (k < now.length() && a.width(now.substring(0, now.offsetByCodePoints(k, 1)), size) <= w) k = now.offsetByCodePoints(k, 1);
                if (k >= now.length()) break;
                l.add(now.substring(0, k)); now = now.substring(k);
            }
        }
        l.add(now);
        return l;
    }
    private float text(String s, float x, float y, float size, float w, int ink, int max) {
        List<String> l = fold(s, size, w);
        for (int i = 0; i < Math.min(max, l.size()); i++, y += size * 1.3f) a.text(i == max - 1 && l.size() > max ? a.fit(l.get(i) + "...", size, w) : l.get(i), x, y, size, ink, -1, false, false);
        return y;
    }
    /** O que não tem volta pede dois toques. */
    private void twice(String id, String name, float x, float y, float w, float h, Runnable go) {
        boolean now = sure.equals(id);
        g.button(now ? "Tem certeza?" : name, x, y, w, h, now, false, () -> { if (now) { sure = ""; go.run(); } else sure = id; });
    }

    void draw(float vw) {
        float x = vw / 2 - IN / 2;
        if (secret() == null) { out(vw, x); return; }
        if (!agreed()) { ask(vw, x); return; }
        if (folk.id == null) {
            float y = g.card(W, 210, "Jogadores");
            text(said.isEmpty() ? WAKE : said, x, y + 80, 15, IN, Art.INK, 3);
            g.button("Voltar", x, y + 154, 130, 38, false, false, this::back);
            return;
        }
        if (view.equals("perfil")) profile(vw, x); else if (view.equals("conversa")) talk(vw, x); else lists(vw, x);
    }
    private void out(float vw, float x) {
        float y = g.card(W, 250, "Jogadores");
        text("Veja quem está jogando pela internet, desafie por pontos, faça amigos e converse. Para isso o jogo precisa saber quem é você: é a mesma conta que guarda o seu progresso, sem senha e sem e-mail.", x, y + 70, 15, IN, Art.INK, 5);
        g.button("Voltar", x, y + 188, 130, 44, false, false, this::back);
        if (g.cloud != null) g.button("Guardar meu progresso", x + 140, y + 186, IN - 140, 48, true, true, g::toCloud);
    }
    private void ask(float vw, float x) {
        float y = g.card(W, 270, "Jogadores");
        float at = text("Agora quem tem conta aparece na lista de jogadores. Os outros veem seu nome, seu rosto, suas conquistas, seus recordes nas músicas do jogo e se você está tocando. As suas músicas não aparecem.", x, y + 68, 15, IN, Art.INK, 5);
        text("Dá para mudar quando quiser, nesta tela.", x, at + 8, 15, IN, Art.INK, 1);
        g.button("Ficar fora da lista", x, y + 206, 200, 44, false, false, () -> agree(false));
        g.button("Aparecer na lista", x + 210, y + 204, IN - 210, 48, true, true, () -> agree(true));
    }

    private void lists(float vw, float x) {
        boolean all = view.equals("lista");
        float y = g.card(W, 348, "Jogadores"), at = y + 47;
        g.button("Jogando agora", x, at, 160, 32, all, false, () -> go("lista", null));
        g.button(folk.news() > 0 ? "Amigos (" + folk.news() + ")" : "Amigos", x + 166, at, 160, 32, !all, false, () -> go("amigos", null));
        List<JSONObject> l = new ArrayList<>(all ? folk.list == null ? new ArrayList<>() : folk.list : folk.friends);
        int friends = l.size();
        if (!all) l.addAll(folk.blocked);
        String say = !said.isEmpty() ? said : all ? folk.list == null ? "Procurando..." : Folk.people(folk.total, folk.show) : l.isEmpty() ? "Ninguém ainda. Abra o perfil de quem está jogando e toque em Adicionar amigo." : "";
        a.text(a.fit(say, 13.5f, IN), vw / 2, at + 44, 13.5f, said.isEmpty() ? Art.INK : SAY, 0, false, false);
        final int per = 8, pages = Math.max(1, ((all ? Math.max(folk.total, l.size()) : l.size()) + per - 1) / per);
        page = Math.min(page, pages - 1);
        for (int i = page * per; i < Math.min(l.size(), (page + 1) * per); i++) {
            JSONObject p = l.get(i);
            int k = i - page * per;
            float bx = x + k % 2 * 287, by = at + 58 + k / 2 * 45;
            boolean fresh = !all && i < friends && (p.optInt("news") > 0 || p.optString("state").equals("asks")), off = !all && !p.optBoolean("online");
            String who = p.optString("id");
            g.button("", bx, by, 281, 41, false, false, () -> go("perfil", who));
            a.face(p.optString("pic"), bx + 4, by + 3, 35);
            a.text(a.fit(p.optString("name"), 15.5f, 230), bx + 46, by + 13, 15.5f, off && !fresh ? 0x992a1510 : Art.INK, -1, false, false);
            a.text(a.fit(all ? Folk.line(p) : i < friends ? Folk.friend(p) : "Na sua lista de bloqueados", 12, 230), bx + 46, by + 30, 12, fresh ? NEW : SOFT, -1, false, false);
        }
        float by = y + 292;
        g.button("Voltar", x, by, 90, 40, false, false, this::back);
        g.flip("Aparecer na lista", "Ligado, veem e desafiam você", folk.show, x + 96, by, 238, () -> wan.send(Online.msg("me-set", "show", !folk.show)));
        g.flip("Chat", "Com amigos", folk.chat, x + 340, by, pages > 1 ? 166 : IN - 340, () -> wan.send(Online.msg("me-set", "chat", !folk.chat)));
        if (pages > 1) g.button((page + 1) + "/" + pages, x + 512, by, IN - 512, 40, false, false, () -> {
            page = (page + 1) % pages;
            if (all && folk.list.size() < Math.min(folk.total, (page + 1) * per)) wan.send(Online.msg("people", "at", folk.list.size()));
        });
    }

    private void profile(float vw, float x) {
        JSONObject w = folk.who;
        float y = g.card(W, 348, w == null ? "Jogadores" : w.optString("name")), at = y + 52, col = 270, by = y + 296;
        g.button("Voltar", x, by, 90, 38, false, false, this::back);
        if (w == null) { a.text(a.fit(said.isEmpty() ? "Buscando..." : said, 15, IN), vw / 2, y + 150, 15, Art.INK, 0, false, false); return; }
        String id = w.optString("id"), friend = w.optString("friend");
        boolean blocked = w.optBoolean("blocked"), online = w.optBoolean("online");
        a.face(w.optString("pic"), x, at, 62);
        a.text(Folk.status(w), x + 72, at + 18, 15.5f, Art.INK, -1, false, false);
        a.text(a.fit(Folk.record(w), 13.5f, col - 72), x + 72, at + 40, 13.5f, SOFT, -1, false, false);
        at += 70;
        if (blocked) g.button("Desbloquear", x, at, col, 38, true, false, () -> { wan.send(Online.msg("block", "id", id, "on", false)); wan.send(Online.msg("who", "id", id)); });
        else if (friend.equals("yes")) {
            g.button("Conversar", x, at, 124, 38, true, false, () -> go("conversa", id));
            twice("amigo", Folk.button("yes"), x + 130, at, col - 130, 38, () -> wan.send(Online.msg("friend", "id", id, "on", false)));
        } else {
            boolean asks = friend.equals("asks");
            g.button(Folk.button(friend), x, at, asks ? 164 : col, 38, asks, false, () -> wan.send(Online.msg("friend", "id", id, "on", !friend.equals("asked"))));
            if (asks) g.button("Recusar", x + 170, at, col - 170, 38, false, false, () -> wan.send(Online.msg("friend", "id", id, "on", false)));
        }
        at += 50;
        JSONArray best = w.optJSONArray("best"), got = w.optJSONArray("got");
        if (best != null && best.length() > 0) {
            a.text("Recordes nas músicas do jogo", x, at, 14, Art.RED, -1, false, false); at += 17;
            for (int i = 0; i < Math.min(2, best.length()); i++, at += 16) {
                JSONObject b = best.optJSONObject(i);
                String s = num(b.optLong("score"));
                a.text(a.fit(g.title(b.optString("song")) + ", " + g.lib.difficulties[b.optInt("diff")] + ", " + b.optInt("lanes") + " notas", 12.5f, col - 10 - a.width(s, 12.5f)), x, at, 12.5f, Art.INK, -1, false, false);
                a.text(s, x + col, at, 12.5f, Art.INK, 1, false, false);
            }
            at += 6;
        }
        List<String> marks = g.person.names(got);
        a.text(marks.isEmpty() ? "Conquistas" : "Conquistas (" + marks.size() + ")", x, at, 14, Art.RED, -1, false, false); at += 17;
        StringBuilder all = new StringBuilder();
        for (String s : marks) all.append(all.length() > 0 ? ", " : "").append(s);
        text(marks.isEmpty() ? "Nenhuma ainda." : all.toString(), x, at, 12.5f, col, Art.INK, Math.max(1, (int) ((by - 6 - at) / 16.25f) + 1));

        float rx = x + col + 16, rw = IN - col - 16;
        at = y + 58;
        if (blocked) text("Você bloqueou essa pessoa: ela não encontra você, não desafia nem conversa.", rx, at, 14, rw, SOFT, 4);
        else if (online) dare(w, id, rx, rw, at);
        else text("Quando essa pessoa entrar no jogo, dá para desafiar daqui.", rx, at, 14, rw, SOFT, 4);
        if (!said.isEmpty()) text(said, rx, y + 271, 13, rw, SAY, 2);
        if (blocked) return;
        twice("bloquear", "Bloquear", x + 96, by, 110, 38, () -> { wan.send(Online.msg("block", "id", id, "on", true)); String n = w.optString("name"); go(tab, null); said = "Pronto: você e " + n + " não se encontram mais por aqui."; });
        twice("denunciar", "Denunciar", x + 212, by, 110, 38, () -> wan.send(Online.msg("report", "id", id)));
        text("Denunciar bloqueia na hora e guarda uma cópia da conversa por 30 dias, para quem cuida do jogo ler.", x + 332, by + 8, 11, IN - 332, SOFT, 3);
    }
    private void dare(JSONObject w, String id, float x, float rw, float at) {
        List<Library.Song> all = g.ours();
        if (song == null) song = g.song != null && g.song.root == null ? g.song : all.get(0);
        if (diff < 0) { diff = g.hard(); lanes = g.wide(); }
        a.text("Desafio por pontos", x, at, 17, Art.RED, -1, true, false);
        text("Mesma música e mesma dificuldade, sem feitiço. Ganha quem fizer mais pontos.", x, at + 20, 12.5f, rw, SOFT, 2);
        at += 48;
        g.button(a.fit(song.title + (all.size() > 1 ? "  >" : ""), 14.5f, rw - 12), x, at, rw, 32, false, false, () -> { int k = 0; for (int i = 0; i < all.size(); i++) if (all.get(i).id.equals(song.id)) k = i; song = all.get((k + 1) % all.size()); });
        at += 37;
        float bw = (rw - 12) / 4;
        for (int i = 0; i < 4; i++) { final int k = i; g.button(g.lib.difficulties[i], x + i * (bw + 4), at, bw, 32, diff == i, false, () -> diff = k); }
        at += 37;
        a.text("Notas", x, at + 16, 14, Art.INK, -1, false, false);
        int n = Rules.LANES.length;
        bw = (rw - 48 - 4 * (n - 1)) / n;
        for (int i = 0; i < n; i++) { final int k = Rules.LANES[i]; g.button("" + k, x + 48 + i * (bw + 4), at, bw, 32, lanes == k, false, () -> lanes = k); }
        at += 38;
        if (folk.mine != null) {
            a.text(a.fit("Esperando " + folk.mine.name + ": " + Folk.secs(folk.mine.until - clock()), 13.5f, rw - 96), x, at + 21, 13.5f, Art.INK, -1, false, false);
            g.button("Desistir", x + rw - 90, at, 90, 42, false, false, () -> wan.send(Online.msg("dare-off")));
        } else if (w.optBoolean("busy")) a.text("Dá para desafiar quando a música acabar.", x, at + 21, 13.5f, SOFT, -1, false, false);
        else g.button("Desafiar", x, at, rw, 42, true, true, () -> { said = ""; wan.send(Online.msg("dare", "id", id, "song", song.id, "diff", diff, "lanes", lanes)); });
    }

    /* conversa */

    static String when(long t) {
        Calendar c = Calendar.getInstance(), n = Calendar.getInstance();
        c.setTimeInMillis(t);
        String h = String.format(Locale.US, "%02d:%02d", c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE));
        return c.get(Calendar.DAY_OF_YEAR) == n.get(Calendar.DAY_OF_YEAR) ? h : DAY[c.get(Calendar.DAY_OF_WEEK) - 1] + " " + h;
    }
    private void talk(float vw, float x) {
        Folk.Talk t = folk.talk;
        float y = g.card(W, 348, t == null ? "Jogadores" : t.name), top = y + 46, end = y + 262, by = y + 288;
        g.button("Voltar", x, by, 90, 44, false, false, this::back);
        if (t == null) { a.text(a.fit(said.isEmpty() ? "Abrindo a conversa..." : said, 15, IN), vw / 2, y + 150, 15, Art.INK, 0, false, false); return; }
        a.rect(x, top, IN, end - top, 0x182a1510);
        scroll = Math.max(0, Math.min(scroll, tall - (end - top) + 8));
        a.c.save(); a.c.clipRect(x, top, x + IN, end);
        float at = end - 6 + scroll, all = 0;
        for (int i = t.wait.size() - 1; i >= 0; i--) { float h = bubble(t.wait.get(i).optString("text"), "Enviando...", true, true, x, at, top, end); at -= h; all += h; }
        for (int i = t.list.size() - 1; i >= 0; i--) { JSONObject m = t.list.get(i); boolean me = m.optBoolean("me"); float h = bubble(m.optString("text"), (me ? "Você" : t.name) + ", " + when(m.optLong("at")), me, false, x, at, top, end); at -= h; all += h; }
        a.c.restore();
        tall = all;
        if (t.list.isEmpty() && t.wait.isEmpty()) a.text("Nenhuma mensagem. Diga oi!", vw / 2, (top + end) / 2, 15, SOFT, 0, false, false);
        String off = !folk.chat ? "Seu chat está desligado." : t.off ? t.name + " desligou o chat." : "";
        a.text(a.fit(!said.isEmpty() ? said : !off.isEmpty() ? off : "Cada mensagem some " + Folk.DAYS + " dias depois de enviada. Conversa denunciada pode ser lida por quem cuida do jogo.", 12, IN), vw / 2, y + 274, 12, said.isEmpty() ? SOFT : SAY, 0, false, false);
        if (tall > end - top) {
            g.button("Antes", x + 96, by, 62, 44, false, false, () -> scroll += 150);
            g.button("Depois", x + 162, by, 62, 44, false, false, () -> scroll -= 150);
        }
        float bx = tall > end - top ? x + 230 : x + 96;
        if (off.isEmpty()) g.button(a.fit(draft.isEmpty() ? "Escrever" : draft, 17, x + IN - bx - 16), bx, by, x + IN - bx, 44, true, draft.isEmpty(), () -> g.host.ask("Mensagem para " + t.name, draft, Folk.LETTERS, s -> typed = s));
    }
    /** Um balão, com o pé em bottom. Devolve a altura; fora da vista, só mede. */
    private float bubble(String s, String foot, boolean me, boolean going, float x, float bottom, float top, float end) {
        List<String> l = fold(s, 14.5f, 390);
        float h = l.size() * 18 + 21, w = a.width(foot, 11), y = bottom - h;
        if (bottom < top || y > end) return h + 6;
        for (String t : l) w = Math.max(w, a.width(t, 14.5f));
        float bx = me ? x + IN - 8 - w - 18 : x + 8;
        a.rect(bx, y, w + 18, h, me ? 0xffd9e3b8 : 0xfff3deab);
        for (int i = 0; i < l.size(); i++) a.text(l.get(i), bx + 9, y + 12 + i * 18, 14.5f, going ? SOFT : Art.INK, -1, false, false);
        a.text(foot, bx + 9, y + h - 9, 11, SOFT, -1, false, false);
        return h + 6;
    }
    private void write(String s) {
        s = s.trim();
        draft = s;
        if (s.isEmpty() || folk.talk == null) return;
        if (!wan.open()) { said = "Sem conexão agora. Sua mensagem continua escrita aqui."; return; }
        if (s.codePointCount(0, s.length()) > Folk.LETTERS) s = s.substring(0, s.offsetByCodePoints(0, Folk.LETTERS));
        said = ""; draft = ""; scroll = 0;
        folk.write(s, ++count);
        wan.send(Online.msg("say", "id", folk.talk.id, "text", s, "c", count));
    }
}
