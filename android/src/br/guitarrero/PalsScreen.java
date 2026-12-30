package br.guitarrero;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Tela de quem joga pela internet (#111): lista, perfil, desafio, amigos e chat particular. O que se sabe e as falas estão em Pals. Igual a web/js/gente.js.
 *  A pessoa só se apresenta ao servidor depois de ler o aviso de que aparece na lista ("folk"), e só com a conta sem senha. */
final class PalsScreen {
    static final float UP_H = 640;                          // altura da folha em pé
    private boolean up;                                     // tela em pé: uma coluna só
    private float W = 600, IN = 568, H = 348;
    private static final int SOFT = 0xcc2a1510, SAY = 0xff7a1f12, NEW = 0xff14376e;
    private static final String WAKE = "Chamando o servidor... Se ele estava dormindo, leva até um minuto.";
    private static final String[] DAY = {"dom", "seg", "ter", "qua", "qui", "sex", "sáb"};
    private static final java.util.Set<String> MINE = new java.util.HashSet<>(java.util.Arrays.asList("me", "people", "who", "friends", "friend", "chat", "said", "reported", "daring", "dared", "dare-end", "yard", "yard-said", "yard-dots", "yard-reported", "yard-off"));
    final Pals data = new Pals();
    private final Game g;
    private final Art a;
    private final Online wan;
    private String view = "lista", tab = "lista", said = "", sure = "";
    private Game.Screen from = Game.Screen.MENU;            // para onde se volta
    private int page;
    private String key, name, pic;                          // com que se apresentou
    private JSONObject want;                                // o que escolheu no aviso, até o servidor responder
    private boolean told, busy;                             // já mostrou o aviso nesta visita; o servidor sabe que há música em andamento
    private long askAt, count;                              // próxima busca da lista
    long callAt, retryAt;                                   // quando o convite apareceu; nova tentativa de conexão
    private volatile boolean away;                          // o aplicativo saiu da tela: a linha da interface avisa, e a do desenho cuida
    private volatile String typed;                          // mensagem escrita no teclado do aparelho, que responde em outra linha
    private String draft = "";                              // não saiu: volta para quem escreveu
    private Library.Song song;                              // o desafio que a pessoa montou
    private int diff = -1, lanes;
    final Speech log;

    PalsScreen(Game g, Art a, Online wan) { this.g = g; this.a = a; this.wan = wan; log = new Speech(g, a); }

    static long clock() { return System.nanoTime() / 1000000; }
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
        if (k == null) { wan.me = null; if (data.id != null) wan.send(Online.msg("me", "name", "Ninguém")); data.clear(); return; }
        hello();
        if (wan.open()) wan.send(wan.me); else wan.connect();
    }
    private void hello() {
        JSONObject m = Online.msg("me", "key", key, "name", name, "pic", pic);
        try { if (want != null) m.put("show", want.getBoolean("show")); } catch (JSONException e) { throw new IllegalStateException(e); }
        wan.me = m;
    }
    void agree(boolean show) { g.host.save("folk", "1"); want = Online.msg("me-set", "show", show); key = null; said = WAKE; same(); }
    /** Fora da tela a pessoa não está no jogo: some da lista, e volta quando o jogo volta. */
    void pause() { if (wan.me == null) return; away = true; wan.close(); }
    void lost() {
        g.roda.lost();
        if (data.talk != null && !data.talk.wait.isEmpty() && draft.isEmpty()) draft = data.talk.wait.get(0).optString("text");
        data.clear();
        if (wan.me != null) retryAt = clock() + 8000 + (long) (Math.random() * 8000);
        if (g.screen == Game.Screen.PALS) { view = tab; said = "Sem conexão com o servidor. Tentando de novo..."; }
    }
    /** A cada quadro. playing: há música em andamento, e ninguém chama nem avisa. */
    void tick(boolean playing) {
        long now = clock();
        if (away) { away = false; data.clear(); g.roda.lost(); retryAt = 0; if (view.equals("conversa") || view.equals("perfil")) view = tab; if (wan.me != null) wan.connect(); }
        same();
        if (retryAt != 0 && now >= retryAt) { retryAt = 0; if (wan.me != null) wan.connect(); }
        data.tick(now);
        if (data.id != null && playing != busy) { busy = playing; wan.send(Online.msg("busy", "on", busy)); }
        if (g.screen == Game.Screen.MENU && !told && secret() != null && !agreed()) { told = true; open(); }
        if (g.screen == Game.Screen.PALS && data.id != null && view.equals("lista") && page == 0 && now >= askAt) { askAt = now + 5000; wan.send(Online.msg("people")); }
        String t = typed;
        if (t != null) { typed = null; write(t); }
    }

    void open() {
        if (g.screen != Game.Screen.PALS) from = g.screen;
        g.go(Game.Screen.PALS);
        if (wan.me != null) wan.connect();
        go(data.id != null && data.news() > 0 ? "amigos" : "lista", null);
    }
    /** O perfil de alguém da sala ou do resultado. */
    void see(String id) { from = g.screen; g.go(Game.Screen.PALS); go("perfil", id); }
    private void go(String v, String id) {
        view = v; sure = ""; said = ""; page = 0; askAt = 0; log.scroll = 0;
        if (v.equals("lista") || v.equals("amigos")) { tab = v; data.who = null; }
        if (!v.equals("conversa")) data.talk = null;
        if (data.id == null) return;
        if (v.equals("amigos")) wan.send(Online.msg("friends"));
        if (v.equals("perfil") && id != null) { data.who = null; wan.send(Online.msg("who", "id", id)); }
        if (v.equals("conversa")) { draft = ""; wan.send(Online.msg("chat", "id", id)); }
    }
    void back() {
        if (data.id == null || view.equals("lista") || view.equals("amigos")) { data.talk = null; said = ""; if (from == Game.Screen.MENU) g.toMenu(); else g.go(from); }
        else if (view.equals("conversa") && data.who != null) go("perfil", null);
        else if (from == Game.Screen.ROOM || from == Game.Screen.END || from == Game.Screen.YARD) { view = tab; g.go(from); }
        else go(tab, null);
    }

    /* ---------------------------------------------- do servidor */

    void got(JSONObject m) {
        String t = m.optString("t");
        if (t.startsWith("yard")) { g.roda.got(m); return; }
        boolean here = g.screen == Game.Screen.PALS;
        if (t.equals("said") && !m.isNull("err") && data.talk != null) for (JSONObject w : data.talk.wait) if (w.optLong("c") == m.optLong("c") && draft.isEmpty()) draft = w.optString("text");      // não saiu: volta para onde foi escrita
        String text = data.got(m, clock());
        if (t.equals("me")) {
            g.roda.known(data.id != null);
            if (data.id != null) {
                if (want != null && want.optBoolean("show") != data.show) wan.send(want);      // já tinha perfil de outro aparelho: vale o que escolheu agora
                want = null; busy = false;
                if (key != null) hello();
                if (here && data.list == null) go(tab, null);
            } else if (here) said = "A conta deste aparelho não foi reconhecida. Abra Guardar progresso, nas Opções.";
        }
        if (t.equals("said") && !m.optBoolean("me") && m.isNull("err") && here && data.talk != null && data.talk.id.equals(m.optString("id"))) wan.send(Online.msg("read", "id", m.optString("id"), "n", m.optLong("n")));
        if (t.equals("dared") && data.dare != null) { callAt = clock(); g.first(); if (house(data.dare.song) == null) answer(false); }
        if (t.equals("reported")) { go("lista", null); said = "Denúncia enviada. Essa pessoa foi bloqueada e não encontra mais você."; }
        if (!text.isEmpty()) said = text;
    }
    void err(JSONObject m) { said = m.optString("text"); }
    private Library.Song house(String id) { for (Library.Song s : g.ours()) if (s.id.equals(id)) return s; return null; }

    /* ---------------------------------------------- convite */

    private void answer(boolean yes) { Pals.Dare d = data.dare; data.dare = null; if (d != null) wan.send(Online.msg("dare-back", "id", d.id, "on", yes)); }
    boolean calling() { return data.dare != null; }
    void refuse() { answer(false); }
    void invite(float vw) {
        Pals.Dare d = data.dare;
        long now = clock();
        Library.Song s = house(d.song);
        g.only();
        a.rect(0, -g.lift, vw, Art.H + 2 * g.lift, 0x99000000);
        float w = Math.min(460, vw - 12), in = w - 48, x = vw / 2 - in / 2, y = g.card(w, 236, d.name + " desafia você"), no = in < 400 ? 104 : 140;
        a.face(d.pic, x, y + 56, 76);
        a.text(a.fit(s == null ? "" : s.title, 17, in - 90), x + 90, y + 70, 17, Art.INK, -1, false, false);
        a.text(g.lib.difficulties[Math.max(0, Math.min(3, d.diff))] + ", " + d.lanes + " notas", x + 90, y + 91, 14.5f, Art.INK, -1, false, false);
        String rule = "Sem feitiço: ganha quem fizer mais pontos.";
        a.text(rule, x + 90, y + 111, 13.5f * Math.min(1, (in - 90) / a.width(rule, 13.5f)), SOFT, -1, false, false);
        a.text("Vale por mais " + Pals.secs(d.until - now), x + 90, y + 130, 13.5f, SAY, -1, false, false);
        g.button("Aceitar", x + no + 12, y + 160, in - no - 12, 48, true, true, () -> { if (clock() - callAt > 500) answer(true); });       // o convite pode aparecer debaixo de um toque que já vinha
        g.button("Agora não", x, y + 162, no, 44, false, false, () -> { if (clock() - callAt > 500) answer(false); });
    }

    /* ---------------------------------------------- desenho */

    /** O nome no atalho do Início, com as novidades. */
    String label() { int n = data.id == null ? 0 : data.news(); return n > 0 ? "Jogadores (" + n + ")" : "Jogadores"; }

    private float text(String s, float x, float y, float size, float w, int ink, int max) {
        List<String> l = Speech.fold(a, s, size, w);
        for (int i = 0; i < Math.min(max, l.size()); i++, y += size * 1.3f) a.text(i == max - 1 && l.size() > max ? a.fit(l.get(i) + "...", size, w) : l.get(i), x, y, size, ink, -1, false, false);
        return y;
    }
    private void middle(String s, float vw, float y, float size, int ink) { middle(a, s, vw, y, size, IN, up ? 2 : 1, ink); }
    /** No meio da folha, em até max linhas. */
    static void middle(Art a, String s, float vw, float y, float size, float w, int max, int ink) {
        List<String> l = max == 1 ? java.util.Collections.singletonList(s) : Speech.fold(a, s, size, w);
        for (int i = 0; i < Math.min(max, l.size()); i++) a.text(a.fit(i == max - 1 && l.size() > max ? l.get(i) + "..." : l.get(i), size, w), vw / 2, y + i * (size + 3), size, ink, 0, false, false);
    }
    /** O que não tem volta pede dois toques. */
    private void twice(String id, String name, float x, float y, float w, float h, Runnable go) {
        boolean now = sure.equals(id);
        g.button(now ? "Tem certeza?" : name, x, y, w, h, now, false, () -> { if (now) { sure = ""; go.run(); } else sure = id; });
    }

    void draw(float vw) {
        up = g.upright(); W = up ? 428 : 600; IN = W - 32; H = up ? UP_H : 348;
        float x = vw / 2 - IN / 2;
        if (secret() == null) { out(vw, x); return; }
        if (!agreed()) { ask(vw, x); return; }
        if (data.id == null) {
            float y = g.card(W, 210, "Jogadores");
            text(said.isEmpty() ? WAKE : said, x, y + 80, 15, IN, Art.INK, 3);
            g.button("Voltar", x, y + 154, 130, 38, false, false, this::back);
            return;
        }
        if (view.equals("perfil")) profile(vw, x); else if (view.equals("conversa")) talk(vw, x); else lists(vw, x);
    }
    private void out(float vw, float x) {
        float more = up ? 44 : 0, y = g.card(W, 250 + more, "Jogadores");
        text("Veja quem está jogando pela internet, desafie por pontos, faça amigos e converse. Para isso o jogo precisa saber quem é você: é a mesma conta que guarda o seu progresso, sem senha e sem e-mail.", x, y + 70, 15, IN, Art.INK, 7);
        y += more;
        g.button("Voltar", x, y + 188, 130, 44, false, false, this::back);
        if (g.cloud != null) g.button("Guardar meu progresso", x + 140, y + 186, IN - 140, 48, true, true, g::toCloud);
    }
    private void ask(float vw, float x) {
        float more = up ? 44 : 0, y = g.card(W, 270 + more, "Jogadores");
        float at = text("Agora quem tem conta aparece na lista de jogadores. Os outros veem seu nome, seu rosto, suas conquistas, seus recordes nas músicas do jogo e se você está tocando. As suas músicas não aparecem.", x, y + 68, 15, IN, Art.INK, 7);
        text("Dá para mudar quando quiser, nesta tela.", x, at + 8, 15, IN, Art.INK, 1);
        y += more;
        g.button("Ficar fora da lista", x, y + 206, 200, 44, false, false, () -> agree(false));
        g.button("Aparecer na lista", x + 210, y + 204, IN - 210, 48, true, true, () -> agree(true));
    }

    private void lists(float vw, float x) {
        boolean all = view.equals("lista");
        float y = g.card(W, H, "Jogadores"), at = y + 47, tw = up ? IN / 2 - 3 : 160;
        g.group(new String[] {"Jogando agora", data.news() > 0 ? "Amigos (" + data.news() + ")" : "Amigos"}, all ? 0 : 1, x, at, 2 * tw + 6, 32, k -> go(k == 0 ? "lista" : "amigos", null));
        List<JSONObject> l = new ArrayList<>(all ? data.list == null ? new ArrayList<>() : data.list : data.friends);
        int friends = l.size();
        if (!all) l.addAll(data.blocked);
        String say = !said.isEmpty() ? said : all ? data.list == null ? "Procurando..." : Pals.people(data.total, data.show) : l.isEmpty() ? "Ninguém ainda. Abra o perfil de quem está jogando e toque em Adicionar amigo." : "";
        middle(say, vw, at + 44, 13.5f, said.isEmpty() ? Art.INK : SAY);
        if (up) at += 18;
        final int per = up ? 9 : 8, pages = Math.max(1, ((all ? Math.max(data.total, l.size()) : l.size()) + per - 1) / per);
        page = Math.min(page, pages - 1);
        for (int i = page * per; i < Math.min(l.size(), (page + 1) * per); i++) {
            JSONObject p = l.get(i);
            int k = i - page * per;
            float bw = up ? IN : 281, bx = up ? x : x + k % 2 * 287, by = at + 58 + (up ? k : k / 2) * 45;
            boolean fresh = !all && i < friends && (p.optInt("news") > 0 || p.optString("state").equals("asks")), off = !all && !p.optBoolean("online");
            String who = p.optString("id");
            g.button("", bx, by, bw, 41, false, false, () -> go("perfil", who));
            a.face(p.optString("pic"), bx + 4, by + 3, 35);
            a.text(a.fit(p.optString("name"), 15.5f, bw - 51), bx + 46, by + 13, 15.5f, off && !fresh ? 0x992a1510 : Art.INK, -1, false, false);
            a.text(a.fit(all ? Pals.line(p) : i < friends ? Pals.friend(p) : "Na sua lista de bloqueados", 12, bw - 51), bx + 46, by + 30, 12, fresh ? NEW : SOFT, -1, false, false);
        }
        float by = y + H - 56, fy = up ? by - 46 : by, fx = up ? x : x + 96;
        g.button("Voltar", x, by, 90, 40, false, false, this::back);
        g.flip("Aparecer na lista", "Ligado, veem e desafiam você", data.show, fx, fy, 238, () -> wan.send(Online.msg("me-set", "show", !data.show)));
        g.flip("Chat", up ? "Amigos" : "Com amigos", data.chat, fx + 244, fy, up ? IN - 244 : pages > 1 ? 166 : IN - 340, () -> wan.send(Online.msg("me-set", "chat", !data.chat)));
        if (pages > 1) g.button((page + 1) + "/" + pages, up ? x + 96 : x + 512, by, up ? 90 : IN - 512, 40, false, false, () -> {
            page = (page + 1) % pages;
            if (all && data.list.size() < Math.min(data.total, (page + 1) * per)) wan.send(Online.msg("people", "at", data.list.size()));
        });
    }

    private void profile(float vw, float x) {
        JSONObject w = data.who;
        float y = g.card(W, H, w == null ? "Jogadores" : w.optString("name")), at = y + 52, col = up ? IN : 270, by = y + H - 52;
        g.button("Voltar", x, by, 90, 38, false, false, this::back);
        if (w == null) { a.text(a.fit(said.isEmpty() ? "Buscando..." : said, 15, IN), vw / 2, y + 150, 15, Art.INK, 0, false, false); return; }
        float rx = up ? x : x + col + 16, rw = up ? IN : IN - col - 16;
        String id = w.optString("id"), friend = w.optString("friend");
        boolean blocked = w.optBoolean("blocked"), online = w.optBoolean("online");
        a.face(w.optString("pic"), x, at, 62);
        a.text(Pals.status(w), x + 72, at + 18, 15.5f, Art.INK, -1, false, false);
        a.text(a.fit(Pals.record(w), 13.5f, col - 72), x + 72, at + 40, 13.5f, SOFT, -1, false, false);
        at += 70;
        if (blocked) g.button("Desbloquear", x, at, col, 38, true, true, () -> { wan.send(Online.msg("block", "id", id, "on", false)); wan.send(Online.msg("who", "id", id)); });
        else if (friend.equals("yes")) {
            g.button("Conversar", x, at, 124, 38, true, true, () -> go("conversa", id));
            twice("amigo", Pals.button("yes"), x + 130, at, col - 130, 38, () -> wan.send(Online.msg("friend", "id", id, "on", false)));
        } else {
            boolean asks = friend.equals("asks");
            g.button(Pals.button(friend), x, at, asks ? 164 : col, 38, asks, false, () -> wan.send(Online.msg("friend", "id", id, "on", !friend.equals("asked"))));
            if (asks) g.button("Recusar", x + 170, at, col - 170, 38, false, false, () -> wan.send(Online.msg("friend", "id", id, "on", false)));
        }
        at += 50;
        float side = up ? at + 6 : y + 58;                  // o desafio: em pé, no meio da folha; deitado, ao lado
        if (blocked) text("Você bloqueou essa pessoa: ela não encontra você, não desafia nem conversa.", rx, side, 14, rw, SOFT, 4);
        else if (online) dare(w, id, rx, rw, side);
        else text("Quando essa pessoa entrar no jogo, dá para desafiar daqui.", rx, side, 14, rw, SOFT, 4);
        if (!said.isEmpty()) text(said, rx, up ? side + 224 : y + 271, 13, rw, SAY, 2);
        if (up) at += online && !blocked ? 262 : said.isEmpty() ? 56 : 262;
        float foot = up ? by - 42 : by - 6;
        JSONArray best = w.optJSONArray("best"), got = w.optJSONArray("got");
        if (best != null && best.length() > 0) {
            a.text("Recordes nas músicas do jogo", x, at, 14, Art.RED, -1, false, false); at += 17;
            for (int i = 0; i < Math.min(up ? 3 : 2, best.length()); i++, at += 16) {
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
        text(marks.isEmpty() ? "Nenhuma ainda." : all.toString(), x, at, 12.5f, col, Art.INK, Math.max(1, (int) ((foot - at) / 16.25f) + 1));

        if (blocked) return;
        float tw = up ? (IN - 102) / 2 : 110;
        twice("bloquear", "Bloquear", x + 96, by, tw, 38, () -> { wan.send(Online.msg("block", "id", id, "on", true)); String n = w.optString("name"); go(tab, null); said = "Pronto: você e " + n + " não se encontram mais por aqui."; });
        twice("denunciar", "Denunciar", x + 102 + tw, by, tw, 38, () -> wan.send(Online.msg("report", "id", id)));
        text("Denunciar bloqueia na hora e guarda uma cópia da conversa por 30 dias, para quem cuida do jogo ler.", up ? x : x + 332, up ? by - 27 : by + 8, 11, up ? IN : IN - 332, SOFT, 3);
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
        g.group(g.lib.difficulties, diff, x, at, rw, 32, k -> diff = k);
        at += 37;
        a.text("Notas", x, at + 16, 14, Art.INK, -1, false, false);
        int n = Rules.LANES.length;
        String[] many = new String[n];
        int cur = -1;
        for (int i = 0; i < n; i++) { many[i] = "" + Rules.LANES[i]; if (lanes == Rules.LANES[i]) cur = i; }
        g.group(many, cur, x + 48, at, rw - 48, 32, k -> lanes = Rules.LANES[k]);
        at += 38;
        if (data.mine != null) {
            a.text(a.fit("Esperando " + data.mine.name + ": " + Pals.secs(data.mine.until - clock()), 13.5f, rw - 96), x, at + 21, 13.5f, Art.INK, -1, false, false);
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
        Pals.Talk t = data.talk;
        float y = g.card(W, H, t == null ? "Jogadores" : t.name), top = y + 46, end = y + H - (up ? 100 : 86), by = y + H - 60;
        g.button("Voltar", x, by, 90, 44, false, false, this::back);
        if (t == null) { a.text(a.fit(said.isEmpty() ? "Abrindo a conversa..." : said, 15, IN), vw / 2, y + 150, 15, Art.INK, 0, false, false); return; }
        List<Speech.Line> l = new ArrayList<>();
        for (JSONObject m : t.list) { boolean me = m.optBoolean("me"); l.add(new Speech.Line(m.optString("text"), (me ? "Você" : t.name) + ", " + when(m.optLong("at")), me, false)); }
        for (JSONObject m : t.wait) l.add(new Speech.Line(m.optString("text"), "Enviando...", true, true));
        log.draw(l, x, top, IN, end);
        if (t.list.isEmpty() && t.wait.isEmpty()) a.text("Nenhuma mensagem. Diga oi!", vw / 2, (top + end) / 2, 15, SOFT, 0, false, false);
        String off = !data.chat ? "Seu chat está desligado." : t.off ? t.name + " desligou o chat." : "";
        middle(!said.isEmpty() ? said : !off.isEmpty() ? off : "Cada mensagem some " + Pals.DAYS + " dias depois de enviada. Conversa denunciada pode ser lida por quem cuida do jogo.", vw, end + 12, 12, said.isEmpty() ? SOFT : SAY);
        float bx = log.buttons(x + 96, by, 44);
        if (off.isEmpty()) g.button(a.fit(draft.isEmpty() ? "Escrever" : draft, 17, x + IN - bx - 16), bx, by, x + IN - bx, 44, true, draft.isEmpty(), () -> g.host.ask("Mensagem para " + t.name, draft, Pals.LETTERS, s -> typed = s));
    }
    private void write(String s) {
        s = s.trim();
        draft = s;
        if (s.isEmpty() || data.talk == null) return;
        if (!wan.open()) { said = "Sem conexão agora. Sua mensagem continua escrita aqui."; return; }
        if (s.codePointCount(0, s.length()) > Pals.LETTERS) s = s.substring(0, s.offsetByCodePoints(0, Pals.LETTERS));
        said = ""; draft = ""; log.scroll = 0;
        data.write(s, ++count);
        wan.send(Online.msg("say", "id", data.talk.id, "text", s, "c", count));
    }
}
