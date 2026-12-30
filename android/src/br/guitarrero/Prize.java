package br.guitarrero;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Conquistas, metas do dia, fragmentos, suvenires e adornos do rosto. Só conta; textos e números em shared/vida.json. Igual a web/js/prize.js, conferido por roteiro. */
final class Prize {
    static final int EACH = 5, MEDAL = 2;                   // fragmentos por suvenir; fragmentos de cada conquista (cada meta dá um)
    private static final String[] DAY = {"", "min", "n", "hits", "", "best", "done", "top", "full"};

    static final class Mark { String id, name = "", text, stat; int need; }                 // conquista ou meta
    static final class Keep { String id, name, text; }                                      // suvenir
    static final class Worn { String id, slot, name, by; }                                  // adorno
    /** O que está em vida.json. */
    static final class Table {
        final JSONObject raw;
        final List<Mark> marks = new ArrayList<>();
        final List<List<Mark>> goals = new ArrayList<>();
        final List<Keep> keeps = new ArrayList<>();
        final List<Worn> worn = new ArrayList<>();
        Table(String text) throws JSONException {
            raw = new JSONObject(text);
            JSONArray a = raw.getJSONArray("conquistas");
            for (int i = 0; i < a.length(); i++) marks.add(mark(a.getJSONObject(i)));
            a = raw.getJSONArray("metas");
            for (int i = 0; i < a.length(); i++) { List<Mark> l = new ArrayList<>(); for (int k = 0; k < a.getJSONArray(i).length(); k++) l.add(mark(a.getJSONArray(i).getJSONObject(k))); goals.add(l); }
            a = raw.getJSONArray("suvenires");
            for (int i = 0; i < a.length(); i++) { Keep k = new Keep(); JSONObject o = a.getJSONObject(i); k.id = o.getString("id"); k.name = o.getString("name"); k.text = o.getString("text"); keeps.add(k); }
            a = raw.getJSONArray("adornos");
            for (int i = 0; i < a.length(); i++) { Worn w = new Worn(); JSONObject o = a.getJSONObject(i); w.id = o.getString("id"); w.slot = o.getString("slot"); w.name = o.getString("name"); w.by = o.getString("by"); worn.add(w); }
        }
        private static Mark mark(JSONObject o) throws JSONException { Mark m = new Mark(); m.id = o.getString("id"); m.name = o.optString("name"); m.text = o.getString("text"); m.stat = o.getString("stat"); m.need = o.getInt("need"); return m; }
        String tip(String k) { return raw.optJSONObject("dicas").optString(k); }
        String color(int i) { return raw.optJSONArray("cores").optString(i); }
        List<Mark> today(int day) {                         // uma de cada grupo, e nunca duas do mesmo número: aí vale a seguinte do grupo
            List<Mark> l = new ArrayList<>();
            for (int i = 0; i < goals.size(); i++) {
                List<Mark> g = goals.get(i);
                int k = (day + i * (day / g.size())) % g.size();
                while (has(l, g.get(k).stat)) k = (k + 1) % g.size();
                l.add(g.get(k));
            }
            return l;
        }
        private static boolean has(List<Mark> l, String stat) { for (Mark m : l) if (m.stat.equals(stat)) return true; return false; }
        Worn worn(String id) { for (Worn w : worn) if (w.id.equals(id)) return w; return null; }
        Mark mark(String id) { for (Mark m : marks) if (m.id.equals(id)) return m; return null; }
    }

    static long measure(Life l, String stat, int today) {
        if (stat.startsWith("day.")) {
            long[] d = l.day(today);
            String k = stat.substring(4);
            if (d != null) for (int i = 1; i < DAY.length; i++) if (DAY[i].equals(k)) return i == 1 ? d[i] / 60000 : d[i];
            return 0;
        }
        if (stat.startsWith("diff") || stat.startsWith("cords")) return (stat.startsWith("diff") ? l.diff : l.cords)[stat.charAt(stat.length() - 1) - '0'][3];
        if (stat.startsWith("hits.")) { for (Life.Part p : l.part) if (p.name.equals(stat.substring(5))) return p.v[1]; return 0; }      // os acertos num instrumento
        switch (stat) {
            case "min": return l.ms() / 60000;
            case "songs": return l.songs.size();
            case "days": return l.days.size();
            case "done": return l.done();
            case "full": return l.full();
            case "hits": return l.hits();
            case "best": return l.best();
            case "cup.play": case "cup.win": return 0;      // de torneio: quem diz é o servidor (award)
            default: throw new IllegalArgumentException(stat);
        }
    }

    int frag, day;
    final List<String> got = new ArrayList<>(), met = new ArrayList<>(), wear = new ArrayList<>();

    static Prize read(String text) {
        Prize p = new Prize();
        if (text.isEmpty()) return p;
        try {
            JSONObject o = new JSONObject(text);
            if (o.getInt("v") != 1 || o.getInt("frag") < 0) return p;
            words(p.got, o.getJSONArray("got")); words(p.met, o.getJSONArray("met")); words(p.wear, o.getJSONArray("wear"));
            p.frag = o.getInt("frag"); p.day = o.getInt("day");
            return p;
        } catch (JSONException e) { System.err.println("Guitarrero: conquistas ignoradas: " + e); return new Prize(); }
    }
    private static void words(List<String> to, JSONArray a) throws JSONException { for (int i = 0; i < a.length(); i++) to.add(a.getString(i)); }
    @Override public String toString() {
        StringBuilder s = new StringBuilder("{\"v\":1,\"frag\":").append(frag).append(",\"got\":");
        list(s, got); s.append(",\"day\":").append(day).append(",\"met\":"); list(s, met); s.append(",\"wear\":"); list(s, wear);
        return s.append('}').toString();
    }
    private static void list(StringBuilder s, List<String> l) { s.append('['); for (int i = 0; i < l.size(); i++) { if (i > 0) s.append(','); Life.quote(s, l.get(i)); } s.append(']'); }

    static final class News { final List<Mark> got = new ArrayList<>(), met = new ArrayList<>(); final List<Integer> made = new ArrayList<>(); boolean any() { return got.size() + met.size() + made.size() > 0; } }
    /** Depois de uma partida: o que ela rendeu. */
    News earn(Life l, Table t, int today) {
        News n = new News();
        if (day != today) { day = today; met.clear(); }
        int old = whole(t);
        for (Mark m : t.marks) if (!got.contains(m.id) && measure(l, m.stat, today) >= m.need) n.got.add(m);
        for (Mark m : t.today(today)) if (!met.contains(m.id) && measure(l, m.stat, today) >= m.need) n.met.add(m);
        for (Mark m : n.got) got.add(m.id);
        for (Mark m : n.met) met.add(m.id);
        frag += n.got.size() * MEDAL + n.met.size();
        for (int i = old; i < whole(t); i++) n.made.add(i);
        return n;
    }
    /** Conquistas que vêm de fora da conta de cada partida, como as de torneio. */
    News award(Table t, String... ids) {
        News n = new News();
        int old = whole(t);
        for (Mark m : t.marks) if (java.util.Arrays.asList(ids).contains(m.id) && !got.contains(m.id)) n.got.add(m);
        for (Mark m : n.got) got.add(m.id);
        frag += n.got.size() * MEDAL;
        for (int i = old; i < whole(t); i++) n.made.add(i);
        return n;
    }
    int whole(Table t) { return Math.min(t.keeps.size(), frag / EACH); }
    int loose(Table t) { return whole(t) == t.keeps.size() ? 0 : frag % EACH; }
    boolean free(Worn w) { return got.contains(w.by); }
    /** Põe ou tira; um por lugar. */
    boolean wear(Table t, String id) {
        Worn w = t.worn(id);
        if (w == null || !free(w)) return false;
        boolean on = wear.contains(id);
        for (Iterator<String> i = wear.iterator(); i.hasNext(); ) { Worn x = t.worn(i.next()); if (x != null && x.slot.equals(w.slot)) i.remove(); }
        if (!on) wear.add(id);
        return true;
    }
}
