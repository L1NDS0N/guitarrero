package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Pacote da conta e a junção de dois aparelhos. Contas puras, iguais às de web/js/pack.js, que explica cada seção; conferidas por roteiro. */
final class Pack {
    static final int DAYS = 60;
    private static final long TOP = 9000000000000000L;
    private static final String[] KINDS = {"set", "fav", "best", "car", "seen", "got", "sum"};
    private static final int[] BYTES = {2600, 2500, 13000, 1200, 800, 1500, 11000};
    private static final Pattern NAME = Pattern.compile("[a-z]{1,12}"), SLUG = Pattern.compile("[a-z][a-z0-9.-]{0,23}"), SONG = Pattern.compile("(?![0-9]+$)[a-z0-9-]{1,48}(~[0-9]{1,4}([.][a-z]{3,10})?)?"), BEST = Pattern.compile(".+/[0-3]/[2456]"),
        SUM = Pattern.compile("[a-z][a-z0-9./~-]{0,63}"), DEV = Pattern.compile("[a-z][a-z0-9]{5}"), WORDS = Pattern.compile("[\\p{L}\\p{N} ._-]{0,40}");
    private Pack() { }

    static JSONObject empty() { try { return new JSONObject().put("v", 1); } catch (JSONException e) { throw new IllegalStateException(e); } }

    /* ---------------------------------------------- o que serve */

    /** Inteiro de 0 a TOP, ou -1. */
    private static long whole(Object v) {
        if (!(v instanceof Number)) return -1;
        double d = ((Number) v).doubleValue();
        return d >= 0 && d <= TOP && d == Math.rint(d) ? ((Number) v).longValue() : -1;
    }
    private static boolean ints(Object v, int min, int max) {
        if (!(v instanceof JSONArray)) return false;
        JSONArray l = (JSONArray) v;
        for (int i = 0; i < l.length(); i++) if (whole(l.opt(i)) < 0) return false;
        return l.length() >= min && l.length() <= max;
    }
    private static boolean good(int s, String k) {
        if (s == 2) return BEST.matcher(k).matches() && SONG.matcher(k.substring(0, k.length() - 4)).matches();
        return (s == 0 ? NAME : s == 1 ? SONG : s == 6 ? SUM : SLUG).matcher(k).matches();
    }
    private static boolean fits(int s, Object v) {
        if (s == 3) return whole(v) >= 0;
        if (s == 4) return whole(v) == 1;
        if (s == 5) return whole(v) > 0;
        if (s == 6) return v instanceof JSONObject;
        if (s == 2) return ints(v, 3, 3);
        if (!(v instanceof JSONArray) || ((JSONArray) v).length() != 2 || whole(((JSONArray) v).opt(1)) < 0) return false;
        Object x = ((JSONArray) v).opt(0);
        if (s == 1) return whole(x) == 0 || whole(x) == 1;
        return x instanceof Boolean || whole(x) >= 0 || x instanceof String && WORDS.matcher((String) x).matches();
    }

    /* ---------------------------------------------- como juntar */

    private static String rank(Object v) { return v instanceof Boolean ? "b" + v : v instanceof Number ? "n" + whole(v) : "s" + v; }
    private static long at(Object l, int i) { return ((JSONArray) l).optLong(i); }
    private static JSONArray list(long... v) { JSONArray l = new JSONArray(); for (long x : v) l.put(x); return l; }
    private static Object join(int s, Object a, Object b) throws JSONException {
        if (s < 2) {
            if (at(a, 1) != at(b, 1)) return at(a, 1) > at(b, 1) ? a : b;
            return rank(((JSONArray) a).opt(0)).compareTo(rank(((JSONArray) b).opt(0))) >= 0 ? a : b;
        }
        if (s == 2) {
            Object w = at(a, 0) != at(b, 0) ? at(a, 0) > at(b, 0) ? a : b : at(a, 2) >= at(b, 2) ? a : b;
            return list(at(w, 0), Math.max(at(a, 1), at(b, 1)), at(w, 2));
        }
        if (s == 5) return Math.min(whole(a), whole(b));
        if (s < 5) return Math.max(whole(a), whole(b));
        JSONObject out = new JSONObject(), x = (JSONObject) a, y = (JSONObject) b;
        for (String k : keys(x)) out.put(k, x.get(k));
        for (String k : keys(y)) out.put(k, x.has(k) ? tail((JSONArray) x.get(k), (JSONArray) y.get(k), false) : y.get(k));
        return out;
    }
    private static JSONArray tail(JSONArray a, JSONArray b, boolean add) {
        JSONArray l = new JSONArray();
        for (int i = 0; i < Math.max(a.length(), b.length()); i++) l.put(add ? a.optLong(i) + b.optLong(i) : Math.max(a.optLong(i), b.optLong(i)));
        return l;
    }

    /* ---------------------------------------------- quem fica, se não couber */

    private static int shelf(String k) { return k.indexOf('/') < 0 ? 0 : k.startsWith("d/") ? 1 : 2; }
    private static int own(String k) { return k.startsWith("meu-") ? 1 : 0; }
    private static long all(Object l) { long n = 0; for (int i = 0; i < ((JSONArray) l).length(); i++) n += at(l, i); return n; }
    private static Comparator<String> order(int s, JSONObject o) {
        return (a, b) -> {
            Object x = o.opt(a), y = o.opt(b);
            int c = s == 1 ? Long.compare(at(y, 1), at(x, 1)) : s == 2 ? own(a) != own(b) ? own(a) - own(b) : Long.compare(at(y, 0), at(x, 0))
                : s == 5 ? Long.compare(whole(x), whole(y)) : s == 6 ? shelf(a) != shelf(b) ? shelf(a) - shelf(b) : a.startsWith("d/") ? b.compareTo(a) : 0 : 0;
            return c != 0 ? c : a.compareTo(b);
        };
    }
    static List<String> keys(JSONObject o) {
        List<String> l = new ArrayList<>();
        for (java.util.Iterator<String> i = o.keys(); i.hasNext(); ) l.add(i.next());
        Collections.sort(l);
        return l;
    }
    private static JSONObject devices(JSONObject o) throws JSONException {
        List<String> l = new ArrayList<>();
        for (String k : keys(o)) if (DEV.matcher(k).matches() && ints(o.opt(k), 1, 8)) l.add(k);
        Collections.sort(l, (a, b) -> { int c = Long.compare(all(o.opt(b)), all(o.opt(a))); return c != 0 ? c : a.compareTo(b); });
        JSONObject out = new JSONObject();
        for (int i = 0; i < Math.min(8, l.size()); i++) out.put(l.get(i), o.get(l.get(i)));
        return out;
    }
    private static int size(Object v) {
        if (v instanceof Boolean) return 5;
        if (v instanceof Number) return Long.toString(whole(v)).length();
        if (v instanceof String) return 3 * ((String) v).length() + 2;
        int n = 1;
        if (v instanceof JSONArray) for (int i = 0; i < ((JSONArray) v).length(); i++) n += size(((JSONArray) v).opt(i)) + 1;
        else for (String k : keys((JSONObject) v)) n += k.length() + 4 + size(((JSONObject) v).opt(k));
        return n;
    }

    /** Só o que tem o formato certo e dentro do que cabe. Não exige conhecer cada nome: um aplicativo mais velho não apaga o que o novo guardou. */
    static JSONObject clean(JSONObject p) {
        JSONObject out = empty();
        try {
            for (int s = 0; s < KINDS.length; s++) {
                JSONObject o = p.optJSONObject(KINDS[s]);
                if (o == null) continue;
                JSONObject good = new JSONObject();
                for (String k : keys(o)) if (good(s, k) && fits(s, o.get(k))) {
                    Object v = s == 6 ? devices(o.getJSONObject(k)) : o.get(k);
                    if (s != 6 || ((JSONObject) v).length() > 0) good.put(k, v);
                }
                List<String> l = keys(good);
                Collections.sort(l, order(s, good));
                int left = BYTES[s], days = 0;
                JSONObject kept = new JSONObject();
                for (String k : l) if (!(s == 6 && k.startsWith("d/") && ++days > DAYS) && (left -= k.length() + 4 + size(good.get(k))) >= 0) kept.put(k, good.get(k));
                if (kept.length() > 0) out.put(KINDS[s], kept);
            }
        } catch (JSONException e) { throw new IllegalStateException(e); }
        return out;
    }
    /** Junta dois pacotes; a ordem deles não importa, e juntar de novo não muda nada. */
    static JSONObject merge(JSONObject a, JSONObject b) {
        JSONObject x = clean(a), y = clean(b), out = empty();
        try {
            for (int s = 0; s < KINDS.length; s++) {
                JSONObject m = x.optJSONObject(KINDS[s]), n = y.optJSONObject(KINDS[s]);
                if (m == null && n == null) continue;
                JSONObject o = new JSONObject();
                if (m != null) for (String k : keys(m)) o.put(k, n != null && n.has(k) ? join(s, m.get(k), n.get(k)) : m.get(k));
                if (n != null) for (String k : keys(n)) if (!o.has(k)) o.put(k, n.get(k));
                out.put(KINDS[s], o);
            }
        } catch (JSONException e) { throw new IllegalStateException(e); }
        return clean(out);
    }
    /** O pacote com as chaves em ordem: o mesmo texto para o mesmo conteúdo. */
    static String text(JSONObject p) { return write(clean(p)); }
    private static String write(Object v) {
        StringBuilder b = new StringBuilder();
        if (v instanceof JSONObject) {
            for (String k : keys((JSONObject) v)) b.append(b.length() == 0 ? "" : ",").append('"').append(k).append("\":").append(write(((JSONObject) v).opt(k)));
            return "{" + b + "}";
        }
        if (v instanceof JSONArray) {
            for (int i = 0; i < ((JSONArray) v).length(); i++) b.append(i == 0 ? "" : ",").append(write(((JSONArray) v).opt(i)));
            return "[" + b + "]";
        }
        return v instanceof Number ? Long.toString(whole(v)) : v instanceof String ? "\"" + v + "\"" : "" + v;       // textos do pacote não têm aspas nem barra
    }

    /** Soma mais um tanto no contador deste aparelho. */
    static void count(JSONObject p, String name, String dev, long... by) {
        try {
            JSONObject s = p.optJSONObject("sum");
            if (s == null) p.put("sum", s = new JSONObject());
            JSONObject c = s.optJSONObject(name);
            if (c == null) s.put(name, c = new JSONObject());
            c.put(dev, tail(c.has(dev) ? c.getJSONArray(dev) : new JSONArray(), list(by), true));
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }
    /** O total de um contador, somando os aparelhos. */
    static JSONArray total(JSONObject p, String name) {
        JSONObject s = p.optJSONObject("sum"), c = s == null ? null : s.optJSONObject(name);
        JSONArray n = new JSONArray();
        if (c != null) for (String k : keys(c)) n = tail(n, c.optJSONArray(k), true);
        return n;
    }
}
