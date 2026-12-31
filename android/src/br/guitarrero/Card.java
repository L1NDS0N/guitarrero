package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Ficha de uma música no bloco da sala, a mesma de server/songs.js: { id } se é do jogo; do Estúdio, também nome, tempo, tamanho e as somas do áudio e das notas. */
final class Card {
    static final int LIST = 12;
    static final long MAX_SIZE = 40000000;

    private static String line(Object s) {
        String t = s instanceof String ? ((String) s).replaceAll("[\\p{C}\\p{Zl}\\p{Zp}]", "").trim() : "";
        return t.length() > 60 ? t.substring(0, 60) : t;
    }
    private static boolean sum(Object s) { return s instanceof String && ((String) s).matches("[0-9a-f]{64}"); }
    static String id(String file, String chart) { return "x" + file.substring(0, 12) + chart.substring(0, 12); }
    static boolean own(JSONObject c) { return c != null && c.has("file"); }

    /** Cópia limpa, ou null. known: a id é de uma música do jogo. */
    static JSONObject clean(JSONObject c, boolean known) {
        if (c == null) return null;
        try {
            if (known) return new JSONObject().put("id", c.getString("id"));
            if (!sum(c.opt("file")) || !sum(c.opt("chart")) || !c.optString("id").equals(id(c.optString("file"), c.optString("chart")))
                || !Lan.in(c, "ms", 15000, 730000) || !Lan.in(c, "size", 1, MAX_SIZE) || line(c.opt("title")).isEmpty()) return null;
            JSONArray n = c.optJSONArray("notes"), m = new JSONArray();
            if (n == null || n.length() != 4) return null;
            for (int i = 0; i < 4; i++) { if (!(n.opt(i) instanceof Integer) || n.optInt(i) < 1 || n.optInt(i) > 9999) return null; m.put(n.optInt(i)); }
            JSONObject o = new JSONObject();
            if (Lan.in(c, "voz", 1, 9999)) o.put("voz", c.optInt("voz"));      // trechos da melodia, para quem quiser cantar
            return o.put("id", c.optString("id")).put("title", line(c.opt("title"))).put("artist", line(c.opt("artist"))).put("ms", c.optInt("ms")).put("size", c.optLong("size"))
                .put("notes", m).put("file", c.optString("file")).put("chart", c.optString("chart"));
        } catch (JSONException e) { return null; }
    }
    private Card() { }
}
