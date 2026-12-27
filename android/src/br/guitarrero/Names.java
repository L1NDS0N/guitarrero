package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Nome e rosto de quem joga em rede: o sorteio de shared/nomes.json e a ordem da folha de tools/retratos.py. Igual a web/js/perfil.js. */
final class Names {
    static final int MAX = 20, COLS = 5;                    // letras do nome; rostos por linha na folha
    private final JSONObject all;
    private final JSONArray faces;
    Names(String json) throws JSONException { all = new JSONObject(json); faces = all.getJSONArray("retratos"); }

    int size() { return faces.length(); }
    String key(int i) { return faces.optJSONArray(i).optString(0); }
    String label(String pic) { return faces.optJSONArray(at(pic)).optString(1); }
    /** Rosto desconhecido, de um aplicativo mais novo ou de quem não manda, vira o primeiro. */
    int at(String pic) { for (int i = 0; i < size(); i++) if (key(i).equals(pic)) return i; return 0; }

    private static int dice(int n) { return (int) (Math.random() * n); }
    static String clean(String s) {
        s = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFC).replaceAll("[^\\p{L}\\p{N} ._-]", "").replaceAll("\\s+", " ").trim();
        return s.length() > MAX ? s.substring(0, MAX).trim() : s;
    }
    static boolean pic(String s) { return s.matches("[a-z]{2,16}"); }
    /** Chaves de adornos que vêm da rede, no máximo uma por lugar do rosto; null: aplicativo ou servidor antigo. */
    static java.util.List<String> wear(JSONArray a) {
        java.util.Set<String> l = new java.util.LinkedHashSet<>();
        for (int i = 0; a != null && i < a.length() && l.size() < 5; i++) if (a.opt(i) instanceof String && pic(a.optString(i))) l.add(a.optString(i));
        return new java.util.ArrayList<>(l);
    }
    /** {nome sorteado, diferente de now; o rosto que combina com ele}. */
    String[] draw(String now) {
        for (;;) {
            int g = dice(2);
            JSONArray l = all.optJSONArray(g == 0 ? "ele" : "ela"), how = all.optJSONArray("jeitos");
            String who = l.optString(dice(l.length())), name = who + " " + how.optJSONArray(dice(how.length())).optString(g);
            if (name.length() > MAX || name.equals(now)) continue;
            for (int i = 0; i < size(); i++) if (faces.optJSONArray(i).optString(1).startsWith(who)) return new String[] {name, key(i)};
            return new String[] {name, key(dice(size()))};
        }
    }
    /** Nomes iguais na sala: quem chegou depois aparece com número. Só na tela; a sala guarda o nome puro. */
    static String shown(JSONArray players, int i) {
        String s = players.optJSONObject(i).optString("name");
        int n = 1;
        for (int k = 0; k < i; k++) if (s.equals(players.optJSONObject(k).optString("name"))) n++;
        return n > 1 ? s + " " + n : s;
    }
}
