package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONObject;

/** Salas esperando gente (#107): a pública abre com um toque; a privada pede as quatro letras. Igual ao #salas da web. */
final class Lobby {
    private static final int ROWS = 4;
    private final Game g;
    private final Art a;
    JSONArray list;                                         // null: ainda não chegou
    private long asked;
    private int page;
    Lobby(Game g, Art a) { this.g = g; this.a = a; }

    void open() { list = null; page = 0; asked = 0; g.notice(""); g.go(Game.Screen.LOBBY); }

    void draw(float vw) {
        long now = System.currentTimeMillis();
        if (now - asked > 4000) { asked = now; g.wan().ask(Online.msg("rooms")); }
        float w = 540, x = vw / 2 - w / 2, y = g.card(w + 50, 340, "Salas esperando gente");
        int n = list == null ? 0 : list.length(), pages = Math.max(1, (n + ROWS - 1) / ROWS);
        page = Math.min(page, pages - 1);
        if (n == 0) a.text(list == null ? "Procurando..." : "Ninguém esperando agora. Crie uma sala pública e quem chegar entra com você.", vw / 2, y + 140, 14, Art.INK, 0, false, false);
        for (int i = page * ROWS; i < Math.min(n, page * ROWS + ROWS); i++) {
            JSONObject r = list.optJSONObject(i);
            if (r == null) continue;
            float by = y + 50 + (i - page * ROWS) * 52;
            boolean open = r.optBoolean("open");
            String who = r.optString("name"), song = "Música da pessoa";
            for (Library.Song s : g.lib.songs) if (s.root == null && s.id.equals(r.optString("song"))) song = s.title;
            g.button("", x, by, w, 47, false, false, () -> { if (open) g.meet(r.optString("id")); else g.host.ask("A sala de " + who + " é privada. As quatro letras:", "", 4, c -> g.enter(g.nick(), c.trim().toUpperCase(java.util.Locale.ROOT))); });
            a.face(r.optString("pic"), x + 6, by + 3, 41);
            a.text(a.fit(who, 16, 300), x + 56, by + 15, 16, Art.INK, -1, false, false);
            a.text(a.fit(song + ", " + (r.optInt("max", 2) > 2 ? r.optInt("players") + " de " + r.optInt("max") + ", " : "") + (r.optString("mode").equals("dupla") ? r.optInt("max", 2) > 2 ? "turma" : "dupla" : "duelo") + ", " + r.optInt("lanes") + " trilhas", 12.5f, 320), x + 56, by + 34, 12.5f, 0xe62a1510, -1, false, false);
            a.text(open ? "Pública: entrar" : "Privada: com código", x + w - 12, by + 24, 14, open ? 0xff2f6a1c : 0xff7a1f12, 1, false, false);
        }
        a.text(a.fit(g.notice(), 13.5f, w), vw / 2, y + 268, 13.5f, 0xff7a1f12, 0, false, false);
        g.button("Voltar", x, y + 284, 110, 38, false, false, () -> g.go(Game.Screen.ONLINE));
        if (pages > 1) g.button((page + 1) + " de " + pages + " ›", x + 118, y + 284, 110, 38, false, false, () -> page = (page + 1) % pages);
        g.button("Criar sala pública", x + w - 230, y + 284, 230, 38, true, true, () -> g.meet(null));
    }
}
