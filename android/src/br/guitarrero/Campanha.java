package br.guitarrero;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A campanha com as músicas de quem joga (#167), só as contas: a lista escolhida, o que já foi vencido e qual é a próxima. Igual a web/js/campanha.js, por roteiro em tests/campanha_test.mjs.
 *  O que se guarda: songs, os ids na ordem em que se toca, e won, id -> estrelas da melhor vitória. Mudar a lista, ou apagar a música do aparelho, não mexe em won. */
final class Campanha {
    static final int MIN = 4;
    final List<String> songs = new ArrayList<>();
    final Map<String, Integer> won = new TreeMap<>();

    private static boolean good(String k) { return k.matches("[^\\s\"\\\\]{1,80}"); }
    static Campanha read(String s) {
        Campanha c = new Campanha();
        JSONObject o;
        try { o = new JSONObject(s.isEmpty() ? "{}" : s); } catch (JSONException e) { return c; }
        JSONArray l = o.optJSONArray("songs");
        for (int i = 0; l != null && i < l.length(); i++) if (l.opt(i) instanceof String && good(l.optString(i)) && !c.songs.contains(l.optString(i))) c.songs.add(l.optString(i));
        c.join(o.optJSONObject("won"));
        return c;
    }
    String text() {
        try { return new JSONObject().put("songs", new JSONArray(songs)).put("won", new JSONObject(won)).toString(); } catch (JSONException e) { throw new IllegalStateException(e); }
    }
    /** As da lista que ainda estão no aparelho. here: os ids das músicas da pessoa que dá para tocar em toda dificuldade. */
    List<String> list(List<String> here) { List<String> l = new ArrayList<>(songs); l.retainAll(here); return l; }
    /** Onde a campanha está: a primeira ainda não vencida; o tamanho da lista, se acabou. */
    int at(List<String> l) { int i = 0; while (i < l.size() && won.containsKey(l.get(i))) i++; return i; }
    boolean open(List<String> l, int i) { return i >= 0 && i < l.size() && (won.containsKey(l.get(i)) || i == at(l)); }
    /** A próxima da campanha, se já está aberta; senão, null. */
    String after(List<String> l, String id) { int i = l.indexOf(id) + 1; return i > 0 && open(l, i) ? l.get(i) : null; }
    /** Marca ou desmarca: quem entra vai para o fim. */
    void toggle(String id) { if (!songs.remove(id)) songs.add(id); }
    void win(String id, int stars) { Integer was = won.get(id); won.put(id, was == null ? stars : Math.max(stars, was)); }
    /** O que veio da conta: nunca volta atrás. */
    void join(JSONObject o) {
        if (o == null) return;
        for (Iterator<String> i = o.keys(); i.hasNext(); ) { String k = i.next(); Object v = o.opt(k); long n = v instanceof Integer || v instanceof Long ? ((Number) v).longValue() : 0; if (good(k) && n >= 1 && n <= 5) win(k, (int) n); }      // o que passou pela conta chega como Long
    }

    /** Fora da campanha, a próxima da lista de músicas, que dá a volta; sem outra, null. */
    static String follow(List<String> ids, String id) { return ids.isEmpty() || ids.size() == 1 && ids.get(0).equals(id) ? null : ids.get((ids.indexOf(id) + 1) % ids.size()); }

    /** O que falta para poder começar. */
    static String need(List<String> l) { int n = MIN - l.size(); return n > 0 ? n == 1 ? "Falta 1 música" : "Faltam " + n + " músicas" : l.size() + " músicas escolhidas"; }
    String far(List<String> l) {
        int n = 0;
        for (String k : l) if (won.containsKey(k)) n++;
        return n == l.size() ? "Campanha completa!" : n + " de " + l.size() + (n == 1 ? " vencida" : " vencidas");
    }
}
