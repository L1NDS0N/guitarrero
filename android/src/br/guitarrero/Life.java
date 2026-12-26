package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A vida de quem joga: o que cada partida ensina (Sum) e o resumo guardado por dia e por música. Só conta. Igual a web/js/life.js, conferido por roteiro. */
final class Life {
    static final int DAYS = 60, SONGS = 60, LAST = 100, PARTS = 10, EDGE = 30;
    private static final int MS = 0, N = 1, DONE = 2, FULL = 3, HITS = 4, NOTES = 5, BEST = 6;
    private static final String[] TOTAL = {"ms", "n", "done", "full", "hits", "notes", "best"};

    static int color(int l, int lanes) { return lanes == 2 ? l + 1 : l; }
    static int pct(long a, long b) { return b > 0 ? (int) (a * 100 / b) : 0; }
    static int dayOf(long ms, int offset) { return (int) Math.floor((ms - offset * 60000.0) / 86400000); }       // offset: minutos que faltam para Londres
    static int today() { long t = System.currentTimeMillis(); return dayOf(t, -java.util.TimeZone.getDefault().getOffset(t) / 60000); }

    /* ---------------------------------------------- uma partida */

    static final class Sum {
        int hits, seen, early, just, late, off;
        final int[][] lane = new int[6][2], parts = new int[PARTS][2];
        int[] hard;                                         // {de, até, precisão} do pedaço com menos acerto; null: nenhum erro
        Sum(Rules.Note[] notes, int lanes) {
            if (notes.length == 0) return;
            int a = notes[0].ms, len = notes[notes.length - 1].ms - a + 1, worst = -1;
            long all = 0;
            for (Rules.Note n : notes) if (n.st == 1 || n.st == 2) {
                int ok = n.st == 1 ? 1 : 0;
                int[] p = parts[(int) ((long) (n.ms - a) * PARTS / len)];
                seen++; hits += ok; p[0] += ok; p[1]++;
                for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0) { int[] c = lane[color(l, lanes)]; c[0] += ok; c[1]++; }
                if (ok == 1) { all += n.off; if (n.off < -EDGE) early++; else if (n.off > EDGE) late++; else just++; }
            }
            if (hits > 0) off = (int) Math.round((double) all / hits);
            for (int i = 0; i < PARTS; i++) { int h = parts[i][0], t = parts[i][1]; if (t >= 4 && h < t && (worst < 0 || h * parts[worst][1] < parts[worst][0] * t)) worst = i; }
            if (worst >= 0) hard = new int[] {a + (int) ((long) len * worst / PARTS), a + (int) ((long) len * (worst + 1) / PARTS), pct(parts[worst][0], parts[worst][1])};
        }
    }

    /* ---------------------------------------------- a vida toda */

    static final class Song { String id, title; final long[] v = new long[6]; }          // n, ms, hits, notes, dia, top
    static final class Part { String name; final long[] v = new long[3]; }
    static final int[] CORDS = {2, 4, 5, 6, 3};             // o 3 chegou depois: no fim, para valer o que já estava guardado
    final long[] all = new long[7];
    final long[][] diff = new long[4][4], cords = new long[5][4], lane = new long[6][2];
    final List<Part> part = new ArrayList<>();
    final List<long[]> days = new ArrayList<>();            // dia, ms, n, hits, notes, best, done, top, full
    final List<Song> songs = new ArrayList<>();

    static final class Match {
        String id, title, part = "guitarra";
        int diff, lanes, day, ms, all, best;
        boolean done;
        Sum sum;
    }
    private static void add(long[] t, int i, long... v) { for (long x : v) t[i++] += x; }

    Life record(Match m) {
        int done = m.done ? 1 : 0, full = m.done && m.all > 0 && m.sum.hits == m.all ? 1 : 0, top = done * pct(m.sum.hits, m.all), h = m.sum.hits, t = m.sum.seen;
        String title = m.title.codePointCount(0, m.title.length()) > 40 ? m.title.substring(0, m.title.offsetByCodePoints(0, 40)) : m.title;
        add(all, 0, m.ms, 1, done, full, h, t);
        all[BEST] = Math.max(all[BEST], m.best);
        add(diff[m.diff], 0, 1, h, t, done);
        for (int i = 0; i < 5; i++) if (CORDS[i] == m.lanes) add(cords[i], 0, 1, h, t, done);
        for (int i = 0; i < 6; i++) add(lane[i], 0, m.sum.lane[i][0], m.sum.lane[i][1]);
        Part p = null;
        for (Part x : part) if (x.name.equals(m.part)) p = x;
        if (p == null) { part.add(p = new Part()); p.name = m.part; }
        add(p.v, 0, 1, h, t);
        long[] d = day(m.day);
        if (d == null) {
            days.add(d = new long[9]); d[0] = m.day;
            Collections.sort(days, (a, b) -> Long.compare(b[0], a[0]));
            while (days.size() > DAYS) days.remove(days.size() - 1);
        }
        add(d, 1, m.ms, 1, h, t); d[5] = Math.max(d[5], m.best); d[6] += done; d[7] = Math.max(d[7], top); d[8] += full;
        Song s = null;
        for (Song x : songs) if (x.id.equals(m.id)) s = x;
        if (s == null) { s = new Song(); s.id = m.id; } else songs.remove(s);
        s.title = title; add(s.v, 0, 1, m.ms, h, t); s.v[4] = m.day; s.v[5] = Math.max(s.v[5], top);
        songs.add(0, s);
        while (songs.size() > SONGS) songs.remove(songs.size() - 1);
        return this;
    }
    long[] day(int day) { for (long[] d : days) if (d[0] == day) return d; return null; }

    /** O mesmo texto que a web escreve, letra por letra. */
    @Override public String toString() {
        StringBuilder s = new StringBuilder("{\"v\":1");
        for (int i = 0; i < 7; i++) s.append(",\"").append(TOTAL[i]).append("\":").append(all[i]);
        s.append(",\"diff\":"); grid(s, diff); s.append(",\"cords\":"); grid(s, cords); s.append(",\"lane\":"); grid(s, lane);
        s.append(",\"part\":[");
        for (int i = 0; i < part.size(); i++) { s.append(i > 0 ? ",[" : "["); quote(s, part.get(i).name); nums(s, part.get(i).v); }
        s.append("],\"days\":"); grid(s, days.toArray(new long[0][]));
        s.append(",\"songs\":[");
        for (int i = 0; i < songs.size(); i++) { s.append(i > 0 ? ",[" : "["); quote(s, songs.get(i).id); s.append(','); quote(s, songs.get(i).title); nums(s, songs.get(i).v); }
        return s.append("]}").toString();
    }
    private static void nums(StringBuilder s, long[] v) { for (long x : v) s.append(',').append(x); s.append(']'); }
    private static void grid(StringBuilder s, long[][] g) {
        s.append('[');
        for (int i = 0; i < g.length; i++) { s.append(i > 0 ? ",[" : "["); for (int k = 0; k < g[i].length; k++) s.append(k > 0 ? "," : "").append(g[i][k]); s.append(']'); }
        s.append(']');
    }
    static void quote(StringBuilder s, String t) {
        s.append('"');
        for (char c : t.toCharArray()) {
            if (c == '"' || c == '\\') s.append('\\').append(c);
            else if (c == '\n') s.append("\\n"); else if (c == '\t') s.append("\\t"); else if (c == '\r') s.append("\\r"); else if (c == '\b') s.append("\\b"); else if (c == '\f') s.append("\\f");
            else if (c < 32) s.append(String.format("\\u%04x", (int) c)); else s.append(c);
        }
        s.append('"');
    }

    /** O que veio guardado; estragado ou de outro formato, começa de novo. */
    static Life read(String text) {
        Life l = new Life();
        if (text.isEmpty()) return l;
        try {
            JSONObject o = new JSONObject(text);
            if (o.getInt("v") != 1) return l;
            for (int i = 0; i < 7; i++) l.all[i] = num(o.getLong(TOTAL[i]));
            fill(l.diff, o.getJSONArray("diff")); JSONArray c = o.getJSONArray("cords");
            if (c.length() == 4) c.put(new JSONArray("[0,0,0,0]"));                // de antes das 3 trilhas
            fill(l.cords, c); fill(l.lane, o.getJSONArray("lane"));
            JSONArray a = o.getJSONArray("part");
            for (int i = 0; i < a.length(); i++) { Part p = new Part(); p.name = a.getJSONArray(i).getString(0); row(p.v, a.getJSONArray(i), 1); l.part.add(p); }
            a = o.getJSONArray("days");
            for (int i = 0; i < a.length(); i++) { long[] d = new long[9]; row(d, a.getJSONArray(i), 0); l.days.add(d); }
            a = o.getJSONArray("songs");
            for (int i = 0; i < a.length(); i++) { Song s = new Song(); s.id = a.getJSONArray(i).getString(0); s.title = a.getJSONArray(i).getString(1); row(s.v, a.getJSONArray(i), 2); l.songs.add(s); }
            return l;
        } catch (JSONException e) { System.err.println("Guitarrero: estatísticas ignoradas: " + e); return new Life(); }
    }
    private static long num(long v) throws JSONException { if (v < 0) throw new JSONException("negativo"); return v; }
    private static void row(long[] to, JSONArray a, int from) throws JSONException {
        if (a.length() != to.length + from) throw new JSONException("tamanho");
        for (int i = 0; i < to.length; i++) to[i] = num(a.getLong(from + i));
    }
    private static void fill(long[][] to, JSONArray a) throws JSONException {
        if (a.length() != to.length) throw new JSONException("tamanho");
        for (int i = 0; i < to.length; i++) row(to[i], a.getJSONArray(i), 0);
    }

    /* ---------------------------------------------- o que se tira dela */

    long ms() { return all[MS]; } long n() { return all[N]; } long done() { return all[DONE]; } long full() { return all[FULL]; } long hits() { return all[HITS]; } long notes() { return all[NOTES]; } long best() { return all[BEST]; }
    int mean(int d) { return diff[d][2] > 0 ? pct(diff[d][1], diff[d][2]) : -1; }
    long[][] curve(int today, int n) {
        long[][] out = new long[n][3];
        for (int i = 0; i < n; i++) { long[] d = day(today - n + 1 + i); if (d != null) out[i] = new long[] {d[1], d[3], d[4]}; }
        return out;
    }
    private int week(int today, int back) {
        long h = 0, t = 0;
        for (long[] d : days) if (d[0] <= today - back && d[0] > today - back - 7) { h += d[3]; t += d[4]; }
        return t < 50 ? -1 : pct(h, t);
    }
    int[] trend(int today) { int a = week(today, 0), b = week(today, 7); return a < 0 || b < 0 ? null : new int[] {a, b}; }

    /** Uma partida do histórico, que fica só no aparelho. */
    static final class Past {
        long at, score;
        String id, title;
        int diff, lanes, pct, best, done, off;
    }
    static List<Past> past(String text) {
        List<Past> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(text.isEmpty() ? "[]" : text);
            for (int i = 0; i < a.length(); i++) {
                JSONArray x = a.getJSONArray(i);
                Past p = new Past();
                p.at = x.getLong(0); p.id = x.getString(1); p.title = x.getString(2); p.diff = Math.max(0, Math.min(3, x.getInt(3))); p.lanes = x.getInt(4); p.pct = x.getInt(5); p.score = x.getLong(6); p.best = x.getInt(7); p.done = x.getInt(8); p.off = x.getInt(9);
                l.add(p);
            }
        } catch (JSONException e) { System.err.println("Guitarrero: histórico ignorado: " + e); l.clear(); }
        return l;
    }
    static String text(List<Past> l) {
        StringBuilder s = new StringBuilder("[");
        for (Past p : l) {
            s.append(s.length() > 1 ? ",[" : "[").append(p.at).append(','); quote(s, p.id); s.append(','); quote(s, p.title);
            s.append(',').append(p.diff).append(',').append(p.lanes).append(',').append(p.pct).append(',').append(p.score).append(',').append(p.best).append(',').append(p.done).append(',').append(p.off).append(']');
        }
        return s.append(']').toString();
    }
    static void push(List<Past> l, Past p) { l.add(0, p); while (l.size() > LAST) l.remove(l.size() - 1); }

    /** O que treinar: {"cedo" | "tarde", ms}, {"corda", cor} ou {"pouco", 0}. */
    Object[] lesson(List<Past> last) {
        int n = Math.min(10, last.size()), off = 0, worst = -1;
        if (n >= 3) { double s = 0; for (int i = 0; i < n; i++) s += last.get(i).off; off = (int) Math.round(s / n); }
        if (Math.abs(off) >= 25) return new Object[] {off < 0 ? "cedo" : "tarde", Math.abs(off)};
        long h = 0, t = 0;
        for (int i = 0; i < 6; i++) { if (lane[i][1] < 50) continue; h += lane[i][0]; t += lane[i][1]; if (worst < 0 || lane[i][0] * lane[worst][1] < lane[worst][0] * lane[i][1]) worst = i; }
        return worst >= 0 && pct(h, t) - pct(lane[worst][0], lane[worst][1]) >= 5 ? new Object[] {"corda", worst} : new Object[] {"pouco", 0};
    }
}
