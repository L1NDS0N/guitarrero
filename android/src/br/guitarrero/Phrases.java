package br.guitarrero;

import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Frases sorteadas de shared/phrases.json, sem repetir a última de cada grupo. */
final class Phrases {
    private final JSONObject all;
    private final Map<String, Integer> last = new HashMap<>();
    Phrases(String json) throws JSONException { all = new JSONObject(json); }

    String pick(String kind) {
        JSONArray a = all.optJSONArray(kind);
        Integer old = last.get(kind);
        int i = (int) (Math.random() * (a.length() - (old == null ? 0 : 1)));
        if (old != null && i >= old) i++;
        last.put(kind, i);
        return a.optString(i);
    }
    String rate(int pct) { return pick(pct >= 95 ? "legend" : pct >= 80 ? "good" : pct >= 60 ? "fair" : "bad"); }
}
