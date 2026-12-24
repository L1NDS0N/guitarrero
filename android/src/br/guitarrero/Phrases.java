package br.guitarrero;

import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Frases montadas dos moldes de shared/phrases.json: ^ abertura, * intensidade, @ chamamento. Igual a web/js/phrases.js. */
final class Phrases {
    private final JSONObject all;
    private final Map<String, Integer> used = new HashMap<>();
    Phrases(String json) throws JSONException { all = new JSONObject(json); }

    private static int dice(int n) { return (int) (Math.random() * n); }

    /** Baralho: nenhuma volta antes de saírem todas do grupo, e a última não abre a rodada seguinte. */
    private String draw(String kind) {
        JSONArray a = all.optJSONArray(kind);
        Integer old = used.get(kind);
        int was = old == null ? 0 : old, left = a.length() - Integer.bitCount(was), k = dice(left), i = 0;
        for (; (was >> i & 1) != 0 || k-- > 0; i++) { }
        used.put(kind, left == 1 ? 1 << i : was | 1 << i);
        return a.optString(i);
    }
    String pick(String kind) {
        StringBuilder o = new StringBuilder();
        boolean named = false;
        for (char t : draw(kind).toCharArray()) {
            if (t == '*') o.append(draw("punch"));
            else if (t == '@') { if (!named && dice(3) > 0) o.append(", ").append(draw("voc")); }
            else if (t == '^') {
                int d = dice(8);                            // 2 em 8 sem abertura, 2 em 8 já chamando a pessoa
                named = d > 5;
                if (d > 1) o.append(draw(named ? "hail" : "open")).append(", ");
            } else o.append(t);
        }
        return o.toString();
    }
    String rate(int pct) { return pick(pct >= 95 ? "legend" : pct >= 80 ? "good" : pct >= 60 ? "fair" : "bad"); }
}
