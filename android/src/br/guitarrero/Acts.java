package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;

/** A turma e a música: em que passo ela anda e onde é o solo vocal. Igual a web/js/acts.js, conferido por roteiro. */
final class Acts {
    private static final int FAST = 600, GAP = 4000, LEAST = 2500;

    /** Batidas da música em cada passo da turma: 1, 2 ou 4. */
    static int pace(int[] beats) {
        int n = beats.length - 1;
        double gap = n > 0 ? (double) (beats[n] - beats[0]) / n : FAST;
        return gap * 2 < FAST ? 4 : gap < FAST ? 2 : 1;
    }

    /** Onde há voz, [início, fim] em ms: o que veio marcado nas notas ou, sem marca, cada verso pelo tempo de cantá-lo. */
    static long[][] voices(int[][] marked, List<Lyrics.Line> lyrics) {
        long[][] out = new long[marked != null ? marked.length : lyrics.size()][];
        for (int i = 0; i < out.length; i++) {
            if (marked != null) out[i] = new long[] {marked[i][0], marked[i][1]};
            else { Lyrics.Line l = lyrics.get(i); out[i] = new long[] {l.start, Math.min(l.end, l.start + Math.max(1200, 160L * l.text.length()))}; }
        }
        return out;
    }
    /** Solo vocal, [início, fim] em ms: o que veio marcado nas notas ou, sem marca, os versos num vazio das notas do Expert. */
    static long[][] vocals(int[][] marked, JSONArray expert, List<Lyrics.Line> lyrics) throws JSONException {
        List<long[]> out = new ArrayList<>();
        if (marked != null) {
            for (int[] v : marked) out.add(new long[] {v[0], v[1]});
            return out.toArray(new long[0][]);
        }
        long from = 0;
        for (int i = 0; i <= expert.length(); i++) {
            JSONArray n = i < expert.length() ? expert.getJSONArray(i) : null;
            long ms = n == null ? 1000000000 : n.getLong(0), a = -1, b = 0;
            if (ms - from >= GAP) for (Lyrics.Line l : lyrics) if (l.end > from + 300 && l.start < ms - 900) { if (a < 0) a = Math.max(from + 300, l.start - 400); b = l.end + 400; }
            b = Math.min(ms - 900, b);
            if (a >= 0 && b - a >= LEAST) out.add(new long[] {a, b});
            if (n != null) from = Math.max(from, ms + n.getLong(1));
        }
        return out.toArray(new long[0][]);
    }
    static boolean in(long[][] list, double now) { for (long[] v : list) if (now >= v[0] && now < v[1]) return true; return false; }
}
