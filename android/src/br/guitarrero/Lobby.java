package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONObject;

/** Salas esperando gente (#107): a pública abre com um toque; a privada pede as quatro letras. Depois delas, as públicas em jogo, para assistir (#88). Igual ao #salas da web. */
final class Lobby {
    private static final int ROWS = 4;
    static final float UP_H = 446;
    private final Game g;
    private final Art a;
    JSONArray list;                                         // null: ainda não chegou; as em jogo vêm no fim, com os dois em players
    private long asked;
    private int page;
    Lobby(Game g, Art a) { this.g = g; this.a = a; }

    /** live: as salas em jogo; servidor antigo não as manda. */
    void got(JSONArray wait, JSONArray live) {
        JSONArray all = new JSONArray();
        for (JSONArray l : new JSONArray[] {wait, live}) for (int i = 0; l != null && i < l.length(); i++) all.put(l.opt(i));
        list = all;
    }

    void open() { list = null; page = 0; asked = 0; g.notice(""); g.go(Game.Screen.LOBBY); }

    void draw(float vw) {
        long now = System.currentTimeMillis();
        if (now - asked > 4000) { asked = now; g.wan().ask(Online.msg("rooms")); }
        boolean tall = g.upright();                         // em pé, a folha é estreita: o tipo da sala vai na linha do nome, e os botões, em duas linhas
        float w = tall ? 400 : 540, step = tall ? 66 : 52, x = vw / 2 - w / 2, y = g.card(tall ? 432 : w + 50, tall ? UP_H : 340, "Salas", (tall ? 432 : w + 50) - Game.ROOM), end = tall ? y + 326 : y + 268;
        int n = list == null ? 0 : list.length(), pages = Math.max(1, (n + ROWS - 1) / ROWS);
        page = Math.min(page, pages - 1);
        if (n == 0) {
            java.util.List<String> t = Intro.lines(a, list == null ? "Procurando..." : "Ninguém esperando agora. Crie uma sala pública e quem chegar entra com você.", 14, w);
            for (int i = 0; i < t.size(); i++) a.text(t.get(i), vw / 2, y + 140 + i * 18, 14, Art.INK, 0, false, false);
        }
        for (int i = page * ROWS; i < Math.min(n, page * ROWS + ROWS); i++) {
            JSONObject r = list.optJSONObject(i);
            if (r == null) continue;
            float by = y + 50 + (i - page * ROWS) * step;
            final JSONArray two = r.optJSONArray("players");    // em jogo: quem toca; esperando: players é quantos são
            boolean open = r.optBoolean("open") || two != null;
            String who = two == null ? r.optString("name") : Names.shown(two, 0) + (two.length() > 1 ? " e " + Names.shown(two, 1) : ""), song = "Música da pessoa";
            for (Library.Song s : g.lib.songs) if (s.root == null && s.id.equals(r.optString("song"))) song = s.title;
            g.button("", x, by, w, step - 5, false, false, () -> { if (two != null) g.look(r.optString("id")); else if (open) g.meet(r.optString("id")); else g.host.ask("A sala de " + who + " é privada. As quatro letras:", "", 4, c -> g.enter(g.nick(), c.trim().toUpperCase(java.util.Locale.ROOT))); });
            a.face(two == null ? r.optString("pic") : two.optJSONObject(0).optString("pic"), x + 6, by + 3, 41);
            a.text(a.fit(who, 16, tall ? 190 : 300), x + 56, by + (tall ? 18 : 15), 16, Art.INK, -1, false, false);
            String how = two != null ? r.optString("mode") + (r.optInt("n") > 0 ? ", " + r.optInt("n") + " assistindo" : "") : (r.optInt("max", 2) > 2 ? r.optInt("players") + " de " + r.optInt("max") + ", " : "") + (r.optString("mode").equals("dupla") ? r.optInt("max", 2) > 2 ? "turma" : "dupla" : "duelo") + ", " + r.optInt("lanes") + " trilhas";
            a.text(a.fit(song + ", " + how, 12.5f, tall ? w - 66 : 320), x + 56, by + (tall ? 42 : 34), 12.5f, 0xe62a1510, -1, false, false);
            a.text(two != null ? "Em jogo: assistir" : open ? "Pública: entrar" : "Privada: com código", x + w - 12, by + (tall ? 18 : 24), 14, open ? 0xff2f6a1c : 0xff7a1f12, 1, false, false);
        }
        a.text(a.fit(g.notice(), 13.5f, w), vw / 2, end, 13.5f, 0xff7a1f12, 0, false, false);
        float by = tall ? end + 62 : end + 16, half = tall ? w / 2 - 4 : 110;
        g.backTop(tall ? 432 : w + 50, y, () -> g.go(Game.Screen.ONLINE));
        if (pages > 1) g.button((page + 1) + " de " + pages + " ›", x, by, tall ? w : half, 38, false, false, () -> page = (page + 1) % pages);
        g.button("Criar sala pública", tall ? x : x + w - 230, tall ? end + 16 : by, tall ? w : 230, tall ? 40 : 38, true, true, () -> g.meet(null));
    }
}
